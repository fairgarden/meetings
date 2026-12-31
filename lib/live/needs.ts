import { NotDone } from '../not-done.ts'
import { rulesOf } from '../order/motions.ts'
import { noBallot } from './electing.ts'
import { isToAsk, itemToAsk } from './purpose.ts'
import { itemOf } from './steps.ts'
import { isThere, pileOf, quorumOf, takesOf, topOf, type Held, type HeldMotion } from './held.ts'

/**
 * What has to be so for whatever is done at a meeting. `hold` asks for it while
 * it holds the meeting's row, by what is there then: a button that is not on a
 * page, and a look at the meeting before that, are only a kindness to whoever
 * presses. What is of one deed alone, as that a blank is still open, is with
 * that deed.
 */

/** `about` is what it is done to: a motion, an item, or a ballot, by its id. */
export type Need = (held: Held, about?: string) => void

const motionAt = ({ motions }: Held, id: string | undefined): HeldMotion => {
  const found = motions.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}

/** It was called to order, and is not over. */
export const inSession: Need = ({ meeting: { state } }) => {
  if (state !== 'inSession') throw new NotDone(state === 'adjourned' ? 'over' : 'too-early')
}
/** Nobody gets past what is before the meeting without something becoming of it. */
export const nothingUp: Need = ({ motions }) => {
  if (pileOf(motions).length > 0) throw new NotDone('still-pending')
}
/** Nobody is voting on anything, in whichever way: until something has come of that, what they vote on is as it was put to them. */
const noVote: Need = (held) => {
  noBallot(held)
  if (held.motions.some(({ state }) => state === 'voting')) throw new NotDone('vote-on')
}

/** What the chair says, and what anybody has for the asking: nobody votes on either. */
const isWithoutVote = (held: Held, motion: HeldMotion): boolean => ['chair', 'demand'].includes(takesOf(held, motion))
/** They are voting on it. */
const voteOn: Need = (held, about) => {
  const motion = motionAt(held, about)
  if (motion.state !== 'voting' && motion.state !== 'pending') throw new NotDone('not-pending')
  if (motion.state === 'pending' && !isWithoutVote(held, motion)) throw new NotDone('no-vote-on')
}

/** Enough people are here to decide anything. Before the roll is called nobody knows, and it is not for the app to say no. */
const enough: Need = (held) => {
  const quorum = quorumOf(held)
  if (quorum?.enough === false) throw new NotDone(quorum.outOfReach ? 'never-enough' : 'no-quorum')
}
/** The same with whoever voted, and went home before anybody said what came of it: they were here for that. */
const enoughWith = (held: Held, voted: ReadonlySet<string>) => enough({ ...held, attendees: held.attendees.map((one) => (voted.has(one.id) && !isThere(one) ? { ...one, status: 'here' } : one)) })
/** Enough to vote on this motion: some can be voted on however few there are, as to go home. */
const enoughFor: Need = (held, about) => {
  const motion = motionAt(held, about)
  if (rulesOf(motion.kind).withoutQuorum || isWithoutVote(held, motion)) return
  enoughWith(held, new Set(held.votes.filter((one) => one.motion === motion.id).map(({ person }) => person)))
}
/** The same of whatever a ballot would be on: the motion that is before the meeting, or the election it is at. */
const enoughForTop: Need = (held) => {
  const top = topOf(held.motions)
  if (top) enoughFor(held, top.id)
  else enough(held)
}
/** Enough voted on this ballot, or are here. Of slips it is only known how many there were. */
const enoughOn: Need = (held, about) => {
  const ballot = held.ballots.find(({ id }) => id === about)
  if (!ballot) throw new NotDone('gone')
  if (ballot.motion !== null && rulesOf(motionAt(held, ballot.motion).kind).withoutQuorum) return
  const fromHome = held.turns.filter((one) => one.ballot === ballot.id && one.how === 'absentee').length
  const slips = ballot.method === 'paper' ? (ballot.cast ?? 0) + (ballot.blank ?? 0) - fromHome : 0
  if (slips > 0 && slips >= (held.meeting.quorum ?? 0) && !held.meeting.quorumSeen?.officers) return
  enoughWith(held, new Set(held.turns.filter((one) => one.ballot === ballot.id && one.how !== 'absentee').map(({ person }) => person)))
}
/** An agenda that was approved is changed by the meeting. */
const enoughOnceApproved: Need = (held) => {
  if (held.meeting.agendaApprovedAt !== null) enough(held)
}

