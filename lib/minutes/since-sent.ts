import { and, eq, isNull, ne, notInArray } from 'drizzle-orm'
import type { Transaction } from '../db.ts'
import { TO_COME } from '../kinds.ts'
import { isTaken, type Correction, type InRecord, type InWay, type RecordBefore, type RowsBefore } from '../live/kinds.ts'
import type { Meeting } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { editions, items, meetings, minutes } from '../schema.ts'
import type { CameOf } from './in-record.ts'
import type { SinceSent } from './kinds.ts'

/**
 * The record of a meeting is put right until its minutes are approved, also
 * after everybody was sent a draft of them. What the next meeting approves is
 * what everybody was sent. So whatever was put right since then is before it as
 * a correction like any other: agreed to, it is in the minutes; turned down, the
 * record is as it was in the draft. Either way the two say the same.
 *
 * What is kept of each is how the rows were in that draft, by what it is about.
 * A draft that is sent once more has all of it, and there is nothing left to
 * settle.
 */

/** What of the record was put right: something with an id of its own, or who was there. */
export type OfRecord = 'people' | `motion:${string}` | `election:${string}` | `summary:${string}` | `in:${string}`

/** What a correction would change there, as that is called here. */
export const ofRight = (about: string | null, right: InRecord | InWay | null | undefined): OfRecord | null =>
  right?.of === 'people' ? 'people' : about !== null && (right?.of === 'motion' || right?.of === 'election') ? `${right.of}:${about}` : null
/** The motion, or the item, that one is about. */
export const aboutOf = (of: string): string | null => (of.includes(':') ? of.slice(of.indexOf(':') + 1) : null)

/** How rows were before two things were done to them, by how they were before each. */
const rowsBoth = (first: RowsBefore = {}, then: RowsBefore = {}): RowsBefore =>
  Object.fromEntries([...new Set([...Object.keys(first), ...Object.keys(then)])].map((id) => [id, first[id] === null || !(id in then) ? (first[id] ?? null) : !(id in first) ? then[id] : { ...then[id], ...first[id] }]))
const both = (first: RecordBefore, then: RecordBefore): RecordBefore => ({
  ...(first.meeting || then.meeting ? { meeting: { ...then.meeting, ...first.meeting } } : {}),
  items: rowsBoth(first.items, then.items),
  motions: rowsBoth(first.motions, then.motions),
  elections: rowsBoth(first.elections, then.elections),
  candidates: rowsBoth(first.candidates, then.candidates),
  ballots: rowsBoth(first.ballots, then.ballots),
  attendees: rowsBoth(first.attendees, then.attendees),
  votes: { ...then.votes, ...first.votes },
  counts: { ...then.counts, ...first.counts },
})

/** Once the meeting is open that has them to approve, whatever is not right in them is said there, and nothing of them changes behind its back. */
export const notBeingApproved = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>): Promise<void> => {
  const at = await tx
    .select({ code: meetings.code })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), eq(items.minutesOf, code), eq(items.kind, 'minutes'), eq(items.state, 'on'), isNull(items.outcome), notInArray(meetings.state, [...TO_COME, 'cancelled', 'adjourned']), ne(meetings.code, code)))
    .limit(1)
  if (at.length > 0) throw new NotDone('has-opened')
}

/** What came of something by the book, since everybody was sent the draft. */
export const byBookOf = (sinceSent: SinceSent | null | undefined): ReadonlySet<string> => new Set(Object.values(sinceSent ?? {}).flatMap(({ byBook = [] }) => byBook))

/** Write down how something was in the draft that everybody has, as it is put right: `isOther` says whether there is still anything to settle, as somebody can have put it back, and `came` is what was worked out with it. The meeting's row is held by whoever does that. */
export const noteSince = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, of: OfRecord, before: RecordBefore, isOther: (before: RecordBefore) => boolean, { by, why, now, came = [] }: { by: string; why: string | null; now: Date; came?: readonly CameOf[] }): Promise<void> => {
  const its = and(eq(minutes.tenant, tenant), eq(minutes.meeting, code))
  const sent = await tx.select({ id: editions.id }).from(editions).where(and(eq(editions.tenant, tenant), eq(editions.meeting, code), eq(editions.kind, 'draft'))).limit(1)
  if (sent.length === 0) return
  const [row] = await tx.select({ sinceSent: minutes.sinceSent }).from(minutes).where(its).for('update')
  // Of what was worked out anew it is said anew whether that is by the book.
  const isAnew = new Set(came.map(({ about }) => about))
  const { [of]: first, ...rest }: SinceSent = Object.fromEntries(
    Object.entries(row?.sinceSent ?? {}).map(([its, { byBook = [], ...one }]) => {
      const left = byBook.filter((id) => !isAnew.has(id))
      return [its, { ...one, ...(left.length > 0 ? { byBook: left } : {}) }]
    })
  )
  const byBook = [...(first?.byBook ?? []), ...came.filter(({ right }) => right.unread).map(({ about }) => about)]
  const whole = first ? both(first.before, before) : before
  if (!first && !isOther(whole)) return
  const sinceSent: SinceSent = isOther(whole) ? { ...rest, [of]: { before: whole, by, why, at: first?.at ?? now.toISOString(), ...(byBook.length > 0 ? { byBook } : {}) } } : rest
  await tx.insert(minutes).values({ tenant, meeting: code, sinceSent }).onConflictDoUpdate({ target: [minutes.tenant, minutes.meeting], set: { sinceSent } })
}

/** Whether a meeting has every one of them among the corrections it settles. */
export const hasAll = (corrections: readonly Correction[], sinceSent: SinceSent | null | undefined): boolean => Object.keys(sinceSent ?? {}).every((of) => corrections.some(({ since }) => since === of))
/** How the record was before what a meeting did not take of them: the last that was put right goes first. What it has yet to settle stays as it is. */
export const turnedDown = (corrections: readonly Correction[], sinceSent: SinceSent | null | undefined): RecordBefore[] =>
  Object.entries(sinceSent ?? {})
    .filter(([of]) => corrections.some(({ since, end }) => since === of && end && !isTaken(end)))
    .sort(([, one], [, other]) => (one.at < other.at ? 1 : -1))
    .map(([, { before }]) => before)
/** What a meeting took of them, by what each is about. */
export const takenSince = (corrections: readonly Correction[]): string[] => corrections.flatMap(({ since, end }) => (since && isTaken(end) ? [since] : []))
