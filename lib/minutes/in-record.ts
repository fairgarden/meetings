import type { Attendee } from '../meetings.ts'
import type { Doing } from '../live/doing.ts'
import { wereElected } from '../live/electing.ts'
import { answersTo, type Held, type HeldMotion } from '../live/held.ts'
import { isTaken, type Correction, type InRecord, type InWay, type Unlisted } from '../live/kinds.ts'
import { asRead, asText } from '../live/rewording.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import type { Outcome } from '../kinds.ts'
import type { MotionCame, MotionSaid } from './came-of-it.ts'
import { ballotsOf, keyOf, othersOf, putElectionRight, putMotionRight, putPeopleRight, rowOf, votesOn, withRow, type PeoplePutRight } from './correcting.ts'
import { wasThere } from './drafting.ts'
import type { ElectionCame, ElectionSaid } from './who-was-elected.ts'

/**
 * What another meeting finds wrong with the record of one, as it approves the
 * minutes: a count, who moved something, who was there. Until then it is kept
 * with the correction, and it is put into the record as the minutes are
 * approved, so that what everybody reads and what other apps go by are the same.
 *
 * A correction keeps facts, which are what somebody saw: that Ana answered
 * "no", that 4 were for it, that Zed was there. Each is about one thing, which
 * it is known by, and two corrections contradict each other only where they say
 * something else of the same one. What comes of the facts is never kept with
 * one: with all of them in the record, `worked-out.ts` has it from the votes,
 * once, whoever said what first.
 *
 * It reads and writes nothing by itself.
 */

/** What somebody says is right, and of what: a motion or an election by its id. Null where it is about the meeting. */
export interface SaidRight {
  about: string | null
  right: InRecord
}

const orNull = <Right extends InRecord>(right: Right): Right | null => (Object.keys(right).length > 1 ? right : null)
const motionAt = (held: Pick<Held, 'motions'>, id: string): HeldMotion & { outcome: Outcome } => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion || motion.outcome === null) throw new NotDone('gone')
  return { ...motion, outcome: motion.outcome }
}

/*
 * What is other. `held` is what whoever says it looks at, which has what was
 * agreed to already, and `sent` the record as everybody was sent it. Of a count
 * that is other they said both numbers, so that both hold also where what they
 * looked at is turned down.
 */

/** What is other about a motion, or null. */
export const otherOfMotion = (held: Held, id: string, { mover, text, outcome, count, answers, method, suspended }: MotionSaid, locale: string, sent: Held = held): InRecord | null => {
  const was = motionAt(held, id)
  const first = sent.motions.find((one) => one.id === id) ?? was
  const others = othersOf(held, id, answers)
  const isRecounted = count !== null && !isSame(count, { for: was.for, against: was.against })
  const isOther = (which: 'for' | 'against') => isRecounted && (count[which] !== was[which] || count[which] !== first[which])
  return orNull({
    of: 'motion',
    ...(mover && !isSame(mover, { mover: was.mover, moverName: was.moverName }) ? { mover } : {}),
    ...(text && asRead(text, was, locale) !== asText(was, locale) ? { text: asRead(text, was, locale) } : {}),
    ...(outcome !== undefined && (outcome !== was.outcome || isRecounted) ? { outcome } : {}),
    ...(isRecounted ? { count: { ...(isOther('for') ? { for: count.for } : {}), ...(isOther('against') ? { against: count.against } : {}) } } : {}),
    ...(Object.keys(others).length > 0 ? { answers: others } : {}),
    ...(was.method === null && method ? { method } : {}),
    ...(suspended !== undefined && suspended !== held.meeting.suspended ? { suspended } : {}),
  })
}

export const otherOfElection = (held: Held, id: string, { who, votes, may }: ElectionSaid, sent: Held = held): InRecord | null => {
  const ballots = ballotsOf(held, id)
  const others = Object.fromEntries(
    ballots.flatMap((ballot) => {
      const before = new Map(votesOn(sent, ballot).map((one) => [keyOf(one), one.votes]))
      const its = votesOn(held, ballot).map((one) => ({ key: keyOf(one), was: one.votes, is: votes[keyOf(one)] ?? one.votes }))
      return its.every(({ is, was }) => is === was) ? [] : its.filter(({ key, is, was }) => is !== was || is !== (before.get(key) ?? 0)).map(({ key, is }) => [key, is] as const)
    })
  )
  const isRecounted = Object.keys(others).length > 0
  const had = wereElected(held, id)
  // Whoever said no was elected all the same.
  const all = who && Object.fromEntries([...had.filter((one) => one.takes !== 'no').map((one) => [one.id, who.includes(one.id)] as const), ...who.map((which) => [which, true] as const)])
  const elected = all && (isRecounted ? all : Object.fromEntries(Object.entries(all).filter(([which, is]) => had.some((one) => one.id === which) !== is)))
  return orNull({
    of: 'election',
    ...(isRecounted ? { votes: others } : {}),
    ...(isRecounted && may && Object.keys(may).length > 0 ? { may } : {}),
    ...(elected && Object.keys(elected).length > 0 ? { elected } : {}),
  })
}

