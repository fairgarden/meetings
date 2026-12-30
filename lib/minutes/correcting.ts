import type { Outcome } from '../kinds.ts'
import { BLANK, NOT_COUNTED } from '../ballots/kinds.ts'
import { addPerson, became, type Doing } from '../live/doing.ts'
import { candidatesOf, elect, electionAt, settled } from '../live/electing.ts'
import { isMain, type Ballot, type BallotCount, type Held, type HeldMotion } from '../live/held.ts'
import { asText, reworded } from '../live/rewording.ts'
import { NotDone } from '../not-done.ts'
import { rulesOf } from '../order/motions.ts'
import { isCounted, type Method } from '../order/votes.ts'
import { wasThere } from './drafting.ts'

/**
 * What was written down at a meeting is not what happened, and is put right
 * once it is over: who moved something, what they moved, what came of it, how
 * many voted, who was elected, and who was there. It is the record that is put
 * right, and the minutes with it, so that nothing else goes by what was wrong.
 *
 * It reads and writes nothing by itself.
 */

/** What can be said to have come of a motion. Anything else that came of it stays as it was. */
export const CAME_OF_IT = ['adopted', 'lost', 'withdrawn'] as const satisfies readonly Outcome[]

const patched = <Row extends { id: string }>(rows: readonly Row[], id: string, patch: Partial<Row>): Row[] => rows.map((row) => (row.id === id ? { ...row, ...patch } : row))

/** For each choice on a ballot, by `keyOf`, how many votes it had. */
export type Votes = Readonly<Record<string, number>>
export const keyOf = ({ ballot, choice }: Pick<BallotCount, 'ballot' | 'choice'>): string => `${ballot} ${choice}`

export const isForSomebody = ({ choice }: Pick<BallotCount, 'choice'>): boolean => choice !== BLANK && choice !== NOT_COUNTED

/** A ballot with another count: as many more were cast as it has more votes, where each has one. */
const recounted = (held: Held, ballot: Ballot, votes: Votes): Held => {
  const its = held.counts.filter((one) => one.ballot === ballot.id && isForSomebody(one))
  const now = its.map((one) => ({ ...one, votes: votes[keyOf(one)] ?? one.votes }))
  const more = now.reduce((sum, one) => sum + one.votes, 0) - its.reduce((sum, one) => sum + one.votes, 0)
  if (now.every((one, nth) => one.votes === its[nth].votes)) return held
  const cast = ballot.cast === null || ballot.seats > 1 ? ballot.cast : ballot.cast + more
  if (now.some((one) => one.votes > (cast ?? 0)) || (cast ?? 0) > Math.max(ballot.voters, ballot.cast ?? 0)) throw new NotDone('too-many-votes')
  const isMajority = ballot.cast !== null && ballot.needed === Math.floor(ballot.cast / 2) + 1
  return {
    ...held,
    counts: held.counts.map((one) => now.find((other) => keyOf(other) === keyOf(one)) ?? one),
    ballots: patched(held.ballots, ballot.id, { cast, ...(isMajority && cast !== null ? { needed: Math.floor(cast / 2) + 1 } : {}) }),
  }
}

export interface MotionPutRight {
  /** Left out where it is the same person. */
  mover?: Pick<HeldMotion, 'mover' | 'moverName'>
  /** As it reads, whole. Null for one that has no words of its own. */
  text: string | null
  outcome: Outcome
  /** Where the votes were counted. Null leaves out what nobody wrote down. */
  count: { for: number; against: number } | null
  /** How they voted, where nobody had written that down. */
  method?: Method
}
export interface ElectionPutRight {
  /** Candidates, by their rows. */
  who: readonly string[]
  /** How many voted for each, where that is known. */
  votes: Votes
}
export interface PeoplePutRight {
  /** Whoever was, by the rows of the list. */
  there: readonly string[]
  /** Whoever is on no list. */
  besides: readonly { name: string; votes: boolean; /** Of somebody by that name who is on the list. */ isAnother?: boolean }[]
}

/** The ballot by which a motion was decided. */
export const ballotOf = ({ ballots }: Pick<Held, 'ballots'>, motion: string): Ballot | undefined => ballots.findLast((one) => one.motion === motion && one.state === 'declared')

/** Whether its votes were counted as numbers: of a roll call it is by name who answered what. */
export const hasNumbers = ({ method, for: inFavor }: Pick<HeldMotion, 'method' | 'for'>): boolean => inFavor !== null || (method !== null && isCounted(method) && method !== 'roll-call')

