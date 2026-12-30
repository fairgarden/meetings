import { createHash } from 'node:crypto'
import type { Outcome } from '../kinds.ts'
import { BLANK, NOT_COUNTED } from '../ballots/kinds.ts'
import { addPerson, became, type Doing } from '../live/doing.ts'
import { candidatesOf, countOfElection, elect, elected, electionAt, isCalled, putOnList, settled, wereElected, type Counted } from '../live/electing.ts'
import { answersTo, countOf, isMain, type Ballot, type BallotCount, type Held, type HeldMotion } from '../live/held.ts'
import type { RollAnswer, Unlisted } from '../live/kinds.ts'
import type { Attendee, Meeting } from '../meetings.ts'
import { asRead, asText, reworded } from '../live/rewording.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import { neededToElect } from '../order/elections.ts'
import { rulesOf, type MotionKind } from '../order/motions.ts'
import { isCounted, type Method } from '../order/votes.ts'
import { disposedBy, wasThere } from './drafting.ts'

/**
 * What was written down at a meeting is not what happened, and is put right
 * once it is over: who moved something, what they moved, what came of it, how
 * many voted, who was elected, and who was there. It is the record that is put
 * right, and the minutes with it, so that nothing else goes by what was wrong.
 *
 * It reads and writes nothing by itself.
 */

/** What somebody can say came of a motion. Anything else that came of it stays as it was; and what had the votes and doesn't count is for the documents to say (`came-of-it.ts`). */
export const CAME_OF_IT = ['adopted', 'lost', 'withdrawn'] as const satisfies readonly Outcome[]

const patched = <Row extends { id: string }>(rows: readonly Row[], id: string, patch: Partial<Row>): Row[] => rows.map((row) => (row.id === id ? { ...row, ...patch } : row))

/** For each choice on a ballot, by `keyOf`, how many votes it had. */
export type Votes = Readonly<Record<string, number>>
export const keyOf = ({ ballot, choice }: Pick<BallotCount, 'ballot' | 'choice'>): string => `${ballot} ${choice}`

export const isForSomebody = ({ choice }: Pick<BallotCount, 'choice'>): boolean => choice !== BLANK && choice !== NOT_COUNTED

/** How many voted for each on a ballot: whoever was on it, also with no votes, and whoever was written in. */
export const votesOn = ({ counts }: Pick<Held, 'counts'>, { id, choices }: Pick<Ballot, 'id' | 'choices'>): BallotCount[] => {
  const its = counts.filter((one) => one.ballot === id && isForSomebody(one))
  return [...choices.map(({ id: choice }) => its.find((one) => one.choice === choice) ?? { ballot: id, choice, name: null, votes: 0 }), ...its.filter(({ choice }) => !choices.some((one) => one.id === choice))]
}

const sumOf = (rows: readonly Pick<BallotCount, 'votes'>[]): number => rows.reduce((sum, one) => sum + one.votes, 0)
/** A ballot with another count: as many more were cast as it has more votes, where each has one. Of slips for several seats nobody can tell that, and there are as many as there were. */
const recounted = (held: Held, ballot: Ballot, votes: Votes): Held => {
  const its = votesOn(held, ballot)
  const now = its.map((one) => ({ ...one, votes: votes[keyOf(one)] ?? one.votes }))
  if (now.every((one, nth) => one.votes === its[nth].votes)) return held
  const { seats, voters } = ballot
  const isHands = ballot.method === 'hands'
  const all = sumOf(now)
  const before = ballot.cast ?? 0
  const cast = isHands ? Math.ceil(all / seats) : seats > 1 ? before : before + all - sumOf(its)
  // By hands nobody is counted but those who raised one, for each name.
  const most = isHands ? Math.max(voters, before) : cast
  if (now.some((one) => one.votes > most) || all > most * seats || cast > Math.max(voters, before)) throw new NotDone('too-many-votes')
  const isMajority = ballot.cast !== null && ballot.needed === neededToElect(ballot.cast)
  const isKept = (one: BallotCount) => now.find((other) => keyOf(other) === keyOf(one))
  return {
    ...held,
    counts: [...held.counts.map((one) => isKept(one) ?? one), ...now.filter((one) => one.votes > 0 && !held.counts.some((other) => keyOf(other) === keyOf(one)))],
    ballots: patched(held.ballots, ballot.id, { cast, ...(isMajority ? { needed: neededToElect(cast) } : {}) }),
  }
}

