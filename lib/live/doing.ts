import { randomUUID } from 'node:crypto'
import { atTheEnd, inLine, putAfter, type Placed } from '../agenda-order.ts'
import type { Filled, Value } from '../blanks.ts'
import { openBlanks } from '../blanks.ts'
import { comesByItself } from '../carry-over.ts'
import { effectOf } from '../effects.ts'
import { isAllDone, isToCome, type Attendance, type Effect, type ItemKind, type Outcome, type Recommending, type Reported, type Task } from '../kinds.ts'
import type { HeldTo } from '../matters.ts'
import type { Attendee, Item } from '../meetings.ts'
import type { Tie } from '../decisions/kinds.ts'
import { isOfBylaws, tiesOf } from '../decisions/ties.ts'
import { NotDone } from '../not-done.ts'
import { rulesOf, type MotionKind, type Takes } from '../order/motions.ts'
import type { Now } from '../order/pending.ts'
import { isCounted, type Method } from '../order/votes.ts'
import { isSame } from '../same.ts'
import { answersTo, countOf, isAwaited, isMain, isThere, notSentOf, nowOf, pileOf, quorumOf, topOf, votersOf, whyNotNow, wordsStand, type Held, type HeldMotion, type WhyNotNow } from './held.ts'
import { electionFrom } from '../ballots/planning.ts'
import { isCalled, leftOver, noBallot } from './electing.ts'
import type { Corrected, Correction, Needs, QuorumSeen, RollAnswer, Shown, Step } from './kinds.ts'
import { inSession, nothingUp } from './needs.ts'
import { asText, inTurn, reworded } from './rewording.ts'
import { askedIfItBelongs, belongsBy } from './purpose.ts'
import { itemOf, passedOver, sectionOf, stepsOf } from './steps.ts'

/**
 * What can be done at a meeting: each a function from how it was to how it is
 * then, which reads and writes nothing. `holding.ts` has the rows, holds them,
 * and writes down what is other; what has to be so for each deed at all, as
 * that nobody is voting, is in `needs.ts`. Whatever can't be done throws
 * `NotDone`.
 */

/** Who does it, and when. */
export interface Doing {
  by: string
  now: Date
  /** What people in this language read where an amount or a day is in the words of a motion. */
  locale: string
  /** Whether something of the last meeting lies on the table. */
  onTable?: boolean
}

/** For how long what came of a vote is over everything else on the screen. */
export const SHOWN_MS = 12_000

type Patch<Row> = Partial<Row>
const patched = <Row extends { id: string }>(rows: readonly Row[], id: string, patch: Patch<Row>): Row[] => rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
const withMotion = (held: Held, id: string, patch: Patch<HeldMotion>): Held => ({ ...held, motions: patched(held.motions, id, patch) })
const withItem = (held: Held, id: string | null, patch: Patch<Item>): Held => (id === null ? held : { ...held, items: patched(held.items, id, patch) })
const withMeeting = (held: Held, patch: Patch<Held['meeting']>): Held => ({ ...held, meeting: { ...held.meeting, ...patch } })

const motionAt = (held: Held, id: string): HeldMotion => {
  const found = held.motions.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}
const itemAt = (held: Held, id: string): Item => {
  const found = held.items.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}
const personAt = (held: Held, id: string): Attendee => {
  const found = held.attendees.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}

/** One that is before the meeting, whether or not something is on top of it. */
const pendingAt = (held: Held, id: string): HeldMotion => {
  const motion = motionAt(held, id)
  if (motion.state !== 'pending' && motion.state !== 'voting') throw new NotDone('not-pending')
  return motion
}
/** The one that is dealt with now. */
const onTopAt = (held: Held, id: string): HeldMotion => {
  const motion = pendingAt(held, id)
  if (topOf(held.motions)?.id !== id) throw new NotDone('not-pending')
  return motion
}

const nextNth = ({ motions }: Held) => Math.max(0, ...motions.map(({ nth }) => nth)) + 1

/*
 * From when people come in until it is over.
 */

/** The first there is to do: from then on it is held, and nothing about it is planned any more. */
export const open = (held: Held, { needed, seen }: { needed: number; seen: QuorumSeen }): Held => {
  if (!isToCome(held.meeting.state)) return held
  return withMeeting(held, { state: 'gathering', step: 'welcome', quorum: needed, quorumSeen: seen })
}

/** Go to a step. Out of the welcome, the meeting is called to order; and a report that it goes on from was heard. */
export const goTo = (held: Held, step: Step, { now, version }: Pick<Doing, 'now'> & { /** Which words procedure has of the draft that this is: null where it didn't say. */ version?: string | null }): Held => {
  const { meeting } = held
  if (meeting.state !== 'gathering' && meeting.state !== 'inSession') throw new NotDone(meeting.state === 'adjourned' ? 'over' : 'too-early')
  nothingUp(held)
  noBallot(held)
  const steps = stepsOf({ ...held, hasNext: true })
  const [from, to] = [steps.indexOf(meeting.step as Step), steps.indexOf(step)]
  if (to < 0) throw new NotDone('gone')
  const left = held.items.find(({ id }) => id === itemOf(meeting.step))
  const heard = left?.kind === 'report' && left.outcome === null && to > from ? withItem(held, left.id, { outcome: 'done' }) : held
  const begins = step !== 'welcome' && meeting.state === 'gathering'
  return withMeeting(version === undefined ? heard : withItem(heard, itemOf(step)!, { version }), { step, shown: null, over: meeting.over?.what === 'recess' ? meeting.over : null, ...(begins ? { state: 'inSession' as const, startedAt: meeting.startedAt ?? now } : {}) })
}

/** What is over the step goes: a result, or a recess, after which the meeting is back to order. */
export const goOn = (held: Held): Held => withMeeting(held, { over: null })

/** Which of the pictures, or which page of a change, everybody sees. */
export const show = (held: Held, shown: Shown): Held => withMeeting(held, { shown: { ...held.meeting.shown, ...shown } })

/** The meeting is over. What it did not get to, or passed over, is for the next one. */
export const adjourn = (held: Held, { now }: Pick<Doing, 'now'>): Held => {
  inSession(held)
  noBallot(held)
  const pile = new Set(pileOf(held.motions).map(({ id }) => id))
  const passed = passedOver(held)
  return {
    ...held,
    motions: held.motions.map((motion) =>
      pile.has(motion.id) ? { ...motion, state: 'decided', outcome: 'unreached', decidedAt: now } : motion.state === 'written' ? { ...motion, state: 'declined', why: 'over' } : motion
    ),
    items: leftOver(held).map((item) => (item.state === 'on' && item.outcome === null ? withWords(held, { ...item, outcome: passed.has(item.id) ? 'passed' : 'unreached' }) : item)),
    hands: [],
    meeting: { ...held.meeting, state: 'adjourned', adjournedAt: now, step: 'closed', over: null, shown: null, calling: null },
  }
}

/** Somebody else runs it from now on, or writes it down. */
export const handOver = (held: Held, part: 'chair' | 'secretary', account: string): Held => {
  if (!held.attendees.some((one) => one.account === account)) throw new NotDone('gone')
  return withMeeting(held, { [part]: account })
}

