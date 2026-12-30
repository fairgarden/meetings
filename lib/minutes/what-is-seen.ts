import type { InRecord, InWay, RecordBefore } from '../live/kinds.ts'
import type { Held } from '../live/held.ts'

/**
 * What of a meeting somebody saw, and what follows from that.
 *
 * Somebody saw how many raised a hand, whose name was on a slip, who moved
 * something, and in what words. That can have been written down wrong, and is
 * put right by hand. Whether a motion was adopted by those votes, and who was
 * elected, nobody saw: it follows from what they did, by the documents. So it
 * is worked out anew by the function that the meeting itself goes by, whenever
 * what it follows from is put right; it is never read from a form, never kept
 * with a correction, and never left as it was stored. The same goes for what other services are told, which
 * is worked out from the record as it is by then: who takes office or leaves it
 * (`ballots/telling.ts`), who joins a committee (the same), and how a vote on
 * the documents went (`live/telling.ts`).
 *
 * | What is put right | What somebody saw, and can say | What follows, and by what |
 * | --- | --- | --- |
 * | A motion, also one that somebody joins a committee by, has a position by, or loses a membership by | Who moved it, its words, how many were for it and against it, and how they voted where nobody wrote that down | Whether it was adopted, what it still lacks, what became of its item: `heldToVotes`. Where nobody counted, that is what the chair heard, and somebody says it |
 * | A motion that was voted on by roll call | The same, and what each answered: yes, no, that they abstained, or nothing. Only whoever is on the list of who was there, and could vote, can have answered | How many were for it and against it, and all that follows from those numbers |
 * | A motion that was voted on by ballot | The same as the first: only how many there were. Who marked what is nobody's to say, and no form asks it | The same |
 * | A change to the documents | The same. Which words were voted on can't be put right | The same, and what procedure is told of the vote |
 * | An election, of an officer, the board, or a committee | How many voted for each, and whether somebody who was written in may serve | Who was elected, how many it took, whether a seat is open: `heldToBallots`. Where nobody voted, somebody says who it was |
 * | What was made of a decision | What it should be, which takes as many votes as the decision did | Whether it is carried out again: `putWaysRight` |
 * | How many members were suspended, where the documents ask for some of all of them | That number | Whether each motion at that meeting was adopted: `heldToVotes` |
 * | Who was there | Who was, by name | How many were, and whether that is a quorum, as the minutes say it: `quorumOf` |
 * | A report, and whatever else is said of an item | Its words, and whether the minutes have it | Nothing |
 * | The approval of the minutes | Nothing: *Undo* takes it back at that meeting, and after that only a motion does | |
 *
 * Two things do not follow, on purpose. What a motion came to stays as the
 * chair said it where somebody turns out not to have been there: whether there
 * were enough for it is for the meeting to decide, and not for a list. And how
 * many took part in a vote was counted as they voted, so who was there that
 * evening doesn't change it.
 */

/** Somebody saw it, or says it, and it can be put right by hand. */
type Seen = 'seen'
/** It follows from what somebody saw, by this function. `unless` is where there is nothing that it follows from, and somebody says what they heard. */
interface Follows {
  by: 'heldToVotes' | 'heldToBallots' | 'putElectionRight' | 'putMotionRight' | 'recounted' | 'withTimes'
  unless?: 'nobody-counted' | 'nobody-voted'
}
export type SeenOrFollows = Seen | Follows

type Right = InRecord | InWay
type FieldOf<Of extends Right['of']> = Exclude<keyof Extract<Right, { of: Of }>, 'of'>

/** For each field that a correction can have, of each kind: a new one has to be one or the other. */
export const FIELDS = {
  motion: { mover: 'seen', text: 'seen', count: 'seen', answers: 'seen', method: 'seen', suspended: 'seen', outcome: { by: 'heldToVotes', unless: 'nobody-counted' } },
  election: { votes: 'seen', may: 'seen', elected: { by: 'heldToBallots', unless: 'nobody-voted' } },
  people: { here: 'seen', gone: 'seen', besides: 'seen' },
  way: { way: 'seen', does: 'seen', draft: 'seen' },
} as const satisfies { [Of in Right['of']]: Record<FieldOf<Of>, SeenOrFollows> }

type Row<Table extends keyof Held> = Held[Table] extends readonly (infer Its)[] ? keyof Its : keyof Held[Table]
type Tables = Exclude<keyof RecordBefore, 'meeting'> | 'meeting'