/** What each answered as the roll was called, by the rows of the list: null for whoever gave no answer. */
export type Answers = Readonly<Record<string, RollAnswer | null>>
/** Whose answer can be put right: whoever has one written down, and whoever was there and could vote. */
export const onRollOf = ({ attendees, votes }: Pick<Held, 'attendees' | 'votes'>, motion: string): Attendee[] => {
  const answers = answersTo({ votes }, motion)
  return attendees.filter((one) => answers.has(one.id) || (one.votes && wasThere(one)))
}
/** Of those, only what is other than what is written down. */
export const othersOf = (held: Pick<Held, 'votes'>, motion: string, answers: Answers = {}): Answers => {
  const was = answersTo(held, motion)
  return Object.fromEntries(Object.entries(answers).filter(([person, answer]) => (was.get(person) ?? null) !== answer))
}
const answered = (held: Held, motion: string, answers: Answers = {}): Held => {
  const others = othersOf(held, motion, answers)
  if (Object.keys(others).length === 0) return held
  const those = onRollOf(held, motion)
  if (Object.keys(others).some((person) => !those.some(({ id }) => id === person))) throw new NotDone('not-on-roll')
  return {
    ...held,
    votes: [...held.votes.filter((one) => one.motion !== motion || others[one.person] === undefined), ...Object.entries(others).flatMap(([person, answer]) => (answer ? [{ motion, person, answer }] : []))],
  }
}

export interface MotionPutRight {
  /** Left out where it is the same person. */
  mover?: Pick<HeldMotion, 'mover' | 'moverName'>
  /** As it reads, whole. Null for one that has no words of its own. */
  text: string | null
  outcome: Outcome
  /** What the documents ask besides that wasn't so, where it is `not-yet`. */
  unmet?: string[]
  /** Where the votes were counted. Null leaves out what nobody wrote down. */
  count: { for: number; against: number } | null
  /** Of a roll call: what each answered, by the rows of the list, and null for nothing. Whoever is left out answered what is written down. */
  answers?: Answers
  /** How they voted, where nobody had written that down. */
  method?: Method
}
export interface ElectionPutRight {
  /** Everybody who was elected, also whoever said no since: by their rows on the list, or by the ballot's own name for somebody who was written in. */
  who: readonly string[]
  /** How many voted for each, where that is known. */
  votes: Votes
  /** Of those who were written in: whether they may serve, as whoever writes it down says. */
  may?: Readonly<Record<string, boolean>>
}
export interface PeoplePutRight {
  /** Whoever was, by the rows of the list. */
  there: readonly string[]
  /** Whoever is on no list. */
  besides: readonly Unlisted[]
}

/** The ballot by which a motion was decided. */
export const ballotOf = ({ ballots }: Pick<Held, 'ballots'>, motion: string): Ballot | undefined => ballots.findLast((one) => one.motion === motion && one.state === 'declared')

/** Whether its votes were counted as numbers: of a roll call it is by name who answered what, and the numbers follow from that. */
export const hasNumbers = ({ method, for: inFavor }: Pick<HeldMotion, 'method' | 'for'>): boolean => method !== 'roll-call' && (inFavor !== null || (method !== null && isCounted(method)))

/** The ways it can be said to have been voted on. By roll call it is known by name who answered what, and nobody writes that down afterwards. */
export const SAID_HOW = ['consent', 'voice', 'hands', 'standing', 'counted', 'ballot'] as const satisfies readonly Method[]
/** Whether it was voted on without anybody having written down how: what the chair decides, or anybody has for the asking, takes no vote. */
export const lacksMethod = (motion: Pick<HeldMotion, 'method' | 'kind'>, outcome: Outcome): boolean =>
  motion.method === null && (outcome === 'adopted' || outcome === 'lost') && !['chair', 'demand'].includes(rulesOf(motion.kind).takes)

