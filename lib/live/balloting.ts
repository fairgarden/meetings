import { createHash, randomUUID } from 'node:crypto'
import { BLANK, isCast, NOT_COUNTED, type BallotMethod, type Choice } from '../ballots/kinds.ts'
import type { Attendee } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { addsUp } from '../order/elections.ts'
import type { Count } from '../order/votes.ts'
import { decide, putToVote, type Decision, type Doing } from './doing.ts'
import { electionAt, noBallot, roundOf, seatsLeft } from './electing.ts'
import { quorumOf, votersOf, type Ballot, type BallotCount, type Held } from './held.ts'
import type { Needs } from './kinds.ts'
import { itemOf } from './steps.ts'

/**
 * How a ballot is opened, closed, and declared, or dropped: as in `doing.ts`,
 * each a function from how it was to how it is then. What nobody but whoever
 * voted may ever see is not in any of it: how the votes come in is in
 * `ballots/casting.ts`.
 */

const patched = (held: Held, id: string, patch: Partial<Ballot>): Held => ({ ...held, ballots: held.ballots.map((row) => (row.id === id ? { ...row, ...patch } : row)) })
export const ballotAt = ({ ballots }: Pick<Held, 'ballots'>, id: string): Ballot => {
  const found = ballots.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}

/** Why a ballot can't be held in one of the ways there are: nobody is in the room, or somebody who may vote is not. */
export const whyNotBy = (held: Pick<Held, 'attendees'>, method: BallotMethod): 'nobody-here' | 'somebody-online' | undefined => {
  const voters = votersOf(held)
  if (method === 'passed' && !voters.some(({ status }) => status === 'here')) return 'nobody-here'
  if (method === 'paper' && voters.some(({ status }) => status === 'online')) return 'somebody-online'
  return undefined
}

/** Who votes where: on the one device, whoever is in the room; and everybody who is online on their own, however it is held. */
export const votesOn = ({ method }: Pick<Ballot, 'method'>, { status, votes }: Pick<Attendee, 'status' | 'votes'>): 'own' | 'passed' | undefined => {
  if (!votes) return undefined
  if (status === 'online') return isCast(method) ? 'own' : undefined
  return status === 'here' ? (method === 'own-devices' ? 'own' : method === 'passed' ? 'passed' : undefined) : undefined
}

/**
 * The last one on what the meeting is at, once it was declared: until the next
 * item. By then nobody knows any more who voted on it, so whoever was too late
 * is told what to do about that together with everybody else.
 */
export const declaredLast = ({ meeting, ballots, motions }: Pick<Held, 'meeting' | 'ballots' | 'motions'>): Ballot | undefined => {
  const item = itemOf(meeting.step)
  const last = ballots.findLast(({ election, motion }) => (election ?? motions.find(({ id }) => id === motion)?.item) === item)
  return last?.state === 'declared' ? last : undefined
}

/** Who may vote on it now, or has: whoever came since is one of them. */
export const votersOn = (held: Pick<Held, 'attendees' | 'turns'>, { id }: Pick<Ballot, 'id'>): Attendee[] => {
  const turns = new Set(held.turns.filter(({ ballot }) => ballot === id).map(({ person }) => person))
  const there = new Set(votersOf(held).map((one) => one.id))
  return held.attendees.filter((one) => there.has(one.id) || turns.has(one.id))
}
/** Who has yet to. */
export const waitingFor = (held: Pick<Held, 'attendees' | 'turns'>, ballot: Pick<Ballot, 'id'>): Attendee[] => {
  const turns = new Set(held.turns.filter((one) => one.ballot === ballot.id).map(({ person }) => person))
  return votersOn(held, ballot).filter(({ id }) => !turns.has(id))
}
/** Of whoever votes here: how many did so from home is not said to anybody. */
export const howMany = (held: Pick<Held, 'attendees' | 'turns'>, ballot: Pick<Ballot, 'id'>): { voted: number; of: number } => {
  const of = votersOn(held, ballot).length - fromHome(held, ballot)
  return { voted: of - waitingFor(held, ballot).length, of }
}
const fromHome = ({ turns }: Pick<Held, 'turns'>, { id }: Pick<Ballot, 'id'>): number => turns.filter((one) => one.ballot === id && one.how === 'absentee').length
/** How many might vote here at the most: whoever went since may have left a slip. */
const mostHere = (held: Pick<Held, 'attendees' | 'turns'>, ballot: Pick<Ballot, 'id' | 'voters'>): number => Math.max(howMany(held, ballot).of, ballot.voters)

