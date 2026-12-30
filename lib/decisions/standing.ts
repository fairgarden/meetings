import type { Nature } from './decided.ts'
import type { DecisionKind, Does, Ended, Settled, WaySays, WayState } from './kinds.ts'

/**
 * Where a decision stands, by what is known of everything that carries it out;
 * and whether anything is left of it, which is what puts it among those that
 * are archived. It reads and writes nothing by itself.
 */

/**
 * - `needs`: nothing carries it out yet, or somebody still has to write that.
 * - `unsaid`: nobody wrote down how it was voted on, so no service can be told.
 * - `agree`: the chair and the secretary have yet to say that it is what was decided.
 * - `refused`: the service said no.
 * - `against`: it goes against something in force.
 * - `untold`: a service has yet to be told, by whoever keeps the meeting.
 * - `given-up`: its draft was.
 * - `on-its-way`: a service is being told.
 * - `next`: it is on the agenda of the next meeting, as it goes further than what was decided.
 * - `waiting`: for an approval, or for the minutes to be.
 * - `officer`: an officer can put it into force.
 * - `with-them`: committees do it, and have yet to do all of it.
 * - `handed`: the minutes are for others to approve, and they haven’t yet.
 * - `recorded`: somebody does it by hand, and has not yet.
 * - `past`: it was by hand, its day is over, and nobody has said that it was done.
 * - `otherwise`: whoever may change it by themselves put something else into force.
 * - `kept`: as it was adopted. No app goes by it.
 * - `replaced`: something decided later took its place, as whoever keeps the meeting or the service said. Where that is so of a part of it alone, it is as the rest is.
 * - `wont`, `done`, `in-force`: it is over.
 */
export const STANDS = ['needs', 'unsaid', 'refused', 'against', 'untold', 'agree', 'given-up', 'on-its-way', 'next', 'waiting', 'officer', 'with-them', 'handed', 'recorded', 'past', 'kept', 'otherwise', 'replaced', 'wont', 'in-force', 'done'] as const
export type Stands = (typeof STANDS)[number]

/** Something has to be done about it by whoever keeps the meeting. */
const OPEN: ReadonlySet<Stands> = new Set(['needs', 'unsaid', 'refused', 'against', 'untold', 'agree', 'given-up'])
export const isOpen = (stands: Stands): boolean => OPEN.has(stands)
/** Nothing more comes of it. */
const OVER: ReadonlySet<Stands> = new Set(['in-force', 'done', 'wont', 'otherwise', 'replaced'])
export const isOver = (stands: Stands): boolean => OVER.has(stands)

export interface WayStands {
  does: Does
  state: WayState
  says: WaySays | null
  ended: Ended | null
  settled: Settled | null
  /** Something decided later took its place, and since which day. */
  replacedOn?: string | null
  /** Where another meeting votes on it, as it goes further: what became of it there. */
  further: 'to-come' | 'adopted' | 'not' | null
  /** The day it begins is still to come. */
  isToCome?: boolean
  /** Nobody wrote down how it was voted on. */
  isUnsaid?: boolean
}

const OF_SAYS: Record<WaySays['state'], Stands> = { 'to-write': 'needs', waiting: 'waiting', ready: 'officer', 'in-force': 'in-force', 'something-else': 'otherwise', 'given-up': 'given-up', done: 'done', refused: 'refused', asked: 'on-its-way' }

export const standsOf = ({ does, state, says, ended, settled, replacedOn, further, isToCome = false, isUnsaid = false }: WayStands): Stands => {
  if (replacedOn) return 'replaced'
  // What that meeting adopted is a decision of its own, with whatever carries it out.
  if (further) return further === 'to-come' ? 'next' : further === 'adopted' ? 'done' : 'given-up'
  if (does.what === 'kept') return 'kept'
  if (does.what === 'hand') {
    if (ended) return ended.how
    // Nobody was named, and nobody has said who.
    if (does.doer === null) return 'needs'
    return says?.against?.length && !settled ? 'against' : 'recorded'
  }
  if (state === 'refused') return 'refused'
  // One that somebody still has to write is to be written, whoever has yet to agree to it.
  if (says?.state === 'to-write') return 'needs'
  if (state === 'chosen') return 'agree'
  // What was told already was told with that.
  if (says === null && isUnsaid) return 'unsaid'
  // A service is told on that day, as it does it at once.
  if (says === null) return does.what === 'service' && isToCome ? 'waiting' : 'on-its-way'
  return OF_SAYS[says.state]
}

