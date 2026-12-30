import { and, asc, eq, gt, inArray, isNotNull, lt, ne } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { named } from './agenda.ts'
import { isSameBody } from './bodies.ts'
import { backFrom, carriedOver, comesByItself, endedWith, isBackBy, type Carried, type Line, type Says } from './carry-over.ts'
import type { Did } from './changes.ts'
import { db, type Transaction } from './db.ts'
import { TO_COME, type ItemState } from './kinds.ts'
import { agendaOf, copyFiles, type Item, type Meeting } from './meetings.ts'
import { isApproved } from './minutes/approving.ts'
import { settleWhere } from './minutes/handing.ts'
import { changeAgenda, putOnAgenda } from './on-agenda.ts'
import { areOnAgenda, cameFrom, originOf, thingOf, withOthers } from './origins.ts'
import { linkBack } from './referrals/linking.ts'
import { isSame } from './same.ts'
import { files, items, meetings } from './schema.ts'
import { SECTION } from './section-names.ts'
import type { Site } from './site.ts'
import { wallAt } from './times.ts'
import { endOf } from './waiting-notice.ts'

/**
 * What a meeting left goes on the agenda of the next one of the same body. One
 * that is scheduled later begins with it: see `meetings.ts`. One that is there
 * already has it added as this one ends. A decision can have been undone since
 * that one was scheduled, and another one made: what was on it by then and is
 * dealt with after all is set aside there.
 */

/** What is left of a meeting, each with the section it goes in. What comes by itself, as a report that is given each time, is not of it. */
const leftOf = (last: Parameters<typeof carriedOver>[0], day: string): { item: Carried & { fromItem: string }; section?: string }[] => {
  let section: string | undefined
  return carriedOver(last, { day }).flatMap((line) => {
    if ('section' in line) section = line.section
    return 'item' in line && line.item.fromItem !== null ? [{ item: { ...line.item, fromItem: line.item.fromItem }, ...(section === undefined ? {} : { section }) }] : []
  })
}

const ITS_MINUTES = { kind: 'minutes', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, fromCommittee: null, minutes: null, effect: null, fromItem: null, fromOutcome: null } as const satisfies Partial<Carried>
const LIVE: readonly ItemState[] = ['on', 'asked', 'waits']

/** What it says, as somebody wrote it: which file its document is differs from one agenda to the next. */
const wordsOf = ({ title, motion, filled = null, about, mover, moverName, draft, changes = null, effect, minutes, work = null }: Says) => ({ title, motion, filled: filled?.document ? { ...filled, document: { ...filled.document, file: null } } : filled, about, mover, moverName, draft, changes, effect, minutes, work })

/** An agenda had something already as it was before the meeting that comes in between: from there it goes on. What somebody wrote on this one since stays. */
const goOnFrom = async (tx: Transaction, tenant: string, one: Item, item: Carried & { fromItem: string }): Promise<Did[]> => {
  const [[before], [from]] = await Promise.all([one.fromItem, item.fromItem].map((id) => (id ? tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.id, id))) : [])))
  const isAsItCame = before !== undefined && isSame(wordsOf(before), wordsOf(one))
  const { fromItem, fromOutcome, fromCommittee, reporter, referral = null, recommends = null, tasks = null } = item
  const { bylaws = false } = item
  await tx
    .update(items)
    .set({ fromItem, fromOutcome, fromCommittee, reporter, referral, recommends, tasks, report: item.report ?? one.report, ...(isAsItCame ? { ...wordsOf(item), filled: item.filled ?? null, bylaws } : {}) })
    .where(and(eq(items.tenant, tenant), eq(items.id, one.id)))
  if (isAsItCame && from && hasItsFiles(item)) {
    // What was read with it there is what is read with it here, once.
    const theirs = await tx.select({ key: files.key }).from(files).where(and(eq(files.tenant, tenant), eq(files.item, from.id)))
    if (theirs.length > 0) await tx.delete(files).where(and(eq(files.tenant, tenant), eq(files.item, one.id), inArray(files.key, theirs.map(({ key }) => key))))
    await copyFiles(tx, tenant, from.id, one.id)
  }
  return [{ what: 'item-changed', detail: named({ ...one, title: item.title }) }]
}