export interface Opening {
  method: BallotMethod
  /** What is voted on, as it reads now, and its digest. */
  words: string
  digest: string
  /** Of an election: who can be picked. */
  choices?: readonly Choice[]
  tellers?: readonly string[]
  /** Of a motion: how many votes it takes, and what the documents ask besides. */
  needs?: Needs | null
}

const rowFor = (held: Held, what: Pick<Ballot, 'election' | 'motion' | 'round' | 'seats' | 'choices'>, { method, words, digest, tellers = [] }: Opening, { by, now }: Pick<Doing, 'by' | 'now'>): Ballot => ({
  tenant: held.meeting.tenant,
  id: randomUUID(),
  meeting: held.meeting.code,
  ...what,
  method,
  words,
  digest,
  voters: votersOf(held).length,
  cast: null,
  blank: null,
  notCounted: null,
  whyNotCounted: null,
  needed: null,
  state: 'open',
  why: null,
  tellers: [...tellers],
  absentee: null,
  openedAt: now,
  openedBy: by,
  closedAt: null,
  declaredAt: null,
})

const mayBe = (held: Held, method: BallotMethod) => {
  noBallot(held)
  if (votersOf(held).length === 0) throw new NotDone('nobody-votes')
  const why = whyNotBy(held, method)
  if (why) throw new NotDone(why)
}

/** Which vote on a motion this would be: one more after one that was tied, or that somebody had taken again. */
export const roundOn = ({ ballots }: Pick<Held, 'ballots'>, motion: string): number => ballots.filter((one) => one.motion === motion && one.state !== 'dropped').length + 1

/** A motion is voted on by ballot. */
export const openOnMotion = (held: Held, motion: string, how: Opening, doing: Pick<Doing, 'by' | 'now'>): Held => {
  mayBe(held, how.method)
  if (how.method === 'hands') throw new NotDone('wrong')
  const row = rowFor(held, { election: null, motion, round: roundOn(held, motion), seats: 1, choices: [{ id: 'yes', name: 'yes' }, { id: 'no', name: 'no' }] }, how, doing)
  return { ...putToVote(held, motion, 'ballot', how.needs), ballots: [...held.ballots, row] }
}

/** The next round of an election. */
export const openOnElection = (held: Held, election: string, how: Opening, doing: Pick<Doing, 'by' | 'now'>): Held => {
  const its = electionAt(held, election)
  if (held.meeting.state !== 'inSession' || itemOf(held.meeting.step) !== election) throw new NotDone('not-pending')
  if (its.state !== 'closed') throw new NotDone(its.state === 'decided' ? 'not-pending' : 'nominations-open')
  const quorum = quorumOf(held)
  if (quorum?.enough === false) throw new NotDone(quorum.outOfReach ? 'never-enough' : 'no-quorum')
  mayBe(held, how.method)
  if (how.method === 'hands' && !how.choices?.length) throw new NotDone('nobody-stands')
  const row = rowFor(held, { election, motion: null, round: roundOf(held, election), seats: seatsLeft(held, its), choices: [...(how.choices ?? [])] }, how, doing)
  return { ...held, elections: held.elections.map((one) => (one.id === election ? { ...one, state: 'voting' } : one)), ballots: [...held.ballots, row], meeting: { ...held.meeting, over: null } }
}

const openAt = (held: Held, id: string): Ballot => {
  const ballot = ballotAt(held, id)
  if (ballot.state !== 'open') throw new NotDone('ballot-closed')
  return ballot
}

/** Nobody votes any more. What the votes come to is written with it: see `ballots/counting.ts`. */
export const close = (held: Held, id: string, { now }: Pick<Doing, 'now'>): Held => {
  const ballot = openAt(held, id)
  if (!isCast(ballot.method)) throw new NotDone('needs-count')
  return patched(held, id, { state: 'closed', closedAt: now, voters: mostHere(held, ballot) })
}