export const otherOfPeople = (held: Pick<Held, 'meeting' | 'attendees'>, { there, besides }: PeoplePutRight): InRecord | null => {
  const those = (is: boolean) => held.attendees.filter((one) => wasThere(one) !== is && there.includes(one.id) === is).map(({ id }) => id)
  const [here, gone] = [those(true), those(false)]
  return here.length + gone.length + besides.length > 0 ? { of: 'people', here, gone, besides: besides.map((one) => withRow(held, one)) } : null
}

/** What of it somebody saw: what came of a vote was said only to see whether they mean the same. */
export const factsOnly = (held: Held, about: string | null, right: InRecord): InRecord | null => {
  if (right.of === 'motion' && (right.count || right.answers)) {
    const { outcome: _, ...rest } = right
    return orNull(rest)
  }
  if (right.of === 'election' && right.elected && about !== null && ballotsOf(held, about).length > 0) {
    const { elected: _, ...rest } = right
    return orNull(rest)
  }
  return right
}

/** As a correction was kept at first: with what came of it, with numbers that were no other, and with an amount or a day as it was typed. */
interface Older {
  outcome?: Outcome
  unmet?: string[]
  who?: readonly string[]
}
/** What somebody said, by its facts alone. Of one that was kept so those are what is other than in `sent`, the record as everybody was sent it. Whatever is read from where it is kept goes through this, once, before anything is done with it. */
export const asFacts = (sent: Held, { about, right: kept }: SaidRight, locale: string): SaidRight => {
  const { unmet: _, who, ...right } = kept as InRecord & Older
  if (right.of === 'motion') {
    const was = sent.motions.find((one) => one.id === about)
    if (!was) return { about, right }
    const { outcome, count, text, ...rest } = right
    const isOlder = outcome !== undefined && (count !== undefined || right.answers !== undefined)
    const others = isOlder && count ? Object.fromEntries(Object.entries(count).filter(([which, many]) => many !== was[which as keyof typeof count])) : count
    return { about, right: { ...rest, ...(text === undefined ? {} : { text: asRead(text, was, locale) }), ...(outcome === undefined || isOlder ? {} : { outcome }), ...(others && Object.keys(others).length > 0 ? { count: others } : {}) } }
  }
  if (right.of !== 'election' || !who || about === null) return { about, right }
  if (!right.votes) return { about, right: otherOfElection(sent, about, { who, votes: {} }) ?? { of: 'election' } }
  const before = new Map(ballotsOf(sent, about).flatMap((ballot) => votesOn(sent, ballot).map((one) => [keyOf(one), one.votes] as const)))
  return { about, right: { ...right, votes: Object.fromEntries(Object.entries(right.votes).filter(([key, votes]) => before.get(key) !== votes)) } }
}

/** Each fact by what it is about. */
const factsOf = (held: Held, { about, right }: SaidRight): ReadonlyMap<string, unknown> => {
  const all: [string, unknown][] = []
  const each = (what: string, those: Readonly<Record<string, unknown>> = {}) => all.push(...Object.entries(those).map(([which, is]) => [`${about}:${what}:${which}`, is] as [string, unknown]))
  if (right.of === 'motion') {
    const { of: _, answers, count, suspended, ...rest } = right
    each('its', rest)
    each('count', count)
    each('answer', answers)
    if (suspended !== undefined) all.push(['suspended', suspended])
  } else if (right.of === 'election') {
    each('votes', right.votes)
    each('may', right.may)
    each('elected', right.elected)
  } else {
    all.push(...right.here.map((id) => [`there:${id}`, true] as [string, unknown]), ...right.gone.map((id) => [`there:${id}`, false] as [string, unknown]))
    for (const one of right.besides) {
      const id = rowOf(held, one)
      all.push([`there:${id}`, true])
      if (!held.attendees.some((each) => each.id === id)) all.push([`votes:${id}`, one.votes])
    }
  }
  return new Map(all)
}

