import { and, asc, eq, inArray, isNotNull, ne, or } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { offeredAt, type Offered } from '../ballots/offered.ts'
import { holdersNow } from '../ballots/serving.ts'
import { bodiesOf, BOARD, EXECUTIVE, isBodyRef, isOneCommittee, isSameBody, MEMBERSHIP, nameOfBody, type Body, type BodyRef } from '../bodies.ts'
import type { Did } from '../changes.ts'
import { db, type Executor, type Transaction } from '../db.ts'
import { nameOfWho, whoInSentence } from '../in-words.ts'
import type { Outcome } from '../kinds.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import { logError } from '../log.ts'
import { askForRoster, timeZoneOf, writeDown, type Item, type Meeting } from '../meetings.ts'
import { putOnAgenda } from '../on-agenda.ts'
import { positionsOf, regularDayOf } from '../planning-rules.ts'
import { workSays } from '../referrals/working.ts'
import { isSame } from '../same.ts'
import { items, meetings } from '../schema.ts'
import { SECTION } from '../section-names.ts'
import type { Site } from '../site.ts'
import { daysLeft, isLongUntil, nextRegular, wallAt } from '../times.ts'
import { askBringers } from './asking.ts'
import { yearOf, type YearLine } from './business.ts'
import type { Done, FromYear } from './kinds.ts'
import { calledIn, planOf, type AMeeting, type Around, type OnIt, type Plan, type Wanted } from './planning.ts'
import { isOpenToYear, touchedOf } from './touched.ts'

/**
 * The year on the agendas of a body: whatever its documents have for each
 * meeting that nobody was told of yet. It is looked at as such an agenda is
 * begun, and each time somebody opens one, so that a change to the documents,
 * another day, or a meeting that was put between is so there too. What somebody
 * changed since stays as they have it.
 */

const LOCALE = DEFAULT_LANGUAGE
const words = { locale: LOCALE } as const

/** Something was decided about it, or it was heard. */
const isDealtWith = (outcome: Outcome | null): boolean => outcome === 'adopted' || outcome === 'lost' || outcome === 'done' || outcome === 'referred' || outcome === 'dropped'
/** As far back as anybody looks: more than any line waits, and than most come again after. */
const YEARS_BACK = 10

const dayOf = ({ startsAt, startedAt }: Pick<Meeting, 'startsAt' | 'startedAt'>, timeZone: string) => wallAt(startedAt ?? startsAt, timeZone).day

/** Who brings something, by what the documents call that. */
const nameFor = async (site: Site, bodies: readonly Body[]): Promise<(ref: string) => string> => {
  const positions = await positionsOf(site)
  const others = new Map(await Promise.all(([MEMBERSHIP, BOARD, EXECUTIVE] as const).map(async (ref) => [ref as string, await nameOfWho(ref, nameOfBody(ref, bodies), words)] as const)))
  return (ref) => {
    const id = ref.replace(/^position:/, '')
    if (id !== ref) return positions.find((one) => one.id === id)?.title ?? capitals(id)
    return others.get(ref) ?? (isBodyRef(ref) ? nameOfBody(ref, bodies) : null) ?? ref
  }
}
const capitals = (id: string) => id.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')

/** What of it is known before anything is locked. */
export interface Known {
  lines: readonly YearLine[]
  bodies: readonly Body[]
  timeZone: string
  regular: Awaited<ReturnType<typeof regularDayOf>>
  nameOf: Around['nameOf']
}

const itsMeetings = async (database: Executor, tenant: string, body: string): Promise<Meeting[]> => {
  const since = new Date(Date.now() - YEARS_BACK * 366 * 24 * 60 * 60 * 1000)
  return (await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), ne(meetings.kind, 'special'))).orderBy(asc(meetings.startsAt))).filter((one) => isSameBody(one.body, body) && one.startsAt > since)
}