/*
 * Who is there.
 */

const sawQuorum = (held: Held): Held => {
  const { quorumSeen } = held.meeting
  if (!quorumSeen || quorumSeen.had || quorumOf(held)?.enough !== true) return held
  return withMeeting(held, { quorumSeen: { ...quorumSeen, had: true } })
}

export const MARKS = ['here', 'online', 'excused', 'absent', 'left'] as const satisfies readonly Attendance[]
export type Mark = (typeof MARKS)[number]

/** What somebody is to the meeting, as their name is called or whenever that changes. */
export const mark = (held: Held, person: string, status: Mark, doing: Pick<Doing, 'by' | 'now'>): Held => {
  const { account } = personAt(held, person)
  const isGone = status !== 'here' && status !== 'online'
  return sawQuorum({
    ...held,
    attendees: patched(held.attendees, person, { status, markedAt: doing.now, markedBy: doing.by }),
    hands: isGone ? held.hands.filter((hand) => hand.account !== account) : held.hands,
    meeting: { ...held.meeting, calling: held.meeting.calling === person ? null : held.meeting.calling },
  })
}

/** Call a name again, or before its turn. */
export const call = (held: Held, person: string): Held => {
  personAt(held, person)
  return withMeeting(held, { calling: person })
}

/** Whether somebody has a vote here: that is for whoever keeps the meeting to say. */
export const setVote = (held: Held, person: string, votes: boolean): Held => {
  personAt(held, person)
  return { ...held, attendees: patched(held.attendees, person, { votes }) }
}

/** How many members are suspended: for whoever keeps the meeting to say, where a rule counts them and the members service doesn't tell. */
export const setSuspended = (held: Held, suspended: number): Held => withMeeting(held, { suspended })

/** The most who can be at a meeting: a list that is longer than that is no list of people. */
const MOST_PEOPLE = 2_000
/** Somebody who is on no list came, and is written down by their name: a guest, or a member nobody had. */
/** Somebody who is on no list. One by a name that is there is asked about first: most of the time it is they. */
export interface Added {
  name: string
  votes: boolean
  status?: 'here' | 'online'
  /** Whoever adds them has said that it is another person. */
  isAnother?: boolean
  /** Which row they get, where that is known before. */
  id?: string
}
export const addPerson = (held: Held, { name, votes, status = 'here', isAnother = false, id = randomUUID() }: Added, doing: Pick<Doing, 'by' | 'now'>): Held => {
  if (!isAnother && isCalled(held.attendees, name)) throw new NotDone('same-name')
  if (held.attendees.length >= MOST_PEOPLE) throw new NotDone('too-far')
  const { tenant, code: meeting } = held.meeting
  const one: Attendee = { tenant, meeting, id, account: null, name, positions: [], votes, status, said: null, reason: null, onBody: null, markedAt: doing.now, markedBy: doing.by }
  return sawQuorum({ ...held, attendees: [...held.attendees, one] })
}

/** Somebody says that they are there. It is only what they say, until their name is called. */
export const join = (held: Held, account: string, how: 'here' | 'online'): Held => {
  const mine = held.attendees.find((one) => one.account === account)
  if (!mine) throw new NotDone('gone')
  return { ...held, attendees: patched(held.attendees, mine.id, { said: how }) }
}

/*
 * Hands, and what members write.
 */

const handOf = ({ hands }: Held, account: string, kind: 'speak' | 'motion') => hands.find((one) => one.account === account && one.kind === kind)

export const raise = (held: Held, account: string, kind: 'speak' | 'motion', { now }: Pick<Doing, 'now'>): Held => {
  if (held.meeting.state === 'adjourned') throw new NotDone('over')
  if (handOf(held, account, kind)) return held
  const { tenant, code: meeting } = held.meeting
  return { ...held, hands: [...held.hands, { tenant, meeting, account, kind, raisedAt: now }] }
}
/** Somebody was called on, or would rather not any more. */
export const lower = (held: Held, account: string, kind: 'speak' | 'motion'): Held => ({ ...held, hands: held.hands.filter((one) => one.account !== account || one.kind !== kind) })

/** What is known of a motion as it is made. */
export interface Moved {
  kind: MotionKind
  on?: string | null
  title?: string | null
  words?: string | null
  filled?: Filled | null
  mover?: string | null
  moverName?: string | null
  fromCommittee?: string | null
  committee?: string | null
  until?: string | null
  lasts?: number | null
  told?: boolean
  bylaws?: boolean
  takes?: Takes | null
  asks?: string | null
  /** Which words of a change to the documents it is about. */
  version?: string | null
  /** Which one it would take up again, of what lies on the table; or give a committee more time for. */
  item?: string | null
  /** Of a committee: what it would say of what was sent to it. Of one that is sent there again, that it has more time for it. */
  recommends?: Recommending | null
}

/** What the documents ask of a motion: the vote it takes, in what words of theirs, and which words of a change to them it is about. */
export type Asks = Pick<Moved, 'takes' | 'asks' | 'version'> & { /** Of a change to them: whether everybody has to have had its words before the meeting, and what a vote on it is held to. */ wordForWord?: boolean | null; heldTo?: HeldTo | null }

const rowOf = (held: Held, { kind, ...said }: Moved, state: 'written' | 'pending', { now }: Pick<Doing, 'now'>): HeldMotion => {
  const { tenant, code: meeting, step } = held.meeting
  return {
    tenant,
    meeting,
    id: randomUUID(),
    nth: nextNth(held),
    kind,
    item: said.item ?? itemOf(step),
    isItems: false,
    on: said.on ?? null,
    title: said.title ?? null,
    words: said.words ?? null,
    filled: said.filled ?? null,
    template: said.filled?.from ?? null,
    wordsFirst: null,
    wordsAdopted: null,
    wordsVotedOn: null,
    suggested: [],
    turned: [],
    mover: said.mover ?? null,
    moverName: said.moverName ?? null,
    fromCommittee: said.fromCommittee ?? null,
    state,
    seconded: false,
    isClosed: false,
    takes: said.takes ?? null,
    asks: said.asks ?? null,
    needs: null,
    told: said.told ?? false,
    bylaws: said.bylaws ?? isOfBylaws(tiesOf(said)),
    letThrough: null,
    method: null,
    for: null,
    against: null,
    abstained: null,
    takingPart: null,
    outcome: null,
    unmet: null,
    ruling: null,
    why: null,
    committee: said.committee ?? null,
    until: said.until ?? null,
    lasts: said.lasts ?? null,
    recommends: said.recommends ?? null,
    madeAt: now,
    decidedAt: null,
    inMinutes: null,
    version: said.version ?? null,
    procedure: null,
  }
}

/** How many a member can have waiting for the secretary at once. */
const MOST_WRITTEN = 5

/** A member writes a motion down: the room sees their hand, and not a word of it. */
export const write = (held: Held, moved: Moved & { mover: string }, doing: Pick<Doing, 'now'>): Held => {
  if (held.meeting.state === 'adjourned') throw new NotDone('over')
  if (!held.attendees.some((one) => one.account === moved.mover && one.votes)) throw new NotDone('no-vote')
  const mine = held.motions.filter(({ state, mover }) => state === 'written' && mover === moved.mover)
  if (mine.length >= MOST_WRITTEN) throw new NotDone('too-far')
  return raise({ ...held, motions: [...held.motions, rowOf(held, moved, 'written', doing)] }, moved.mover, 'motion', doing)
}