/** By hand, and nobody has it yet. Once its day is past, nobody has to. */
export const isUnnamed = ({ does, ended }: Pick<WayStands, 'does' | 'ended'>): boolean => does.what === 'hand' && does.doer === null && ended === null

/** What there is to know of who holds a position, or is on a committee, by then. */
export type Told = 'told' | 'untold' | 'refused' | 'on-its-way' | 'by-hand'

export interface DecisionStands {
  nature: Nature
  kind: DecisionKind
  ways: readonly WayStands[]
  told: Told | null
  /** Of what committees do: the day the last of it was done; and of minutes that others approve, the day they did. Null as long as something isn’t. */
  doneOn?: string | null
}

/** Of several things that carry it out, the one there is most to do about. */
export const decisionStands = ({ nature, ways, told, doneOn }: DecisionStands): Stands => {
  if (nature === 'nothing') return 'done'
  if (nature === 'work') return doneOn ? 'done' : 'with-them'
  if (nature === 'minutes') return doneOn ? 'done' : 'handed'
  if (nature === 'advice') return 'kept'
  if (nature === 'people') return told === 'told' ? 'done' : told === 'by-hand' ? 'recorded' : (told ?? 'untold')
  if (ways.length === 0) return nature === 'documents' ? 'on-its-way' : 'needs'
  const all = ways.map(standsOf)
  // What took the place of one of them takes nothing from the others.
  const left = all.filter((one) => one !== 'replaced')
  if (left.length > 0 && left.every((one) => one === 'in-force' || one === 'done')) return left.includes('in-force') ? 'in-force' : 'done'
  return STANDS.find((one) => all.includes(one))!
}

/** Why it is among those that are archived: somebody put it there, or there is nothing left of it. */
export type ArchivedBecause = 'by-hand' | 'day-past' | 'done' | 'wont' | 'replaced' | 'in-force'
export interface Archived {
  because: ArchivedBecause
  /** Since which day, where that is known. */
  on: string | null
}

export interface ForArchive extends DecisionStands {
  /** The day an event is on. */
  day: string | null
  /** The day somebody put it there. */
  byHand: string | null
  /** The day its minutes were approved, if they were. */
  approvedOn: string | null
  today: string
}

/**
 * Whether it is archived. By itself once nothing is left of it: what is done by
 * hand once it was done, or won't be; what something later took the place of; an
 * event once its day is past; and the
 * rest once it is in force and the minutes that have it are approved, as it is
 * elsewhere from then on. A motion kept in its own words is there until
 * somebody archives it.
 */
export const archivedOf = (its: ForArchive): Archived | null => {
  const { nature, kind, ways, day, byHand, approvedOn, today, doneOn } = its
  if (byHand) return { because: 'by-hand', on: byHand }
  const stands = decisionStands(its)
  // What still goes against something, or was refused, is for somebody to look at, whatever day it is.
  const isLeft = ways.some((one) => isOpen(standsOf(one)) && !isUnnamed(one))
  if (kind === 'event' && day && day < today && ways.length > 0 && !isLeft) return { because: 'day-past', on: dayAfter(day) }
  if (nature === 'advice' || !isOver(stands)) return null
  if (ways.length > 0 && ways.every(({ replacedOn }) => replacedOn)) return { because: 'replaced', on: ways.map(({ replacedOn }) => replacedOn!).sort().at(-1)! }
  // One of several can be kept in its own words.
  if (ways.some(({ does }) => does.what === 'kept')) return null
  if (nature === 'ways' && ways.every(({ does }) => does.what === 'hand')) {
    const ends = ways.flatMap(({ ended }) => ended ?? [])
    return { because: ends.length > 0 && ends.every(({ how }) => how === 'wont') ? 'wont' : 'done', on: ends.map(({ on }) => on).sort().at(-1) ?? null }
  }
  if (!approvedOn || ways.some(({ says }) => says?.isBeingCorrected)) return null
  return { because: nature === 'documents' || ways.some(({ says, replacedOn }) => says?.state === 'in-force' && !replacedOn) ? 'in-force' : 'done', on: doneOn && doneOn > approvedOn ? doneOn : approvedOn }
}

const DAY_MS = 24 * 60 * 60 * 1000
const dayAfter = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10)
