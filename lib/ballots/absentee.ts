import { and, asc, eq, exists, inArray, lte } from 'drizzle-orm'
import { z } from 'zod'
import { getConfig } from '../config.ts'
import { db, type Transaction } from '../db.ts'
import { heldIn, LAST_WORD_MS } from '../live/holding.ts'
import { isMain, isThere, type Ballot, type Held } from '../live/held.ts'
import { asText } from '../live/rewording.ts'
import { withoutValues } from '../log.ts'
import type { Attendee, Item } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { allows } from '../planning-rules.ts'
import { askRules, type Purpose } from '../policy.ts'
import { attendees, ballots, ballotTurns, items, meetings, sealedBallots } from '../schema.ts'
import { seal, unseal } from '../sealing.ts'
import { digestOf } from '../services.ts'
import type { Site } from '../site.ts'
import { countingFor, type Counting, type WrongPicks } from './casting.ts'
import type { Absentee, Picks } from './kinds.ts'

/**
 * Ballots from home: for whoever can't come, from the notice until one is
 * opened at the meeting, and only where the organization's documents have
 * them. Each is kept sealed, so that the database says who sent one and not
 * what. It is read once all the others are in, added to them in the same
 * transaction, and gone once that is declared. What those from home came to by
 * themselves is nowhere, and neither is how many there were: whoever counted
 * slips would have it from that.
 */

const PURPOSE = 'ballot from home'

/** What a vote is on, for what the documents say of voting before a meeting. */
export type Matter = 'bylaws-amendment' | 'election' | 'other'
export const matterOf = ({ kind, bylaws }: Pick<Item, 'kind' | 'bylaws'>): Matter => (kind === 'election' ? 'election' : kind === 'amendment' || bylaws ? 'bylaws-amendment' : 'other')

/** Whether somebody can vote on it from home, by the documents and never by the book alone, which doesn't have it. */
export const allowedFromHome = async (site: Site, item: Pick<Item, 'kind' | 'bylaws'>, purpose: Purpose): Promise<boolean> => allows(await askRules(site, 'absentee-voting', { matter: matterOf(item) }, { purpose })) === true

/** What is voted on, as it is on the agenda or before the meeting now. Undefined where there is nothing to say yes or no to, or nobody to vote for. */
export const wordsOn = ({ items, motions, elections }: Pick<Held, 'items' | 'motions' | 'elections'>, id: string, locale: string): string | undefined => {
  const item = items.find((one) => one.id === id)
  if (!item) return undefined
  if (item.kind === 'election') return elections.find((one) => one.id === id)?.title
  if (item.kind === 'amendment') return item.title ?? undefined
  if (item.kind !== 'motion') return undefined
  const made = motions.findLast((one) => one.item === id && one.isItems && isMain(one.kind))
  return asText(made?.words || made?.filled ? made : { words: item.motion, filled: item.filled }, locale) || undefined
}
/** The digest that says whether those are still the words. Which language the amounts in them are written in makes no difference. */
export const digestOn = (held: Pick<Held, 'items' | 'motions' | 'elections'>, id: string, version?: string | null): string | undefined => {
  const words = wordsOn(held, id, 'en')
  return words === undefined ? undefined : digestOf(JSON.stringify([words, version ?? null]))
}

/** One in the database is as long as any other, but for one with far more names on it: how long it is must not say what it is. */
const AS_LONG_AS = 4096
const padded = (text: string): string => text + ' '.repeat((AS_LONG_AS - (Buffer.byteLength(text) % AS_LONG_AS)) % AS_LONG_AS)

const Sealed = z.object({ digest: z.string(), choices: z.array(z.string()), written: z.array(z.string()) })

/** Whether it can be sent, changed, or taken back still: before anybody has a ballot on it at the meeting, and before anything became of it. */
export const isOpenFromHome = ({ meeting, items, motions, ballots: all }: Pick<Held, 'meeting' | 'items' | 'motions' | 'ballots'>, id: string): boolean => {
  const item = items.find((one) => one.id === id)
  if (!item || item.state !== 'on' || item.outcome !== null || meeting.noticedAt === null) return false
  if (meeting.state !== 'planned' && meeting.state !== 'noticed' && meeting.state !== 'gathering' && meeting.state !== 'inSession') return false
  return !all.some((one) => one.state !== 'dropped' && (one.election === id || motions.some((motion) => motion.id === one.motion && motion.item === id)))
}

export interface FromHome {
  account: string
  item: string
  /** What it was on when they looked, so that nobody votes on other words than they read. */
  digest: string
  /** Null takes it back. */
  picks: Picks | null
}

