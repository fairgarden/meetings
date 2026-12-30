import type { Takes } from './motions.ts'

/**
 * How a vote is taken, what of it is written down, and what comes of it.
 *
 * Robert's Rules has a count taken where the result is in doubt, or somebody
 * has one ordered, and in the minutes only where there was one. So a voice vote
 * is adopted or lost, and has no numbers.
 */

export const METHODS = ['consent', 'voice', 'hands', 'standing', 'counted', 'roll-call', 'ballot'] as const
export type Method = (typeof METHODS)[number]
export const isMethod = (value: unknown): value is Method => (METHODS as readonly unknown[]).includes(value)

/** Whether a vote taken this way has numbers, which then go in the minutes. */
export const isCounted = (method: Method): boolean => method === 'counted' || method === 'roll-call' || method === 'ballot'

/**
 * How the chair takes a vote unless there is a reason to do otherwise: by
 * voice, or by hands where few enough are there to see them all. Two-thirds
 * can't be heard, so those stand, or raise their hands.
 */
export const usualMethod = (takes: Takes, small: boolean): Method => (small ? 'hands' : takes === 'majority' || takes === 'ruling-stands' ? 'voice' : 'standing')

export interface Count {
  for: number
  against: number
}

export interface About {
  /** Whether every member was told beforehand that this would be proposed. */
  told?: boolean
  /** How many members there are who may vote, here or not. */
  voters?: number
}

/** Whether a vote is so many: undefined where it isn't decided by one. */
export const passes = (takes: Takes, { for: yes, against: no }: Count, { told = false, voters }: About = {}): boolean | undefined => {
  switch (takes) {
    case 'majority':
      return yes > no
    case 'two-thirds':
      return yes > 0 && yes >= 2 * no
    case 'more-if-untold':
      return (told && yes > no) || (yes > 0 && yes >= 2 * no) || (voters !== undefined && yes * 2 > voters)
    // A tie leaves the chair's ruling as it is.
    case 'ruling-stands':
      return yes >= no
    // It is taken up, or gone on with, unless two-thirds are against that.
    case 'considered':
    case 'unless-set-aside':
      return no === 0 || no < 2 * yes
    default:
      return undefined
  }
}

/**
 * Whether the chair's own vote would change what comes of it. At a meeting that
 * is no small board, a chair who is a member votes only then, or by ballot.
 */
export const chairWouldDecide = (takes: Takes, count: Count, about: About = {}): boolean => {
  const now = passes(takes, count, about)
  return now !== undefined && (passes(takes, { ...count, for: count.for + 1 }, about) !== now || passes(takes, { ...count, against: count.against + 1 }, about) !== now)
}

/** The fewest who can be there for the meeting to decide anything, where the documents don't say: more than half. */
export const usualQuorum = (voters: number): number => Math.floor(voters / 2) + 1

/** The fewest votes for something, of so many cast. */
export const neededOf = (takes: Takes, cast: number): number | undefined =>
  takes === 'majority' ? Math.floor(cast / 2) + 1 : takes === 'two-thirds' ? Math.max(1, Math.ceil((cast * 2) / 3)) : undefined
