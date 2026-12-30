import type { Attendee } from '../meetings.ts'
import type { Doing } from '../live/doing.ts'
import { elected } from '../live/electing.ts'
import type { Held } from '../live/held.ts'
import { isTaken, type Correction, type InRecord, type InWay } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import { keyOf, putElectionRight, putMotionRight, putPeopleRight, type ElectionPutRight, type MotionPutRight, type PeoplePutRight } from './correcting.ts'
import { wasThere } from './drafting.ts'

/**
 * What another meeting finds wrong with the record of one, as it approves the
 * minutes: a count, who moved something, who was there. Until then it is kept
 * with the correction, as only what is other; and it is put into the record as
 * the minutes are approved, so that what everybody reads and what other apps go
 * by are the same.
 *
 * It reads and writes nothing by itself.
 */

const orNull = <Right extends InRecord>(right: Right): Right | null => (Object.keys(right).length > 1 ? right : null)
const motionAt = (held: Pick<Held, 'motions'>, id: string) => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion || motion.outcome === null) throw new NotDone('gone')
  return motion
}

/** What is other about a motion than what was written down, or null. */
export const otherOfMotion = (held: Held, id: string, { mover, text, outcome, count, method }: MotionPutRight, locale: string): InRecord | null => {
  const was = motionAt(held, id)
  return orNull({
    of: 'motion',
    ...(mover && !isSame(mover, { mover: was.mover, moverName: was.moverName }) ? { mover } : {}),
    ...(text && text !== asText(was, locale) ? { text } : {}),
    ...(outcome === was.outcome ? {} : { outcome }),
    ...(count && !isSame(count, { for: was.for, against: was.against }) ? { count } : {}),
    ...(was.method === null && method ? { method } : {}),
  })
}
export const otherOfElection = (held: Held, id: string, { who, votes }: ElectionPutRight): InRecord | null => {
  const was = elected(held, id).map((one) => one.id)
  const others = Object.entries(votes).filter(([key, many]) => held.counts.some((one) => keyOf(one) === key && one.votes !== many))
  return orNull({
    of: 'election',
    ...(isSame([...who].sort(), [...was].sort()) ? {} : { who }),
    ...(others.length > 0 ? { votes: Object.fromEntries(others) } : {}),
  })
}
export const otherOfPeople = ({ attendees }: Pick<Held, 'attendees'>, { there, besides }: PeoplePutRight): InRecord | null => {
  const those = (is: boolean) => attendees.filter((one) => wasThere(one) !== is && there.includes(one.id) === is).map(({ id }) => id)
  const [here, gone] = [those(true), those(false)]
  return here.length + gone.length + besides.length > 0 ? { of: 'people', here, gone, besides } : null
}

type By = Pick<Doing, 'by' | 'now' | 'locale' | 'isOfficer'>
/** The record with one of them put into it. */
export const withRight = (held: Held, about: string | null, right: InRecord, doing: By): Held => {
  if (right.of === 'people') return putPeopleRight(held, { there: [...held.attendees.filter((one) => wasThere(one) && !right.gone.includes(one.id)).map(({ id }) => id), ...right.here], besides: right.besides }, doing)
  if (about === null) throw new NotDone('wrong')
  if (right.of === 'election') return putElectionRight(held, about, { who: right.who ?? elected(held, about).map(({ id }) => id), votes: right.votes ?? {} })
  const was = motionAt(held, about)
  const { mover, method, text = asText(was, doing.locale) || null, outcome = was.outcome!, count = was.for === null || was.against === null ? null : { for: was.for, against: was.against } } = right
  return putMotionRight(held, about, { ...(mover ? { mover } : {}), text, outcome, count, ...(method ? { method } : {}) }, doing)
}

type Settled = Correction & { right: InRecord }
/** Those that change the record, of what the meeting agreed to. */
export const settledRights = (corrections: readonly Correction[]): Settled[] => corrections.filter((one): one is Settled => one.right !== undefined && one.right.of !== 'way' && isTaken(one.end))
export type SettledWay = Correction & { right: InWay }
/** Those that change what was made of a decision. */
export const settledWays = (corrections: readonly Correction[]): SettledWay[] => corrections.filter((one): one is SettledWay => one.right?.of === 'way' && isTaken(one.end))

/** The record with all of them. Who was there goes first: how many can have voted is counted by that. */
export const withRights = (held: Held, corrections: readonly Correction[], doing: By): Held => {
  const those = settledRights(corrections)
  return [...those.filter(({ right }) => right.of === 'people'), ...those.filter(({ right }) => right.of !== 'people')].reduce((now, { about, right }) => withRight(now, about, right, doing), held)
}

/** Whose something was, by the name everybody has for them. */
export const moverOf = ({ attendees }: Pick<Held, 'attendees'>, { mover, moverName }: { mover: string | null; moverName: string | null }): string => moverName ?? attendees.find(({ account }) => mover !== null && account === mover)?.name ?? ''
/** Whom it is about, by their names: nobody who gave none. */
export const namesOf = (attendees: readonly Pick<Attendee, 'id' | 'name'>[], those: readonly string[]): string[] => attendees.flatMap(({ id, name }) => (name !== null && those.includes(id) ? [name] : []))