/** Whether they have another one waiting: then their hand stays up. */
const lowerIfLast = (held: Held, account: string | null): Held => (account === null || held.motions.some(({ state, mover }) => state === 'written' && mover === account) ? held : lower(held, account, 'motion'))

/** Whoever wrote it would rather not any more. */
export const unwrite = (held: Held, id: string, account: string): Held => {
  const motion = motionAt(held, id)
  if (motion.state !== 'written' || motion.mover !== account) throw new NotDone('gone')
  return lowerIfLast({ ...held, motions: held.motions.filter((one) => one.id !== id) }, account)
}

/** It is not taken up: not now, or because it is out of order, and `why` is that. */
export const decline = (held: Held, id: string, why: WhyNotNow | null): Held => {
  const motion = motionAt(held, id)
  if (motion.state !== 'written') throw new NotDone('gone')
  return lowerIfLast(withMotion(held, id, { state: 'declined', why }), motion.mover)
}

/*
 * What is moved.
 */

const inOrder = (held: Held, kind: MotionKind, doing: Pick<Doing, 'onTable'>, but: Partial<Now> = {}) => {
  const quorum = quorumOf(held)
  const why = whyNotNow(held, kind, { ...nowOf(held, { ...(quorum ? { quorum } : {}), onTable: doing.onTable }), ...but })
  // It is said now and taken up later, which is for the chair to remember.
  if (why) throw new NotDone(`not-now:${why}`)
}

const lineOf = ({ sections, items }: Held): Placed[] => [...sections, ...items]

/** After which one on the agenda something goes that is moved now: after what is up, and what came of that before. Undefined where nothing is up. */
const afterUp = (held: Held): { after: string; under: string | null } | undefined => {
  const section = sectionOf(held.meeting.step)
  if (section) return { after: section, under: null }
  const up = held.items.find(({ id }) => id === itemOf(held.meeting.step))
  if (!up) return undefined
  const under = up.under ?? up.id
  const last = inLine(held.items).filter(({ id, under: of }) => id === under || of === under).at(-1)
  return { after: last?.id ?? up.id, under }
}

const placedAfter = (held: Held, id: string, after: string | undefined): { held: Held; position: number } => {
  const line = lineOf(held)
  const moved = (after !== undefined && putAfter(line, id, after)) || [{ id, position: atTheEnd(line) }]
  const place = <Row extends Placed>(rows: Row[]) => rows.map((row) => ({ ...row, position: moved.find((one) => one.id === row.id)?.position ?? row.position }))
  return { held: { ...held, sections: place(held.sections), items: place(held.items) }, position: moved.find((one) => one.id === id)!.position }
}

export type NewItem = { kind: ItemKind; title: string | null } & Partial<Pick<Item, 'motion' | 'filled' | 'about' | 'mover' | 'moverName' | 'reporter' | 'report' | 'draft' | 'minutesOf' | 'fromItem' | 'fromOutcome' | 'fromCommittee' | 'minutes' | 'changes' | 'effect' | 'under' | 'bylaws' | 'work' | 'year'>>
/** Put something on the agenda while the meeting is held: at the end, unless it is said after what. */
export const addToAgenda = (held: Held, item: NewItem, after: string | undefined, { by, now }: Pick<Doing, 'by' | 'now'>): { held: Held; id: string } => {
  const id = randomUUID()
  const { held: room, position } = placedAfter(held, id, after)
  const { tenant, code: meeting } = held.meeting
  const row: Item = {
    tenant,
    meeting,
    id,
    position,
    motion: null,
    filled: null,
    about: null,
    mover: null,
    moverName: null,
    reporter: null,
    report: null,
    draft: null,
    minutesOf: null,
    fromItem: null,
    fromOutcome: null,
    fromCommittee: null,
    minutes: null,
    changes: null,
    effect: null,
    under: null,
    approvals: null,
    version: null,
    wordForWord: null,
    heldTo: null,
    backOn: null,
    referral: null,
    asks: null,
    recommends: null,
    work: null,
    tasks: null,
    year: null,
    ...item,
    askedBy: by,
    askedAt: now,
    state: 'on',
    asideNote: null,
    goneByItself: false,
    saidAt: null,
    notes: null,
    summary: null,
    outcome: null,
    corrections: [],
    sent: null,
    bylaws: item.bylaws || isOfBylaws(tiesOf(item)),
    belongs: null,
  }
  const election = electionFrom(row)
  return { held: { ...room, items: [...room.items, row], ...(election ? { elections: [...room.elections, election] } : {}) }, id }
}

export const moveOnAgenda = (held: Held, id: string, after: string | null): Held => {
  const line = lineOf(held)
  const moved = line.some((one) => one.id === id) ? putAfter(line, id, after) : undefined
  if (!moved) throw new NotDone('gone')
  const place = <Row extends Placed>(rows: Row[]) => rows.map((row) => ({ ...row, position: moved.find((one) => one.id === row.id)?.position ?? row.position }))
  return { ...held, sections: place(held.sections), items: place(held.items) }
}

/** The meeting takes on something that came too late to be on it by itself, or that a committee has yet to approve, or puts back what was taken off. */
export const takeOn = (held: Held, id: string): Held => {
  const item = itemAt(held, id)
  if (item.state !== 'asked' && item.state !== 'aside' && item.state !== 'waits') throw new NotDone('gone')
  return withItem(held, id, { state: 'on', asideNote: null })
}
/** It is not taken up today. What is up can't be: there is something to decide about that. */
export const takeOff = (held: Held, id: string): Held => {
  const item = itemAt(held, id)
  if (item.state !== 'on' && item.state !== 'asked') throw new NotDone('gone')
  if (itemOf(held.meeting.step) === id) throw new NotDone('still-pending')
  return withItem(held, id, { state: 'aside' })
}
/** Nothing was decided about it, and it is not for the next meeting either; or it is after all. */
export const letGo = (held: Held, id: string, is: boolean): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || comesByItself(item)) throw new NotDone('gone')
  if (item.outcome !== null && item.outcome !== 'let-go') throw new NotDone('not-pending')
  if (itemOf(held.meeting.step) === id) nothingUp(held)
  return withItem(held, id, { outcome: is ? 'let-go' : null })
}
export const approveAgenda = (held: Held, { now }: Pick<Doing, 'now'>): Held => {
  inSession(held)
  return withMeeting(held, { agendaApprovedAt: now })
}

