import { and, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm'
import { db } from './db.ts'
import { noteWritten, sendMailings } from './mailings.ts'
import { NotDone, type Mailing, type Meeting } from './meetings.ts'
import { now } from './outbox.ts'
import { keeps, type Who } from './rights.ts'
import { mailings, meetings } from './schema.ts'
import type { Site } from './site.ts'
import { isWaiting, sentByNow } from './waiting-notice.ts'

/**
 * What everybody is to be told of a meeting, and the service that delivers it
 * has not taken. It counts as sent once that service has it, and not before.
 */

const TOLD = ['notice', 'correction', 'cancellation'] as const
export type ToldOf = (typeof TOLD)[number]
export interface Unsent {
  what: ToldOf
  since: Date
  /** `printing` is the minute or two in which its agenda is, `waiting` is tried again by itself, and `over` is not: it was turned away, or it is too late. */
  is: 'printing' | 'waiting' | 'over'
}
type Its = Pick<Mailing, 'what' | 'writtenAt' | 'attempts' | 'nextAt' | 'sentAt' | 'sentTo' | 'goesAt' | 'takenBackAt'>

const FIRST = ['over', 'waiting', 'printing'] as const
const howFar = ({ nextAt, attempts, goesAt }: Its): Unsent['is'] => (nextAt === null ? 'over' : attempts === 0 && goesAt === null ? 'printing' : 'waiting')

/** What of it is not sent, each kind once. A notice that was given a time waits for that alone, until then; and one that nobody could be sent is not among them. */
export const unsentOf = ({ meeting, mailings: all }: { meeting: Pick<Meeting, 'state' | 'noticeGoesAt'>; mailings: readonly Its[] }): Unsent[] =>
  TOLD.flatMap((what) => {
    const those = all.filter((one) => one.what === what && one.sentAt === null && one.takenBackAt === null && one.sentTo !== 0)
    if (those.length === 0 || (what === 'notice' && isWaiting(meeting))) return []
    const are = those.map(howFar)
    return [{ what, since: those.map(({ goesAt, writtenAt }) => goesAt ?? writtenAt).reduce((one, other) => (one < other ? one : other)), is: FIRST.find((is) => are.includes(is))! }]
  })

/** The same of many, by their codes. */
export const unsentIn = async (tenant: string, those: readonly Meeting[]): Promise<Map<string, Unsent[]>> => {
  if (those.length === 0) return new Map()
  const rows = await (await db())
    .select()
    .from(mailings)
    .where(and(eq(mailings.tenant, tenant), inArray(mailings.meeting, those.map(({ code }) => code)), inArray(mailings.what, [...TOLD]), isNull(mailings.sentAt), isNull(mailings.takenBackAt)))
  const all = rows.map((one) => sentByNow(one))
  return new Map(those.map((meeting) => [meeting.code, unsentOf({ meeting, mailings: all.filter((one) => one.meeting === meeting.code) })]))
}

/** Try it again at once, for whoever keeps the meeting: also what was turned away, for as long as it is of use. */
export const tryAgain = async (site: Site, code: string, who: Who): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const [meeting] = await database.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
  if (!meeting) throw new NotDone('gone')
  if (!keeps(who, meeting)) throw new NotDone('not-yours')
  // One that is being printed waits for that, and one that was given a time is seen to by whoever schedules it.
  await database
    .update(mailings)
    // From here on it is tried again as often as at first.
    .set({ nextAt: now, attempts: 1 })
    .where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, code), inArray(mailings.what, [...TOLD]), isNull(mailings.sentAt), isNull(mailings.takenBackAt), isNull(mailings.goesAt), gt(mailings.attempts, 0), or(isNull(mailings.sentTo), ne(mailings.sentTo, 0)), gt(mailings.expiresAt, now)))
  noteWritten()
  await sendMailings(site)
}
