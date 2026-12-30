import { and, eq, isNotNull } from 'drizzle-orm'
import type { Transaction } from '../db.ts'
import { takeBackEmails, writeTo } from '../emails.ts'
import type { ItemKind, ItemState, Outcome, WorkFor } from '../kinds.ts'
import type { Meeting } from '../meetings.ts'
import { closesOn } from '../referrals/linking.ts'
import { items } from '../schema.ts'
import { addDays, instantAt } from '../times.ts'
import type { FromYear } from './kinds.ts'

/**
 * What the year has the members decide without saying what: "The fall
 * projects". Whoever brings it writes what they are to vote on, and is told in
 * time for that. Where nobody has by the time everybody is told of the meeting,
 * it is there to be talked about.
 */

interface Its {
  kind: ItemKind
  state: ItemState
  outcome: Outcome | null
  motion: string | null
  filled: unknown
  work: WorkFor[] | null
  year: FromYear | null
}
/** Whether there is nothing to vote on yet. */
export const isWordless = ({ kind, state, outcome, motion, filled, work, year }: Its): boolean => state === 'on' && outcome === null && (kind === 'motion' || kind === 'report') && year?.as === 'motion' && motion === null && !filled && !work

/** Whether whoever brings it was told to write it by now. */
export const wasAsked = ({ year }: Pick<Its, 'year'>, now = new Date()): boolean => year?.askedAt !== undefined && year.whom !== undefined && new Date(year.askedAt) <= now

/** So many days before the last one for the agenda, in the morning. */
const DAYS_AHEAD = 14
const IN_THE_MORNING = '09:00'

/** Have whoever brings something written to about it, once for all of theirs at one meeting: anew where the meeting is on another day, and not twice where they were. */
export const askBringers = async (tx: Transaction, meeting: Pick<Meeting, 'tenant' | 'code' | 'state' | 'noticeGoesAt' | 'startsAt'> & Parameters<typeof closesOn>[0], timeZone: string): Promise<void> => {
  const { tenant, code } = meeting
  await takeBackEmails(tx, tenant, 'year-asks', code)
  if (meeting.state !== 'planned' || meeting.noticeGoesAt !== null) return
  const now = new Date()
  const those = (await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.year)))).filter(isWordless)
  const open = those.filter((one) => one.year!.whom?.length && !wasAsked(one, now))
  if (open.length === 0) return
  const wanted = instantAt({ day: addDays(closesOn(meeting, timeZone), -DAYS_AHEAD), time: IN_THE_MORNING }, timeZone)
  const at = wanted > now ? wanted : now
  await writeTo(tx, tenant, [...new Set(open.flatMap(({ year }) => year!.whom!))].map((sub) => ({ sub, about: { what: 'year-asks', code }, ...(at > now ? { at } : {}) })))
  for (const { id, year } of open) await tx.update(items).set({ year: { ...year!, askedAt: at.toISOString() } }).where(and(eq(items.tenant, tenant), eq(items.id, id)))
}

/** Everybody is about to be told of the meeting: what nobody has said what to vote on is there to be talked about. */
export const talkAboutTheRest = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>): Promise<void> => {
  for (const one of await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.meeting, code), isNotNull(items.year)))) if (one.kind === 'motion' && isWordless(one)) await tx.update(items).set({ kind: 'report' }).where(and(eq(items.tenant, tenant), eq(items.id, one.id)))
}
