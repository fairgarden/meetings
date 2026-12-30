import { NotDone } from '../not-done.ts'
import { chairWouldDecide, type Count } from '../order/votes.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { answersTo, countOf, isOfficer, quorumOf, takesOf, votersOf, type Held, type HeldMotion } from './held.ts'
import { comesOf, mayChairVote, type Comes, type Present } from './rules.ts'

/** What comes of a count, as the documents have it, and whether that is still so by the time it is written down. */

/** Who is there, as the documents ask for it. */
export const presentAt = (held: Held): Present => ({ body: held.meeting.body, voters: held.attendees.filter(({ votes }) => votes).length, present: votersOf(held).length, quorum: quorumOf(held, isOfficer)?.enough !== false })

/** What a count comes to, and whether the chair, who has not voted, would change that. */
export interface Counted extends Comes {
  /** It is a tie, or one vote short, and the chair may vote. */
  chair: boolean
}
export const countedAt = async ({ site }: { site: Site }, held: Held, motion: HeldMotion, count: Count): Promise<Counted | undefined> => {
  const there = presentAt(held)
  const takes = takesOf(held, motion)
  const comes = await comesOf(site, there, { kind: motion.kind, takes, told: motion.told, count })
  if (!comes) return undefined
  // By name everybody was called, the chair last. Otherwise a chair who is a member votes where that decides it.
  const votes = held.attendees.some(({ account, votes: hasVote }) => account !== null && account === held.meeting.chair && hasVote)
  const wouldDecide = votes && motion.method !== 'roll-call' && motion.method !== 'ballot' && count.for + count.against < there.present && chairWouldDecide(takes, count, { told: motion.told, voters: there.voters })
  return { ...comes, chair: wouldDecide && (await mayChairVote(site, count.for === count.against)) }
}

/** How a vote by name stands, as the page has it that somebody declares it from. */
export const rollSeen = (held: Pick<Held, 'votes'>, motion: string): string => {
  const { for: inFavor, against, abstained } = countOf(answersTo(held, motion).values())
  return [inFavor, against, abstained].join('-')
}

/**
 * The documents are asked before the meeting is held, as nobody waits for them
 * while holding it, and what they were asked about can be other by then.
 * `basis` is all of that: whoever declares then looks at what is there now,
 * and declares again.
 */
export const stillSo = (basis: (held: Held) => unknown, was: Held): ((held: Held) => void) => {
  const before = basis(was)
  return (held) => {
    if (!isSame(before, basis(held))) throw new NotDone('counts-changed')
  }
}