/** What two tellers wrote down of the slips, or somebody of the hands. */
export interface TellersCount {
  /** How many slips there were in all; of hands there are none to count. */
  ballots: number
  blank: number
  notCounted: number
  whyNotCounted: string | null
  /** For each choice, by its id, and for each name that was written on one. */
  votes: Readonly<Record<string, number>>
  written: readonly { name: string; votes: number }[]
}
/** What is wrong with it, by the box it is about. */
export const wrongWith = (held: Pick<Held, 'attendees' | 'turns'>, ballot: Pick<Ballot, 'id' | 'method' | 'seats' | 'choices' | 'voters'>, { ballots, blank, notCounted, whyNotCounted, votes, written }: TellersCount): Record<string, string> => {
  // Whoever voted from home has no slip.
  const most = mostHere(held, ballot)
  const each = [...ballot.choices.map(({ id }) => votes[id] ?? 0), ...written.map((one) => one.votes)]
  // Of hands only the names are counted, and nobody raises both for one: more than there are people can't be.
  if (ballot.method === 'hands') return each.some((one) => one > most) || each.reduce((sum, one) => sum + one, 0) > most * ballot.seats ? { ballots: 'more-than-voters' } : {}
  if (ballots > most) return { ballots: 'more-than-voters' }
  if (notCounted > 0 && !whyNotCounted) return { 'why-not-counted': 'needs-why' }
  const off = addsUp({ ballots, blank, notCounted, votes: each, seats: ballot.seats })
  return off ? { ballots: off } : {}
}
/** The count of a ballot that is not cast here is in: it can be put right for as long as it is not declared. */
export const takeCount = (held: Held, id: string, count: TellersCount, { now }: Pick<Doing, 'now'>): Held => {
  const ballot = ballotAt(held, id)
  if (isCast(ballot.method) || (ballot.state !== 'open' && ballot.state !== 'closed')) throw new NotDone('ballot-closed')
  if (Object.keys(wrongWith(held, ballot, count)).length > 0) throw new NotDone('too-many-votes')
  const byHands = Object.values(count.votes).reduce((sum, one) => sum + one, 0) + count.written.reduce((sum, one) => sum + one.votes, 0)
  const isHands = ballot.method === 'hands'
  return patched(held, id, {
    state: 'closed',
    closedAt: ballot.closedAt ?? now,
    voters: mostHere(held, ballot),
    // One that can't be read is cast all the same: it counts for nobody, and in how many it takes. Of hands there are as many as were raised, or as many as it takes for that where each has several.
    cast: isHands ? Math.ceil(byHands / ballot.seats) : count.ballots - count.blank,
    blank: isHands ? 0 : count.blank,
    notCounted: isHands ? 0 : count.notCounted,
    whyNotCounted: count.whyNotCounted,
  })
}

/** It went wrong: what was voted goes, and that it was held, and why it did not count, stays. */
export const drop = (held: Held, id: string, why: string): Held => {
  const ballot = ballotAt(held, id)
  if (ballot.state !== 'open' && ballot.state !== 'closed') throw new NotDone('ballot-closed')
  const dropped = patched(held, id, { state: 'dropped', why, cast: null, blank: null, notCounted: null, whyNotCounted: null, absentee: null })
  // Where its motion is gone there is nothing to talk about again, and it goes all the same.
  if (ballot.motion !== null) return { ...dropped, motions: dropped.motions.map((one) => (one.id === ballot.motion && one.state === 'voting' ? { ...one, state: 'pending', method: null } : one)) }
  return { ...dropped, elections: dropped.elections.map((one) => (one.id === ballot.election ? { ...one, state: 'closed' } : one)) }
}

/** A ballot's count, as the page has it that somebody declares it from. */
export const seenOf = ({ ballots, counts }: Pick<Held, 'ballots' | 'counts'>, id: string): string => {
  const { cast, blank, notCounted } = ballotAt({ ballots }, id)
  const votes = counts.filter(({ ballot }) => ballot === id).map(({ choice, votes: many }) => `${choice}=${many}`)
  return createHash('sha256').update(JSON.stringify([cast, blank, notCounted, votes.sort()])).digest('base64url')
}

/** How many for and against, of a motion by ballot. A blank one is no vote cast. */
export const countOfMotion = (ballot: Pick<Ballot, 'id' | 'blank'>, counts: readonly BallotCount[]): Count & { abstained: number } => {
  const votes = (choice: string) => counts.find((one) => one.ballot === ballot.id && one.choice === choice)?.votes ?? 0
  return { for: votes('yes'), against: votes('no'), abstained: ballot.blank ?? votes(BLANK) }
}

/** The chair says what came of a motion by ballot. */
export const declareMotion = (held: Held, id: string, came: Pick<Decision, 'adopted' | 'unmet' | 'takingPart'>, doing: Doing): Held => {
  const ballot = ballotAt(held, id)
  if (ballot.state !== 'closed' || ballot.motion === null) throw new NotDone('not-pending')
  const count = countOfMotion(ballot, held.counts)
  return decide(patched(held, id, { state: 'declared', declaredAt: doing.now }), ballot.motion, { ...came, count }, doing)
}

/** Of a ballot's counts, those that are for nobody. */
export const forNobody = (choice: string): boolean => choice === BLANK || choice === NOT_COUNTED