/** Something was not right in the minutes of the last meeting. */
export const correct = (held: Held, item: string, correction: Omit<Correction, 'id' | 'end' | 'wordsFirst'>): Held => withItem(held, item, { corrections: [...itemAt(held, item).corrections, { id: randomUUID(), ...correction }] })
/** Take one away again that was only written down by mistake. What somebody suggested before the meeting is the meeting's to turn down. */
export const uncorrect = (held: Held, item: string, id: string): Held => {
  const { corrections } = itemAt(held, item)
  if (corrections.some((one) => one.id === id && one.by)) throw new NotDone('wrong')
  return withItem(held, item, { corrections: corrections.filter((one) => one.id !== id) })
}
const withCorrection = (held: Held, item: string, id: string, how: (one: Correction) => Correction): Held => {
  const { corrections } = itemAt(held, item)
  if (!corrections.some((one) => one.id === id)) throw new NotDone('gone')
  return withItem(held, item, { corrections: corrections.map((one) => (one.id === id ? how(one) : one)) })
}
/** The meeting would have it read otherwise than whoever said it did: that is what they agree to then, or vote on. */
export const recorrect = (held: Held, item: string, id: string, { words, right, besides, read }: Pick<Correction, 'words' | 'right' | 'besides' | 'read'>): Held =>
  withCorrection(held, item, id, ({ end: _, right: __, besides: ___, read: ____, ...one }) => {
    // What is so in the record by now is taken or turned down: anything else is a correction of its own.
    if (one.since) throw new NotDone('wrong')
    return { ...one, ...(words === one.words ? {} : { words, wordsFirst: one.wordsFirst ?? one.words }), ...(right ? { right } : {}), ...(besides ? { besides } : {}), ...(read ? { read } : {}) }
  })
/** What becomes of one, each by itself; null where that is open again. `count` is of a vote on one that takes as many as what it changes. */
export const settle = (held: Held, item: string, id: string, end: Corrected | null, how: Pick<Correction, 'count' | 'method'> = {}): Held =>
  withCorrection(held, item, id, ({ end: _, count: __, method: ___, ...one }) => {
    // That is in the record already: it stays there, or goes, and is nothing new for somebody to move.
    if (end === 'new' && one.since) throw new NotDone('wrong')
    return end ? { ...one, end, ...how } : one
  })
/** What there still is to settle before the minutes can be approved. */
export const openCorrections = ({ corrections }: Pick<Item, 'corrections'>): Correction[] => corrections.filter(({ end, isDone }) => end === undefined && !isDone)
/** What was suggested about the minutes before the meeting is before it now, each once: with all that was put right since everybody was sent them. */
export const bring = (held: Held, item: string, those: readonly Correction[]): Held => {
  const { corrections } = itemAt(held, item)
  // What was put right once more since they looked is settled as it says now.
  const kept = corrections.filter(({ since, words }) => !since || those.some((one) => one.since === since && one.words === words))
  // What was done before the meeting, and was put back since, is there to settle.
  const stay = kept.map((one) => (one.isDone && those.find(({ id, isDone }) => id === one.id && !isDone)) || one)
  const isThere = ({ id, since }: Correction) => stay.some((one) => (since ? one.since === since : one.id === id))
  return withItem(held, item, { corrections: [...stay, ...those.filter((one) => !isThere(one))] })
}
/** They are approved: as they are, or as corrected. `came` is what comes of all of that, by which of them it stands beside. */
export const approveMinutes = (held: Held, item: string, came: ReadonlyMap<string, string> = new Map()): Held => {
  inSession(held)
  const { kind, corrections } = itemAt(held, item)
  if (kind !== 'minutes') throw new NotDone('gone')
  if (openCorrections({ corrections }).length > 0) throw new NotDone('corrections-open')
  return withItem(held, item, { outcome: 'adopted', ...(came.size > 0 ? { corrections: corrections.map((one) => (came.has(one.id) ? { ...one, came: came.get(one.id)! } : one)) } : {}) })
}

/** What becomes of the meeting where something new is moved at it. */
const putOn = (held: Held, motion: HeldMotion): Held => ({
  ...held,
  motions: [...held.motions.filter(({ id }) => id !== motion.id), motion],
  meeting: { ...held.meeting, over: held.meeting.over?.what === 'recess' ? held.meeting.over : null },
})

/**
 * Somebody moved something. What is up by itself is an item on the agenda from
 * then on, after what it came out of, and the meeting is at that; anything else
 * is on top of what is before the meeting. `written` is the one of a member
 * that it is.
 */
export const make = (held: Held, moved: Moved, doing: Doing, { written, now: but }: { written?: HeldMotion; now?: Partial<Now> } = {}): Held => {
  inSession(held)
  noBallot(held)
  inOrder(held, moved.kind, doing, but)
  const before = written ? lowerIfLast({ ...held, motions: held.motions.filter(({ id }) => id !== written.id) }, written.mover) : held
  const row = { ...rowOf(before, moved, 'pending', doing), ...(written ? { id: written.id } : {}) }
  if (!isMain(moved.kind)) return putOn(before, { ...row, on: moved.on ?? (rulesOf(moved.kind).class === 'privileged' ? null : (topOf(before.motions)?.id ?? null)) })
  // What was put on the agenda with nothing but what it is about is what somebody moves something about now.
  const wordless = before.items.find((one) => one.id === itemOf(before.meeting.step) && one.kind === 'motion' && one.outcome === null && one.motion === null && !one.filled && !one.asks && !before.motions.some(({ item, isItems }) => isItems && item === one.id))
  if (wordless) {
    const { words: motion = null, filled = null, mover = null, moverName = null } = moved
    return putOn(withItem(before, wordless.id, { motion, filled, mover, moverName, title: wordless.title ?? moved.title ?? null }), { ...row, title: wordless.title ?? row.title, item: wordless.id, isItems: true })
  }
  const up = afterUp(before)
  const heard = held.items.find(({ id, kind, outcome }) => id === itemOf(held.meeting.step) && kind === 'report' && outcome === null)
  const { held: withOne, id } = addToAgenda(
    heard ? withItem(before, heard.id, { outcome: 'done' }) : before,
    { kind: 'motion', title: moved.title ?? null, motion: moved.words ?? null, filled: moved.filled ?? null, mover: moved.mover ?? null, moverName: moved.moverName ?? null, under: up?.under ?? null },
    up?.after,
    doing
  )
  return putOn(withMeeting(withOne, { step: `item:${id}`, shown: null }), { ...row, item: id, isItems: true })
}

/** Somebody gives up a position: that is said, and nobody votes on it. */
export const heard = (held: Held, id: string): Held => {
  inSession(held)
  nothingUp(held)
  noBallot(held)
  const { effect, outcome } = itemAt(held, id)
  if (outcome !== null || effect?.what !== 'office' || effect.how !== 'resigned') throw new NotDone('not-pending')
  return withItem(held, id, { outcome: 'done' })
}

/** Whether somebody can make the motion that is on the agenda: once the meeting decided something about it, that is a motion of its own. */
export const canBePut = ({ outcome }: Pick<Item, 'outcome'>): boolean => outcome === null || outcome === 'withdrawn' || outcome === 'unseconded' || outcome === 'let-go'

