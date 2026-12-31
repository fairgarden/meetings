/**
 * What a vote can be about, by the names that the documents' own policies have
 * for it: several of them can hold at once, and it has to be enough for all of
 * those. Free of imports: the tables have these.
 */

/**
 * - `decision`: it decides something, as most of them do.
 * - `again`: it goes back on something that was decided before.
 * - `bylaws`: it changes the bylaws.
 */
export const OF_A_DRAFT = ['bylaws', 'decision', 'again'] as const
export const MATTERS = [...OF_A_DRAFT, 'removing-an-officer', 'ending-a-membership'] as const
export type Matter = (typeof MATTERS)[number]

/** What a vote of the members on a change to the documents is held to, as procedure said it last. Days are on the organization's own calendar. */
export interface HeldTo {
  to: Matter[]
  /** When everybody who votes had these words in front of them. Not there, where not all of them have yet. */
  noticedOn?: string
  /** The first day on which a vote on them counts, where the bylaws ask for a notice. */
  voteFrom?: string
  /** It is up for review, and not everybody has been told of it yet, by email or by letter. That can take days, and the day it was can be an earlier one than when it is known here. */
  isTelling?: true
  /** How many members that notice didn't get to, once everybody else had it. A vote counts all the same. */
  unreached?: number
}