/** What each of these says that the year brought, or that could be the same; and everything on those that are open, and on the ones before them. */
const itsItems = async (database: Executor, tenant: string, all: readonly Meeting[]): Promise<OnIt[]> => {
  if (all.length === 0) return []
  const held = all.filter(({ state }) => state !== 'cancelled')
  const whole = held.filter((one, nth) => isOpenToYear(one) || (held[nth + 1] && isOpenToYear(held[nth + 1]))).map(({ code }) => code)
  const rows = await database.select().from(items).where(and(eq(items.tenant, tenant), inArray(items.meeting, all.map(({ code }) => code)), or(isNotNull(items.year), isNotNull(items.work), ...(whole.length > 0 ? [inArray(items.meeting, whole)] : []))))
  const touched = await touchedOf(database, tenant, rows)
  return rows.map(({ id, meeting, fromItem, goneByItself, kind, state, title, reporter, outcome, year, work, asks, effect }) => ({ id, meeting, fromItem, goneByItself, kind, state, title, reporter, outcome, year, work: asks ? null : work, effect, isTouched: touched.has(id) }))
}

/** What another body dealt with for the members between two moments, the first first. */
const doneFor = async (database: Executor, tenant: string, from: Date, to: Date, timeZone: string): Promise<Done[]> => {
  const rows = await database
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), isNotNull(items.year), eq(items.state, 'on'), eq(meetings.state, 'adjourned'), ne(meetings.body, MEMBERSHIP)))
    .orderBy(asc(meetings.startsAt), asc(items.position))
  return rows.flatMap(({ item, meeting }) => {
    const at = meeting.startedAt ?? meeting.startsAt
    return item.year!.isMembers && isDealtWith(item.outcome) && at > from && at < to ? [{ title: item.title ?? '', day: wallAt(at, timeZone).day, meeting: meeting.code }] : []
  })
}

/** Who approves minutes that nobody of the body itself could for a long time: the executive committee, as Robert's Rules have it (48:12). None where there is no such committee, or it is their own. */
const approversOf = async (body: string, bodies: readonly Body[]): Promise<{ ref: string; name: string; motion: string; title: string } | undefined> => {
  if ((body !== MEMBERSHIP && body !== BOARD) || (bodies.length > 0 && !bodies.some(({ ref }) => ref === EXECUTIVE))) return undefined
  const name = await whoInSentence({ body: EXECUTIVE, bodyName: nameOfBody(EXECUTIVE, bodies) }, LOCALE)
  return { ref: EXECUTIVE, name, title: await Locale.HandMinutes.text({}, words), motion: await Locale.HandMinutesMotion.text({ who: name }, words) }
}

/** The regular day after another one. */
const regularAfter = ({ regular, timeZone }: Known, day: string): string | undefined => (regular ? nextRegular(regular, { now: new Date(`${day}T12:00:00Z`), timeZone, last: day })?.day : undefined)
/** The regular days to come that nobody has planned to meet on yet, as far ahead as another: also before a meeting that is planned already, as the yearly one can be long ahead. `there` are the days of all that somebody did plan, and one that was called off is no day to plan again. */
const notPlanned = ({ regular, timeZone }: Known, there: readonly string[], until: string, after?: string): string[] =>
  regular ? daysLeft(regular, there, { until, timeZone, ...(after ? { now: new Date(`${after}T12:00:00Z`), last: after } : { now: new Date() }) }) : []