/** The motion that is on the agenda is made. One that was put off, or laid on the table, is taken up as it was left. */
export const putItem = (held: Held, id: string, { mover, moverName }: Pick<Moved, 'mover' | 'moverName'>, doing: Doing, asks: Asks = {}, { fromTable = false }: { /** Somebody moved to have it back. */ fromTable?: boolean } = {}): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || item.kind === 'report' || item.kind === 'minutes' || item.kind === 'election') throw new NotDone('gone')
  if (item.asks && item.asks.what !== 'approval') throw new NotDone('gone')
  if (!canBePut(item) && !fromTable) throw new NotDone('not-pending')
  if (isAwaited(item)) throw new NotDone('is-awaited')
  noBallot(held)
  inOrder(held, 'main', doing)
  const before = held.motions.filter((one) => one.item === id && one.isItems).at(-1)
  const { noticedAt } = held.meeting
  const row = rowOf(
    held,
    {
      kind: 'main',
      title: item.title,
      words: before?.words ?? item.motion,
      filled: before?.filled ?? item.filled,
      ...(mover || moverName ? { mover, moverName } : { mover: item.mover, moverName: item.moverName }),
      fromCommittee: item.fromOutcome === null ? null : item.fromCommittee,
      told: noticedAt !== null && item.askedAt <= noticedAt,
      bylaws: item.bylaws,
      ...asks,
    },
    'pending',
    doing
  )
  const main: HeldMotion = {
    ...row,
    item: id,
    isItems: true,
    template: before?.template ?? row.template,
    wordsFirst: before?.wordsFirst ?? null,
    // It was moved and seconded before, here or at the last meeting. A change to the bylaws that came up there without its notice is moved here for the first time.
    seconded: before?.seconded ?? (!item.bylaws && (item.fromOutcome === 'postponed' || item.fromOutcome === 'tabled' || (item.fromOutcome === 'referred' && item.fromCommittee === null))),
  }
  const up = putOn(withMeeting(withItem(held, id, { outcome: null, ...(asks.wordForWord === undefined ? {} : { wordForWord: asks.wordForWord }), ...(asks.heldTo === undefined ? {} : { heldTo: asks.heldTo }), ...(asks.version === undefined ? {} : { version: asks.version }) }), { step: `item:${id}`, shown: null }), main)
  const other = before ? undefined : otherWordsOf(up, main)
  return other ? putOn(up, rowOf(up, { kind: 'amend', on: main.id, words: other.words, fromCommittee: other.committee }, 'pending', doing)) : up
}

/** The other words that a committee recommends for what comes back from it: they are before the meeting with it, as an amendment that is the committee's, unless nobody can have it read otherwise. */
const otherWordsOf = (held: Held, main: HeldMotion): { words: string; committee: string } | undefined => {
  const { recommends, fromCommittee, asks } = itemAt(held, main.item!)
  return recommends?.what === 'other-words' && recommends.words && fromCommittee && !asks && !wordsStand(held, main) ? { words: recommends.words, committee: fromCommittee } : undefined
}

/*
 * Between a meeting and a committee: see `referrals/`.
 */

/** What a committee would say of what it was sent is moved there as any motion is, and voted on. */
export const recommend = (held: Held, id: string, { recommends, words, mover, moverName, takes, asks }: { recommends: Recommending; words: string } & Pick<Moved, 'mover' | 'moverName'> & Asks, doing: Doing): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || item.asks?.what !== 'report') throw new NotDone('gone')
  if (item.asks.isBack) throw new NotDone('taken-back-there')
  if (item.outcome !== null) throw new NotDone('not-pending')
  noBallot(held)
  inOrder(held, 'main', doing)
  return putOn(withMeeting(held, { step: `item:${id}`, shown: null }), { ...rowOf(held, { kind: 'main', title: item.title, words, recommends, mover, moverName, takes, asks }, 'pending', doing), item: id, isItems: true })
}

/** What a committee found out about what it was sent, where there is nothing in that for them to recommend. */
export const foundOut = (held: Held, id: string, report: string | null): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || item.asks?.what !== 'report') throw new NotDone('gone')
  if (item.asks.isBack) throw new NotDone('taken-back-there')
  if (pileOf(held.motions).some((one) => one.item === id)) throw new NotDone('still-pending')
  return withItem(held, id, { report, recommends: null, outcome: 'done' })
}

/** How what a committee is to do stands, as they say at their meeting, or at the one that sent it to them. Once all of it is done theirs is done with it. */
export const sayTasks = (held: Held, id: string, tasks: Task[]): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || !item.tasks) throw new NotDone('gone')
  return withItem(held, id, { tasks, ...(item.asks ? { outcome: isAllDone(tasks) ? 'done' : null } : {}) })
}

/** The committee says at the meeting what it thinks of what was sent to it. */
export const reportNow = (held: Held, id: string, { recommends, report }: Pick<Reported, 'recommends' | 'report'>): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || item.asks || !item.fromCommittee || item.kind === 'report') throw new NotDone('gone')
  if (item.outcome !== null || pileOf(held.motions).some((one) => one.item === id)) throw new NotDone('not-pending')
  return withItem(held, id, { recommends, report })
}

/** Take back from a committee what it was to report on, and hasn't. Everybody was told that it would be back today, so that takes a majority. */
export const dischargeCommittee = (held: Held, id: string, { words, mover, moverName }: Pick<Moved, 'mover' | 'moverName'> & { words: string }, doing: Doing): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || !isAwaited(item)) throw new NotDone('gone')
  if (item.outcome !== null) throw new NotDone('not-pending')
  noBallot(held)
  inOrder(held, 'main', doing)
  return putOn(withMeeting(held, { step: `item:${id}`, shown: null }), rowOf(held, { kind: 'discharge-committee', item: id, title: item.title, words, mover, moverName, told: true }, 'pending', doing))
}

/** Leave it with the committee until a later meeting: by the day of that, or the next one. */
export const giveMoreTime = (held: Held, id: string, { mover, moverName, until = null }: Pick<Moved, 'mover' | 'moverName' | 'until'>, doing: Doing): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || item.asks || !item.fromCommittee || !item.referral || item.kind === 'report') throw new NotDone('gone')
  if (item.outcome !== null) throw new NotDone('not-pending')
  noBallot(held)
  inOrder(held, 'main', doing)
  return putOn(withMeeting(held, { step: `item:${id}`, shown: null }), rowOf(held, { kind: 'refer', item: id, committee: item.fromCommittee, until, recommends: { what: 'more-time' }, mover, moverName }, 'pending', doing))
}

/** To which of their meetings a committee is to report, while they talk about sending it there. */
export const reportOn = (held: Held, id: string, until: string | null): Held => {
  if (pendingAt(held, id).kind !== 'refer') throw new NotDone('gone')
  return withMotion(held, id, { until })
}

/** What goes to committees is before the meeting, all of it at once, with the question whether anybody objects: whoever asks that needs no second. */
export const askForAll = (held: Held, id: string, doing: Doing, asks: Asks): { up: Held; motion: HeldMotion } => {
  if (!itemAt(held, id).work) throw new NotDone('gone')
  const up = putItem(held, id, {}, doing, asks)
  const { id: motion } = topOf(up.motions)!
  const asked = putToVote(up, motion, 'consent')
  return { up: asked, motion: topOf(asked.motions)! }
}
/** It is adopted as nobody objects. */
export const noObjection = (held: Held, id: string, doing: Doing, asks: Asks = {}, comes: Pick<Decision, 'unmet' | 'takingPart'> = {}): Held => {
  const { up, motion } = askForAll(held, id, doing, asks)
  return decide(up, motion.id, { ...comes, adopted: true }, doing)
}

