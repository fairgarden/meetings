import type { NotNow } from './order/pending.ts'
import type { WhyNot } from './usable.ts'

/** Why something at a meeting was not done, besides what can be in the way of any change to one. */
export type NotAtMeeting =
  /** It is out of order, and why: by the book, or as the words that are before the meeting were sent to everybody and stay as they are. */
  | `not-now:${NotNow | 'never-enough' | 'words-stand' | 'was-asked' | 'is-work'}`
  /** There is still something before the meeting. */
  | 'still-pending'
  /** It is not the one on top, or none of them. */
  | 'not-pending'
  /** There are blanks in it, or its document is not there. */
  | 'open-blanks'
  | 'needs-document'
  | 'needs-words'
  | 'needs-committee'
  | 'needs-count'
  /** Somebody is on the list by that name. */
  | 'same-name'
  /** Nobody wrote down how it was voted on. */
  | 'needs-how'
  /** More votes than there are people. */
  | 'too-many-votes'
  /** Everybody has to have had the very words that are voted on, and had not. */
  | 'not-sent'
  /** Something that was not right in the minutes has yet to be settled. */
  | 'corrections-open'
  /** Somebody settled one of them otherwise at the same moment. */
  | 'corrections-changed'
  /** By the count something else came of it. */
  | 'differs'
  /** It is not open yet. */
  | 'too-early'
  /** There is nothing to take back. */
  | 'nothing-done'
  /** They have no vote, so they can't move anything. */
  | 'no-vote'
  /** A ballot is open, or not declared, and everything else waits for that. */
  | 'ballot-open'
  /** The same of a vote in any other way. */
  | 'vote-on'
  /** Nobody is voting on it, so there is nothing to say of what came of that. */
  | 'no-vote-on'
  /** What was counted, or by whom, is other than what they looked at. */
  | 'counts-changed'
  /** It is open no more. */
  | 'ballot-closed'
  /** It can't be held in that way: nobody is in the room, or somebody who may vote is not; or there is nobody to vote at all. */
  | 'nobody-here'
  | 'somebody-online'
  | 'nobody-votes'
  /** There are too few to decide anything. */
  | 'no-quorum'
  /** And there would be too few though everybody came. */
  | 'never-enough'
  | 'nobody-stands'
  /** Who was nominated is settled, or has yet to be. */
  | 'nominations-closed'
  | 'nominations-open'
  /** More than one person stands, or the documents have a ballot for one as well. */
  | 'needs-ballot'
  /** They have voted: here, on the device that goes round, or from home. */
  | 'already-voted'
  /** Their turn on the device that goes round was taken back before they had voted. */
  | 'turn-gone'
  /** Theirs is on the device that goes round; or it is on their own, as they are not in the room. */
  | 'on-the-device'
  | 'on-their-own'
  /** Nobody votes from home on this, or not any more. */
  | 'not-from-home'
  /** Somebody did, so it is not held by raised hands; or what they sent is gone, so that a count can't be put right with it. */
  | 'sent-from-home'
  | 'home-gone'
  | 'home-unopened'
  | 'needs-purpose'
  /** What it is tied to is in the bylaws, so that is taken away first. */
  | 'is-tied'
  /** The meeting that approves the minutes is open, so it is said there. */
  | 'has-opened'
  /** The minutes of it are approved, so nothing of it changes any more. */
  | 'minutes-approved'
  /** The meeting whose minutes they are is not over: nobody ended it, or it was never held. */
  | 'theirs-not-over'
  /** They said that the minutes are right as the other of the two already. */
  | 'same-person'
  /** The minutes are others than those they looked at. */
  | 'changed-since'
  /** What was written down is that already. */
  | 'nothing-other'
  /** What came of it did something at the meeting, or was done by something else that was decided there: it is no longer only written down. */
  | 'done-there'
  /** Somebody who wasn't there, or has no vote, answered nothing as the roll was called. */
  | 'not-on-roll'
  /** What follows from what somebody put right is something else by now. */
  | 'came-otherwise'
  /** Somebody who was written in is elected by it, and nobody has said whether they may serve. */
  | 'needs-may'
  /** Two of what the meeting agreed to say something else of the same thing. */
  | 'corrections-clash'
  /** With all of them there would be more votes than people. */
  | 'too-many-together'
  /** The change that one of them is about was taken away since. */
  | 'way-is-gone'
  /** One of the two, or both, have yet to say that they are right. */
  | 'not-right-yet'
  /** Everybody was told what a special meeting is called for, and it is too late to tell them of something else. */
  | 'purpose-too-late'
  /** The next meeting is so far away that nothing can be put off until then. */
  | 'next-too-far'
  /** There is no next meeting for it to be on the agenda of. */
  | 'no-next'
  /** It goes against something in force, and nobody has settled that. */
  | 'against-first'
  /** It is about who does something, which is for others to say: the members, and not one committee. */
  | 'not-theirs'
  /** The documents say whose it is to say, and can't be read just now. */
  | 'not-asked'
  /** Whoever asked a committee for something took it back since. */
  | 'taken-back-there'
  /** A committee was to report on it, and hasn't: the meeting decides first whether to take it up without that. */
  | 'is-awaited'
  /** What was decided about it is carried out by now, or was voted on as it is. */
  | 'is-carried-out'

/**
 * It was not done: there is no such thing by now; it isn't theirs to do; the
 * meeting has begun, and what comes up now is for whoever is there; it is over,
 * or called off; it has another place already, or can't be at
 * that one, which is not for it, or nobody opens; the notice does
 * not wait any more, or the service that delivers it can't be reached, or won't
 * have it so; or what they sent is not what it takes.
 */
export class NotDone extends Error {
  readonly why: 'gone' | 'not-yours' | 'begun' | 'over' | 'booked' | WhyNot | 'not-reached' | 'turned-away' | 'too-far' | 'moved-on' | 'wrong' | NotAtMeeting
  constructor(why: NotDone['why']) {
    super(`It was not done: ${why}`)
    this.name = 'NotDone'
    this.why = why
  }
}