/** Keep what somebody votes from home, in place of what they sent before. Whether the documents have that is asked first. */
export const sendFromHome = async (site: Site, code: string, { account, item, digest, picks }: FromHome, { version }: { version?: string | null } = {}): Promise<{ wrong: WrongPicks } | undefined> => {
  const { tenant } = site
  try {
    return await (await db()).transaction(async (tx) => {
      const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
      if (!meeting) throw new NotDone('gone')
      const held = await heldIn(tx, meeting)
      const mine = held.attendees.find((one) => one.account === account)
      if (!mine?.votes) throw new NotDone('no-vote')
      if (!isOpenFromHome(held, item)) throw new NotDone('not-from-home')
      if (picks === null) {
        await tx.delete(sealedBallots).where(and(eq(sealedBallots.tenant, tenant), eq(sealedBallots.item, item), eq(sealedBallots.person, mine.id)))
        return undefined
      }
      if (digestOn(held, item, version) !== digest) throw new NotDone('moved-on')
      const its = held.elections.find(({ id }) => id === item)
      const standing = held.candidates.filter((one) => one.election === item)
      const counting = countingFor(its ? { seats: its.seats, choices: standing.map(({ id, name }) => ({ id, name })), motion: null } : { seats: 1, choices: [{ id: 'yes', name: 'yes' }, { id: 'no', name: 'no' }], motion: item }, picks, held.attendees)
      if ('wrong' in counting) return counting
      const sealed = await seal(getConfig().secrets, PURPOSE, tenant, padded(JSON.stringify({ digest, ...picks })))
      await tx.insert(sealedBallots).values({ tenant, item, person: mine.id, sealed }).onConflictDoUpdate({ target: [sealedBallots.tenant, sealedBallots.item, sealedBallots.person], set: { sealed } })
      return undefined
    })
  } catch (error) {
    if (error instanceof NotDone) throw error
    throw new Error('A ballot from home could not be kept', { cause: withoutValues(error) })
  }
}

/** Who has sent one for something and still has a vote, by their rows among the attendees: for them, and by how many for whoever keeps the meeting. */
export const sentFromHome = async (tenant: string, item: string): Promise<string[]> =>
  (
    await (await db())
      .select({ person: sealedBallots.person })
      .from(sealedBallots)
      .innerJoin(attendees, and(eq(attendees.tenant, sealedBallots.tenant), eq(attendees.id, sealedBallots.person)))
      .where(and(eq(sealedBallots.tenant, tenant), eq(sealedBallots.item, item), eq(attendees.votes, true)))
      .orderBy(asc(sealedBallots.person))
  ).map(({ person }) => person)

/** What on the agenda somebody voted on from home who isn't here, and nobody has opened: it is not counted once the meeting is over. */
export const unopenedFromHome = async (database: Pick<Transaction, 'select'>, { meeting, items, attendees }: Pick<Held, 'meeting' | 'items' | 'attendees'>): Promise<string[]> => {
  const open = items.filter(({ state, outcome }) => state === 'on' && outcome === null).map(({ id }) => id)
  if (open.length === 0) return []
  const rows = await database.select({ item: sealedBallots.item, person: sealedBallots.person }).from(sealedBallots).where(and(eq(sealedBallots.tenant, meeting.tenant), inArray(sealedBallots.item, open)))
  const away = new Set(attendees.filter((one) => one.votes && !isThere(one)).map(({ id }) => id))
  return open.filter((id) => rows.some(({ item, person }) => item === id && away.has(person)))
}

/** Once nobody can take it back any more that a meeting is over, what was sent from home to it is good for nothing. */
export const forgetUnopened = async (now = new Date()): Promise<void> => {
  const database = await db()
  const over = database
    .select({ id: items.id })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, sealedBallots.tenant), eq(items.id, sealedBallots.item), eq(meetings.state, 'adjourned'), lte(meetings.adjournedAt, new Date(now.getTime() - LAST_WORD_MS))))
  await database.delete(sealedBallots).where(exists(over))
}

const itemOf = (held: Pick<Held, 'motions'>, { election, motion }: Pick<Ballot, 'election' | 'motion'>): string | null => {
  const its = motion === null ? undefined : held.motions.find(({ id }) => id === motion)
  // Something else about it, as to send it to a committee, is not what anybody voted on from home.
  return election ?? (its?.isItems && isMain(its.kind) ? its.item : null)
}

