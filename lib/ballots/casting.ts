import { and, eq, sql } from 'drizzle-orm'
import { db, type Transaction } from '../db.ts'
import { votesOn } from '../live/balloting.ts'
import { personNamed } from '../live/electing.ts'
import type { Ballot, BallotCount } from '../live/held.ts'
import { withoutValues } from '../log.ts'
import type { Attendee } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { attendees, ballotCounts, ballots, ballotTurns, meetings } from '../schema.ts'
import { BLANK, PERSON, WRITTEN, type Picks } from './kinds.ts'

/**
 * How a vote comes in. Nobody but whoever casts it ever knows what it was: it
 * is one more in the count of what they picked, and a row that says that they
 * have voted, which has no time and nothing of what. Both are written in one
 * transaction that holds the meeting's row, so that nobody votes twice, however
 * often and from wherever it is sent, and nothing is ever half there.
 *
 * Nothing in here is logged, and an error says nothing of what was sent.
 */

/** What is wrong with a ballot as somebody filled it in. */
export type WrongPicks = 'too-many' | 'same-twice'

/** One more in the count of each of these. */
export type Counting = Pick<BallotCount, 'choice' | 'name'>

const MOST_NAME = 120
/** Two who write the same name, in whichever case and with whichever spaces, write one. */
const plain = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en')

/** Who a name is that somebody wrote: whoever stands, by the account they have or by what they are called; whoever else is on the list, where one person alone is called that; or the name. */
export const writtenAs = ({ choices }: Pick<Ballot, 'choices'>, name: string, people: readonly Attendee[], accountOf: (candidate: string) => string | null | undefined = () => undefined): Counting => {
  const person = personNamed(people, name)
  const standing = choices.find((one) => (person?.account != null && accountOf(one.id) === person.account) || plain(one.name) === plain(person?.name ?? name))
  return standing ? { choice: standing.id, name: null } : person ? { choice: `${PERSON}${person.id}`, name: person.name } : { choice: `${WRITTEN}${plain(name)}`, name }
}

/** What is counted for what somebody picked: a name that they wrote is whoever it is, where one person alone on the list is called that. */
export const countingFor = ({ seats, choices, motion }: Pick<Ballot, 'seats' | 'choices' | 'motion'>, picks: Picks, people: readonly Attendee[], accountOf?: (candidate: string) => string | null | undefined): Counting[] | { wrong: WrongPicks } => {
  const known = new Set(choices.map(({ id }) => id))
  if (picks.choices.some((id) => !known.has(id)) || (motion !== null && picks.written.length > 0)) throw new NotDone('moved-on')
  const written = picks.written
    .map((name) => name.trim().slice(0, MOST_NAME))
    .filter((name) => name !== '')
    .map((name) => writtenAs({ choices }, name, people, accountOf))
  const all = [...picks.choices.map((choice): Counting => ({ choice, name: null })), ...written]
  if (all.length > seats) return { wrong: 'too-many' }
  if (new Set(all.map(({ choice }) => choice)).size !== all.length) return { wrong: 'same-twice' }
  return all.length === 0 ? [{ choice: BLANK, name: null }] : all
}

/** One more for each of them. */
export const addToCount = async (tx: Transaction, { tenant, id: ballot }: Pick<Ballot, 'tenant' | 'id'>, those: readonly Counting[]): Promise<void> => {
  for (const { choice, name } of those) {
    await tx
      .insert(ballotCounts)
      .values({ tenant, ballot, choice, name, votes: 1 })
      .onConflictDoUpdate({ target: [ballotCounts.tenant, ballotCounts.ballot, ballotCounts.choice], set: { votes: sql`${ballotCounts.votes} + 1` } })
  }
}

/** The ballot and the meeting it is at, both held: in the same order as whatever else is done at a meeting. */
const heldFor = async (tx: Transaction, { tenant }: { tenant: string }, code: string, id: string): Promise<Ballot> => {
  await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
  const [ballot] = await tx.select().from(ballots).where(and(eq(ballots.tenant, tenant), eq(ballots.id, id), eq(ballots.meeting, code)))
  if (!ballot) throw new NotDone('gone')
  if (ballot.state !== 'open') throw new NotDone('ballot-closed')
  return ballot
}

export interface Voting {
  /** Whose vote it is, by their row among the attendees. */
  person: string
  how: 'own' | 'passed'
  picks: Picks
  /** Who a candidate is, by the account they have: for a name that somebody wrote who stands already. */
  accountOf?: (candidate: string) => string | null | undefined
}

/**
 * Count a vote, once. `with` is what has to be so in the same transaction: the
 * device that goes round has given its turn. Throws `NotDone`: `already-voted`
 * is for whoever sends it again, by a double press or from another device.
 */
export const cast = async (site: { tenant: string }, code: string, id: string, { person, how, picks, accountOf }: Voting, besides?: (tx: Transaction) => Promise<void>): Promise<{ wrong: WrongPicks } | undefined> => {
  const { tenant } = site
  try {
    return await (await db()).transaction(async (tx) => {
      const ballot = await heldFor(tx, site, code, id)
      const people = await tx.select().from(attendees).where(and(eq(attendees.tenant, tenant), eq(attendees.meeting, code)))
      const whose = people.find((one) => one.id === person)
      const where = whose && votesOn(ballot, whose)
      if (!where) throw new NotDone('no-vote')
      const [voted] = await tx.select({ person: ballotTurns.person }).from(ballotTurns).where(and(eq(ballotTurns.tenant, tenant), eq(ballotTurns.ballot, id), eq(ballotTurns.person, person)))
      if (voted) throw new NotDone('already-voted')
      if (where !== how) throw new NotDone(where === 'passed' ? 'on-the-device' : 'on-their-own')
      const counting = countingFor(ballot, picks, people, accountOf)
      if ('wrong' in counting) return counting
      await besides?.(tx)
      await tx.insert(ballotTurns).values({ tenant, ballot: id, person, how })
      await addToCount(tx, ballot, counting)
      await tx.update(meetings).set({ revision: sql`${meetings.revision} + 1` }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
      return undefined
    })
  } catch (error) {
    if (error instanceof NotDone) throw error
    // What the database says of it has what was sent in it.
    throw new Error('A vote could not be counted, and nothing of it was kept', { cause: withoutValues(error) })
  }
}
