import { and, eq, isNotNull, lte, sql } from 'drizzle-orm'
import { z } from 'zod'
import { ask, CouldNotAsk, SaidNo } from '../asking.ts'
import { MEMBERSHIP } from '../bodies.ts'
import { isPreview } from '../config.ts'
import { db, type Transaction } from '../db.ts'
import { effectOf, peopleOf } from '../effects.ts'
import type { Holder } from '../holders.ts'
import { nameOfMeeting } from '../in-words.ts'
import { LANGUAGE_TAGS } from '../languages.ts'
import { elected } from '../live/electing.ts'
import type { Held } from '../live/held.ts'
import { heldAt } from '../live/holding.ts'
import { logError, withoutValues } from '../log.ts'
import { askForRoster, timeZoneOf, type Meeting } from '../meetings.ts'
import { isApproved } from '../minutes/approving.ts'
import { NotDone } from '../not-done.ts'
import { inSeconds, LEASE_S, lookingFor, now, sendAll, soon, waitAfter } from '../outbox.ts'
import { keeps, type Who } from '../rights.ts'
import { isSame } from '../same.ts'
import { meetings, tellings } from '../schema.ts'
import { digestOf, serviceUrl } from '../services.ts'
import { siteToDo, type Site } from '../site.ts'
import { addDays, wallAt } from '../times.ts'
import { holdersNow, termEnds, wayFor } from './serving.ts'
import { isNothing, isReady, withoutAccount, type LeavesOffice, type Somebody, type TakesOffice, type ToldSpec } from './told.ts'
import { isCommitteeOf, isPositionOf, whoseAt } from './whose.ts'

/**
 * What a meeting changed about who does what is told to the service that keeps
 * it: a position to the id service, a committee to the members service. Whoever
 * keeps the meeting looks it over once that is over, and has it told. From then
 * on it waits for its turn as an email does, signed, until it was taken. What is
 * otherwise afterwards goes again by itself with a higher number, as everything
 * should have been: whether it was put right, undone, or corrected by the
 * meeting that approves the minutes. With those goes what nobody had told.
 */

export type Telling = typeof tellings.$inferSelect

/** Everything a meeting has to tell of one item. */
export interface ToTell {
  id: string
  spec: ToldSpec
}

export interface AboutIt {
  /** The day the meeting was held, in the organization's own time zone: also where it went on past midnight. */
  heldOn: string
  /** Who has which position now. Undefined where nobody could ask. */
  holders: readonly Holder[] | undefined
  /** For how long, where the documents say, by the position. */
  terms: Readonly<Record<string, number | null>>
  /** What was told before: whom something ended for is not to be asked again once it has. */
  told: readonly Pick<Telling, 'id' | 'spec'>[]
}

/** How far on a term can go and be over all the same, as the next one begins: a month. */
const NEARLY_DAYS = 31

const named = (held: Pick<Held, 'attendees'>, account: string): Somebody => ({ account, name: held.attendees.find((one) => one.account === account)?.name ?? '' })

const ofElection = (held: Held, item: Held['items'][number], { heldOn, holders, terms, told }: AboutIt): ToldSpec | undefined => {
  const its = held.elections.find(({ id }) => id === item.id)
  if (!its) return undefined
  const from = its.from ?? heldOn
  const years = terms[its.position] ?? null
  const until = its.until ?? (its.kind === 'term' && years ? termEnds(from, years) : null)
  // Somebody who has yet to say whether they take it has nothing so far.
  const takesOffice = elected(held, item.id)
    .filter(({ takes }) => takes === 'yes')
    .map(({ account, name }): TakesOffice => ({ account, name, how: 'elected', from, until }))
  const before = told.find(({ id }) => id === item.id)?.spec
  const goes = (one: { until?: string | null }) => its.seats === 1 || (one.until != null && one.until <= addDays(from, NEARLY_DAYS))
  const stays = (account: string | null) => takesOffice.some((one) => one.account === account)
  const hadIt: LeavesOffice[] =
    before?.what === 'position' ? (before.hadIt ?? before.leavesOffice) : (holders ?? []).filter((one) => one.position.id === its.position && goes(one)).map(({ account }) => ({ ...named(held, account), how: 'term-over' }))
  const leavesOffice = takesOffice.length === 0 ? [] : hadIt.filter(({ account }) => !stays(account))
  return { what: 'position', position: { id: its.position, title: its.title }, takesOffice, leavesOffice, ...(leavesOffice.length < hadIt.length ? { hadIt } : {}) }
}

