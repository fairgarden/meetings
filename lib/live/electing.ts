import { randomUUID } from 'node:crypto'
import { BLANK, MOST_NAMES, NOT_COUNTED, PERSON, WRITTEN, type Accepts, type ElectedHow } from '../ballots/kinds.ts'
import type { Attendee } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { canDeclare, comesTo, type Result, type Way } from '../order/elections.ts'
import type { Doing } from './doing.ts'
import { isThere, type Ballot, type BallotCount, type Candidate, type Election, type Held } from './held.ts'
import { itemOf } from './steps.ts'

/**
 * How somebody is elected at a meeting: whoever is nominated, and what becomes
 * of them. As in `doing.ts`, each is a function from how it was to how it is
 * then, which reads and writes nothing. The rules are in `order/elections.ts`,
 * and what the documents say in their place is the `Way` each is given.
 */

/** For how long the names of whoever was elected are over everything else on the screen. */
export const ELECTED_MS = 20_000

const patched = <Row extends { id: string }>(rows: readonly Row[], id: string, patch: Partial<Row>): Row[] => rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
const withElection = (held: Held, id: string, patch: Partial<Election>): Held => ({ ...held, elections: patched(held.elections, id, patch) })
const withCandidate = (held: Held, id: string, patch: Partial<Candidate>): Held => ({ ...held, candidates: patched(held.candidates, id, patch) })

export const electionAt = ({ elections }: Pick<Held, 'elections'>, id: string | null): Election => {
  const found = elections.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}
export const candidateAt = ({ candidates }: Pick<Held, 'candidates'>, id: string): Candidate => {
  const found = candidates.find((one) => one.id === id)
  if (!found) throw new NotDone('gone')
  return found
}

/** The one the meeting is at. */
export const electionUp = ({ meeting, elections }: Pick<Held, 'meeting' | 'elections'>): Election | undefined => elections.find(({ id }) => id === itemOf(meeting.step))

/** The ballot that is open, or closed and not declared: there is never more than one, and nothing goes on until the chair has said what came of it. */
export const undeclared = ({ ballots }: Pick<Held, 'ballots'>): Ballot | undefined => ballots.find(({ state }) => state === 'open' || state === 'closed')
export const noBallot = (held: Pick<Held, 'ballots'>): void => {
  if (undeclared(held)) throw new NotDone('ballot-open')
}

export const candidatesOf = ({ candidates }: Pick<Held, 'candidates'>, election: string): Candidate[] => candidates.filter((one) => one.election === election).sort((one, other) => one.nth - other.nth)

/** Whether it still wants a second, where the documents ask for one. */
export const wantsSecond = ({ seconded, fromCommittee, round }: Pick<Candidate, 'seconded' | 'fromCommittee' | 'round'>, { needsSecond }: Pick<Election, 'needsSecond'>): boolean => needsSecond && !seconded && fromCommittee === null && round === null

/** Who stands for it, and is on the next ballot. */
export const standing = (held: Pick<Held, 'candidates' | 'elections'>, election: string): Candidate[] => {
  const its = electionAt(held, election)
  return stillIn(held, election).filter((one) => !wantsSecond(one, its))
}
/** The same with whoever still wants a second. */
export const stillIn = (held: Pick<Held, 'candidates'>, election: string): Candidate[] => candidatesOf(held, election).filter((one) => one.round === null && !one.withdrawn && !one.isOff && one.accepts !== 'no' && one.mayServe !== false)
/** Everybody who was elected to it, also whoever said no since. */
export const wereElected = (held: Pick<Held, 'candidates'>, election: string): Candidate[] => candidatesOf(held, election).filter(({ round }) => round !== null)
/** Who was elected to it, and has not said no since. */
export const elected = (held: Pick<Held, 'candidates'>, election: string): Candidate[] => candidatesOf(held, election).filter(({ round, takes }) => round !== null && takes !== 'no')
/** How many are still to be elected. */
export const seatsLeft = (held: Pick<Held, 'candidates'>, { id, seats }: Pick<Election, 'id' | 'seats'>): number => Math.max(0, seats - elected(held, id).length)

