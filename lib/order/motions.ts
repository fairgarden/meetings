/**
 * The motions there are, as Robert's Rules of Order Newly Revised (12th
 * edition) has them: which can be made while another is pending, what each
 * needs, and what vote it takes. In data, and in no words: what each is called,
 * and what it is for, is with the pages.
 *
 * It is what an organization goes by where its documents say nothing else.
 * What takes more votes there, as a change to the bylaws, is the documents' to
 * say: see `policy.ts`.
 *
 * Free of other imports, as everything in this folder is: a browser has it too.
 */

/**
 * What it takes:
 *
 * - `majority`: more votes for it than against it. A tie loses.
 * - `two-thirds`: at least twice as many for it as against it.
 * - `more-if-untold`: a majority where every member was told beforehand;
 *   without that two-thirds, or a majority of all the members there are.
 * - `ruling-stands`: the question is whether the chair's ruling stands. It does
 *   unless more vote against it, so with a tie as well.
 * - `considered`: the question is whether to take something up at all. It is,
 *   unless two-thirds are against that.
 * - `unless-set-aside`: it is done because somebody asked, unless two-thirds
 *   would rather not.
 * - `demand`: it is done because somebody asked.
 * - `chair`: the chair decides, or answers.
 */
export type Takes = 'majority' | 'two-thirds' | 'more-if-untold' | 'ruling-stands' | 'considered' | 'unless-set-aside' | 'demand' | 'chair'

/**
 * - `main` brings business before the meeting.
 * - `subsidiary` does something with the motion that is pending.
 * - `privileged` has nothing to do with it, and can't wait.
 * - `incidental` is about how the meeting is held.
 * - `again` brings back something that was dealt with.
 */
export type MotionClass = 'main' | 'subsidiary' | 'privileged' | 'incidental' | 'again'

export interface MotionRules {
  class: MotionClass
  /** Which goes first: while one is pending, only a higher one can be made. Only those that have an order have one, and all that can be done with a main motion can be done with whatever else has 1. */
  rank?: number
  /** Whether somebody else has to say that it is worth taking up. Not on a small board. */
  second: boolean
  /** Whether people can speak to it: `as-applied` where that is so of the motion it is about. */
  debate: boolean | 'as-applied'
  amend: boolean
  takes: Takes
  /** Whether it can be made while somebody is speaking. */
  interrupts: boolean
  /** Whether it can be done with too few there to decide anything. */
  withoutQuorum: boolean
  /**
   * Whether the minutes have it: always; only where it was adopted; or not,
   * unless whoever writes them finds that the rest makes no sense without it.
   */
  minutes: 'always' | 'adopted' | 'no'
}

const rules = (given: Partial<MotionRules> & Pick<MotionRules, 'class' | 'takes'>): MotionRules => ({
  second: true,
  debate: false,
  amend: false,
  interrupts: false,
  withoutQuorum: false,
  minutes: 'no',
  ...given,
})

export const MOTIONS = {
  main: rules({ class: 'main', rank: 1, debate: true, amend: true, takes: 'majority', minutes: 'always' }),

  'postpone-indefinitely': rules({ class: 'subsidiary', rank: 2, debate: true, takes: 'majority', minutes: 'adopted' }),
  amend: rules({ class: 'subsidiary', rank: 3, debate: 'as-applied', amend: true, takes: 'majority', minutes: 'adopted' }),
  refer: rules({ class: 'subsidiary', rank: 4, debate: true, amend: true, takes: 'majority', minutes: 'adopted' }),
  postpone: rules({ class: 'subsidiary', rank: 5, debate: true, amend: true, takes: 'majority', minutes: 'adopted' }),
  'limit-debate': rules({ class: 'subsidiary', rank: 6, amend: true, takes: 'two-thirds' }),
  'close-debate': rules({ class: 'subsidiary', rank: 7, takes: 'two-thirds' }),
  table: rules({ class: 'subsidiary', rank: 8, takes: 'majority', minutes: 'adopted' }),

  'orders-of-the-day': rules({ class: 'privileged', rank: 9, second: false, takes: 'unless-set-aside', interrupts: true }),
  privilege: rules({ class: 'privileged', rank: 10, second: false, takes: 'chair', interrupts: true }),
  recess: rules({ class: 'privileged', rank: 11, amend: true, takes: 'majority', withoutQuorum: true, minutes: 'adopted' }),
  adjourn: rules({ class: 'privileged', rank: 12, takes: 'majority', withoutQuorum: true, minutes: 'adopted' }),
  'fix-time': rules({ class: 'privileged', rank: 13, amend: true, takes: 'majority', withoutQuorum: true, minutes: 'adopted' }),

  'point-of-order': rules({ class: 'incidental', second: false, takes: 'chair', interrupts: true, withoutQuorum: true, minutes: 'always' }),
  appeal: rules({ class: 'incidental', debate: 'as-applied', takes: 'ruling-stands', interrupts: true, minutes: 'always' }),
  'suspend-rules': rules({ class: 'incidental', takes: 'two-thirds', minutes: 'adopted' }),
  'object-to-considering': rules({ class: 'incidental', second: false, takes: 'considered', interrupts: true, minutes: 'always' }),
  'divide-question': rules({ class: 'incidental', amend: true, takes: 'majority' }),
  'by-paragraph': rules({ class: 'incidental', amend: true, takes: 'majority' }),
  'divide-assembly': rules({ class: 'incidental', second: false, takes: 'demand', interrupts: true, withoutQuorum: true }),
  'how-to-vote': rules({ class: 'incidental', amend: true, takes: 'majority' }),
  'close-nominations': rules({ class: 'incidental', amend: true, takes: 'two-thirds' }),
  withdraw: rules({ class: 'incidental', second: false, takes: 'majority', interrupts: true }),
  inquiry: rules({ class: 'incidental', second: false, takes: 'chair', interrupts: true, withoutQuorum: true }),

  'take-from-table': rules({ class: 'again', takes: 'majority', minutes: 'always' }),
  rescind: rules({ class: 'again', rank: 1, debate: true, amend: true, takes: 'more-if-untold', minutes: 'always' }),
  'change-adopted': rules({ class: 'again', rank: 1, debate: true, amend: true, takes: 'more-if-untold', minutes: 'always' }),
  'discharge-committee': rules({ class: 'again', rank: 1, debate: true, amend: true, takes: 'more-if-untold', minutes: 'always' }),
  reconsider: rules({ class: 'again', debate: 'as-applied', takes: 'majority', minutes: 'always' }),
} as const satisfies Record<string, MotionRules>

export type MotionKind = keyof typeof MOTIONS
export const MOTION_KINDS = Object.keys(MOTIONS) as MotionKind[]
export const isMotionKind = (value: unknown): value is MotionKind => typeof value === 'string' && Object.hasOwn(MOTIONS, value)
export const rulesOf = (kind: MotionKind): MotionRules => MOTIONS[kind]

/** About a dozen: how many can be there for a board or a committee to go by the simpler rules. */
export const SMALL_BOARD = 12

/**
 * Whether a meeting goes by the rules for small boards: of a board or a
 * committee, never of the whole membership, however few of them came. Its
 * documents can say that it never does.
 */
export const isSmallBoard = ({ body, present, allowed = true }: { body: string; present: number; allowed?: boolean }): boolean => allowed && body !== 'membership' && present <= SMALL_BOARD

/** Whether somebody has to second it at this meeting. What a committee of two or more brings to it needs none. */
export const needsSecond = (kind: MotionKind, { small, fromCommittee = false }: { small: boolean; fromCommittee?: boolean }): boolean => MOTIONS[kind].second && !small && !fromCommittee