const ofEffect = (held: Held, item: Held['items'][number], { heldOn }: AboutIt): ToldSpec | undefined => {
  const effect = effectOf(item)
  if (!effect) return undefined
  const who = peopleOf(effect).map(({ account, name }): Somebody => ({ account, name: (account && held.attendees.find((one) => one.account === account)?.name) || (name ?? '') }))
  if (effect.what === 'committee') return { what: 'committee', committee: effect.committee, created: effect.how === 'created', joined: effect.how === 'left' ? [] : who, left: effect.how === 'left' ? who : [] }
  const { position, how } = effect
  if (how === 'filled') return { what: 'position', position, takesOffice: who.map((one) => ({ ...one, how, from: heldOn, until: effect.until ?? null })), leavesOffice: [] }
  if (how === 'resigned' || how === 'removed') return { what: 'position', position, takesOffice: [], leavesOffice: who.map((one) => ({ ...one, how })) }
  return undefined
}

/** Whatever a meeting decided that another service keeps, in the order of its agenda. What was told and is so no more is in it with nobody: that takes it back. */
export const toTellOf = (held: Held, about: AboutIt): ToTell[] =>
  held.items.flatMap((item) => {
    if (item.state !== 'on') return []
    const isDone = item.outcome === 'adopted' || (item.outcome === 'done' && item.effect?.what === 'office' && item.effect.how === 'resigned')
    const spec = item.kind === 'election' ? ofElection(held, item, about) : isDone ? ofEffect(held, item, about) : undefined
    const before = about.told.find(({ id }) => id === item.id)?.spec
    if (spec && !isNothing(spec)) return [{ id: item.id, spec }]
    if (!before || isNothing(before)) return []
    return [{ id: item.id, spec: before.what === 'position' ? { ...before, takesOffice: [], leavesOffice: [], hadIt: before.hadIt ?? before.leavesOffice } : { ...before, created: false, joined: [], left: [] } }]
  })

/** Whether the minutes of a meeting were approved: what it decided stands as they have it from then on. */
const areMinutesApproved = async (tenant: string, code: string): Promise<boolean> => isApproved(await db(), tenant, code)

export const tellingsOf = async (tenant: string, code: string): Promise<Telling[]> => (await db()).select().from(tellings).where(and(eq(tellings.tenant, tenant), eq(tellings.meeting, code)))

const looking = lookingFor('tellings')

/** Write down that all of it is to be told, as whoever keeps the meeting has looked it over. */
export const tell = async (site: Site, code: string, who: Who, those: readonly ToTell[]): Promise<void> => {
  const { tenant } = site
  await (await db()).transaction(async (tx) => {
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    if (!meeting) throw new NotDone('gone')
    if (!keeps(who, meeting)) throw new NotDone('not-yours')
    if (meeting.state !== 'adjourned') throw new NotDone('too-early')
    await writeAll(tx, meeting, those)
  })
  looking.wasWritten()
}
const writeAll = async (tx: Transaction, meeting: Meeting, those: readonly ToTell[]): Promise<void> => {
  for (const { id, spec } of those) await writeTelling(tx, meeting, id, spec)
  await tx.update(meetings).set({ revision: sql`${meetings.revision} + 1` }).where(and(eq(meetings.tenant, meeting.tenant), eq(meetings.code, meeting.code)))
}
const writeTelling = async (tx: Transaction, { tenant, code: meeting }: Meeting, id: string, spec: ToldSpec): Promise<void> => {
  const [was] = await tx.select().from(tellings).where(and(eq(tellings.tenant, tenant), eq(tellings.id, id))).for('update')
  if (!was) {
    await tx.insert(tellings).values({ tenant, id, meeting, spec, nextAt: soon() })
    return
  }
  // One that was turned away is tried again as it is: whoever it is about may have an account by now.
  if (isSame(was.spec, spec) && was.state !== 'refused') return
  await tx.update(tellings).set({ spec, revision: was.revision + 1, state: 'waiting', problem: null, message: null, attempts: 0, nextAt: soon() }).where(and(eq(tellings.tenant, tenant), eq(tellings.id, id)))
}

