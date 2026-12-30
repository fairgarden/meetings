import { and, eq, isNull } from 'drizzle-orm'
import { SaidNo } from './asking.ts'
import { db, type Transaction } from './db.ts'
import { moveTo } from './delivering.ts'
import type { MailingKind } from './kinds.ts'
import { logError, withoutValues } from './log.ts'
import { mailLater } from './mailings.ts'
import type { Attendee, Mailing, Meeting } from './meetings.ts'
import { noticeDueIs, noticeDueOn } from './planned-ahead.ts'
import { attendees, mailings, meetings } from './schema.ts'
import type { Site } from './site.ts'
import { HANDED_IN_WITHIN_S, handOver, isGoingBack, isWaiting, lookAgain, noticeOf, sentByNow } from './waiting-notice.ts'

/**
 * Somebody who joins a body once the notice of its next meeting is on its way.
 *
 * The service that delivers it was told whom it goes to as it was handed in.
 * So for as long as the notice waits, whoever is new gets one of their own at
 * the same time, with the same words, as soon as the list is looked up again.
 * It goes with the notice wherever that goes: taken back, or at another time.
 * Once the notice went, whoever keeps the meeting is told who is not on it, and
 * can send it to them.
 *
 * Nobody is handed in twice, as whom each goes to is written down with it, in a
 * change that holds the meeting.
 */

/** What says all that the notice says. */
const SAYS_ALL: readonly MailingKind[] = ['notice', 'notice-besides', 'correction']

/** Who is on the body and on no notice of the meeting. Nobody, where one is only now on its way, or is from before whom they go to was kept. */
export const notOn = ({ mailings: all, attendees: people }: { mailings: readonly Mailing[]; attendees: readonly Attendee[] }): Attendee[] => {
  const those = all.filter(({ what, takenBackAt, sentAt, nextAt }) => SAYS_ALL.includes(what) && takenBackAt === null && (sentAt !== null || nextAt !== null))
  if (those.length === 0 || those.some(({ whom }) => whom === null)) return []
  const have = new Set(those.flatMap(({ whom }) => whom!))
  return people.filter(({ account, onBody }) => account !== null && onBody !== false && !have.has(account))
}

/** Whether the notice of a meeting went, and somebody who is asked to come was sent nothing of it. */
export const isWithoutNotice = async ({ tenant, code, state }: Pick<Meeting, 'tenant' | 'code' | 'state'>, sub: string): Promise<boolean> => {
  if (state !== 'noticed') return false
  const database = await db()
  const [all, people] = await Promise.all([
    database.select().from(mailings).where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, code))),
    database.select().from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code), eq(attendees.account, sub))),
  ])
  return notOn({ mailings: all.map((one) => sentByNow(one)), attendees: people }).length > 0
}

/** Those that go beside the notice, or went. */
export const besidesOf = (all: readonly Mailing[]): Mailing[] => all.filter(({ what, takenBackAt }) => what === 'notice-besides' && takenBackAt === null)

/** The last day for it, where the documents have one and it is later than that. It is no late notice of the meeting for that: they were nobody's member when it was due. */
export const lateFor = (meeting: Meeting, { sentAt, goesAt }: Pick<Mailing, 'sentAt' | 'goesAt'>, timeZone: string): string | null =>
  noticeDueIs(meeting, timeZone, sentAt ?? goesAt ?? new Date()) === 'late' ? noticeDueOn(meeting, timeZone) : null

/** How long before a notice goes one can still be handed in beside it. */
const IN_TIME_MS = 60_000

/** Have one go to whoever joined while the notice of a meeting waits, as part of a change that holds the meeting. Gives back which, to be handed in once that is made. */
export const waitBesides = async (tx: Transaction, meeting: Meeting): Promise<string | undefined> => {
  if (!isWaiting(meeting)) return undefined
  const { tenant, code } = meeting
  const all = await tx.select().from(mailings).where(and(eq(mailings.tenant, tenant), eq(mailings.meeting, code)))
  const notice = noticeOf(all)
  // One that nobody knows the end of may still go: see `catchUp`.
  if (!notice?.name || !notice.goesAt || notice.goesAt.getTime() < Date.now() + IN_TIME_MS || isGoingBack(all)) return undefined
  // Somebody who looks after deliveries stopped theirs there, and it stays so.
  const stopped = new Set(all.flatMap(({ what, takenBackAt, whom }) => (what === 'notice-besides' && takenBackAt !== null ? (whom ?? []) : [])))
  const people = await tx.select().from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code)))
  const whom = notOn({ mailings: all, attendees: people }).flatMap(({ account }) => (account && !stopped.has(account) ? [account] : []))
  if (whom.length === 0) return undefined
  const { goesAt, said, printed } = notice
  return mailLater(tx, { tenant, meeting: code, what: 'notice-besides', at: new Date(Date.now() + HANDED_IN_WITHIN_S * 1000), expiresAt: meeting.startsAt, goesAt, whom, printed, ...(said ? { said } : {}) })
}

/** Hand it in. Where that can't be now it is tried again, by whoever comes by: nobody waits for it. */
export const handInBesides = async (site: Site, id: string): Promise<void> => {
  try {
    await handOver(site, id, null)
  } catch (error) {
    if (error instanceof SaidNo) logError('[meetings] a notice for somebody who joined was turned away', error)
    else console.warn('[meetings] a notice for somebody who joined could not be handed in, which is tried again', withoutValues(error))
  }
}

/** See whether anybody is without, and have theirs go beside the notice that waits; and whether each goes when that does. */
export const catchUp = async (site: Site, code: string): Promise<void> => {
  const [found] = await (await db()).select().from(meetings).where(and(eq(meetings.tenant, site.tenant), eq(meetings.code, code)))
  const goesAt = found?.noticeGoesAt ?? found?.noticedAt
  if (goesAt) await bringAlong(site, code, goesAt)
  const id = await (await db()).transaction(async (tx) => {
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, site.tenant), eq(meetings.code, code))).for('update')
    return meeting && waitBesides(tx, meeting)
  })
  if (id) await handInBesides(site, id)
}

/** Have those beside the notice go when that does: at another time, or now. What can't be moved now is moved as soon as it can. */
export const bringAlong = async (site: Site, code: string, at: Date): Promise<void> => {
  const database = await db()
  const those = await database.select().from(mailings).where(and(eq(mailings.tenant, site.tenant), eq(mailings.meeting, code), eq(mailings.what, 'notice-besides'), isNull(mailings.takenBackAt), isNull(mailings.sentAt)))
  for (const one of those) {
    if (!one.name || !one.goesAt || one.goesAt.getTime() === at.getTime()) continue
    try {
      await moveTo(site, one.name, at)
      await database.update(mailings).set({ goesAt: at, nextAt: at }).where(and(eq(mailings.tenant, site.tenant), eq(mailings.id, one.id), isNull(mailings.takenBackAt)))
    } catch (error) {
      console.warn('[meetings] a notice for somebody who joined is still to be moved, which is tried again', withoutValues(error))
      await lookAgain(one)
    }
  }
}
