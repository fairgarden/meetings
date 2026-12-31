import { and, asc, eq, isNull, ne, notInArray, or } from 'drizzle-orm'
import { addItem } from '../agenda.ts'
import { isAmong, MEMBERSHIP } from '../bodies.ts'
import { db, type Transaction } from '../db.ts'
import { TO_COME } from '../kinds.ts'
import { isNotPast, meetingAt, meetingsToCome, NotDone, type Item, type Meeting } from '../meetings.ts'
import { keeps, may, type Who } from '../rights.ts'
import { items, meetings } from '../schema.ts'
import type { Site } from '../site.ts'
import { keptOf } from './keeping.ts'

/**
 * Where the minutes of a meeting are approved: at the next one of the same
 * people, where it is on the agenda by itself. Where there is no next one, or
 * not for long, whoever keeps the minutes puts them on the agenda of another
 * body's meeting. What was found to be wrong after that is a motion of its own.
 */

type Its = Pick<Meeting, 'code' | 'body'>

/** The meeting that has them on its agenda, or that approved them. One that was planned and never opened approves nothing any more. */
export const approvedWhere = async (tenant: string, code: string, database?: Pick<Transaction, 'select'>): Promise<Meeting | undefined> => {
  const isOpenToThem = and(isNull(items.outcome), ne(meetings.state, 'adjourned'), or(notInArray(meetings.state, [...TO_COME]), isNotPast()))
  const [row] = await (database ?? (await db()))
    .select({ meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), eq(items.minutesOf, code), eq(items.kind, 'minutes'), eq(items.state, 'on'), ne(meetings.state, 'cancelled'), or(eq(items.outcome, 'adopted'), isOpenToThem)))
    .orderBy(asc(meetings.startsAt))
    .limit(1)
  return row?.meeting
}

/** Whether the one can have the minutes of the other: what a committee or the board did by themselves is not for all the members to go over. */
const canHave = (theirs: Its, one: Its): boolean => one.code !== theirs.code && (one.body === theirs.body || one.body !== MEMBERSHIP)

/** The meetings to come that somebody can put the minutes of this one on. */
export const couldApprove = async (tenant: string, who: Who, theirs: Its): Promise<Meeting[]> =>
  (await meetingsToCome(tenant, who)).filter((one) => one.state !== 'cancelled' && canHave(theirs, one) && keeps(who, one) && may('ask', who, one))

const written = { title: null, motion: null, filled: null, about: null, moverName: null, mover: null, reporter: null, report: null, draft: null, minutes: null, effect: null }

/** Have the minutes of one meeting come up at another. */
export const putForApproval = async (site: Site, who: Who, code: string, at: string): Promise<void> => {
  const { tenant } = site
  const theirs = await meetingAt(tenant, code)
  if (!theirs || !may('see', who, theirs)) throw new NotDone('gone')
  if (!may('write-minutes', who, theirs)) throw new NotDone(theirs.state === 'adjourned' ? 'not-yours' : 'too-early')
  if ((await keptOf(tenant, code))?.approvedAt) throw new NotDone('minutes-approved')
  if (await approvedWhere(tenant, code)) return
  if (!(await couldApprove(tenant, who, theirs)).some((one) => one.code === at)) throw new NotDone('wrong')
  await addItem(site, at, who, { ...written, kind: 'minutes', minutesOf: code })
}

/*
 * What is found to be wrong once they are approved.
 */

/** The next meeting of the same people, for whoever can ask for something there. */
export const nextToAsk = async (tenant: string, who: Who, { body, code }: Its): Promise<Meeting | undefined> =>
  (await meetingsToCome(tenant, who)).find((one) => one.state !== 'cancelled' && one.code !== code && one.body === body && may('ask', who, one))

/** Move that minutes that are approved be put right: `motion` is all of its words. */
export const moveToCorrect = async (site: Site, who: Who, code: string, motion: string): Promise<{ meeting: string; waits: boolean }> => {
  const { tenant } = site
  const theirs = await meetingAt(tenant, code)
  if (!theirs || !may('see', who, theirs)) throw new NotDone('gone')
  // Until then it is said at the step that approves them.
  if (!(await keptOf(tenant, code))?.approvedAt) throw new NotDone('too-early')
  const next = await nextToAsk(tenant, who, theirs)
  if (!next) throw new NotDone('gone')
  const { waits } = await addItem(site, next.code, who, { ...written, kind: 'motion', motion, mover: isAmong(who.seats.bodies, theirs.body) ? who.sub : null, minutesOf: code })
  return { meeting: next.code, waits }
}

/** What was adopted about them afterwards, the first first. */
export const correctedSince = async (tenant: string, code: string): Promise<{ item: Item; meeting: Meeting }[]> =>
  (await db())
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), eq(items.minutesOf, code), eq(items.kind, 'motion'), eq(items.state, 'on'), eq(items.outcome, 'adopted')))
    .orderBy(asc(meetings.startsAt))
