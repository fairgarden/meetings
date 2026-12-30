/** What there can be of an election and of a ballot. Free of what only a server has: the tables, the pages, and the browser all have these. */

/**
 * - `planned`: it is on the agenda, and people can be nominated for it.
 * - `nominating`: the chair has asked the meeting for nominations.
 * - `closed`: nobody has another, or the last ballot elected too few: there is a vote to take.
 * - `voting`: a ballot for it is open, or is still to be declared.
 * - `decided`: every seat has somebody, or the chair left it at that.
 */
export const ELECTION_STATES = ['planned', 'nominating', 'closed', 'voting', 'decided'] as const
export type ElectionState = (typeof ELECTION_STATES)[number]

/** Whether it is because a term is over, or because nobody holds it. */
export type ElectionKind = 'term' | 'vacancy'

/** Whether somebody would serve: they have not said so far where it is null. */
export type Accepts = 'yes' | 'no' | null

/** How somebody was elected: by votes, or as nobody else stood. */
export type ElectedHow = 'ballot' | 'hands' | 'declared'

/**
 * How a ballot is held.
 *
 * - `own-devices`: everybody on their own phone or computer.
 * - `passed`: on one device that goes from one to the next in the room.
 * - `paper`: on slips that two tellers count.
 * - `hands`: no ballot at all, but counted for each name as one is.
 */
export const BALLOT_METHODS = ['own-devices', 'passed', 'paper', 'hands'] as const
export type BallotMethod = (typeof BALLOT_METHODS)[number]
export const isBallotMethod = (value: unknown): value is BallotMethod => (BALLOT_METHODS as readonly unknown[]).includes(value)
/** Whether the votes come in one at a time, and are not written down from a count. */
export const isCast = (method: BallotMethod): boolean => method === 'own-devices' || method === 'passed'

/** How far one is: `dropped` where it went wrong and was not declared. */
export type BallotState = 'open' | 'closed' | 'declared' | 'dropped'

/** On what somebody voted: their own device, the one that goes round, or from home before the meeting. */
export type TurnHow = 'own' | 'passed' | 'absentee'

/** What can be picked. For a motion those are `yes` and `no`; for an election the candidates, by their ids. */
export interface Choice {
  id: string
  name: string
}

/**
 * What came of the ballots that were sent before the meeting, once one is
 * opened: whether there are any of each, and never how many. Who counts the
 * slips knows what they came to, and would have the others by that.
 */
export interface Absentee {
  /** They are counted with the rest. */
  counted: boolean
  /** Whoever sent it is there and votes there. */
  there: boolean
  /** The words, or whom they voted for, are no longer what is voted on. */
  changed: boolean
}

/** Up to how many voters it is that each of them can tell from the count how the others voted. */
const FEW_VOTERS = 2
/**
 * What somebody is told of who can know how they vote, before they do:
 *
 * - `nobody`: it is one of many in the count.
 * - `count`: there are so few that the count tells.
 * - `counters`: it is sent from home. Where the rest vote on paper, whoever
 *   counts that has what was sent from home by what is over in the whole.
 */
export type WhoCanTell = 'nobody' | 'count' | 'counters'
export const whoCanTell = ({ isFromHome = false, voters }: { isFromHome?: boolean; /** In all, where that is known. */ voters?: number }): WhoCanTell => (isFromHome ? 'counters' : voters !== undefined && voters <= FEW_VOTERS ? 'count' : 'nobody')

/** Beside the choices, in the counts: one with nothing on it, and one that can't be read. */
export const BLANK = 'blank'
export const NOT_COUNTED = 'not-counted'
/** What somebody wrote themselves is counted under this and what they wrote, so that two who wrote the same are two for one. */
export const WRITTEN = 'written:'
/** Somebody on the meeting's list who was written in, by their row there. */
export const PERSON = 'person:'

/** What somebody has on their ballot: at most one for each seat. */
export interface Picks {
  choices: string[]
  written: string[]
}
export const NOTHING: Picks = { choices: [], written: [] }

/** The most seats that are voted on at once: more names than that are no ballot anybody can look over. */
export const MOST_SEATS = 25
/** The most names that can be on one. */
export const MOST_NAMES = 60

/** What somebody who stands says of themselves, in characters. */
export const MOST_WORDS = 500

/** What another service made of what it was told. */
export type TellingState = 'waiting' | 'told' | 'refused'