/** At a special meeting somebody has said that it belongs to what that was called for, where the notice did not have it. */
const itBelongs: Need = (held, about) => {
  const item = held.items.find(({ id }) => id === about)
  if (item && isToAsk(held, item)) throw new NotDone('needs-purpose')
}
/** The same of the motion that it is about, or of what a ballot would be on. */
const motionBelongs: Need = (held, about) => {
  if (itemToAsk(held, motionAt(held, about))) throw new NotDone('needs-purpose')
}
const topBelongs: Need = (held) => {
  const top = topOf(held.motions)
  if (top) motionBelongs(held, top.id)
  else itBelongs(held, itemOf(held.meeting.step) ?? undefined)
}

/** The minutes that it is about are not approved. */
const notApproved: Need = ({ items }, about) => {
  const its = items.find(({ id, kind }) => id === about && kind === 'minutes')
  if (!its) throw new NotDone('gone')
  if (its.outcome !== null) throw new NotDone('minutes-approved')
}

/** Nothing was decided about it that is as it is by now. */
const notDecided: Need = ({ items }, about) => {
  const outcome = items.find(({ id }) => id === about)?.outcome
  if (outcome === 'adopted' || outcome === 'lost' || outcome === 'not-yet') throw new NotDone('not-pending')
}

export const NEEDS = {
  /*
   * What whoever keeps the meeting does.
   */
  open: [],
  step: [nothingUp, noVote],
  'go-on': [],
  photo: [],
  page: [],
  mark: [],
  call: [],
  'has-vote': [],
  suspended: [],
  person: [],
  'hand-over': [],
  lower: [],

  add: [enoughOnceApproved],
  'take-on': [enoughOnceApproved],
  'take-off': [enoughOnceApproved],
  move: [enoughOnceApproved],
  'let-go': [inSession, noVote, enough],
  'approve-agenda': [inSession, noVote, enough],

  correct: [notApproved],
  recorrect: [notApproved],
  uncorrect: [notApproved],
  settled: [inSession, notApproved, noVote, enough],
  'approve-minutes': [inSession, notApproved, noVote, enough],

  // Whether enough are here for it depends on what is moved: see `order/pending.ts`.
  put: [inSession, noVote, itBelongs],
  floor: [inSession, noVote],
  'not-now': [],
  'out-of-order': [],

  // Between a meeting and a committee.
  recommend: [inSession, noVote],
  tasks: [inSession, noVote],
  reported: [inSession, noVote],
  'take-up': [inSession, noVote, itBelongs],
  'more-time': [inSession, noVote],
  'report-by': [noVote],
  'no-objection': [inSession, noVote, itBelongs, enough],
  'by-itself': [inSession, noVote, itBelongs],
  bylaws: [noVote],
  tie: [noVote],
  // Have it be about the words that its draft has by now.
  'bring-up-to-date': [noVote],
  'say-anew': [],
  // The document that a motion speaks of is a part of its words.
  'add-document': [noVote, notDecided],
  'let-through': [noVote],
  belongs: [noVote],
  'bring-next': [inSession, noVote],
  second: [noVote],
  'no-second': [noVote],
  withdraw: [noVote],
  say: [noVote],
  suggest: [noVote],
  unsuggest: [noVote],
  turn: [noVote],
  settle: [inSession, noVote, enough],

  'put-to-vote': [inSession, noVote, enoughFor, motionBelongs],
  'stop-vote': [noBallot, voteOn],
  answer: [noBallot, voteOn],
  decide: [inSession, noBallot, voteOn, enoughFor],
  again: [inSession, noBallot, voteOn, enoughFor],
  adjourn: [inSession, noVote],
  // What was done before a vote began is what people vote on.
  undo: [noBallot],

  'ask-names': [inSession, noVote, enough],
  'close-names': [inSession, noVote, enough],
  nominate: [],
  'second-name': [noBallot],
  'stand-down': [noBallot],
  stands: [noBallot],
  'may-serve': [noBallot],
  'declare-alone': [inSession, noVote, enough, itBelongs],
  'takes-it': [noBallot],
  heard: [inSession, nothingUp, noVote],
  'open-ballot': [inSession, noVote, enoughForTop, topBelongs],
  // One that was begun can always be ended.
  'close-ballot': [],
  'count-ballot': [],
  'drop-ballot': [],
  'declare-ballot': [inSession, enoughOn],
  'let-in': [],
  'take-away': [],
  'give-turn': [],

  /*
   * What somebody does for themselves.
   */
  be: [],
  raise: [],
  unraise: [],
  write: [],
  unwrite: [],
  stand: [],
  'say-of-oneself': [],

  /*
   * What is done to its record once it is over: not once its minutes are
   * approved, which `hold` sees to by itself.
   */
  'bring-suggestions': [],
  'put-right': [],
  'put-in': [],
} as const satisfies Record<string, readonly Need[]>

export type DeedName = keyof typeof NEEDS

/** Throws `NotDone` where something of it is not so. */
export const asItMust = (held: Held, deed: DeedName, about?: string): void => {
  for (const need of NEEDS[deed]) need(held, about)
}