/** What there is, and what is to be done with it. With `until`, also what comes before each regular meeting up to that day which nobody has planned yet. */
const planFor = async (database: Executor, site: Site, body: BodyRef, known: Known, up: Around['offered'], until?: string): Promise<{ plans: Plan[]; all: Meeting[]; those: AMeeting[]; items: OnIt[] }> => {
  const { tenant } = site
  const { lines, bodies, timeZone, nameOf } = known
  const whole = await itsMeetings(database, tenant, body)
  const all = whole.filter(({ state }) => state !== 'cancelled')
  const planned = all.map((one): AMeeting => ({ code: one.code, day: dayOf(one, timeZone), isOpen: isOpenToYear(one) }))
  const there = whole.map((one) => dayOf(one, timeZone))
  const ahead = until ? notPlanned(known, there, until).map((day): AMeeting => ({ code: `on ${day}`, day, isOpen: true })) : []
  const those = [...planned, ...ahead].sort((one, other) => one.day.localeCompare(other.day))
  const itself = new Map(all.map((one) => [one.code, one]))
  const last = those.at(-1)
  const next = last && regularAfter(known, last.day)
  // Who is up by then is known as it is planned.
  const offered = new Map([...up, ...ahead.map(({ code }) => [code, []] as const)])
  const between: [string, { since: string; did: Done[] }][] = []
  const handed: [string, NonNullable<Awaited<ReturnType<typeof approversOf>>>][] = []
  const by = await approversOf(body, bodies)
  for (const [nth, one] of those.entries()) {
    if (!one.isOpen) continue
    const [before, it] = [itself.get(those[nth - 1]?.code), itself.get(one.code)]
    if (before && it && body === MEMBERSHIP) between.push([one.code, { since: those[nth - 1].day, did: await doneFor(database, tenant, before.startsAt, it.startsAt, timeZone) }])
    // Their next meeting is on the next regular day, also while nobody has planned that and has planned one after it.
    const following = those[nth + 1]?.day ?? next
    const after = following && (notPlanned(known, there, following, one.day)[0] ?? following)
    if (by && after && isLongUntil(those[nth].day, after)) handed.push([one.code, by])
  }
  const itsMonth = new Map(await Promise.all(between.map(async ([, { since }]) => [since, await Locale.InTheMeantime.text({ who: await whoInSentence({ body: EXECUTIVE, bodyName: nameOfBody(EXECUTIVE, bodies) }, LOCALE), since: { value: new Date(`${since}T12:00:00Z`), timeZone: 'UTC' } }, words)] as const)))
  const items = await itsItems(database, tenant, whole)
  const around: Around = { lines, meetings: those, items, ...(next ? { next } : {}), offered, between: new Map(between), handed: new Map(handed), nameOf, isOne: (one, other) => isOneCommittee(one, other, bodies), betweenIs: (since) => itsMonth.get(since)! }
  return { plans: planOf(around), all, those, items }
}

/** As it is written down with the item, to know whether somebody changes it. */
const asBrought = ({ title, motion, year }: Pick<Wanted, 'title' | 'motion' | 'year'>, was?: FromYear | null): FromYear => ({ ...year, ...(was?.whom && was.from?.ref === year.from?.ref ? { whom: was.whom } : {}), ...(was?.askedAt ? { askedAt: was.askedAt } : {}), said: { title, motion } })
const isOther = (one: OnIt & { motion?: string | null }, to: Wanted): boolean =>
  one.title !== to.title || one.year!.said!.motion !== to.motion || one.kind !== to.kind || one.reporter !== to.reporter || (to.work !== undefined && !isSame(to.work, one.work)) || !isSame(asBrought(to, one.year), one.year)

/** What of a plan is not so already. */
const toDo = ({ plans, there }: { plans: readonly Plan[]; there: ReadonlyMap<string, OnIt> }): Plan[] =>
  plans.map((plan) => ({ ...plan, change: plan.change.filter(({ id, to }) => isOther(there.get(id)!, to)) })).filter(({ bring, change, drop, tie, work, besides }) => bring.length + change.length + drop.length + tie.length > 0 || work || besides)

/** The accounts of whoever brings something: who holds the position, or heads the committee. */
const whomOf = async (site: Site, refs: ReadonlySet<string>): Promise<Map<string, string[]>> => {
  const holders = [...refs].some((ref) => ref.startsWith('position:')) ? await holdersNow(site) : undefined
  return new Map(
    await Promise.all(
      [...refs].map(async (ref): Promise<[string, string[]]> => {
        if (ref.startsWith('position:')) return [ref, holders?.filter(({ position }) => `position:${position.id}` === ref).map(({ account }) => account) ?? []]
        const people = isBodyRef(ref) ? ((await askForRoster(site, ref))?.people ?? []) : []
        return [ref, people.filter(({ chairs }) => chairs).map(({ account }) => account)]
      })
    )
  )
}

const itsSection = ({ kind, year }: Wanted): RegExp => (kind === 'report' && (year.as === 'report' || year.as === 'between') ? SECTION.reports : SECTION.new)