/** Somebody objects to some of them, or would talk about them: each is a motion of its own, right after what the others are still asked for at once, as any one member can ask (27:10). `was` is what was there as they said so. */
export const byItself = (held: Held, id: string, { was, rest, ones }: { was: Item['work']; rest: Pick<Item, 'work' | 'title' | 'motion'>; ones: readonly NewItem[] }, doing: Doing): Held => {
  inSession(held)
  const item = itemAt(held, id)
  if (item.state !== 'on' || !item.work || !isSame(item.work, was)) throw new NotDone('gone')
  if (item.outcome !== null || pileOf(held.motions).some((other) => other.item === id)) throw new NotDone('not-pending')
  // What was taken out before it comes up before it.
  const last = inLine(held.items).filter(({ id: its, under }) => its === id || under === id).at(-1)!
  return ones.reduce<{ held: Held; id: string }>((now, one) => addToAgenda(now.held, { ...one, under: id }, now.id, doing), { held: withItem(held, id, rest), id: last.id }).held
}

export const second = (held: Held, id: string): Held => {
  pendingAt(held, id)
  return withMotion(held, id, { seconded: true })
}

/** What becomes of a motion becomes of the item it is what for, which reads as the motion did by then, and is whose it was. */
export const became = (held: Held, motion: HeldMotion, outcome: Outcome): Held => {
  if (!motion.isItems) return held
  if (motion.recommends) {
    // Whatever else became of what a committee would say, it has yet to say something.
    if (outcome !== 'adopted') return withItem(held, motion.item, { recommends: null, report: null, outcome: held.meeting.state === 'adjourned' ? 'unreached' : null })
    const { report = null, ...recommends } = motion.recommends
    return withItem(held, motion.item, { recommends, report, outcome: recommends.what === 'more-time' ? 'postponed' : 'done' })
  }
  const { words, filled, mover, moverName } = motion
  return withItem(held, motion.item, { outcome, ...(words || filled ? { motion: words, filled } : {}), ...(mover || moverName ? { mover, moverName } : {}) })
}

/** Whoever made it withdraws it, and with it goes whatever is on top of it. `unseconded` where nobody would second it. */
export const withdraw = (held: Held, id: string, { now }: Pick<Doing, 'now'>, { unseconded = false }: { unseconded?: boolean } = {}): Held => {
  const motion = pendingAt(held, id)
  const over = new Set(pileOf(held.motions).filter(({ nth }) => nth >= motion.nth).map((one) => one.id))
  const gone = { ...held, motions: held.motions.map((one) => (over.has(one.id) ? { ...one, state: 'withdrawn' as const, outcome: 'withdrawn' as const, decidedAt: now, ...(unseconded ? { why: 'no-second' as const } : {}) } : one)) }
  return became(gone, motion, unseconded ? 'unseconded' : 'withdrawn')
}

/** What is said of a motion is put right, or added: it is no change to it that anybody voted on. */
export const say = (held: Held, id: string, said: Partial<Pick<HeldMotion, 'title' | 'words' | 'filled' | 'mover' | 'moverName' | 'committee' | 'until' | 'lasts' | 'told'>>): Held => {
  const motion = pendingAt(held, id)
  // What a committee would say was chosen, and is not written.
  if (motion.recommends && said.words) throw new NotDone('gone')
  const now = withMotion(held, id, said)
  if (!motion.isItems || motion.item === null) return now
  const { changes } = itemAt(held, motion.item)
  // A value that somebody said its words come to is of the words it had. In others it is for them to say again.
  const isOwn = said.words !== undefined && !said.filled && said.words !== motion.words
  const left = changes?.filter(({ what }) => what !== 'setting' && what !== 'service')
  return withItem(now, motion.item, {
    // What is on the agenda is called what it is about, as soon as somebody says that.
    ...(said.title ? { title: said.title } : {}),
    ...(isOwn && changes && left!.length < changes.length ? { changes: left!.length > 0 ? left : null } : {}),
  })
}

/** What it takes by the documents, once it is about something else, or others are there; and what that is for a vote that is under way. */
export const takesNow = (held: Held, id: string, { takes = null, asks = null }: Pick<Asks, 'takes' | 'asks'>, needs?: Needs | null): Held => withMotion(held, id, { takes, asks, ...(needs === undefined ? {} : { needs }) })

/** Whoever keeps the meeting says that it would change the bylaws, or that it does not after all: but for one that does by what it is tied to. */
export const touchesBylaws = (held: Held, id: string, bylaws: boolean): Held => {
  const motion = pendingAt(held, id)
  if (!isMain(motion.kind)) throw new NotDone('gone')
  if (!bylaws && motion.isItems && isOfBylaws(tiesOf(itemAt(held, motion.item!)))) throw new NotDone('is-tied')
  // It is so at the next meeting too, where it comes up there.
  return withMotion(motion.isItems ? withItem(held, motion.item, { bylaws }) : held, id, { bylaws })
}
/** One of which it can still be said what it changes: not once they vote on it. */
const stillToSay = (held: Held, item: string): { its: Item; motion: HeldMotion | undefined } => {
  const its = itemAt(held, item)
  const motion = held.motions.findLast(({ isItems, item: of }) => isItems && of === item)
  if (its.kind !== 'motion' || its.filled?.people || its.asks || its.work || its.outcome !== null || motion?.state === 'voting') throw new NotDone('not-pending')
  noBallot(held)
  return { its, motion }
}
/** Who does what once it is adopted. One that changes something in the documents, or has a service do something, is about that. */
export const sayPeople = (held: Held, item: string, effect: Effect | null): Held => {
  const { its, motion } = stillToSay(held, item)
  if (effect && tiesOf({ changes: its.changes, filled: motion?.filled ?? its.filled }).length > 0) throw new NotDone('not-pending')
  return withItem(held, item, { effect })
}
/** What it changes once it is adopted, as somebody says while the meeting has it before them. */
export const tieTo = (held: Held, item: string, how: (ties: readonly Tie[], filled: Item['filled']) => Tie[]): Held => {
  const { its, motion } = stillToSay(held, item)
  if (effectOf(its)) throw new NotDone('not-pending')
  const filled = motion?.filled ?? its.filled
  const [was, changes] = [tiesOf({ changes: its.changes, filled }), how(tiesOf({ changes: its.changes, filled }), filled)]
  const [before, after] = [isOfBylaws(was), isOfBylaws(changes)]
  // What the secretary said of the bylaws stays, where this says nothing of them.
  const bylaws = before === after ? {} : { bylaws: after }
  const now = withItem(held, item, { changes, ...bylaws })
  return motion ? withMotion(now, motion.id, bylaws) : now
}

