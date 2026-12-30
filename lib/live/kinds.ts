import type { Value } from '../blanks.ts'
import type { Does, WaySays } from '../decisions/kinds.ts'
import type { Outcome } from '../kinds.ts'
import type { NotNow } from '../order/pending.ts'
import type { Method } from '../order/votes.ts'

/** What there can be of a meeting while it is held. Free of what only a server has: the tables, the pages, and the browser all have these. */

/**
 * - `written`: a member wrote it, and it is for the secretary alone to see.
 * - `pending`: it is before the meeting.
 * - `voting`: a vote on it is being taken.
 * - `decided`: something became of it.
 * - `withdrawn`: whoever made it took it back, or nobody seconded it.
 * - `declined`: a member wrote it, and it was not taken up.
 */
export type MotionState = 'written' | 'pending' | 'voting' | 'decided' | 'withdrawn' | 'declined'

export type RollAnswer = 'yes' | 'no' | 'abstain'

/**
 * What is over the step the meeting is at. Times are ISO ones.
 *
 * - `result`: what came of a vote, until then.
 * - `elected`: what came of an election, or of one round of it.
 * - `recess`: until then, or until somebody calls the meeting back to order.
 */
export type Over = { what: 'result'; motion: string; until: string } | { what: 'elected'; election: string; /** Without one it was declared. */ ballot: string | null; until: string } | { what: 'recess'; until: string | null }

export interface QuorumSeen {
  /** How many could vote, whom it was worked out from. */
  voters: number
  /** How many of the officers have to be among them, where the documents ask for that. */
  officers?: number
  inDocuments: boolean
  /** They could not be read then. */
  unread?: true
  /** There were as many once: the minutes say so. */
  had?: boolean
  /** The documents have a board, or a committee, with few people go by the same rules as any other. */
  notSmall?: true
}

export interface Shown {
  photo?: number
  page?: number
}

/** Something that was said for a blank. */
export interface Suggested {
  id: string
  /** Which blank, by its name. */
  blank: string
  is: Value
  /** Whose it is, by name. */
  by: string | null
  /** It was voted on, and is not the one. */
  isLost?: true
}

/**
 * What became of something that was not right in the minutes: nobody objected to
 * it, it was voted in, or it was not taken; or the chair said that it is `new`:
 * no correction, but a change that nobody has decided on, and a motion of its
 * own.
 */
export const CORRECTED = ['agreed', 'voted', 'rejected', 'new'] as const
export type Corrected = (typeof CORRECTED)[number]
/** The ways to vote of which the chair says what came of it, with no numbers. */
export const HEARD = ['voice', 'hands', 'standing'] as const satisfies readonly Method[]
export type Heard = (typeof HEARD)[number]
/** What the minutes are corrected by. */
export type Taken = Extract<Corrected, 'agreed' | 'voted'>
export const isTaken = (end: Corrected | null | undefined): end is Taken => end === 'agreed' || end === 'voted'

/**
 * What was written down there and is something else, once the minutes are
 * approved with that: whatever is not other is left out, so that two about one
 * motion don't undo each other.
 */
export type InRecord =
  | { of: 'motion'; mover?: { mover: string | null; moverName: string | null }; /** As it reads, whole. */ text?: string; outcome?: Outcome; count?: { for: number; against: number }; /** How they voted, where nobody had written that down. */ method?: Method }
  /** Who was elected, by the candidates' rows, and how many voted for each. */
  | { of: 'election'; who?: readonly string[]; votes?: Readonly<Record<string, number>> }
  /** Who was there and who was not, by the rows of the list; and whoever is on no list. */
  | { of: 'people'; here: readonly string[]; gone: readonly string[]; besides: readonly { name: string; votes: boolean; isAnother?: boolean }[] }

/**
 * What was made of a decision there is not what was decided: `way` is what
 * carries it out, by its id, and `does` what it should be. Without that it is
 * for the chair and the secretary to put into what it takes, by the words.
 */
export interface InWay {
  of: 'way'
  way: string
  does?: Does
  /** Of one that somebody has written in procedure: which words of the draft those are. */
  draft?: NonNullable<WaySays['draft']>
}

/** Somebody who suggested it before the meeting: by the name everybody has for them. */
export interface SaidBy {
  account: string
  name: string | null
}