const carryOut = async (tx: Transaction, meeting: Meeting, { bring, change, drop, tie, work, besides = [] }: Plan, whom: ReadonlyMap<string, string[]>, timeZone: string): Promise<void> => {
  const { tenant, code, scheduledBy: by } = meeting
  const its = (id: string) => and(eq(items.tenant, tenant), eq(items.id, id))
  const brought: string[] = []
  for (const { id, year } of tie) await tx.update(items).set({ year }).where(its(id))
  for (const one of drop) {
    await tx.delete(items).where(its(one.id))
    brought.push(calledIn(one))
  }
  const withWhom = (year: FromYear): FromYear => ({ ...year, ...(year.from && whom.get(year.from.ref)?.length ? { whom: whom.get(year.from.ref) } : {}) })
  const rows = change.length > 0 ? await tx.select({ id: items.id, year: items.year }).from(items).where(and(eq(items.tenant, tenant), inArray(items.id, change.map(({ id }) => id)))) : []
  for (const { id, to } of change) await tx.update(items).set({ kind: to.kind, title: to.title, motion: to.motion, reporter: to.reporter, ...(to.work ? { work: to.work } : {}), year: withWhom(asBrought(to, rows.find((one) => one.id === id)?.year)) }).where(its(id))
  const did: Did[] = drop.length > 0 ? [{ what: 'year-gone', detail: { titles: brought } }] : []
  const put = async (one: Wanted) => {
    const { year, ...item } = one
    await putOnAgenda(tx, meeting, { about: null, mover: null, moverName: null, report: null, draft: null, minutesOf: null, fromCommittee: null, minutes: null, fromItem: null, fromOutcome: null, ...item, year: withWhom(asBrought(one)) }, { section: itsSection(one), by })
  }
  const isLast = ({ year }: Wanted) => year.as === 'minutes'
  for (const one of bring) if (!isLast(one)) await put(one)
  const added = bring.map(calledIn)
  const works = [...besides, ...(work ? [work] : [])]
  const known = new Set(works.flatMap(({ on }) => on?.work?.flatMap(({ tasks }) => tasks.map(({ id }) => id)) ?? []))
  for (const { on, work } of works) {
    if (work.length === 0) await (on!.year?.said || on!.year?.off ? (on!.year?.off ? tx.update(items).set({ state: 'aside', work: [] }).where(its(on!.id)) : tx.delete(items).where(its(on!.id))) : undefined)
    else {
      const says = await workSays(work, LOCALE)
      const year: FromYear = { routine: '', line: 'work', months: [], ...on?.year, as: 'task', said: { title: says.title, motion: says.motion } }
      if (on) await tx.update(items).set({ ...says, year }).where(its(on.id))
      else await putOnAgenda(tx, meeting, { kind: 'motion', about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutesOf: null, fromCommittee: null, minutes: null, effect: null, fromItem: null, fromOutcome: null, ...says, year }, { section: SECTION.new, by })
      added.push(...work.flatMap(({ tasks }) => tasks.filter(({ id }) => !known.has(id)).map(({ title }) => title)))
    }
  }
  for (const one of bring) if (isLast(one)) await put(one)
  if (added.length > 0) did.push({ what: 'year-brought', detail: { titles: added } })
  for (const [nth, one] of did.entries()) await writeDown(tx, { ...meeting, revision: meeting.revision + nth }, '', one)
  await askBringers(tx, meeting, timeZone)
}

/** What a body's documents have of its year, and what else that is gone by. Undefined where they can't be read. */
const knownOf = async (site: Site, body: BodyRef): Promise<Known | undefined> => {
  const lines = await yearOf(site, body)
  if (!lines) return undefined
  const [bodies, regular, zone] = await Promise.all([bodiesOf(site), regularDayOf(site, body), timeZoneOf(site.tenant)])
  return { lines, bodies, timeZone: zone ?? 'UTC', regular, nameOf: await nameFor(site, bodies) }
}
/** Who is up for election at each of these. Nobody can tell where the id service is away. */
const offeredAtEach = async (site: Site, { lines, timeZone }: Known, open: readonly Meeting[]): Promise<Map<string, readonly Offered[]>> => {
  const offered = new Map<string, readonly Offered[]>()
  if (lines.some(({ as }) => as === 'election') && (await holdersNow(site))) for (const one of open) offered.set(one.code, await offeredAt(site, one, [], dayOf(one, timeZone)))
  return offered
}