/** Which vote on it comes next, from 1 up. One that was dropped was none. */
export const roundOf = ({ ballots }: Pick<Held, 'ballots'>, election: string): number => ballots.filter((one) => one.election === election && one.state !== 'dropped').length + 1

const same = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0
/** Somebody on the meeting's list by what they are called there. Of two with one name nobody knows which. */
export const personNamed = (attendees: readonly Attendee[], name: string): Attendee | undefined => {
  const found = attendees.filter((one) => one.name !== null && same(one.name, name.trim()))
  return found.length === 1 ? found[0] : undefined
}

/** Whether the list has somebody by that name already. */
export const isCalled = (attendees: readonly Pick<Attendee, 'name'>[], name: string): boolean => attendees.some((one) => one.name !== null && same(one.name.trim(), name.trim()))

export interface Nominated {
  account: string | null
  name: string
  by?: string | null
  byName?: string | null
  fromCommittee?: string | null
  /** They say so themselves, or are there and did. */
  accepts?: Accepts
  mayServe?: boolean | null
  whyNot?: string | null
}
const isSamePerson = (one: Pick<Candidate, 'account' | 'name'>, other: Pick<Nominated, 'account' | 'name'>) => (one.account !== null && other.account !== null ? one.account === other.account : same(one.name, other.name))

/** Somebody is nominated: whoever may vote can, also themselves. Said twice, they are there once. */
export const nominate = (held: Held, election: string, { account, name, by = null, byName = null, fromCommittee = null, accepts = null, mayServe = null, whyNot = null }: Nominated): Held => {
  const { state } = electionAt(held, election)
  if (state !== 'planned' && state !== 'nominating') throw new NotDone('nominations-closed')
  const all = candidatesOf(held, election)
  const already = all.find((one) => isSamePerson(one, { account, name }))
  if (already) {
    if (!already.withdrawn && already.accepts !== 'no') {
      // Who was asked says yes by standing themselves.
      return accepts === 'yes' && already.accepts !== 'yes' ? withCandidate(held, already.id, { accepts }) : held
    }
    return withCandidate(held, already.id, { withdrawn: false, accepts, by, byName, fromCommittee, mayServe, whyNot })
  }
  if (all.length >= MOST_NAMES) throw new NotDone('too-far')
  const { tenant, code: meeting } = held.meeting
  const nth = Math.max(0, ...all.map((one) => one.nth)) + 1
  const row: Candidate = { tenant, id: randomUUID(), meeting, election, nth, account, name, by, byName, fromCommittee, seconded: false, accepts, withdrawn: false, mayServe, whyNot, words: null, isOff: false, round: null, how: null, takes: null }
  return { ...held, candidates: [...held.candidates, row] }
}

const undecided = (held: Held, candidate: string): Candidate => {
  const one = candidateAt(held, candidate)
  noBallot(held)
  if (one.round !== null) throw new NotDone('not-pending')
  return one
}
export const secondFor = (held: Held, candidate: string): Held => withCandidate(held, undecided(held, candidate).id, { seconded: true })
/** They would rather not any more, or would after all. */
export const standDown = (held: Held, candidate: string, is: boolean): Held => withCandidate(held, undecided(held, candidate).id, { withdrawn: is })
/** What they say as they are asked. */
export const answer = (held: Held, candidate: string, accepts: 'yes' | 'no'): Held => withCandidate(held, undecided(held, candidate).id, { accepts, withdrawn: false })
/** What the documents say of their serving, or whoever keeps the meeting where those can't tell. */
export const judge = (held: Held, candidate: string, mayServe: boolean | null, whyNot: string | null): Held => withCandidate(held, undecided(held, candidate).id, { mayServe, whyNot })
/** The same of everybody who was nominated before, as the documents have it by now. Where those can't tell, what somebody said of it stays. */
export const judgeAnew = (held: Held, may: ReadonlyMap<string, Pick<Candidate, 'mayServe' | 'whyNot'>>): Held => ({
  ...held,
  candidates: held.candidates.map((one) => {
    const is = one.round === null ? may.get(one.id) : undefined
    return is && (is.mayServe !== null || one.mayServe === null) ? { ...one, mayServe: is.mayServe, whyNot: is.whyNot } : one
  }),
})