/** Every column in the record that a correction can change. */
export const COLUMNS = {
  meeting: { suspended: 'seen' },
  items: { motion: 'seen', filled: 'seen', mover: 'seen', moverName: 'seen', summary: 'seen', outcome: { by: 'heldToVotes', unless: 'nobody-counted' }, recommends: { by: 'putMotionRight' }, report: { by: 'putMotionRight' }, saidAt: { by: 'withTimes' } },
  motions: {
    mover: 'seen',
    moverName: 'seen',
    words: 'seen',
    filled: 'seen',
    method: 'seen',
    // Of a roll call these three follow from the answers.
    for: 'seen',
    against: 'seen',
    abstained: { by: 'putMotionRight' },
    inMinutes: 'seen',
    outcome: { by: 'heldToVotes', unless: 'nobody-counted' },
    unmet: { by: 'heldToVotes' },
    state: { by: 'putMotionRight' },
    wordsAdopted: { by: 'putMotionRight' },
    wordsVotedOn: { by: 'putMotionRight' },
  },
  elections: { state: { by: 'putElectionRight' } },
  candidates: { round: { by: 'heldToBallots', unless: 'nobody-voted' }, how: { by: 'putElectionRight' }, takes: { by: 'putElectionRight' } },
  ballots: { cast: { by: 'recounted' }, needed: { by: 'recounted' } },
  attendees: { status: 'seen', markedAt: 'seen', markedBy: 'seen' },
  votes: { answer: 'seen' },
  counts: { votes: 'seen' },
} as const satisfies { [Table in Tables]: Partial<Record<Row<Table>, SeenOrFollows>> }

/** And every other, which none changes: a new column has to be in one of the two. */
export const STAYS = {
  meeting: ['tenant', 'code', 'body', 'bodyName', 'kind', 'title', 'purpose', 'startsAt', 'endsAt', 'place', 'placeId', 'placeIs', 'bookers', 'nobodyOpens', 'joinUrl', 'state', 'revision', 'step', 'chair', 'secretary', 'agendaClosesAt', 'noticeDays', 'noticeInDocuments', 'noticeHours', 'noticeGoesAt', 'noticedAt', 'told', 'startedAt', 'adjournedAt', 'cancelledAt', 'cancelledBecause', 'previous', 'scheduledBy', 'preview', 'rosterAt', 'withoutAccount', 'quorum', 'quorumSeen', 'over', 'calling', 'shown', 'agendaApprovedAt', 'createdAt'],
  items: ['tenant', 'meeting', 'id', 'position', 'kind', 'title', 'about', 'askedBy', 'askedAt', 'state', 'asideNote', 'goneByItself', 'reporter', 'draft', 'version', 'approvals', 'wordForWord', 'heldTo', 'minutesOf', 'fromItem', 'fromOutcome', 'fromCommittee', 'backOn', 'referral', 'asks', 'work', 'tasks', 'year', 'minutes', 'changes', 'effect', 'notes', 'under', 'corrections', 'sent', 'bylaws', 'belongs'],
  motions: ['tenant', 'id', 'meeting', 'nth', 'kind', 'item', 'isItems', 'on', 'title', 'template', 'wordsFirst', 'suggested', 'turned', 'fromCommittee', 'seconded', 'isClosed', 'takes', 'asks', 'needs', 'told', 'bylaws', 'letThrough', 'takingPart', 'ruling', 'why', 'recommends', 'committee', 'until', 'lasts', 'madeAt', 'decidedAt', 'version', 'procedure'],
  elections: ['tenant', 'id', 'meeting', 'position', 'title', 'sits', 'seats', 'kind', 'from', 'until', 'needsSecond'],
  candidates: ['tenant', 'id', 'meeting', 'election', 'nth', 'account', 'name', 'by', 'byName', 'fromCommittee', 'seconded', 'accepts', 'withdrawn', 'mayServe', 'whyNot', 'words', 'isOff'],
  ballots: ['tenant', 'id', 'meeting', 'election', 'motion', 'round', 'method', 'words', 'digest', 'seats', 'choices', 'voters', 'blank', 'notCounted', 'whyNotCounted', 'state', 'why', 'tellers', 'absentee', 'openedAt', 'openedBy', 'closedAt', 'declaredAt'],
  attendees: ['tenant', 'meeting', 'id', 'account', 'name', 'positions', 'votes', 'said', 'reason', 'onBody'],
  votes: ['tenant', 'motion', 'person'],
  counts: ['tenant', 'ballot', 'choice', 'name'],
} as const satisfies { [Table in Tables]: readonly (Row<Table> | 'tenant')[] }
