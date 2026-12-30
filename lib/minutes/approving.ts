import { and, eq, isNotNull } from 'drizzle-orm'
import type { Transaction } from '../db.ts'
import type { Held } from '../live/held.ts'
import type { Correction, RecordBefore } from '../live/kinds.ts'
import type { Meeting } from '../meetings.ts'
import { settledWays } from './in-record.ts'
import type { SinceSent } from './kinds.ts'
import { hasAll } from './since-sent.ts'
import { NotDone } from '../not-done.ts'
import { editions, meetings, minutes, ways } from '../schema.ts'

/**
 * The minutes of one meeting are approved at another. From then on nothing of
 * the one they are of changes any more: every table says so itself, by what is
 * written here (see `0012_minutes.sql`), and this says it before it gets there.
 */

type Reads = Pick<Transaction, 'select'>

const its = (tenant: string, meeting: string) => and(eq(minutes.tenant, tenant), eq(minutes.meeting, meeting))

export const isApproved = async (database: Reads, tenant: string, meeting: string): Promise<boolean> =>
  (await database.select({ meeting: minutes.meeting }).from(minutes).where(and(its(tenant, meeting), isNotNull(minutes.approvedAt)))).length > 0

/** Which minutes were approved at a meeting, by whose they are, each with what was not right in them. */
const approvedAt = ({ items }: Pick<Held, 'items'>): Map<string, readonly Correction[]> =>
  new Map(items.flatMap(({ kind, state, outcome, minutesOf, corrections }) => (kind === 'minutes' && state === 'on' && outcome === 'adopted' && minutesOf ? [[minutesOf, corrections] as const] : [])))

/** The record of the meeting whose minutes they are, which is put right with them. */
export interface TheirRecord {
  /** Put into it what the meeting agreed to, take out of it what it turned down of what was put right since the draft, and give back how it was, where anything of it is other then. */
  putRight: (meeting: Meeting, corrections: readonly Correction[], sinceSent: SinceSent | null) => Promise<RecordBefore | undefined>
  putBack: (meeting: Meeting, before: RecordBefore) => Promise<void>
}

/** Have what was approved at a meeting be so, and what was taken back be open again, with its record as it was `before` that. Gives back how each record was. */
export const approveWith = async (tx: Transaction, was: Pick<Held, 'items'>, is: Pick<Held, 'items' | 'meeting'>, now: Date, record: TheirRecord, recordsBefore: Readonly<Record<string, RecordBefore>> = {}): Promise<Record<string, RecordBefore>> => {
  const { tenant, code } = is.meeting
  const [before, after] = [approvedAt(was), approvedAt(is)]
  const records: Record<string, RecordBefore> = {}
  const theirRow = async (meeting: string) => (await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, meeting))).for('update'))[0]
  for (const [meeting, corrections] of after) {
    if (before.has(meeting)) continue
    const theirs = await theirRow(meeting)
    if (!theirs) throw new NotDone('gone')
    // Nothing of it changes from then on, so it could never be ended.
    if (theirs.state !== 'adjourned') throw new NotDone('theirs-not-over')
    const [row] = await tx.select().from(minutes).where(its(tenant, meeting)).for('update')
    if (row?.approvedAt) throw new NotDone('minutes-approved')
    // Something was put right that the meeting has not heard of yet.
    if (!hasAll(corrections, row?.sinceSent)) throw new NotDone('corrections-open')
    // What one of them would change was taken away: they say of what there is what it should be.
    const those = await tx.select({ id: ways.id }).from(ways).where(and(eq(ways.tenant, tenant), eq(ways.meeting, meeting)))
    if (settledWays(corrections).some(({ right }) => !those.some(({ id }) => id === right.way))) throw new NotDone('way-is-gone')
    // Before they are: from then on nothing of it changes any more.
    const recordWas = await record.putRight(theirs, corrections, row?.sinceSent ?? null)
    if (recordWas) records[meeting] = recordWas
    await tx
      .insert(minutes)
      .values({ tenant, meeting, approvedAt: now, approvedBy: code })
      .onConflictDoUpdate({ target: [minutes.tenant, minutes.meeting], set: { approvedAt: now, approvedBy: code } })
  }
  for (const meeting of before.keys()) {
    if (after.has(meeting)) continue
    const theirs = await theirRow(meeting)
    const back = await tx.update(minutes).set({ approvedAt: null, approvedBy: null }).where(and(its(tenant, meeting), eq(minutes.approvedBy, code))).returning({ meeting: minutes.meeting })
    if (back.length === 0) continue
    await tx.delete(editions).where(and(eq(editions.tenant, tenant), eq(editions.meeting, meeting), eq(editions.kind, 'approved')))
    if (theirs && recordsBefore[meeting]) await record.putBack(theirs, recordsBefore[meeting])
  }
  return records
}