/** The chair lets it be voted on, though everybody has not had its words: why is written down with it. */
export const letThrough = (held: Held, id: string, why: string): Held => {
  if (!notSentOf(held, onTopAt(held, id))) throw new NotDone('not-pending')
  return withMotion(held, id, { letThrough: why })
}
/** It is for the next meeting, with its words and whose it is, so that everybody can have them before that. */
export const bringNext = (held: Held, id: string, doing: Pick<Doing, 'now'>): Held => {
  const why = notSentOf(held, onTopAt(held, id))
  if (!why) throw new NotDone('not-pending')
  return withMeeting(dispose(withMotion(held, id, { why }), 'postponed', doing), { over: { what: 'result', motion: id, until: new Date(doing.now.getTime() + SHOWN_MS).toISOString() } })
}

/** Whether something that the notice did not have belongs to what a special meeting was called for. If it doesn't, it comes up at the next one. */
export const belongs = (held: Held, id: string, does: boolean, doing: Pick<Doing, 'by' | 'now'>): Held => {
  const item = askedIfItBelongs(held, id)
  if (does) return withItem(held, id, { belongs: belongsBy(held, doing) })
  const motion = pileOf(held.motions).find((one) => one.isItems && one.item === id && isMain(one.kind))
  if (!motion) return withItem(held, id, withWords(held, { ...item, outcome: 'postponed' }))
  return withMeeting(dispose(withMotion(held, onTopAt(held, motion.id).id, { why: 'purpose' }), 'postponed', doing), { over: { what: 'result', motion: motion.id, until: new Date(doing.now.getTime() + SHOWN_MS).toISOString() } })
}

/*
 * Blanks.
 */

const sameName = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()
const openIn = (motion: HeldMotion, name: string) => {
  const blank = motion.filled && openBlanks(motion.filled).find((one) => sameName(one.name, name))
  if (!blank) throw new NotDone('gone')
  return blank
}

/** Somebody says what should be in a blank. Said twice, it is there once. */
export const suggest = (held: Held, id: string, name: string, is: Value, by: string | null): Held => {
  const motion = pendingAt(held, id)
  const { name: blank } = openIn(motion, name)
  if (motion.suggested.some((one) => one.blank === blank && isSame(one.is, is))) return held
  return withMotion(held, id, { suggested: [...motion.suggested, { id: randomUUID(), blank, is, by }] })
}
export const unsuggest = (held: Held, id: string, which: string): Held => withMotion(held, id, { suggested: pendingAt(held, id).suggested.filter((one) => one.id !== which) })
/** The other way round: from the least up. */
export const turnRound = (held: Held, id: string, blank: string): Held => {
  const { turned } = pendingAt(held, id)
  return withMotion(held, id, { turned: turned.includes(blank) ? turned.filter((one) => one !== blank) : [...turned, blank] })
}
/** What came of the vote on one that was said: it is in, or the next is voted on. */
export const settleBlank = (held: Held, id: string, which: string, isIn: boolean, { by, now }: Pick<Doing, 'by' | 'now'>): Held => {
  const motion = pendingAt(held, id)
  const one = motion.suggested.find((each) => each.id === which)
  if (!one || !motion.filled) throw new NotDone('gone')
  openIn(motion, one.blank)
  // Somebody else can have said one meanwhile that goes before it.
  if (inTurn(motion.suggested, one.blank, motion.turned.includes(one.blank)).find(({ isLost }) => !isLost) !== one) throw new NotDone('not-pending')
  if (!isIn) return withMotion(held, id, { suggested: motion.suggested.map((each) => (each.id === which ? { ...each, isLost: true } : each)) })
  return withMotion(held, id, {
    filled: { ...motion.filled, blanks: motion.filled.blanks.map((blank) => (sameName(blank.name, one.blank) ? { ...blank, is: one.is, by, at: now.toISOString() } : blank)) },
    suggested: motion.suggested.filter((each) => each.blank !== one.blank),
  })
}

/*
 * Votes.
 */

/** What is still to be said before anybody can vote on it. */
export const lacksOf = (motion: HeldMotion, { files, items }: Pick<Held, 'files' | 'items'>): 'open-blanks' | 'needs-document' | 'needs-words' | 'needs-committee' | undefined => {
  if (motion.filled && openBlanks(motion.filled).length > 0) return 'open-blanks'
  const document = motion.filled?.document
  if (document && !files.some(({ id }) => id === document.file)) return 'needs-document'
  // A change to the documents, or an election, says itself what it is.
  const saysItself = motion.isItems && items.some(({ id, kind }) => id === motion.item && kind !== 'motion')
  if ((motion.kind === 'amend' || (isMain(motion.kind) && !saysItself)) && !motion.words && !motion.filled) return 'needs-words'
  if (motion.kind === 'refer' && !motion.committee) return 'needs-committee'
  return undefined
}

/** The chair puts it to a vote. */
export const putToVote = (held: Held, id: string, method: Method, needs: Needs | null = null): Held => {
  inSession(held)
  const motion = onTopAt(held, id)
  const lacks = lacksOf(motion, held)
  if (lacks) throw new NotDone(lacks)
  if (notSentOf(held, motion)) throw new NotDone('not-sent')
  return withMeeting(withMotion(held, id, { state: 'voting', method, needs }), { over: null, calling: null })
}
/** It is talked about again. */
export const stopVote = (held: Held, id: string): Held => {
  if (onTopAt(held, id).state !== 'voting') throw new NotDone('not-pending')
  return { ...withMeeting(withMotion(held, id, { state: 'pending', method: null, needs: null }), { calling: null }), votes: held.votes.filter(({ motion }) => motion !== id) }
}

/** What somebody answers as their name is called for a vote; null takes it back. */
export const answerRoll = (held: Held, id: string, person: string, answer: RollAnswer | null): Held => {
  const motion = onTopAt(held, id)
  if (motion.state !== 'voting' || motion.method !== 'roll-call') throw new NotDone('not-pending')
  if (!votersOf(held).some((one) => one.id === person)) throw new NotDone('gone')
  const others = held.votes.filter((one) => one.motion !== id || one.person !== person)
  return withMeeting({ ...held, votes: answer ? [...others, { motion: id, person, answer }] : others }, { calling: held.meeting.calling === person ? null : held.meeting.calling })
}

export interface Decision {
  adopted: boolean
  /** Only where it was counted, and nobody was called by name. */
  count?: { for: number; against: number; /** Of a ballot: those with nothing on them. */ abstained?: number }
  /** Of one that enough voted for: what the documents ask besides that isn't so, so that it doesn't count. */
  unmet?: string[]
  /** How many took part in it, where somebody has written down who is there. */
  takingPart?: number | null
  /** What the chair said, where it was the chair's to decide. */
  ruling?: string | null
  /** What the documents ask of the motion that is before the meeting again by it. */
  asks?: Asks
}

/** How many for and against, where there was a count. */
const countedAt = (held: Held, motion: HeldMotion, method: Method | null, count: Decision['count']): { for: number; against: number; abstained: number | null } | undefined => {
  if (method === null || !isCounted(method)) return undefined
  if (method === 'roll-call') return countOf(answersTo(held, motion.id).values())
  if (!count) throw new NotDone('needs-count')
  // Somebody can have voted before the meeting, and not be there.
  if (method === 'ballot') return { ...count, abstained: count.abstained ?? null }
  if (count.for + count.against > held.attendees.filter(isThere).length) throw new NotDone('too-many-votes')
  return { ...count, abstained: null }
}

