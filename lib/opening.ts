import { and, eq } from 'drizzle-orm'
import type { Transaction } from './db.ts'
import { takeBackEmails, waitFor, writeTo } from './emails.ts'
import { isToCome, type NobodyOpens } from './kinds.ts'
import type { Meeting } from './meetings.ts'
import { invitedTo, settle, usableAt, type KnownPlace } from './placing.ts'
import { planAhead } from './planned-ahead.ts'
import { bookersOf } from './rights.ts'
import { meetings, places } from './schema.ts'
import { canBe, canOpen } from './usable.ts'

/**
 * Whether anybody gets in. Some places can only be opened by one member, or
 * by a few, and who is coming changes until the meeting: somebody says that
 * they can't, or leaves the committee. It is looked at again with every
 * change that has to do with it, in the same transaction.
 *
 * What is booked stays booked, since somebody else can have the key by then.
 * But the notice waits, and one that was scheduled is taken back: it would
 * send everybody to a locked door. See `takeBackIfOther`.
 */

/** Whoever sends the notice, and whoever books: they are told where nobody gets in. */
export const tellOf = (meeting: Pick<Meeting, 'bookers' | 'secretary' | 'chair' | 'scheduledBy'>): string[] => {
  const sends = meeting.secretary ?? meeting.chair
  return [...new Set([...bookersOf(meeting), ...(sends === null ? [] : [sends])])]
}

/** What brought it about that it is looked at, as `changes.ts` calls it, and who did that. */
interface Why {
  by: string | null
  what?: string
}

const ABOUT = 'nobody-opens'
const its = ({ tenant, code }: Pick<Meeting, 'tenant' | 'code'>) => and(eq(meetings.tenant, tenant), eq(meetings.code, code))

/** Tell some of them, and write down that they were. */
export const tellNobodyOpens = async (tx: Transaction, meeting: Meeting, place: string, whom: readonly string[], before: readonly string[] = []): Promise<NobodyOpens> => {
  const { tenant, code } = meeting
  const nobodyOpens = { place, told: [...before, ...whom] }
  await tx.update(meetings).set({ nobodyOpens }).where(its(meeting))
  await writeTo(tx, tenant, whom.map((sub) => ({ sub, about: { what: ABOUT, code, place } })))
  return nobodyOpens
}

/** Somebody who can open it is coming after all, or it isn't there any more. Whoever was not told of the one is not told of the other. */
const undo = async (tx: Transaction, meeting: Meeting, { place, told }: NobodyOpens, isThere: boolean, by: string | null): Promise<void> => {
  const { tenant, code } = meeting
  const waiting = await waitFor(tx, tenant, ABOUT, code)
  await takeBackEmails(tx, tenant, ABOUT, code)
  await tx.update(meetings).set({ nobodyOpens: null }).where(its(meeting))
  if (isThere) await writeTo(tx, tenant, told.flatMap((sub) => (sub === by || waiting.includes(sub) ? [] : [{ sub, about: { what: 'somebody-opens', code, place } }])))
}

/**
 * Look who opens the place of a meeting, which is held on to, and write down
 * what that makes of it. One that nobody has said yes at is not proposed any
 * more; of one that is booked, or needs no booking, those are told who can do
 * something about it.
 */
export const seeWhoOpens = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, timeZone: string, { by, what }: Why): Promise<void> => {
  const [meeting] = await tx.select().from(meetings).where(its({ tenant, code }))
  const before = meeting.nobodyOpens
  const at: KnownPlace[] = isToCome(meeting.state) && meeting.placeId ? await tx.select().from(places).where(and(eq(places.tenant, tenant), eq(places.id, meeting.placeId))).for('share') : []
  const [place] = at
  if (place && meeting.placeIs === 'proposed') {
    if (!canBe((await usableAt(tx, meeting, at))(place))) {
      const { meeting: now } = await settle(tx, meeting, timeZone)
      await planAhead(tx, now, timeZone)
    }
  }
  const isAgreed = meeting.placeIs === 'booked' || meeting.placeIs === 'ours'
  const isShut = place !== undefined && isAgreed && place.openers.length > 0 && canOpen(place, await invitedTo(tx, meeting)) === 'nobody-to-open-it'
  if (isShut ? before?.place === place.id : before === null) return
  if (before) await undo(tx, meeting, before, isAgreed && before.place === place?.id, by)
  // Whoever says that they can't come is not told by that what it does. Anybody else saw it on the page they changed.
  const nobodyOpens = isShut ? await tellNobodyOpens(tx, meeting, place.id, tellOf(meeting).filter((sub) => what === 'answered' || sub !== by)) : null
  await planAhead(tx, { ...meeting, nobodyOpens }, timeZone)
}