const open = (held: Held, id: string): Election => {
  if (held.meeting.state !== 'inSession') throw new NotDone(held.meeting.state === 'adjourned' ? 'over' : 'too-early')
  noBallot(held)
  const its = electionAt(held, id)
  if (itemOf(held.meeting.step) !== id) throw new NotDone('not-pending')
  return its
}

/** The chair asks for nominations: at first, or once more. */
export const askForNames = (held: Held, id: string, { seconded }: Pick<Way, 'seconded'>): Held => {
  if (open(held, id).state === 'decided') throw new NotDone('not-pending')
  return withElection(held, id, { state: 'nominating', needsSecond: seconded })
}
/** Nobody has another. */
export const closeNominations = (held: Held, id: string): Held => {
  if (open(held, id).state === 'decided') throw new NotDone('not-pending')
  return withElection(held, id, { state: 'closed' })
}

const shows = (held: Held, election: string, ballot: string | null, { now }: Pick<Doing, 'now'>): Held => ({ ...held, meeting: { ...held.meeting, over: { what: 'elected', election, ballot, until: new Date(now.getTime() + ELECTED_MS).toISOString() } } })
const withOutcome = (held: Held, id: string, outcome: 'done' | null): Held => ({ ...held, items: held.items.map((item) => (item.id === id ? { ...item, outcome } : item)) })

/** Somebody is elected. Who is there takes it by that; anybody else is asked, and has it once they say yes. */
export const elect = (held: Held, one: Candidate, round: number, how: ElectedHow): Held => {
  const there = held.attendees.some((person) => isThere(person) && (one.account !== null ? person.account === one.account : person.name !== null && same(person.name, one.name)))
  return withCandidate(held, one.id, { round, how, takes: there || one.accepts === 'yes' ? 'yes' : null })
}
/** Whether every seat has somebody by now, and what that makes of the item. */
export const settled = (held: Held, id: string): Held => {
  const isFull = seatsLeft(held, electionAt(held, id)) === 0
  return withOutcome(withElection(held, id, { state: isFull ? 'decided' : 'closed' }), id, isFull ? 'done' : null)
}

/** Nobody else stands: the chair says that whoever does is elected, and nobody votes. */
export const declareAlone = (held: Held, id: string, way: Way, doing: Pick<Doing, 'now'>): Held => {
  const its = open(held, id)
  if (its.state !== 'closed') throw new NotDone('not-pending')
  const those = standing(held, id)
  if (!canDeclare(those.length, seatsLeft(held, its), way)) throw new NotDone('needs-ballot')
  return shows(settled(those.reduce((now, one) => elect(now, one, roundOf(held, id), 'declared'), held), id), id, null, doing)
}

/** What a count of an election comes to, with who each of those is that somebody wrote in. */
export interface Counted extends Result {
  tally: { id: string; name: string; votes: number; isOut: boolean; candidate?: Candidate; person?: Attendee }[]
}
const NOBODY: ReadonlySet<string> = new Set([BLANK, NOT_COUNTED])
type Line = Pick<Counted['tally'][number], 'name' | 'candidate' | 'person'>

/** Who on the list a line of a count is, where they are on it: also somebody who was written in, and is there by now. */
export const onListAs = (held: Pick<Held, 'candidates'>, election: string, line: Line): Candidate | undefined =>
  line.candidate ? held.candidates.find(({ id }) => id === line.candidate!.id) : candidatesOf(held, election).find((each) => isSamePerson(each, { account: line.person?.account ?? null, name: line.name }))
/** The same, and where nobody had nominated them they are on the list from here on, as they were written in. */
export const putOnList = (held: Held, election: string, line: Line): { now: Held; one: Candidate } => {
  const was = onListAs(held, election, line)
  if (was) return { now: held, one: was }
  const { state } = electionAt(held, election)
  const now = withElection(nominate(withElection(held, election, { state: 'nominating' }), election, { account: line.person?.account ?? null, name: line.name }), election, { state })
  return { now, one: now.candidates.at(-1)! }
}

/**
 * What a ballot's count comes to. `may` is what is known of each who was
 * written in: whether they may serve. What was written that is nobody's name
 * counts for nobody, and in how many it takes.
 */
