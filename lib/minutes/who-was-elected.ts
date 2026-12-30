import { NotTaken } from '../acting.ts'
import { comesOfElection, wayFor } from '../ballots/serving.ts'
import { electionAt, onListAs, wereElected } from '../live/electing.ts'
import type { Ballot, Held } from '../live/held.ts'
import type { Site } from '../site.ts'
import { ballotsOf, keyOf, onBallot, putElectionRight, votesOn, type ElectionPutRight } from './correcting.ts'

/**
 * Who was elected, as an election is put right after the meeting. Where people
 * voted, it follows from the last ballot, as it does at the meeting itself: by
 * what the documents say is enough today, and else by the book. Nobody can say that
 * somebody has a position whom the votes don't give it to: then the votes are
 * what is wrong, and those are put right. Where nobody voted, as one stood
 * alone, whoever puts it right says who it was.
 */

/** What somebody says is right of an election. `who` is left out where they voted on it: then it is only looked at whether that is so. */
export type ElectionSaid = Omit<ElectionPutRight, 'who'> & Partial<Pick<ElectionPutRight, 'who'>>

/** That, with who was elected by it. */
export type ElectionCame = ElectionPutRight & { /** The documents could not be read, so it is by the book. */ unread?: true }

const isSameOf = (one: readonly string[], other: readonly string[]): boolean => one.length === other.length && one.every((id) => other.includes(id))

/** Whoever was written in on a ballot and nobody nominated, by the ballots' own names for them: nobody has said whether they may serve. */
export const writtenIn = (held: Held, election: string): { choice: string; name: string }[] => {
  const all = ballotsOf(held, election).flatMap((ballot) => votesOn(held, ballot).map(({ choice }) => ({ choice, called: onBallot(held, ballot, choice)! })))
  return [...new Map(all.filter(({ called }) => !onListAs(held, election, called)).map(({ choice, called }) => [choice, { choice, name: called.name }])).values()]
}

/** The ballots on which some votes are others than they were. */
const recountedOf = (is: Held, was: Held, ballots: readonly Ballot[]): Ballot[] =>
  ballots.filter((ballot) => {
    const [now, before] = [is, was].map((held) => new Map(votesOn(held, ballot).flatMap((one) => (one.votes > 0 ? [[keyOf(one), one.votes] as const] : []))))
    return now.size !== before.size || [...now].some(([key, votes]) => before.get(key) !== votes)
  })

/**
 * What somebody says is right of an election, with who was elected by that.
 * Refused where they say that somebody else was. `record` is the meeting as it
 * is written down, and `asBefore` how it was at other times: the first of those
 * that has the same votes has who was elected by them, and else the first is
 * what they are other than.
 */
export const heldToBallots = async (site: Site, record: Held, id: string, { who, votes, may = {} }: ElectionSaid, { asBefore = [record] }: { asBefore?: readonly Held[] } = {}): Promise<ElectionCame> => {
  const ballots = ballotsOf(record, id)
  const [written, declined] = [wereElected(record, id).map((one) => one.id), wereElected(record, id).filter(({ takes }) => takes === 'no').map((one) => one.id)]
  // Whoever said no was elected all the same, and it is not for anybody else to say that they weren't.
  const said = who && [...new Set([...who, ...declined])]
  if (ballots.length === 0) return { who: said ?? written, votes: {} }
  const is = putElectionRight(record, id, { who: written, votes })
  const before = asBefore.find((then) => recountedOf(is, then, ballots).length === 0) ?? asBefore[0]
  const were = wereElected(before, id)
  const recounted = recountedOf(is, before, ballots)
  let now = were.map((one) => one.id)
  let isUnread = false
  if (recounted.length > 0) {
    const way = await wayFor(site, electionAt(record, id).position)
    // Nobody votes with too few there, so there were enough.
    const comesOf = (held: Held, ballot: Ballot) => comesOfElection(site, held, held.ballots.find((one) => one.id === ballot.id)!, way, may, true)
    for (const ballot of recounted) {
      const { elected, tally, again, unread } = await comesOf(is, ballot)
      isUnread ||= unread === true
      const lines = elected.map((choice) => tally.find((one) => one.id === choice)!)
      const unknown = lines.find((one) => !one.candidate && !onListAs(is, id, one) && may[one.id] === undefined)
      if (unknown) throw new NotTaken({ [`may:${unknown.id}`]: 'needs-may' })
      const came = lines.map((one) => onListAs(is, id, one)?.id ?? one.id)
      const by = were.filter(({ round, how }) => round === ballot.round && how !== 'declared').map((one) => one.id)
      const isLast = ballot === ballots.at(-1) && !were.some(({ how, round }) => how === 'declared' && round! > ballot.round)
      // Whoever was voted on after that was so by what this one came to.
      if (!isLast && (!isSameOf(came, by) || !isSameOf(again, (await comesOf(before, ballot)).again))) throw new NotTaken('came-earlier')
      now = [...now.filter((one) => !by.includes(one)), ...came]
    }
  }
  if (said && !isSameOf(said, now)) throw new NotTaken({ elected: 'came-elected' })
  return { who: now, votes, ...(isUnread ? { unread: true } : {}) }
}