/** Whether a motion did something there and then, as the chair said what came of it. What it did is done, and what somebody writes down afterwards undoes none of it: of any other what came of it is only what was decided. */
const DID: Readonly<Record<MotionKind, boolean>> = {
  main: false,
  rescind: false,
  'change-adopted': false,
  'discharge-committee': true,
  'postpone-indefinitely': true,
  amend: true,
  refer: true,
  postpone: true,
  'limit-debate': false,
  'close-debate': true,
  table: true,
  'orders-of-the-day': false,
  privilege: false,
  recess: true,
  adjourn: true,
  'fix-time': false,
  'point-of-order': false,
  appeal: false,
  'suspend-rules': false,
  'object-to-considering': true,
  'divide-question': false,
  'by-paragraph': false,
  'divide-assembly': false,
  'how-to-vote': false,
  'close-nominations': false,
  withdraw: true,
  inquiry: false,
  'take-from-table': true,
  reconsider: true,
}
/** Whether what came of it did something at the meeting, or was done by another motion that was adopted there, as where that sent it to a committee: it is not for anybody to write down as something else. */
export const isDoneThere = (held: Pick<Held, 'motions'>, motion: HeldMotion): boolean => DID[motion.kind] || disposedBy(held, motion) !== undefined

/** `isToAsk` where it is only looked at what the documents would be asked about: what comes of it isn't known yet. */
export const putMotionRight = (held: Held, id: string, { mover, text, outcome, unmet, count, answers, method }: MotionPutRight, { locale, isToAsk = false }: Pick<Doing, 'locale'> & { isToAsk?: boolean }): Held => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion || motion.outcome === null) throw new NotDone('gone')
  if (!isToAsk && outcome !== motion.outcome && isDoneThere(held, motion)) throw new NotDone('done-there')
  if (!isToAsk && outcome !== motion.outcome && !(CAME_OF_IT as readonly Outcome[]).includes(outcome) && !(outcome === 'not-yet' && unmet?.length)) throw new NotDone('wrong')
  const hadWords = isMain(motion.kind) && asText(motion, locale) !== ''
  if (hadWords && !text) throw new NotDone('needs-words')
  const had = { words: motion.words, filled: motion.filled }
  const isOther = hadWords && asRead(text!, motion, locale) !== asText(motion, locale)
  const said = isOther ? reworded(text!, motion, locale) : had
  if (lacksMethod(motion, outcome) && !method) throw new NotDone('needs-how')
  const how = motion.method ?? (lacksMethod(motion, outcome) ? method! : null)
  const isRollCall = how === 'roll-call'
  const isNumbered = hasNumbers({ method: how, for: motion.for })
  let now = held
  let counted: Partial<Pick<HeldMotion, 'for' | 'against' | 'abstained'>> & Pick<HeldMotion, 'for' | 'against'> = { for: motion.for, against: motion.against }
  // Who marked what on a ballot is nobody's to say, and is written down nowhere.
  if (answers && !isRollCall) throw new NotDone('wrong')
  if (isNumbered && !count && (motion.for !== null || motion.method === null)) throw new NotDone('needs-count')
  if (isNumbered && count) {
    const ballot = ballotOf(held, id)
    if (ballot) now = recounted(held, ballot, { [keyOf({ ballot: ballot.id, choice: 'yes' })]: count.for, [keyOf({ ballot: ballot.id, choice: 'no' })]: count.against })
    else if (count.for + count.against > held.attendees.filter(wasThere).length) throw new NotDone('too-many-votes')
    counted = count
  }
  if (isRollCall) {
    now = answered(held, id, answers)
    if (now !== held) counted = countOf(answersTo(now, id).values())
  }
  // Nothing passes that as many were against as for, whatever anybody asks.
  if (!isToAsk && isMain(motion.kind) && (outcome === 'adopted' || outcome === 'not-yet') && counted.for !== null && counted.against !== null && counted.for <= counted.against) throw new NotDone('wrong')
  const isWithdrawn = outcome === 'withdrawn'
  const right: HeldMotion = {
    ...motion,
    ...said,
    ...(isOther ? { wordsVotedOn: motion.wordsVotedOn ?? had } : {}),
    ...mover,
    outcome,
    unmet: outcome === 'not-yet' ? (unmet ?? motion.unmet) : null,
    method: how,
    state: isWithdrawn ? 'withdrawn' : 'decided',
    wordsAdopted: outcome === 'adopted' && isMain(motion.kind) ? asText({ ...motion, ...said }, locale) || null : null,
    ...counted,
  }
  return became({ ...now, motions: patched(now.motions, id, right) }, right, outcome)
}

/** The ballots that somebody was elected by, the first of them first. */
export const ballotsOf = ({ ballots }: Pick<Held, 'ballots'>, election: string): Ballot[] => ballots.filter((one) => one.election === election && one.state === 'declared').sort((one, other) => one.round - other.round)