/** Have what is left of one meeting on the agenda of another, and nothing of it twice. Gives back what that did. */
export const bringOver = async (tx: Transaction, from: Meeting, to: Pick<Meeting, 'code' | 'startsAt'>, by: string, timeZone: string): Promise<Did[]> => {
  const { tenant } = from
  const last = await agendaOf(tx, tenant, from)
  const { day } = wallAt(to.startsAt, timeZone)
  const itsItems = and(eq(items.tenant, tenant), eq(items.meeting, to.code))
  const there = await tx.select().from(items).where(itsItems)
  const left = leftOf(last, day)
  const lines = await cameFrom(tx, tenant, [...last.items.map(({ id }) => id), ...left.map(({ item }) => item.fromItem), ...there.map(({ id }) => id)])
  const things = left.map(({ item }) => thingOf(item, originOf(lines, item.fromItem)))
  const which = (one: Item) => thingOf(one, originOf(lines, one.id))
  const did: Did[] = []
  const setAside = async (one: Item) => {
    await tx.update(items).set({ state: 'aside', goneByItself: true }).where(and(eq(items.tenant, tenant), eq(items.id, one.id)))
    did.push({ what: 'item-set-aside', detail: named(one) })
  }

  const again = new Set([...last.items.filter(({ outcome }) => outcome === 'tabled'), ...endedWith(last, day)].map(({ id }) => id))
  const corrections = new Set(last.items.flatMap(({ corrections: those = [] }) => those.map(({ id }) => id)))
  /** Whether the meeting is through with something that is on this agenda, by whichever meeting that has it. */
  const isThroughWith = (one: Item): boolean => {
    if (one.kind === 'minutes') return last.items.some(({ kind, minutesOf, state, outcome }) => kind === 'minutes' && minutesOf === one.minutesOf && state === 'on' && outcome !== null)
    if (one.fromItem === null) return false
    if (corrections.has(one.fromItem)) return true
    const line = lines.get(one.id) ?? []
    const its = last.items.find(({ id }) => id === one.fromItem) ?? (from.state === 'adjourned' ? last.items.find((other) => other.state === 'on' && originOf(lines, other.id) === line.at(-1) && (other.kind !== 'report' || one.kind !== 'report' || other.fromCommittee === one.fromCommittee)) : undefined)
    // What lies on the table, or has to be moved again, is here only where somebody took it up from there.
    return its !== undefined && !(again.has(its.id) && line.includes(its.id))
  }
  for (const one of there) if (LIVE.includes(one.state) && !things.includes(which(one)) && isThroughWith(one)) await setAside(one)

  // Nobody held it, so there are no minutes of it to approve.
  if (from.state === 'cancelled') for (const one of there) if (one.kind === 'minutes' && one.minutesOf === from.code && one.state === 'on' && one.outcome === null) await setAside(one)
  // Its own are for the next one, if no other agenda has them.
  if (from.state !== 'cancelled' && !there.some(({ kind, minutesOf }) => kind === 'minutes' && minutesOf === from.code) && !(await areOnAgenda(tx, from)) && !(await isApproved(tx, tenant, from.code)))
    did.push((await putOnAgenda(tx, { tenant, code: to.code }, { ...ITS_MINUTES, minutesOf: from.code }, { section: SECTION.minutes, by })).did)

  const others = await withOthers(tx, from, to, left.map(({ item }) => item))
  for (const [nth, { item, section }] of left.entries()) {
    const thing = things[nth]
    if (others.has(thing) || (item.kind === 'minutes' && item.minutesOf === to.code)) continue
    const those = there.filter((one) => which(one) === thing)
    const already = those.find(({ state }) => LIVE.includes(state)) ?? those[0]
    // The next one has the reports that are given each time by itself: only what somebody had for this one goes with it.
    const given = comesByItself(item) && item.kind === 'report' ? there.find((one) => comesByItself(one) && one.kind === 'report' && one.state === 'on' && one.title === item.title && one.reporter === item.reporter) : undefined
    if (given) {
      if (given.report !== null || given.about !== null || given.fromItem !== null) continue
      await tx.update(items).set({ report: item.report, about: item.about, fromItem: item.fromItem }).where(and(eq(items.tenant, tenant), eq(items.id, given.id)))
      await copyFiles(tx, tenant, item.fromItem, given.id)
      continue
    }
    if (already) {
      const its = and(eq(items.tenant, tenant), eq(items.id, already.id))
      if (already.state === 'aside' && already.goneByItself) {
        await tx.update(items).set({ state: item.state ?? 'on', goneByItself: false }).where(its)
        did.push({ what: 'item-put-back', detail: named(already) })
      }
      if (item.kind !== 'minutes' && !lines.get(already.id)?.includes(item.fromItem)) did.push(...(await goOnFrom(tx, tenant, already, item)))
      else if (already.fromOutcome !== item.fromOutcome && (item.kind === 'minutes' || already.fromItem === item.fromItem)) await tx.update(items).set({ fromOutcome: item.fromOutcome, fromItem: item.fromItem }).where(its)
      continue
    }
    did.push((await putOnAgenda(tx, { tenant, code: to.code }, item, { section, by, ...(hasItsFiles(item) ? { filesOf: item.fromItem } : {}) })).did)
  }
  return did
}
/** The lines of a new agenda, but for what goes on from another one: see `origins.ts`. */
export const withoutOthers = async (tx: Transaction, from: Meeting, to: Pick<Meeting, 'code' | 'startsAt'>, lines: readonly Line[]): Promise<Line[]> => {
  const left = lines.flatMap((line) => ('item' in line && line.item.fromItem !== null ? [{ ...line.item, fromItem: line.item.fromItem }] : []))
  const others = await withOthers(tx, from, to, left)
  if (others.size === 0) return [...lines]
  const came = await cameFrom(tx, from.tenant, left.map(({ fromItem }) => fromItem))
  return lines.filter((line) => !('item' in line) || line.item.fromItem === null || !others.has(thingOf(line.item, originOf(came, line.item.fromItem))))
}
/** What was read beside something goes with it, but for a report that a committee is to give: that has its own. */
const hasItsFiles = ({ kind, fromOutcome }: Pick<Carried, 'kind' | 'fromOutcome'>): boolean => fromOutcome !== 'referred' || kind !== 'report'