/** An item with the words that its motion was left at, where it is taken up again by them. */
const withWords = (held: Held, item: Item): Item => {
  const motion = held.motions.filter((one) => one.item === item.id && one.isItems && !one.recommends).at(-1)
  return motion && (motion.words || motion.filled) ? { ...item, motion: motion.words, filled: motion.filled } : item
}

/** Something becomes of the motion that is up, and of all that is on it, without a vote on any of them. */
const dispose = (held: Held, outcome: Outcome, { now }: Pick<Doing, 'now'>, more: Partial<Item> = {}): Held => {
  const pile = pileOf(held.motions)
  const main = pile.findLast(({ kind }) => isMain(kind))
  if (!main) return held
  const under = new Set(pile.filter(({ nth }) => nth >= main.nth).map(({ id }) => id))
  const done = { ...held, motions: held.motions.map((one) => (under.has(one.id) ? { ...one, state: 'decided' as const, outcome, decidedAt: now } : one)) }
  if (!main.isItems || main.item === null) return done
  if (main.recommends) return withItem(done, main.item, { outcome, ...more })
  const { motion, filled } = withWords(held, itemAt(held, main.item))
  const { mover, moverName } = main
  return withItem(done, main.item, { motion, filled, ...(mover || moverName ? { mover, moverName } : {}), outcome, ...more })
}

/** What is put off to another moment of this meeting, and not to the next one. */
export const LATER = 'later'
/** The day in what says until when, where that is one. */
const dayIn = (until: string | null): string | null => (until && /^\d{4}-\d\d-\d\d$/.test(until) ? until : null)

/** What an adopted motion does, or a lost one where that does something. */
const does = (held: Held, motion: HeldMotion, outcome: 'adopted' | 'lost' | 'not-yet', asks: Asks | undefined, doing: Doing): Held => {
  const { now, locale } = doing
  const adopted = outcome === 'adopted'
  // It is before the meeting by that, and nobody's to report on any more.
  if (motion.kind === 'discharge-committee' && motion.item !== null && adopted) return putItem(withItem(held, motion.item, { fromCommittee: null }), motion.item, {}, doing, asks)
  const on = motion.on === null ? undefined : held.motions.find(({ id }) => id === motion.on)
  if (motion.kind === 'object-to-considering') return adopted ? held : dispose(held, 'dropped', { now })
  if (isMain(motion.kind)) return became(held, motion, outcome)
  if (!adopted) return held
  switch (motion.kind) {
    case 'amend': {
      if (!on) return held
      // What amends is written as the whole would read. Without that somebody says it afterwards.
      const text = motion.words ?? (motion.filled ? asText(motion, locale) : null)
      if (text === null || (on.kind !== 'amend' && !isMain(on.kind))) return held
      return withMotion(held, on.id, { ...reworded(text, on, locale), wordsFirst: on.wordsFirst ?? asText(on, locale) })
    }
    case 'refer':
      return motion.recommends ? withItem(held, motion.item, { outcome: 'referred', backOn: dayIn(motion.until) }) : dispose(held, 'referred', { now }, { fromCommittee: motion.committee, backOn: dayIn(motion.until) })
    case 'postpone': {
      const isLater = motion.until === LATER
      const put = dispose(held, 'postponed', { now })
      const main = pileOf(held.motions).findLast(({ kind }) => isMain(kind))
      // It is still to come today, so it is not over with.
      return isLater && main?.isItems ? withItem(put, main.item, { outcome: null }) : put
    }
    case 'postpone-indefinitely':
      return dispose(held, 'dropped', { now })
    case 'table':
      return dispose(held, 'tabled', { now })
    case 'close-debate':
      return on ? withMotion(held, on.id, { isClosed: true }) : held
    case 'withdraw':
      return on && (on.state === 'pending' || on.state === 'voting') ? withdraw(held, on.id, { now }) : held
    case 'recess':
      return withMeeting(held, { over: { what: 'recess', until: motion.lasts ? new Date(now.getTime() + motion.lasts * 60_000).toISOString() : null } })
    case 'adjourn':
      return adjourn(held, { now })
    case 'reconsider':
      return on ? takenUpAgain(held, on, now) : held
    case 'take-from-table':
      return motion.item !== null && held.items.some(({ id, outcome }) => id === motion.item && outcome === 'tabled') ? putItem(held, motion.item, {}, doing, asks, { fromTable: true }) : held
    default:
      return held
  }
}

/** It is before the meeting again, as if nobody had voted on it. */
const takenUpAgain = (held: Held, motion: HeldMotion, now: Date): Held => {
  if (motion.state !== 'decided') return held
  const again = withMotion(held, motion.id, { state: 'pending', outcome: null, unmet: null, wordsAdopted: null, decidedAt: null, method: null, needs: null, for: null, against: null, abstained: null, takingPart: null, isClosed: false, nth: nextNth(held), madeAt: now })
  const voted = { ...again, votes: again.votes.filter((one) => one.motion !== motion.id) }
  // More time for a committee is about something that is on the agenda, and nothing that is moved.
  const back = motion.kind === 'refer' && motion.recommends ? withItem(voted, motion.item, { outcome: null, backOn: null }) : voted
  return motion.item === null ? back : withMeeting(motion.isItems ? withItem(back, motion.item, { outcome: null, ...(motion.recommends ? { recommends: null, report: null } : {}) }) : back, { step: `item:${motion.item}`, shown: null })
}

/** What the chair says came of it is written down, and is done. */
export const decide = (held: Held, id: string, { adopted: hasVotes, count, unmet = [], takingPart = null, ruling = null, asks }: Decision, doing: Doing): Held => {
  inSession(held)
  const motion = onTopAt(held, id)
  if (notSentOf(held, motion)) throw new NotDone('not-sent')
  // By the vote that is on: what the chair decides, or anybody can have, has none.
  const method = motion.state === 'voting' ? motion.method : null
  const counted = countedAt(held, motion, method, count)
  // Enough votes are not all that the documents ask of some.
  const outcome = !hasVotes ? 'lost' : unmet.length > 0 && isMain(motion.kind) ? 'not-yet' : 'adopted'
  const adopted = outcome === 'adopted'
  const decided = withMotion(held, id, {
    state: 'decided',
    outcome,
    unmet: outcome === 'not-yet' ? unmet : null,
    // What everybody voted for is what the next meeting has, in the words it had then.
    wordsAdopted: adopted && isMain(motion.kind) ? asText(motion, doing.locale) || null : null,
    decidedAt: doing.now,
    method,
    ruling,
    for: counted?.for ?? null,
    against: counted?.against ?? null,
    abstained: counted?.abstained ?? null,
    takingPart: method === null ? null : takingPart,
  })
  const done = does(decided, { ...motion, state: 'decided' }, outcome, asks, doing)
  if (done.meeting.state === 'adjourned' || done.meeting.over?.what === 'recess') return done
  return withMeeting(done, { over: { what: 'result', motion: id, until: new Date(doing.now.getTime() + SHOWN_MS).toISOString() }, calling: null })
}