/*
 * How each is sent.
 */

const ID = 'id.fairgarden.org/v1alpha1'
const MEMBERS = 'members.fairgarden.org/v1alpha1'
const HOW = { elected: 'Elected', filled: 'Filled', 'term-over': 'TermOver', resigned: 'Resigned', removed: 'Removed' } as const
/** Of a committee's: who is not on it, as only a member can be; and what there is to know about it, in a sentence to show as it comes. */
const Taken = z.object({ kind: z.string(), status: z.object({ revision: z.number(), notMembers: z.array(z.string().max(255)).max(1000).optional().catch(undefined), message: z.string().trim().max(5000).nullish() }) })
const NOT_MEMBERS = 'NotMembers'
/** Whom it was not taken for, by their accounts, though the rest of it was. */
export const notMembersOf = ({ problem }: Pick<Telling, 'problem'>): string[] => (problem?.startsWith(`${NOT_MEMBERS} `) ? problem.split(' ').slice(1) : [])

const withAccount = <One extends Somebody>(those: readonly One[]) => those.filter((one): one is One & { account: string } => one.account !== null)
/** The body as contract F and contract I have it, and nothing of anybody but their account. */
export const bodyOf = (spec: ToldSpec, { uid, revision, meeting }: { uid: string; revision: number; meeting: { body: string; name: string; heldOn: string; url: string } }) =>
  spec.what === 'position'
    ? {
        apiVersion: ID,
        kind: 'ElectionResult',
        spec: {
          uid,
          revision,
          position: { id: spec.position.id, title: spec.position.title },
          meeting,
          takesOffice: withAccount(spec.takesOffice).map(({ account, how, from, until }) => ({ account, how: HOW[how], from, until })),
          leavesOffice: withAccount(spec.leavesOffice).map(({ account, how }) => ({ account, how: HOW[how] })),
        },
      }
    : {
        apiVersion: MEMBERS,
        kind: 'CommitteeResult',
        spec: { uid, revision, meeting, committee: { ...(spec.committee.id ? { id: spec.committee.id } : {}), name: spec.committee.name }, ...(spec.created ? { created: true } : {}), joined: withAccount(spec.joined).map(({ account }) => account), left: withAccount(spec.left).map(({ account }) => account) },
      }

/** Which service it is for, and whether that is there: without it the page has what was decided, to be written down by hand. */
export const toldTo = ({ what }: Pick<ToldSpec, 'what'>): 'id' | 'members' => (what === 'position' ? 'id' : 'members')
export const canTell = (site: Site, spec: Pick<ToldSpec, 'what'>): boolean => (toldTo(spec) === 'id' ? Boolean(site.issuer) : serviceUrl(site, 'members') !== undefined)

const its = ({ tenant, id, revision }: Pick<Telling, 'tenant' | 'id' | 'revision'>) => and(eq(tellings.tenant, tenant), eq(tellings.id, id), eq(tellings.revision, revision))

const sendOne = async (site: Site, row: Telling): Promise<Error | undefined> => {
  const database = await db()
  const { spec, id: uid, revision, tenant } = row
  const isPosition = spec.what === 'position'
  try {
    const [meeting] = await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, row.meeting)))
    // One that was scheduled on a preview is no meeting of anybody's.
    if (meeting.preview) {
      await database.update(tellings).set({ nextAt: null }).where(its(row))
      return undefined
    }
    const timeZone = (await timeZoneOf(tenant)) ?? 'UTC'
    const heldOn = wallAt(meeting.startedAt ?? meeting.startsAt, timeZone).day
    const body = bodyOf(spec, { uid, revision, meeting: { body: meeting.body, name: await nameOfMeeting(meeting, { locale: LANGUAGE_TAGS[0] }), heldOn, url: `${site.url}/${row.meeting}/minutes` } })
    const { status } = await ask(site, toldTo(spec), { path: isPosition ? 'electionresults' : 'committeeresults', type: isPosition ? 'fg-election+jwt' : 'fg-committee+jwt', subject: isPosition ? uid : undefined, body, answer: Taken, locale: LANGUAGE_TAGS[0] })
    await database.update(tellings).set({ state: 'told', problem: status.notMembers?.length ? [NOT_MEMBERS, ...status.notMembers].join(' ') : null, message: status.message || null, nextAt: null, toldAt: now }).where(its(row))
    await anew(row)
    return undefined
  } catch (error) {
    if (error instanceof SaidNo) {
      // Asking again changes nothing: somebody has to do something about it first.
      await database.update(tellings).set({ state: 'refused', problem: error.reason, nextAt: null }).where(its(row))
      await anew(row)
      logError('[meetings] what a meeting decided was not taken', error)
      return undefined
    }
    if (error instanceof CouldNotAsk && !canTell(site, spec)) {
      await database.update(tellings).set({ nextAt: null }).where(its(row))
      return undefined
    }
    await database.update(tellings).set({ nextAt: inSeconds(waitAfter(row.attempts)) }).where(its(row))
    return withoutValues(error)
  }
}
/** The pages that are open are drawn anew by that. */
const anew = async ({ tenant, meeting }: Telling) => {
  await (await db()).update(meetings).set({ revision: sql`${meetings.revision} + 1` }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, meeting)))
}