/**
 * What a committee had for longer than until the next meeting, and is to report
 * on at this one: on its agenda, unless it is on one already. What was undone
 * since, or is for another day by now, is set aside here.
 */
export const bringLate = async (tx: Transaction, { tenant, code, body, startsAt }: Meeting, timeZone: string, by: string): Promise<Did[]> => {
  const { day } = wallAt(startsAt, timeZone)
  const did: Did[] = []
  const back = alias(items, 'back')
  const those = await tx
    .select({ item: items, body: meetings.body, there: back })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .leftJoin(back, and(eq(back.tenant, items.tenant), eq(back.fromItem, items.id), eq(back.state, 'on')))
    .where(and(eq(items.tenant, tenant), isNotNull(items.backOn), eq(items.state, 'on'), eq(meetings.state, 'adjourned'), lt(meetings.startsAt, startsAt)))
  for (const { item, body: theirs, there } of those) {
    if (!isSameBody(theirs, body)) continue
    const isDue = item.outcome === 'referred' && isBackBy(item.backOn!, day)
    if (there?.meeting === code && !isDue) {
      await tx.update(items).set({ state: 'aside' }).where(and(eq(items.tenant, tenant), eq(items.id, there.id)))
      did.push({ what: 'item-set-aside', detail: named(there) })
    } else if (!there && isDue) {
      const carried: Carried = { ...backFrom(item), fromItem: item.id, fromOutcome: 'referred' }
      did.push((await putOnAgenda(tx, { tenant, code }, carried, { section: SECTION.reports, by, ...(hasItsFiles(carried) ? { filesOf: item.id } : {}) })).did)
    }
  }
  return did
}