/** Something that was not right in the minutes of the last meeting. */
export interface Correction {
  id: string
  /** The motion there that it is about, or the election; null where it is about something else. */
  about: string | null
  words: string
  /** What of it is put right where it was written down, or where it is carried out, and what somebody wrote besides. */
  right?: InRecord | InWay
  besides?: string
  /** What it said at first, where the meeting changed it. */
  wordsFirst?: string
  /** Whoever suggested it before the meeting, and why. */
  by?: SaidBy[]
  why?: string
  /** It was put right before the meeting: there is nothing left to say of it but that. */
  isDone?: true
  /** It is so in the record already, since everybody was sent the minutes: what of it that is, as `since-sent.ts` calls it. Turned down, it is again as it was. */
  since?: string
  /** Nothing yet where it is not there. */
  end?: Corrected
  /** Where they voted on it, and it takes a count: how many. */
  count?: { for: number; against: number }
  /** Where they voted on it without one: how. */
  method?: Heard
}

/**
 * Why something can't be put to a vote, as everybody has to have had the very
 * words of it beforehand.
 *
 * - `bylaws`: it would change the bylaws, and was moved here, or reads otherwise than it was sent.
 * - `changed`: the draft of a change to the documents is another than the one that was sent.
 * - `unsent`: as far as anybody knows here, that went to nobody with the notice.
 */
export const NOT_SENT = ['bylaws', 'changed', 'unsent'] as const
export type NotSent = (typeof NOT_SENT)[number]

/**
 * Why something came to nothing here, where nobody said that in words of their
 * own. Each has its words on a page: this is never shown as it is.
 *
 * - `purpose`: a special meeting was not called for it.
 * - `no-second`: nobody seconded it.
 */
export const BECAUSE = [...NOT_SENT, 'purpose', 'no-second'] as const
export type Because = (typeof BECAUSE)[number]
/** The same of what somebody wrote and nobody took up: it can be that it is out of order, or that the meeting was over before that. */
export type WhyNot = Because | NotNow | 'words-stand' | 'was-asked' | 'is-work' | 'over'
export const isBecause = (why: WhyNot | null): why is Because => (BECAUSE as readonly (string | null)[]).includes(why)

/** Another meeting's vote on the same change, which is the one that counts. */
export interface InsteadOf {
  /** The day of it, as `2027-03-09`. */
  heldOn: string
  /** Where its minutes are, if there are any. */
  minutes?: string
}

/** What procedure made of a vote on a change to the documents. */
export interface ToldOfVote {
  /** The last it was told: one more for each time that changes. */
  revision: number
  /** What that was, to know when it is another. */
  vote: { version: string; inFavor: number; against: number; abstained: number; entitled: number }
  /** That it answered, whatever it said. Until then it is told again. */
  isTold: boolean
  counts?: boolean
  ready?: boolean
  /** What it still needs, in procedure's words. */
  missing?: string[]
  /** The vote that counts in its place: `ready` and `missing` are of the change with that one. */
  instead?: InsteadOf
  /** Why it did not take it, by its own word for that. */
  refused?: string
  /** That there was no such vote after all: `vote` is what was told before that. */
  isTakenBack?: true
}

/** What was of each row before something was done: the columns that were other then, by the row's id. A row that is `null` was not there, and one that is gone since is here whole. */
export type RowsBefore = Record<string, Record<string, unknown> | null>
export interface Before {
  meeting?: Record<string, unknown>
  items?: RowsBefore
  motions?: RowsBefore
  elections?: RowsBefore
  candidates?: RowsBefore
  /** But for one that is open: that can only be closed or dropped. */
  ballots?: RowsBefore
  /** Whole: the answers to a roll call, for each motion that has other ones since. */
  votes?: Record<string, Record<string, RollAnswer>>
  /** Of each meeting whose minutes were approved with it: what was put right in the record of that. */
  records?: Record<string, RecordBefore>
}
/** How the record of a meeting was before it was put right as its minutes were approved. */
export interface RecordBefore extends Omit<Before, 'records'> {
  attendees?: RowsBefore
  /** The votes of each choice on a ballot that has others since. */
  counts?: Record<string, number>
}

/** Where a meeting is. */
export type Step = 'welcome' | 'order' | 'agenda' | 'roll' | 'next' | 'adjourn' | 'closed' | `section:${string}` | `item:${string}`

/** What it became of something that is still of use after it: null while nothing did. */
export type Became = Outcome | null