export const countOfElection = (
  held: Pick<Held, 'candidates' | 'attendees'>,
  ballot: Pick<Ballot, 'id' | 'choices' | 'seats' | 'cast'>,
  counts: readonly BallotCount[],
  way: Pick<Way, 'runoff'>,
  { may = {}, enough = {} }: { may?: Readonly<Record<string, boolean>>; enough?: Readonly<Record<string, boolean>> } = {}
): Counted => {
  const own = counts.filter((one) => one.ballot === ballot.id && !NOBODY.has(one.choice))
  const votesFor = (choice: string) => own.find((one) => one.choice === choice)?.votes ?? 0
  const tally: Counted['tally'] = ballot.choices.map(({ id, name }) => {
    const candidate = held.candidates.find((one) => one.id === id)
    return { id, name, votes: votesFor(id), isOut: candidate?.mayServe === false || may[id] === false, ...(candidate ? { candidate } : {}) }
  })
  const written = own
    .filter(({ choice }) => !ballot.choices.some(({ id }) => id === choice))
    .map(({ choice, name, votes }) => {
      const person = choice.startsWith(PERSON) ? held.attendees.find(({ id }) => id === choice.slice(PERSON.length)) : undefined
      // Whether anybody else may serve is for the secretary to say: until then what is written counts as a name.
      return { id: choice, name: person?.name ?? name ?? choice.slice(WRITTEN.length), votes, isOut: may[choice] === false, ...(person ? { person } : {}) }
    })
    .sort((one, other) => other.votes - one.votes || one.name.localeCompare(other.name))
  const all = [...tally, ...written]
  return { ...comesTo(all, ballot.cast ?? 0, { seats: ballot.seats, runoff: way.runoff, enough }), tally: all }
}

/** The chair says what came of it: who is elected, and that the rest is voted on again. */
export const declareElected = (held: Held, ballot: string, counted: Counted, doing: Pick<Doing, 'now'>): Held => {
  const its = held.ballots.find(({ id }) => id === ballot)
  if (!its || its.state !== 'closed' || its.election === null) throw new NotDone('not-pending')
  const { election, round, method } = its
  const how = method === 'hands' ? 'hands' : 'ballot'
  const candidateFor = (now: Held, id: string): { now: Held; one: Candidate } => {
    const line = counted.tally.find((each) => each.id === id)
    if (!line) throw new NotDone('gone')
    return putOnList(now, election, line)
  }
  let now: Held = { ...held, ballots: patched(held.ballots, ballot, { state: 'declared', declaredAt: doing.now, needed: counted.needed }) }
  for (const id of counted.elected) {
    const found = candidateFor(now, id)
    now = elect(found.now, found.one, round, how)
  }
  if (counted.left > 0) {
    // Whoever is voted on again is on the next ballot, also where only somebody's own hand had them on this one, as long as the documents drop the rest.
    const isDropping = counted.again.length < counted.tally.filter(({ id, isOut }) => !isOut && !counted.elected.includes(id)).length
    if (isDropping) {
      const again = new Set<string>()
      for (const id of counted.again) {
        const found = candidateFor(now, id)
        now = found.now
        again.add(found.one.id)
      }
      now = { ...now, candidates: now.candidates.map((one) => (one.election === election && one.round === null ? { ...one, isOff: !again.has(one.id) } : one)) }
    }
  }
  return shows(settled(now, election), election, ballot, doing)
}

/** Somebody who was elected and was not there says whether they take it. Where they don't, there is a seat to vote on again. */
export const takesIt = (held: Held, candidate: string, takes: 'yes' | 'no'): Held => {
  const one = candidateAt(held, candidate)
  if (one.round === null) throw new NotDone('not-pending')
  noBallot(held)
  const now = withCandidate(held, candidate, { takes })
  return held.meeting.state === 'adjourned' ? now : settled(now, one.election)
}

/** What an election is left at as the meeting is over: what is still open of it is for the next one. */
export const leftOver = (held: Held): Held['items'] =>
  held.items.map((item) => {
    const its = held.elections.find(({ id }) => id === item.id)
    const left = its && item.outcome === null ? seatsLeft(held, its) : 0
    return left > 0 && left < its!.seats && item.effect?.what === 'office' ? { ...item, effect: { ...item.effect, seats: left } } : item
  })
