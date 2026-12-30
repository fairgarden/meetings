import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { isPreview } from '../config.ts'
import type { Transaction } from '../db.ts'
import { isAllDone, isToCome, TO_COME, type Task } from '../kinds.ts'
import type { Meeting } from '../meetings.ts'
import { isApproved } from '../minutes/approving.ts'
import { now } from '../outbox.ts'
import { cameFrom } from '../origins.ts'
import { noticeDueOn } from '../planned-ahead.ts'
import { isSame } from '../same.ts'
import { items, meetings, referrals } from '../schema.ts'
import { addDays, instantAt, wallAt } from '../times.ts'

/**
 * What a meeting sent to a committee, or asks its approval for, and the two
 * agendas that is on: the committee's, with what is asked of it, and the one
 * that has it back. Here is what keeps the two together as either changes.
 */

export type Referral = typeof referrals.$inferSelect

/** Whether they said what was asked: until then they are reminded, and have it on their front page. */
export const isAnswered = ({ what, says, tasks }: Pick<Referral, 'what' | 'says' | 'tasks'>): boolean => (what === 'work' ? isAllDone(tasks) : says !== null && says.recommends?.what !== 'more-time')

/** Those that are open. */
export const isOpen = isNull(referrals.endedAt)
export const thisOne = ({ tenant, id }: Pick<Referral, 'tenant' | 'id'>) => and(eq(referrals.tenant, tenant), eq(referrals.id, id))
/** What is on the committee's own agendas by it, and what is on those of whoever asked. */
export const withThem = ({ tenant, id }: Pick<Referral, 'tenant' | 'id'>) => and(eq(items.tenant, tenant), eq(items.referral, id), isNotNull(items.asks))
export const withUs = ({ tenant, id }: Pick<Referral, 'tenant' | 'id'>) => and(eq(items.tenant, tenant), eq(items.referral, id), isNull(items.asks))

/** How many days before it is wanted a committee that has said nothing is reminded, and when on that day. */
const DAYS_LEFT = 3
const IN_THE_MORNING = '09:00'
const daysBefore = (day: string, timeZone: string) => instantAt({ day: addDays(day, -DAYS_LEFT), time: IN_THE_MORNING }, timeZone)

/** When a committee is reminded: in time for the notice of the meeting that waits for it to have what they say, or else some days before that is held. Null where all of that is over. */
export const remindAt = (meeting: Meeting | undefined, by: string | null, timeZone: string, from = new Date()): Date | null =>
  [...(meeting ? [daysBefore(noticeDueOn(meeting, timeZone), timeZone)] : []), ...(by ? [daysBefore(by, timeZone)] : [])].find((at) => at > from) ?? null

/** The meeting whose agenda has it back, if that is scheduled. */
export const backAt = async (tx: Transaction, one: Pick<Referral, 'tenant' | 'id'>): Promise<Meeting | undefined> => {
  const [found] = await tx
    .select({ meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(withUs(one), inArray(items.state, ['on', 'asked']), inArray(meetings.state, [...TO_COME])))
    .limit(1)
  return found?.meeting
}

/** Have the day that something is wanted by be this one, here and on the committee's own agenda. */
const wantedBy = async (tx: Transaction, tenant: string, id: string, by: string | null, reminded: Date | null): Promise<void> => {
  const [was] = await tx.select().from(referrals).where(thisOne({ tenant, id }))
  // What somebody is to do has a time of its own.
  if (!was || was.endedAt || was.what === 'work' || was.by === by) return
  const isToRemind = was.what === 'report' && was.toldAt !== null
  await tx.update(referrals).set({ by, ...(isToRemind ? { remindedAt: null, nextAt: reminded } : {}) }).where(thisOne(was))
  const toCome = tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME])))
  await tx.update(items).set({ asks: sql`jsonb_set(${items.asks}, '{by}', ${JSON.stringify(by)}::jsonb)` }).where(and(withThem(was), inArray(items.meeting, toCome)))
}

/** The last day on which something can go on an agenda by itself. */
export const closesOn = (meeting: Meeting, timeZone: string): string => (meeting.agendaClosesAt ? addDays(wallAt(meeting.agendaClosesAt, timeZone).day, -1) : noticeDueOn(meeting, timeZone))