/** The ways it can be said to have been voted on. By roll call it is known by name who answered what, and nobody writes that down afterwards. */
export const SAID_HOW = ['consent', 'voice', 'hands', 'standing', 'counted', 'ballot'] as const satisfies readonly Method[]
/** Whether it was voted on without anybody having written down how: what the chair decides, or anybody has for the asking, takes no vote. */
export const lacksMethod = (motion: Pick<HeldMotion, 'method' | 'kind'>, outcome: Outcome): boolean =>
  motion.method === null && (outcome === 'adopted' || outcome === 'lost') && !['chair', 'demand'].includes(rulesOf(motion.kind).takes)

export const putMotionRight = (held: Held, id: string, { mover, text, outcome, count, method }: MotionPutRight, { locale }: Pick<Doing, 'locale'>): Held => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion || motion.outcome === null) throw new NotDone('gone')
  if (outcome !== motion.outcome && !(CAME_OF_IT as readonly Outcome[]).includes(outcome)) throw new NotDone('wrong')
  const hadWords = isMain(motion.kind) && asText(motion, locale) !== ''
  if (hadWords && !text) throw new NotDone('needs-words')
  const said = hadWords && text !== asText(motion, locale) ? reworded(text!, motion, locale) : { words: motion.words, filled: motion.filled }
  if (lacksMethod(motion, outcome) && !method) throw new NotDone('needs-how')
  const how = motion.method ?? (lacksMethod(motion, outcome) ? method! : null)
  const isRollCall = how === 'roll-call'
  const isNumbered = hasNumbers({ method: how, for: motion.for })
  let now = held
  let counted: Pick<HeldMotion, 'for' | 'against'> = { for: motion.for, against: motion.against }
  if (isNumbered && !isRollCall && !count && (motion.for !== null || motion.method === null)) throw new NotDone('needs-count')
  if (isNumbered && !isRollCall && count) {
    const ballot = ballotOf(held, id)
    if (ballot) now = recounted(held, ballot, { [keyOf({ ballot: ballot.id, choice: 'yes' })]: count.for, [keyOf({ ballot: ballot.id, choice: 'no' })]: count.against })
    else if (count.for + count.against > held.attendees.filter(wasThere).length) throw new NotDone('too-many-votes')
    counted = count
  }
  const isWithdrawn = outcome === 'withdrawn'
  const right: HeldMotion = {
    ...motion,
    ...said,
    ...mover,
    outcome,
    method: how,
    state: isWithdrawn ? 'withdrawn' : 'decided',
    wordsAdopted: outcome === 'adopted' && isMain(motion.kind) ? asText({ ...motion, ...said }, locale) || null : null,
    ...counted,
  }
  return became({ ...now, motions: patched(now.motions, id, right) }, right, outcome)
}

/** Who was elected, and how many voted for each. */
export const putElectionRight = (held: Held, id: string, { who, votes }: ElectionPutRight): Held => {
  const its = electionAt(held, id)
  const all = candidatesOf(held, id)
  const those = all.filter((one) => who.includes(one.id))
  if (those.length > its.seats) throw new NotDone('too-many-votes')
  const ballots = held.ballots.filter(({ election, state }) => election === id && state === 'declared')
  let now = ballots.reduce((so, ballot) => recounted(so, ballot, votes), held)
  const last = ballots.reduce<Ballot | undefined>((so, one) => (so && so.round > one.round ? so : one), undefined)
  for (const one of all) {
    const is = one.round !== null && one.takes !== 'no'
    const shouldBe = those.includes(one)
    // Who said that they don't take it is for them to say otherwise, and nobody else.
    if (shouldBe && one.round !== null) continue
    if (shouldBe) now = elect(now, one, last?.round ?? 1, !last ? 'declared' : last.method === 'hands' ? 'hands' : 'ballot')
    else if (is) now = { ...now, candidates: patched(now.candidates, one.id, { round: null, how: null, takes: null }) }
  }
  return settled(now, id)
}

/** Who was there. */
export const putPeopleRight = (held: Held, { there, besides }: PeoplePutRight, doing: Pick<Doing, 'by' | 'now' | 'isOfficer'>): Held => {
  const attendees = held.attendees.map((one) => {
    const was = wasThere(one)
    const is = there.includes(one.id)
    return was === is ? one : { ...one, status: is ? ('here' as const) : ('absent' as const), markedAt: doing.now, markedBy: doing.by }
  })
  return besides.reduce((now, one) => addPerson(now, one, doing), { ...held, attendees })
}
