import { and, asc, eq, gt, lt, ne } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { named, type Ordering } from '../agenda.ts'
import { bodiesOf, BOARD, isBodyRef, isSameBody, MEMBERSHIP, nameOfBody, type Body } from '../bodies.ts'
import { isLongAgo, type LastMeeting } from '../carry-over.ts'
import { whoInSentence } from '../in-words.ts'
import type { LanguageTag } from '../languages.ts'
import { db } from '../db.ts'
import { agendaOf, changeMeeting, NotDone, previousOf, wholeMeeting, type Item, type Meeting } from '../meetings.ts'
import { workLeft, type LeftFrom } from '../referrals/over.ts'
import { addWork } from '../referrals/working.ts'
import { isByYear, keeps, may, type Who } from '../rights.ts'
import { items, meetings } from '../schema.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import type { FromYear } from './kinds.ts'

/** What only whoever keeps an agenda can say of what the year brought: whether something else on it is the same, and that it is not for this meeting. */

/** What the year brought that could be the same as something somebody put there: both of them, for as long as nobody has said. */
export const couldBeSame = (all: readonly Item[]): { brought: Item; other: Item }[] =>
  all.flatMap((brought) => {
    const other = brought.state === 'on' && brought.outcome === null && isByYear(brought) ? all.find(({ id, state }) => id === brought.year!.like && state === 'on') : undefined
    return other && other.year === null ? [{ brought, other }] : []
  })

/** They are one: what somebody put there stays, as what the year has. Or they are two, and nobody is asked again. */
export const decideSame = async (site: Site, code: string, who: Who, brought: string, isOne: boolean, ordering: Ordering): Promise<void> =>
  changeMeeting(site, code, who, 'order', { item: brought, ...ordering }, async (tx, { item }) => {
    const { like, not = [], said: _, askedAt: __, ...year } = item!.year ?? ({} as FromYear)
    if (!like) return undefined
    const its = (id: string) => and(eq(items.tenant, site.tenant), eq(items.meeting, code), eq(items.id, id))
    if (!isOne) {
      const { like: ___, ...rest } = item!.year!
      await tx.update(items).set({ year: { ...rest, not: [...not, like] } }).where(its(brought))
      return undefined
    }
    const [other] = await tx.select().from(items).where(its(like)).for('update')
    if (!other || other.year) throw new NotDone('gone')
    await tx.update(items).set({ year }).where(its(like))
    await tx.delete(items).where(its(brought))
    return { what: 'item-changed', detail: named(other) }
  })

/** Who can approve the minutes of a meeting before a long time without one: whoever has them by now first, and nobody who is only on the body itself. */
export const couldApproveFor = async (site: Site, { body }: Pick<Meeting, 'body'>, { ref: now }: { ref?: string }): Promise<Body[]> => {
  const bodies = await bodiesOf(site)
  const those = bodies.filter(({ ref }) => ref !== MEMBERSHIP && ref !== BOARD && !isSameBody(ref, body))
  const has = now !== undefined && isBodyRef(now) && !those.some(({ ref }) => ref === now) ? [{ ref: now, name: nameOfBody(now, bodies) }] : []
  return [...has, ...those].sort((one, other) => Number(other.ref === now) - Number(one.ref === now))
}
/** Have others of these approve them. */
export const handTo = async (site: Site, code: string, who: Who, id: string, to: Body, locale: LanguageTag): Promise<void> => {
  const motion = await Locale.HandMinutesMotion.text({ who: await whoInSentence({ body: to.ref, bodyName: to.name }, locale) }, { locale })
  await changeMeeting(site, code, who, 'change-item', { item: id }, async (tx, { item }) => {
    if (item!.year?.as !== 'minutes') throw new NotDone('wrong')
    if (item!.year.to === to.ref) return undefined
    await tx.update(items).set({ motion, year: { ...item!.year, to: to.ref } }).where(and(eq(items.tenant, site.tenant), eq(items.id, id)))
    return { what: 'item-changed', detail: named(item!) }
  })
}