/** Those of the same body that are still to be held, the next first. A special one is about its purpose alone. */
export const nextOf = async (tx: Transaction, { tenant, body, startsAt }: Meeting): Promise<Meeting[]> => {
  const toCome = await tx
    .select()
    .from(meetings)
    .where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME]), ne(meetings.kind, 'special'), gt(meetings.startsAt, startsAt)))
    .orderBy(asc(meetings.startsAt))
    .limit(300)
  return toCome.filter((one) => isSameBody(one.body, body))
}

/**
 * Have what a meeting that is over or was called off left on the agenda of the
 * next one, where that is scheduled already, or of a later one that a committee
 * reports to. Gives back the codes of those where a notice that waits for its
 * time says something else by that, and is taken back: `endOf` is for whoever
 * called this, once the transaction is through.
 */
export const carryIn = async (tx: Transaction, from: Meeting, by: string): Promise<string[]> => {
  const taken = await carryToNext(tx, from, by)
  // Its own minutes can be for others to approve, and theirs can have been for this one.
  const its = await tx.select({ kind: items.kind, minutesOf: items.minutesOf }).from(items).where(and(eq(items.tenant, from.tenant), eq(items.meeting, from.code), eq(items.kind, 'minutes'), isNotNull(items.minutesOf)))
  const theirs = its.length > 0 ? await tx.select().from(meetings).where(and(eq(meetings.tenant, from.tenant), inArray(meetings.code, its.map(({ minutesOf }) => minutesOf!)))) : []
  for (const one of [from, ...theirs.filter(({ body }) => !isSameBody(body, from.body))]) taken.push(...(await settleWhere(tx, one, by)))
  return [...new Set(taken)]
}
const carryToNext = async (tx: Transaction, from: Meeting, by: string): Promise<string[]> => {
  // A special meeting is about its purpose alone, and that is called off with it.
  const [next, ...later] = from.state === 'adjourned' || (from.state === 'cancelled' && from.kind !== 'special') ? await nextOf(tx, from) : []
  if (!next) return []
  const change = async (to: Meeting, timeZone: string, did: Did[]) => {
    await linkBack(tx, to, timeZone)
    return did
  }
  const taken = [await changeAgenda(tx, next, by, async (to, timeZone) => change(to, timeZone, await bringOver(tx, from, to, by, timeZone)))]
  await comesAfter(tx, next, from)
  for (const one of later) taken.push(await changeAgenda(tx, one, by, async (to, timeZone) => change(to, timeZone, await bringLate(tx, to, timeZone, by))))
  return taken.filter((code) => code !== undefined)
}
/** What lies on the table is there from the one before, whichever that is by now. */
const comesAfter = async (tx: Transaction, { tenant, code, previous }: Meeting, from: Meeting): Promise<void> => {
  if (from.kind === 'special' || from.state !== 'adjourned' || previous === from.code) return
  const [was] = previous ? await tx.select({ state: meetings.state, startsAt: meetings.startsAt }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, previous))) : []
  if (!was || was.state !== 'adjourned' || was.startsAt < from.startsAt) await tx.update(meetings).set({ previous: from.code }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
}
/** The same of one that is over, by itself. */
export const carryOn = async (site: Site, code: string, by: string): Promise<void> => {
  const takenBack = await (await db()).transaction(async (tx) => {
    const [from] = await tx.select().from(meetings).where(and(eq(meetings.tenant, site.tenant), eq(meetings.code, code)))
    return from ? carryIn(tx, from, by) : []
  })
  for (const one of takenBack) await endOf(site, one)
}
