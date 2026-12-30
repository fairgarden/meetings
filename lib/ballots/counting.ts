import { and, eq } from 'drizzle-orm'
import type { Transaction } from '../db.ts'
import type { TellersCount } from '../live/balloting.ts'
import { ballotAt } from '../live/balloting.ts'
import type { Ballot, Held } from '../live/held.ts'
import { countsOf, turnsOf } from '../live/holding.ts'
import { ballotCounts, ballots, ballotTurns, devices } from '../schema.ts'
import { forgetFromHome, votesFromHome } from './absentee.ts'
import { addToCount, writtenAs, type Counting } from './casting.ts'
import { BLANK, NOT_COUNTED } from './kinds.ts'

/** What goes with a ballot that is closed, declared, or dropped, in the same transaction as that. */

const ofBallot = (table: typeof ballotCounts | typeof ballotTurns | typeof devices, tenant: string, ballot: string) => and(eq(table.tenant, tenant), eq(table.ballot, ballot))

/**
 * A ballot is closed: what was sent from home is in the count from here on, what
 * it came to is written on it, and who voted and what was voted are both written
 * anew, in the order of the people and of the choices, so that the order they
 * came in is nowhere any more.
 */
export const closed = async (tx: Transaction, is: Held, id: string): Promise<void> => {
  const ballot = ballotAt(is, id)
  const { tenant } = ballot
  await addToCount(tx, ballot, await votesFromHome(tx, is, ballot))
  const [turns, counts] = [await turnsOf(tx, tenant, [id]), await countsOf(tx, tenant, [id])]
  await tx.delete(ballotTurns).where(ofBallot(ballotTurns, tenant, id))
  await tx.delete(ballotCounts).where(ofBallot(ballotCounts, tenant, id))
  if (turns.length > 0) await tx.insert(ballotTurns).values(turns.map((one) => ({ tenant, ...one })))
  if (counts.length > 0) await tx.insert(ballotCounts).values(counts.map((one) => ({ tenant, ...one })))
  await tx.delete(devices).where(ofBallot(devices, tenant, id))
  const blank = counts.find(({ choice }) => choice === BLANK)?.votes ?? 0
  await tx.update(ballots).set({ blank, notCounted: 0, cast: turns.length - blank }).where(and(eq(ballots.tenant, tenant), eq(ballots.id, id)))
}

const whoIs = ({ attendees, candidates }: Pick<Held, 'attendees' | 'candidates'>, ballot: Pick<Ballot, 'choices'>, name: string): Counting =>
  writtenAs(ballot, name, attendees, (candidate) => candidates.find(({ id }) => id === candidate)?.account)

/** A tellers' count in which a name that was written on a slip, and is that of somebody who stands, is a vote for them. */
export const withNames = (held: Pick<Held, 'attendees' | 'candidates'>, ballot: Pick<Ballot, 'choices'>, count: TellersCount): TellersCount => {
  const votes = { ...count.votes }
  const written = count.written.filter(({ name, votes: many }) => {
    const { choice } = whoIs(held, ballot, name)
    if (!ballot.choices.some(({ id }) => id === choice)) return true
    votes[choice] = (votes[choice] ?? 0) + many
    return false
  })
  return { ...count, votes, written }
}

/** The tellers' count is in, with what was sent from home beside it. */
export const counted = async (tx: Transaction, is: Held, id: string, { blank, notCounted, votes, written }: TellersCount): Promise<void> => {
  const ballot = ballotAt(is, id)
  const { tenant, choices } = ballot
  const all = new Map<string, { choice: string; name: string | null; votes: number }>()
  const add = ({ choice, name }: Counting, many: number) => {
    if (many > 0) all.set(choice, { choice, name, votes: (all.get(choice)?.votes ?? 0) + many })
  }
  for (const { id: choice } of choices) add({ choice, name: null }, votes[choice] ?? 0)
  for (const { name, votes: many } of written) add(whoIs(is, ballot, name), many)
  add({ choice: BLANK, name: null }, blank)
  add({ choice: NOT_COUNTED, name: null }, notCounted)
  const home = await votesFromHome(tx, is, ballot)
  for (const one of home) add(one, 1)
  await tx.delete(ballotCounts).where(ofBallot(ballotCounts, tenant, id))
  const rows = [...all.values()].sort((one, other) => (one.choice < other.choice ? -1 : 1))
  if (rows.length > 0) await tx.insert(ballotCounts).values(rows.map((one) => ({ tenant, ballot: id, ...one })))
  const fromHome = is.turns.filter((one) => one.ballot === id && one.how === 'absentee').length
  const blankFromHome = home.filter(({ choice }) => choice === BLANK).length
  await tx
    .update(ballots)
    .set({ cast: (ballot.cast ?? 0) + fromHome - blankFromHome, blank: (ballot.blank ?? 0) + blankFromHome })
    .where(and(eq(ballots.tenant, tenant), eq(ballots.id, id)))
}

/** It went wrong: nothing of what was voted stays, nor of who did. */
export const dropped = async (tx: Transaction, is: Held, id: string): Promise<void> => {
  const { tenant } = ballotAt(is, id)
  for (const table of [ballotCounts, ballotTurns, devices]) await tx.delete(table).where(ofBallot(table, tenant, id))
}

/** What came of it is said: what was sent from home goes, and who voted, and where, is nobody's business any more. */
export const declared = async (tx: Transaction, is: Held, id: string): Promise<void> => {
  const ballot = ballotAt(is, id)
  await forgetFromHome(tx, is, ballot)
  await tx.delete(ballotTurns).where(ofBallot(ballotTurns, ballot.tenant, id))
}