/** A meeting was planned, or is at another time: what others are to have done by then is wanted by that day. */
export const seeToDays = async (tx: Transaction, meeting: Meeting, timeZone: string): Promise<void> => {
  const { tenant, code } = meeting
  const isAhead = isToCome(meeting.state)
  const day = isAhead ? wallAt(meeting.startsAt, timeZone).day : null
  const back = await tx.select({ id: items.referral }).from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.referral), isNull(items.asks), inArray(items.state, ['on', 'asked'])))
  for (const { id } of back) await wantedBy(tx, tenant, id!, day, isAhead ? remindAt(meeting, day, timeZone) : null)
  if (!isAhead) return
  const drafts = await tx.select({ id: referrals.id }).from(referrals).where(and(eq(referrals.tenant, tenant), eq(referrals.meeting, code), eq(referrals.what, 'approval'), isNull(referrals.endedAt)))
  for (const { id } of drafts) await wantedBy(tx, tenant, id, closesOn(meeting, timeZone), null)
}

/** What a committee was asked by one of some items, the nearest first. By one motion several can have been sent something to do. */
const askedBefore = async (tx: Transaction, tenant: string, line: readonly string[], tasks: readonly Task[] | null): Promise<Referral | undefined> => {
  if (line.length === 0) return undefined
  const those = await tx.select().from(referrals).where(and(eq(referrals.tenant, tenant), inArray(referrals.item, [...line]), eq(referrals.what, tasks ? 'work' : 'report'), isOpen))
  return those.filter((one) => !tasks || one.tasks?.some(({ id }) => tasks.some((task) => task.id === id))).sort((one, other) => line.indexOf(one.item) - line.indexOf(other.item))[0]
}

/** What a meeting has back from a committee is known to be that, and has what they have said by now, whoever said it last; and so has what is on their own agenda. */
export const linkBack = async (tx: Transaction, meeting: Meeting, timeZone: string): Promise<void> => {
  const { tenant, code } = meeting
  const there = await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), ne(items.state, 'aside'), isNull(items.outcome), or(isNotNull(items.referral), and(isNotNull(items.fromItem), isNotNull(items.fromCommittee)))))
  const lines = await cameFrom(tx, tenant, there.flatMap(({ referral, fromItem }) => (referral === null ? [fromItem!] : [])))
  for (const { id, referral, fromItem, asks, tasks, report, recommends } of there) {
    const its = referral ? (await tx.select().from(referrals).where(and(thisOne({ tenant, id: referral }), isOpen)))[0] : await askedBefore(tx, tenant, lines.get(fromItem!) ?? [], tasks)
    if (!its) continue
    const isTheirWord = asks === null && its.says !== null && (referral !== null || (report === null && recommends === null))
    const is = { referral: its.id, tasks: tasks && its.tasks, ...(isTheirWord ? { recommends: its.says!.recommends, report: its.says!.report } : {}) }
    if (!isSame(is, { referral, tasks, ...(isTheirWord ? { recommends, report } : {}) })) await tx.update(items).set(is).where(and(eq(items.tenant, tenant), eq(items.id, id)))
  }
  await stillWaitFor(tx, meeting)
  await seeToDays(tx, meeting, timeZone)
}
/** A draft that a committee was to approve for a meeting that never got to it is wanted for the one that has it now. */
const stillWaitFor = async (tx: Transaction, { tenant, code, startsAt }: Meeting): Promise<void> => {
  const carried = await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.fromItem), isNotNull(items.approvals), inArray(items.state, ['on', 'waits']), or(isNull(items.fromOutcome), eq(items.fromOutcome, 'unreached'))))
  for (const { id, fromItem } of carried) {
    const those = await tx.update(referrals).set({ meeting: code, item: id, waits: null, endedAt: null, remindedAt: null, nextAt: isPreview() ? null : now }).where(and(eq(referrals.tenant, tenant), eq(referrals.item, fromItem!), eq(referrals.what, 'approval'))).returning()
    for (const one of those)
      for (const { id: theirs, meeting } of await tx.select({ id: items.id, meeting: items.meeting }).from(items).where(and(withThem(one), isNull(items.outcome))))
        if (!(await isApproved(tx, tenant, meeting))) await tx.update(items).set({ asks: sql`jsonb_set(${items.asks}, '{at}', ${JSON.stringify(startsAt.toISOString())}::jsonb)` }).where(and(eq(items.tenant, tenant), eq(items.id, theirs)))
  }
}

/** Those that nobody has answered, or that more time was asked for. */
export const isUnanswered = or(isNull(referrals.says), sql`${referrals.says}->'recommends'->>'what' = 'more-time'`)