/** What somebody sent, if it can be read, and is still what is voted on. A name that was added since spoils nothing; one that they picked and that is gone does. */
const opened = async (sealed: string, held: Held, ballot: Ballot, people: readonly Attendee[]): Promise<Counting[] | undefined> => {
  const text = await unseal(getConfig().secrets, PURPOSE, ballot.tenant, sealed).catch(() => undefined)
  if (text === undefined) return undefined
  const read = Sealed.safeParse(JSON.parse(text))
  if (!read.success || read.data.digest !== ballot.digest) return undefined
  const known = new Set(ballot.choices.map(({ id }) => id))
  if (read.data.choices.some((id) => !known.has(id))) return undefined
  const counting = countingFor(ballot, read.data, people, (id) => held.candidates.find((one) => one.id === id)?.account)
  return 'wrong' in counting ? undefined : counting
}

const inNoOrder = (those: readonly Counting[][]): Counting[] => those.flat().sort((one, other) => (one.choice < other.choice ? -1 : one.choice > other.choice ? 1 : 0))

/**
 * As a ballot is opened: what somebody sent who is there, or has no vote any
 * more, is thrown away as it is, one that is on other words doesn't count, and
 * whoever sent one of the rest has voted. What those are is not in any count until the others are.
 * Of raised hands everybody in the room knows how many there were, so those
 * from home would be no secret: it is not held that way where there are any.
 */
export const openFromHome = async (tx: Transaction, held: Held, ballot: Ballot): Promise<Absentee | null> => {
  const item = itemOf(held, ballot)
  if (item === null) return null
  const { tenant } = ballot
  const all = await tx.select().from(sealedBallots).where(and(eq(sealedBallots.tenant, tenant), eq(sealedBallots.item, item))).orderBy(asc(sealedBallots.person)).for('update')
  if (all.length === 0) return null
  const isOf = (is: (one: Attendee) => boolean) => all.filter(({ person }) => held.attendees.some((one) => one.id === person && is(one)))
  const [there, gone] = [isOf((one) => one.votes && isThere(one)), isOf((one) => !one.votes)]
  const unread = [...there, ...gone].map(({ person }) => person)
  if (unread.length > 0) await tx.delete(sealedBallots).where(and(eq(sealedBallots.tenant, tenant), eq(sealedBallots.item, item), inArray(sealedBallots.person, unread)))
  const rest = all.filter(({ person }) => !unread.includes(person))
  const read = await Promise.all(rest.map(async (row) => ({ person: row.person, votes: await opened(row.sealed, held, ballot, held.attendees) })))
  const counted = read.filter(({ votes }) => votes !== undefined)
  if (counted.length > 0 && ballot.method === 'hands') throw new NotDone('sent-from-home')
  if (counted.length > 0) await tx.insert(ballotTurns).values(counted.map(({ person }) => ({ tenant, ballot: ballot.id, person, how: 'absentee' as const })))
  const came: Absentee = { counted: counted.length > 0, there: there.length > 0, changed: rest.length > counted.length }
  await tx.update(ballots).set({ absentee: came }).where(and(eq(ballots.tenant, tenant), eq(ballots.id, ballot.id)))
  return came
}

/**
 * What those from home voted, in the order of what was picked, for whoever adds
 * it to the rest and writes down the sum alone. A count of slips can be put
 * right with them again; not once it was declared, as they are gone by then.
 */
export const votesFromHome = async (tx: Transaction, held: Held, ballot: Ballot): Promise<Counting[]> => {
  if (!ballot.absentee?.counted) return []
  const item = itemOf(held, ballot)
  const those = held.turns.filter((one) => one.ballot === ballot.id && one.how === 'absentee').map(({ person }) => person)
  const rows = item === null || those.length === 0 ? [] : await tx.select().from(sealedBallots).where(and(eq(sealedBallots.tenant, ballot.tenant), eq(sealedBallots.item, item), inArray(sealedBallots.person, those)))
  const votes = (await Promise.all(rows.map(({ sealed }) => opened(sealed, held, ballot, held.attendees)))).filter((one) => one !== undefined)
  if (votes.length === 0 || votes.length < those.length) throw new NotDone('home-gone')
  return inNoOrder(votes)
}

/** Whether they are there still, for a count of slips to be put right with them. */
export const isHomeGone = async (held: Held, ballot: Ballot): Promise<boolean> => {
  const item = itemOf(held, ballot)
  return ballot.absentee?.counted === true && (item === null || (await sentFromHome(ballot.tenant, item)).length === 0)
}

/** Once it is declared nobody needs them any more. */
export const forgetFromHome = async (tx: Transaction, held: Held, ballot: Ballot): Promise<void> => {
  const item = itemOf(held, ballot)
  if (item !== null) await tx.delete(sealedBallots).where(and(eq(sealedBallots.tenant, ballot.tenant), eq(sealedBallots.item, item)))
}