/** What the year brought to the last meeting, and somebody took off its agenda: what, and why. */
export const takenOffAt = (last: LastMeeting | undefined): { id: string; title: string; why: string | null }[] =>
  (last?.items ?? []).flatMap(({ id, title, state, year, work, asideNote = null, goneByItself = false }) => {
    const off = (year?.off ?? []).map((one, nth) => ({ id: `${id} ${nth}`, title: one.title, why: one.why }))
    if (state !== 'aside' || goneByItself || !year?.said) return off
    return [...(work ? work.flatMap(({ tasks }) => tasks.flatMap((task) => (task.year ? [{ id: task.id, title: task.title, why: asideNote }] : []))) : [{ id, title: title ?? '', why: asideNote }]), ...off]
  })
/** The agendas that one goes on from: of the meeting before it, and of those that were called off since, or that this one is held in the place of. */
export const agendasBefore = async (tenant: string, meeting: Meeting): Promise<LastMeeting[]> => {
  const database = await db()
  const at = (code: string | null) => (code ? database.select({ startsAt: meetings.startsAt }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))) : [])
  const regular = [eq(meetings.tenant, tenant), ne(meetings.kind, 'special'), ne(meetings.code, meeting.code)]
  const [last, [before], after] = [await previousOf(tenant, meeting), await at(meeting.previous), await database.select({ body: meetings.body, startsAt: meetings.startsAt }).from(meetings).where(and(...regular, ne(meetings.state, 'cancelled'), gt(meetings.startsAt, meeting.startsAt))).orderBy(asc(meetings.startsAt))]
  const next = after.find(({ body }) => isSameBody(body, meeting.body))
  const off = (await database.select().from(meetings).where(and(...regular, eq(meetings.state, 'cancelled'), ...(before ? [gt(meetings.startsAt, before.startsAt)] : []), ...(next ? [lt(meetings.startsAt, next.startsAt)] : []))).orderBy(asc(meetings.startsAt))).filter(({ body }) => isSameBody(body, meeting.body))
  return [...(last ? [last] : []), ...(await Promise.all(off.map((one) => agendaOf(database, tenant, one))))]
}
/** What was taken off each of those, with its day. */
export const takenOffBefore = (before: readonly LastMeeting[]): { day: string; those: ReturnType<typeof takenOffAt> }[] =>
  before.map((one) => ({ day: one.day!, those: takenOffAt(one) })).filter(({ those }) => those.length > 0)

/** What nobody asked the committees for at any of those, and is on this one no more: for whoever keeps it. */
export const workLeftBefore = (before: readonly LastMeeting[], { meeting, items, timeZone }: { meeting: Pick<Meeting, 'startsAt'>; items: readonly Pick<Item, 'state' | 'work'>[]; timeZone: string }): LeftFrom[] => {
  const { day } = wallAt(meeting.startsAt, timeZone)
  return workLeft(before, { day, items, isLongAgo: (last) => isLongAgo(last, day) })
}
/** What of that there is to put on it: for as long as anything can be, also once its notice has gone. */
export const workToAdd = (who: Who, before: readonly LastMeeting[], whole: Parameters<typeof workLeftBefore>[1] & { meeting: Parameters<typeof may>[2] }): LeftFrom[] => (keeps(who, whole.meeting) && may('ask', who, whole.meeting) ? workLeftBefore(before, whole) : [])
/** Ask for one of those all the same, with whatever else goes to committees from this meeting. */
export const askAllTheSame = async (site: Site, code: string, who: Who, task: string, locale: LanguageTag): Promise<void> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole) throw new NotDone('gone')
  const those = workLeftBefore(await agendasBefore(site.tenant, whole.meeting), whole).flatMap(({ those }) => those)
  const one = those.find(({ task: { id } }) => id === task)
  // Somebody else can have put it there meanwhile.
  if (!one) return
  await addWork(site, code, who, { committee: one.committee, tasks: [one.task] }, locale)
}