type OfKind<Of extends InRecord['of']> = Extract<InRecord, { of: Of }>
/** All that several corrections say, each fact once. */
export interface AllSaid {
  people: OfKind<'people'>
  suspended?: number
  motions: ReadonlyMap<string, OfKind<'motion'>>
  elections: ReadonlyMap<string, OfKind<'election'>>
}
/** What they say together. Where two of them say something else of the same thing, that is refused; or the later is left out, `asFar` as they go together. */
export const allSaid = (held: Held, those: readonly SaidRight[], { asFar = false }: { asFar?: boolean } = {}): AllSaid => {
  const facts = new Map<string, unknown>()
  const people: { here: string[]; gone: string[]; besides: Unlisted[] } = { here: [], gone: [], besides: [] }
  const motions = new Map<string, OfKind<'motion'>>()
  const elections = new Map<string, OfKind<'election'>>()
  let suspended: number | undefined
  const isFor = (id: string | null) => held.motions.some((one) => one.id === id && one.outcome !== null) || held.elections.some((one) => one.id === id)
  for (const said of those) {
    // What they are about is gone, as where the item was taken back.
    if (asFar && said.about !== null && !isFor(said.about)) continue
    const { about, right } = said
    const its = factsOf(held, said)
    if ([...its].some(([key, is]) => facts.has(key) && !isSame(facts.get(key), is))) {
      if (asFar) continue
      throw new NotDone('corrections-clash')
    }
    for (const [key, is] of its) facts.set(key, is)
    if (right.of === 'people') {
      people.here.push(...right.here)
      people.gone.push(...right.gone)
      people.besides.push(...right.besides)
    } else if (about === null) throw new NotDone('wrong')
    else if (right.of === 'motion') {
      const { suspended: many, ...rest } = right
      suspended = many ?? suspended
      const was = motions.get(about)
      const [count, answers] = [{ ...was?.count, ...rest.count }, { ...was?.answers, ...rest.answers }]
      if (Object.keys(rest).length > 1) motions.set(about, { ...was, ...rest, ...(Object.keys(count).length > 0 ? { count } : {}), ...(Object.keys(answers).length > 0 ? { answers } : {}) })
    } else {
      const was = elections.get(about)
      const [votes, may, elected] = [{ ...was?.votes, ...right.votes }, { ...was?.may, ...right.may }, { ...was?.elected, ...right.elected }]
      elections.set(about, { of: 'election', votes, may, ...(Object.keys(elected).length > 0 ? { elected } : {}) })
    }
  }
  return { people: { of: 'people', ...people }, ...(suspended === undefined ? {} : { suspended }), motions, elections }
}

/**
 * Whether the record has each fact of it. Whether a correction is done goes by
 * this and by nothing else: what came of the vote can be another by now, as
 * something else was put right as well.
 */
export const isIn = (held: Held, { about, right }: SaidRight, locale: string): boolean => {
  try {
    if (right.of === 'people') {
      const was = (id: string) => held.attendees.some((one) => one.id === id && wasThere(one))
      return right.here.every(was) && !right.gone.some(was) && right.besides.every((one) => was(rowOf(held, one)))
    }
    if (about === null) return false
    if (right.of === 'election') {
      const [had, last] = [wereElected(held, about).map(({ id }) => id), ballotsOf(held, about)]
      const now = new Map(last.flatMap((ballot) => votesOn(held, ballot).map((one) => [keyOf(one), one.votes] as const)))
      return Object.entries(right.votes ?? {}).every(([key, votes]) => now.get(key) === votes) && Object.entries(right.elected ?? {}).every(([which, is]) => had.includes(which) === is)
    }
    const was = motionAt(held, about)
    const { mover, text, method, outcome, count, answers, suspended } = right
    return (
      (!mover || isSame(mover, { mover: was.mover, moverName: was.moverName })) &&
      (text === undefined || text === asText(was, locale)) &&
      (method === undefined || method === was.method) &&
      // What had the votes and doesn't count is adopted to whoever says so.
      (outcome === undefined || outcome === was.outcome || (outcome === 'adopted' && was.outcome === 'not-yet')) &&
      (count?.for === undefined || count.for === was.for) &&
      (count?.against === undefined || count.against === was.against) &&
      Object.keys(othersOf(held, about, answers)).length === 0 &&
      (suspended === undefined || suspended === held.meeting.suspended)
    )
  } catch (error) {
    // What it is about is not there any more.
    if (error instanceof NotDone) return false
    throw error
  }
}

type By = Pick<Doing, 'by' | 'now' | 'locale'>

/** One thing that is put right, with what came of it. */
export type CameOf = { about: string; /** Somebody said themselves that this came of it. */ isSaid?: true } & ({ of: 'motion'; right: MotionCame } | { of: 'election'; right: ElectionCame })
/** Everything that is put right in a record at once, with what comes of it: see `worked-out.ts`, which is the only one to make it. */
export interface WorkedOut {
  people: OfKind<'people'>
  suspended?: number
  things: readonly CameOf[]
}