/** One after the other, in the order of the agenda: somebody can give a position up and somebody else fill it at one meeting. */
const take = async (tenant: string): Promise<Telling[]> =>
  (await db()).transaction(async (tx) => {
    const due = await tx.select().from(tellings).where(and(eq(tellings.tenant, tenant), lte(tellings.nextAt, now))).orderBy(tellings.nextAt).limit(1).for('update', { skipLocked: true })
    for (const { id } of due) await tx.update(tellings).set({ attempts: sql`${tellings.attempts} + 1`, nextAt: inSeconds(LEASE_S) }).where(and(eq(tellings.tenant, tenant), eq(tellings.id, id)))
    return due.map((row) => ({ ...row, attempts: row.attempts + 1 }))
  })
const secondsUntilNext = async (tenant: string): Promise<number | null> => {
  const [{ seconds }] = await (await db()).select({ seconds: sql<number | null>`extract(epoch from min(${tellings.nextAt}) - ${now})::float8` }).from(tellings).where(and(eq(tellings.tenant, tenant), isNotNull(tellings.nextAt)))
  return seconds
}

/** Tell what there is to tell on a site, as far as it can be now. */
export const sendTellings = async (of: Site): Promise<void> => {
  const site = siteToDo(of, of.tenant)
  if (!site || isPreview()) return
  await sendAll({ what: 'what a meeting decided', take: () => take(site.tenant), send: (row) => sendOne(site, row), untilNext: () => secondsUntilNext(site.tenant) })
}
/** The same as somebody comes by, once they have their answer. It never throws. */
export const tellAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await sendTellings(site).catch((error: unknown) => logError('[meetings] what a meeting decided could not be told', error))
}

/** Whoever is known only by name has an account once a member is called that. Of two with one name nobody knows which. */
const withTheirAccounts = async (site: Site, all: readonly ToTell[]): Promise<ToTell[]> => {
  if (all.every(({ spec }) => withoutAccount(spec).length === 0)) return [...all]
  const people = (await askForRoster(site, MEMBERSHIP))?.people ?? []
  const known = <One extends Somebody>(those: readonly One[]): One[] =>
    those.map((one) => {
      const found = one.account === null ? people.filter(({ name }) => name !== null && name.localeCompare(one.name, undefined, { sensitivity: 'base' }) === 0) : []
      return found.length === 1 ? { ...one, account: found[0].account } : one
    })
  return all.map(({ id, spec }) => ({ id, spec: spec.what === 'position' ? { ...spec, takesOffice: known(spec.takesOffice) } : { ...spec, joined: known(spec.joined) } }))
}

export interface Decided extends ToTell {
  /** What was told of it before. */
  telling?: Telling
  /** It was never told, or not as it is now. */
  isOther: boolean
  /** There is an app here to tell. Otherwise it is written down there by hand. */
  isKept: boolean
  /** Whether it was theirs to decide, by the documents. Undefined where those could not be read. */
  isTheirs: boolean | undefined
}
export interface AllDecided {
  all: Decided[]
  /** The minutes are, so nothing is told any more. */
  isApproved: boolean
  /** Who holds what could not be asked, so nobody's term ends by it. */
  isUnread: boolean
  /** What the whole of it is by, for whoever has looked it over. */
  digest: string
}

