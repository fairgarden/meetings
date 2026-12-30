/**
 * What the year brings, as an item of an agenda has it. Free of imports: the
 * database's tables have these too.
 */

/** What a line of the year is. A `task` is for a committee to do, and nobody discusses it. */
export const LINE_KINDS = ['motion', 'report', 'election', 'nominations', 'discussion', 'task'] as const
export type LineKind = (typeof LINE_KINDS)[number]

/** One thing that comes up again and again: which routine of the documents has it, and which line of that; and the months of the calendar it is for this time, as `2027-09`, first to last. */
export interface Turn {
  routine: string
  line: string
  months: string[]
}
/** The policy it is from, and where that is read: behind the address of the service that has the documents. */
export interface PolicyOf {
  title: string
  path: string
}
/** Something that another body dealt with, on its day, and at which meeting. */
export interface Done {
  title: string
  day: string
  meeting: string
}
/** What was brought by the year, and taken off the agenda again by whoever keeps it. */
export interface Off extends Turn {
  title: string
  why: string | null
}

/**
 * Why an item is on an agenda, where that is the year and nobody asked for it.
 * `between` is what the executive committee did while the members did not meet,
 * and `minutes` that somebody else approves the minutes, before a long time
 * without a meeting: those two are from no document.
 */
export interface FromYear extends Turn {
  as: LineKind | 'between' | 'minutes'
  policy?: PolicyOf
  /** Who brings it, as the documents have it, and by the name they have for that. */
  from?: { ref: string; name: string }
  /** The accounts of whoever that is: they can write it, and nobody is told that they are these. */
  whom?: string[]
  /** When they are written to about it, or were, as an ISO time. */
  askedAt?: string
  /** What was put there: whatever is other by now was somebody's doing, and stays. */
  said?: { title: string | null; motion: string | null }
  /** The members' own matter, which another body has as long as they don't meet. */
  isMembers?: true
  /** Of an election: which position. */
  position?: string
  /** What else on the agenda could be the same: nobody but whoever keeps it can say. And what they said is another. */
  like?: string
  not?: string[]
  /** Of `between`: since when, and what. */
  since?: string
  did?: Done[]
  /** Of `minutes`: whom they are handed to. */
  to?: string
  /** Of work: what was taken off of it. */
  off?: Off[]
}

/** Of one thing to do, among others. */
export interface TaskOfYear extends Turn {
  policy?: PolicyOf
  said: { title: string; committee: string }
}

const isOver = (one: Pick<Turn, 'routine' | 'line'>, other: Pick<Turn, 'routine' | 'line'>) => one.routine === other.routine && one.line === other.line
/** Whether the one has any of the other's months. */
export const isSameTurn = (one: Turn, other: Turn): boolean => isOver(one, other) && other.months.some((month) => one.months.includes(month))
export const isSameLine = isOver