/** Who is meant, of whom a ballot had: by what it calls them. */
export const onBallot = (held: Held, ballot: Ballot | undefined, choice: string): Counted['tally'][number] | undefined => ballot && countOfElection(held, ballot, held.counts, { runoff: 'everyone' }).tally.find(({ id }) => id === choice)

/** Who was elected, and how many voted for each. Where they voted on it, who has it follows from the votes: see `who-was-elected.ts`, which says so. */
export const putElectionRight = (held: Held, id: string, { who, votes }: ElectionPutRight): Held => {
  const its = electionAt(held, id)
  const ballots = ballotsOf(held, id)
  const last = ballots.at(-1)
  let now = ballots.reduce((so, ballot) => recounted(so, ballot, votes), held)
  const those = who.map((which) => {
    if (candidatesOf(now, id).some((one) => one.id === which)) return which
    const line = onBallot(now, last, which)
    if (!line) throw new NotDone('gone')
    const listed = putOnList(now, id, line)
    now = listed.now
    return listed.one.id
  })
  for (const one of candidatesOf(now, id)) {
    const shouldBe = those.includes(one.id)
    // Who said that they don't take it is for them to say otherwise, and nobody else.
    if (shouldBe === (one.round !== null)) continue
    now = shouldBe ? elect(now, one, last?.round ?? 1, !last ? 'declared' : last.method === 'hands' ? 'hands' : 'ballot') : { ...now, candidates: patched(now.candidates, one.id, { round: null, how: null, takes: null }) }
  }
  if (elected(now, id).length > its.seats) throw new NotDone('too-many-votes')
  // Whoever said no after the meeting left it settled, and the same people leave it as it is.
  const names = (one: Held) => wereElected(one, id).map((each) => each.id)
  if (isSame(names(now), names(held))) return now
  const is = settled(now, id)
  // A seat that nobody has is one that the meeting didn't come to, as it is over.
  const before = held.items.find((item) => item.id === id)?.outcome
  return held.meeting.state === 'adjourned' ? { ...is, items: is.items.map((item) => (item.id === id && item.outcome === null ? { ...item, outcome: before === 'passed' ? before : ('unreached' as const) } : item)) } : is
}

/** The row that somebody gets who is on no list. It goes by their name, so that it is the same one whoever says that they were there, and as often as it is put into the record. `nth` is how many of that name there are before them. */
const rowIdOf = ({ tenant, code }: Pick<Meeting, 'tenant' | 'code'>, name: string, nth: number): string => {
  const hex = createHash('sha256').update([tenant, code, name.trim().toLowerCase(), nth].join('\n')).digest('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), `8${hex.slice(13, 16)}`, `8${hex.slice(17, 20)}`, hex.slice(20, 32)].join('-')
}
const calledSo = ({ attendees }: Pick<Held, 'attendees'>, name: string): Attendee[] => attendees.filter((one) => isCalled([one], name))
/** The same of somebody who is said to have been there: the next free one. */
export const withRow = (held: Pick<Held, 'meeting' | 'attendees'>, one: Unlisted): Unlisted & { id: string } => {
  let nth = one.isAnother ? Math.max(1, calledSo(held, one.name).length) : 0
  while (!one.id && held.attendees.some(({ id }) => id === rowIdOf(held.meeting, one.name, nth))) nth += 1
  return { ...one, id: one.id ?? rowIdOf(held.meeting, one.name, nth) }
}
/** Which row they have by now: their own, or that of somebody by their name who came onto the list since. */
export const rowOf = (held: Pick<Held, 'meeting' | 'attendees'>, one: Unlisted): string => {
  const own = one.id ?? rowIdOf(held.meeting, one.name, one.isAnother ? 1 : 0)
  if (one.isAnother || held.attendees.some(({ id }) => id === own)) return own
  const those = calledSo(held, one.name)
  return (those.find(wasThere) ?? those[0])?.id ?? own
}

/** Who was there. */
export const putPeopleRight = (held: Held, { there, besides }: PeoplePutRight, doing: Pick<Doing, 'by' | 'now'>): Held => {
  const attendees = held.attendees.map((one) => {
    const was = wasThere(one)
    const is = there.includes(one.id)
    return was === is ? one : { ...one, status: is ? ('here' as const) : ('absent' as const), markedAt: doing.now, markedBy: doing.by }
  })
  return besides.reduce((now, one) => addPerson(now, withRow(now, one), doing), { ...held, attendees })
}