/** What comes before each meeting of a body up to a day, planned or not: what is on it by the year already, and what is to come. */
export interface YearAhead {
  known: Known
  meetings: { meeting: AMeeting; planned: Meeting | undefined; there: OnIt[]; plan: Plan | undefined }[]
  /** All that the year ever brought, for what of it is on none. */
  items: OnIt[]
}
export const yearAhead = async (site: Site, body: BodyRef, until: string): Promise<YearAhead | undefined> => {
  const known = await knownOf(site, body)
  if (!known) return undefined
  const database = await db()
  const open = (await itsMeetings(database, site.tenant, body)).filter(isOpenToYear)
  const { plans, all, those, items } = await planFor(database, site, body, known, await offeredAtEach(site, known, open), until)
  return {
    known,
    items,
    meetings: those.map((meeting) => ({ meeting, planned: all.find(({ code }) => code === meeting.code), there: items.filter((one) => one.meeting === meeting.code && one.state !== 'aside' && one.state !== 'withdrawn' && (one.year !== null || one.work !== null)), plan: plans.find(({ code }) => code === meeting.code) })),
  }
}

/**
 * The regular days before a meeting that nobody has planned to meet on yet,
 * back to the last one that somebody has, where some of what the year has on
 * its agenda is due on those: that goes there by itself once they have.
 */
export const daysItWaitsFor = async (site: Site, meeting: Meeting): Promise<string[]> => {
  if (!isBodyRef(meeting.body) || !isOpenToYear(meeting)) return []
  const ahead = await yearAhead(site, meeting.body, dayOf(meeting, (await timeZoneOf(site.tenant)) ?? 'UTC'))
  const at = ahead?.meetings.findIndex((one) => one.meeting.code === meeting.code) ?? -1
  const plan = ahead?.meetings[at]?.plan
  if (!ahead || !plan || toDo({ plans: [plan], there: new Map(ahead.items.map((one) => [one.id, one])) }).length === 0) return []
  const before = ahead.meetings.slice(0, at)
  return before.slice(before.findLastIndex(({ planned }) => planned) + 1).map((one) => one.meeting.day)
}

/** Have every agenda of a body that is still open be as the documents have its year by now, and give back whether that changed any. Where they can't be read nothing changes. */
export const bringYear = async (site: Site, body: string): Promise<boolean> => {
  const { tenant } = site
  if (!isBodyRef(body)) return false
  const known = await knownOf(site, body)
  const database = await db()
  const open = known ? (await itsMeetings(database, tenant, body)).filter(isOpenToYear) : []
  if (!known || open.length === 0) return false
  const { timeZone } = known
  const offered = await offeredAtEach(site, known, open)

  const look = async (executor: Executor) => {
    const { plans, all } = await planFor(executor, site, body, known, offered)
    return { all, plans: toDo({ plans, there: new Map((await itsItems(executor, tenant, all)).map((one) => [one.id, one])) }) }
  }
  const { plans } = await look(database)
  if (plans.length === 0) return false
  const refs = plans.flatMap(({ bring, change }) => [...bring, ...change.map(({ to }) => to)]).flatMap(({ year }) => year.from?.ref ?? [])
  const whom = await whomOf(site, new Set(refs))
  return database.transaction(async (tx) => {
    // Two who open it at once come one after the other, and the second finds it done.
    await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.code, open.map(({ code }) => code)))).orderBy(asc(meetings.code)).for('update')
    const { plans: now, all } = await look(tx)
    for (const plan of now) await carryOut(tx, all.find(({ code }) => code === plan.code)!, plan, whom, timeZone)
    return true
  })
}

/** The same as somebody opens it: whatever is in the way is no reason not to show what is there. */
export const bringYearIfAtAll = async (site: Site, body: string): Promise<boolean> =>
  bringYear(site, body).catch((error: unknown) => {
    logError('[meetings] what the year has could not be put on an agenda', error)
    return false
  })