/** The record with who was there, and how many are suspended: how many can have voted is counted by that, so it goes first. */
export const withPeople = (held: Held, { people: { here, gone, besides }, suspended }: Pick<WorkedOut, 'people' | 'suspended'>, doing: Pick<By, 'by' | 'now'>): Held => {
  const those = [...new Map(besides.map((one) => [rowOf(held, one), one])).entries()]
  const isOnList = ([id]: readonly [string, Unlisted]) => held.attendees.some((one) => one.id === id)
  const now = here.length + gone.length + besides.length === 0 ? held : putPeopleRight(held, { there: [...held.attendees.filter((one) => wasThere(one) && !gone.includes(one.id)).map(({ id }) => id), ...here, ...those.filter(isOnList).map(([id]) => id)], besides: those.filter((one) => !isOnList(one)).map(([id, one]) => ({ ...one, id })) }, doing)
  return suspended === undefined ? now : { ...now, meeting: { ...now.meeting, suspended } }
}
/** The record with all of it. */
export const putIn = (held: Held, { people, suspended, things }: WorkedOut, doing: By): Held => things.reduce((now, { about, ...one }) => (one.of === 'motion' ? putMotionRight(now, about, one.right, doing) : putElectionRight(now, about, one.right)), withPeople(held, { people, ...(suspended === undefined ? {} : { suspended }) }, doing))

/** What somebody says of a motion, whole: what they leave out is as it is written down. */
export const saidOfMotion = (held: Held, id: string, { mover, text, count, answers, method, outcome }: Omit<OfKind<'motion'>, 'of'>, locale: string): MotionSaid => {
  const was = motionAt(held, id)
  const [inFavor, against] = [count?.for ?? was.for, count?.against ?? was.against]
  if (count && (inFavor === null || against === null)) throw new NotDone('needs-count')
  return { ...(mover ? { mover } : {}), text: text ?? (asText(was, locale) || null), ...(outcome ? { outcome } : {}), count: inFavor === null || against === null ? null : { for: inFavor, against }, ...(answers ? { answers } : {}), ...(method ? { method } : {}) }
}
/** The same of an election: who was elected where nobody voted. */
export const saidOfElection = (held: Held, id: string, { votes = {}, may, elected }: Omit<OfKind<'election'>, 'of'>): ElectionSaid => {
  const had = wereElected(held, id).map((one) => one.id)
  return { votes, ...(may ? { may } : {}), ...(elected ? { who: [...had.filter((which) => elected[which] !== false), ...Object.keys(elected).filter((which) => elected[which] && !had.includes(which))] } : {}) }
}

/** The record with what one of them says in it, whatever comes of that: for boxes that begin with it. */
export const asSaid = (held: Held, one: SaidRight, doing: By): Held => {
  const { about, right } = asFacts(held, one, doing.locale)
  if (right.of === 'people') return withPeople(held, { people: right }, doing)
  if (about === null) throw new NotDone('wrong')
  if (right.of === 'election') {
    const { who = wereElected(held, about).map(({ id }) => id), votes } = saidOfElection(held, about, right)
    return putElectionRight(held, about, { who, votes })
  }
  const { suspended } = right
  const now = suspended === undefined ? held : { ...held, meeting: { ...held.meeting, suspended } }
  const { outcome = motionAt(held, about).outcome, ...said } = saidOfMotion(now, about, right, doing.locale)
  return putMotionRight(now, about, { ...said, outcome }, { ...doing, isToAsk: true })
}

type Settled = Correction & { right: InRecord }
/** Those that change the record, of what the meeting agreed to. */
export const settledRights = (corrections: readonly Correction[]): Settled[] => corrections.filter((one): one is Settled => one.right !== undefined && one.right.of !== 'way' && isTaken(one.end))
export type SettledWay = Correction & { right: InWay }
/** Those that change what was made of a decision. */
export const settledWays = (corrections: readonly Correction[]): SettledWay[] => corrections.filter((one): one is SettledWay => one.right?.of === 'way' && isTaken(one.end))

/** Everybody who answered something as the roll was called is on the list. */
export const areOnList = ({ attendees, votes, motions }: Pick<Held, 'attendees' | 'votes' | 'motions'>): boolean => motions.every(({ id }) => [...answersTo({ votes }, id).keys()].every((person) => attendees.some((one) => one.id === person)))

/** Whose something was, by the name everybody has for them. */
export const moverOf = ({ attendees }: Pick<Held, 'attendees'>, { mover, moverName }: { mover: string | null; moverName: string | null }): string => moverName ?? attendees.find(({ account }) => mover !== null && account === mover)?.name ?? ''
/** Whom it is about, by their names: nobody who gave none. */
export const namesOf = (attendees: readonly Pick<Attendee, 'id' | 'name'>[], those: readonly string[]): string[] => attendees.flatMap(({ id, name }) => (name !== null && those.includes(id) ? [name] : []))