/** Everything there is to look over and to tell of a meeting that is over, with where each stands. */
export const lookOver = async (site: Site, code: string): Promise<AllDecided> => {
  const held = await heldAt(site.tenant, code)
  const positions = [...new Set(held?.elections.map(({ position }) => position))]
  const [holders, terms] = await Promise.all([positions.length > 0 ? holdersNow(site) : undefined, Promise.all(positions.map(async (position) => [position, (await wayFor(site, position)).term] as const))])
  const { all, isApproved } = await decidedAt(site, code, { holders, terms: Object.fromEntries(terms) })
  return { all, isApproved, isUnread: positions.length > 0 && holders === undefined, digest: digestOf(JSON.stringify(all.map(({ id, spec }) => [id, spec]))) }
}
/** What of it goes, as somebody has it told. */
export const toBeTold = ({ all }: Pick<AllDecided, 'all'>): Decided[] => all.filter(({ spec, isKept, isTheirs, isOther, telling }) => isKept && isTheirs && isReady(spec) && (isOther || telling?.state === 'refused'))

/**
 * What goes by itself, with nobody looking it over once more: what was told
 * before and is otherwise by now; and once the minutes are approved whatever
 * was decided, as what they say is what everybody agreed to. Whose term is over
 * by an election has to be known for that, the first time it is told.
 */
export const tellByItself = async (site: Site, code: string): Promise<void> => {
  const { tenant } = site
  const { all, isApproved: isIt, isUnread } = await lookOver(site, code)
  const those = all.filter(({ spec, telling, isOther, isKept, isTheirs }) => isOther && isKept && isTheirs && isReady(spec) && (telling !== undefined || (isIt && !(isUnread && spec.what === 'position'))))
  if (those.length === 0) return
  await (await db()).transaction(async (tx) => {
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    if (meeting?.state === 'adjourned') await writeAll(tx, meeting, those)
  })
  looking.wasWritten()
}

/** How they came to it, or left it: by a vote for them, where nothing says otherwise. */
const howOf = ({ takesOffice, leavesOffice }: Extract<ToldSpec, { what: 'position' }>) => takesOffice[0]?.how ?? leavesOffice.flatMap(({ how }) => (how === 'term-over' ? [] : [how]))[0]

/** What a meeting decided that nobody had told so far, by what it is about. */
export const untoldOf = async (site: Site, code: string): Promise<string[]> =>
  (await decidedAt(site, code, { holders: undefined, terms: {} })).all.flatMap(({ spec, telling, isKept, isTheirs }) => (isKept && isTheirs !== false && !telling ? [spec.what === 'position' ? spec.position.title : spec.committee.name] : []))

const decidedAt = async (site: Site, code: string, about: Pick<AboutIt, 'holders' | 'terms'>): Promise<Pick<AllDecided, 'all' | 'isApproved'>> => {
  const held = await heldAt(site.tenant, code)
  if (!held) return { all: [], isApproved: false }
  const [told, isApproved, timeZone] = await Promise.all([tellingsOf(site.tenant, code), areMinutesApproved(site.tenant, code), timeZoneOf(site.tenant)])
  const { startedAt, startsAt } = held.meeting
  const heldOn = wallAt(startedAt ?? startsAt, timeZone ?? 'UTC').day
  const those = await withTheirAccounts(site, toTellOf(held, { ...about, heldOn, told }))
  const { body } = held.meeting
  const whose = body !== MEMBERSHIP && those.some(({ spec }) => spec.what === 'position') ? await whoseAt(site) : undefined
  const isTheirs = ({ spec }: ToTell) => (body === MEMBERSHIP ? true : spec.what === 'committee' ? isCommitteeOf(body, { committee: spec.committee, how: spec.created ? 'created' : 'joined' }) : whose && isPositionOf(body, spec.position, whose, howOf(spec)))
  const all = those.map((one) => {
    const telling = told.find(({ id }) => id === one.id)
    // What was told once was theirs then, and is put right there as it is here.
    return { ...one, ...(telling ? { telling } : {}), isOther: !telling || !isSame(telling.spec, one.spec), isKept: canTell(site, one.spec), isTheirs: telling?.state === 'told' || isTheirs(one) }
  })
  return { all, isApproved }
}
