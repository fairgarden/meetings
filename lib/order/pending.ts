import { MOTION_KINDS, rulesOf, type MotionKind } from './motions.ts'

/**
 * What can be moved now. The motions that are pending are a pile: each is dealt
 * with before the one under it. The last of a list is on top.
 */

export interface Now {
  /** What is pending, the main motion first. */
  pending: readonly MotionKind[]
  /** Whether anybody has spoken yet to the motion that is pending. */
  debated?: boolean
  /** Whether it was voted to stop debating what is pending: then it is voted on, or laid on the table. */
  closed?: boolean
  /** Whether the chair has just ruled on something. */
  ruled?: boolean
  /** Whether a vote was just taken, or its result just said. */
  voted?: boolean
  /** Whether something was laid on the table, at this meeting or the last. */
  tabled?: boolean
  /** Whether something was decided at this meeting. */
  decided?: boolean
  /** Whether candidates are being named. */
  nominating?: boolean
  /** Whether enough are there to decide anything. */
  quorum?: boolean
}

/** Why something can't be moved now: each has its words on the page. */
export type NotNow =
  /** Too few are there. */
  | 'no-quorum'
  /** What is pending has to be dealt with first. */
  | 'something-pending'
  /** There is nothing it could be about. */
  | 'nothing-pending'
  /** What is pending goes first. */
  | 'outranked'
  /** What is pending can't be amended, or an amendment of an amendment already is. */
  | 'not-amendable'
  /** Only the main motion can be postponed indefinitely, and only while nothing else is pending. */
  | 'main-only'
  /** It was voted to stop debating. */
  | 'debate-closed'
  /** It has to be said before anybody has spoken to the motion. */
  | 'too-late'
  /** The chair has made no ruling just now. */
  | 'no-ruling'
  /** No vote was just taken. */
  | 'no-vote'
  /** Nothing is on the table. */
  | 'nothing-tabled'
  /** Nothing was decided at this meeting. */
  | 'nothing-decided'
  /** It can be said now, and is taken up once what is pending is dealt with. */
  | 'taken-up-later'
  /** Nobody is being nominated. */
  | 'no-nominations'

/** Whether it is pending as a main motion is, and can have all of the same done with it. */
const isMain = (kind: MotionKind) => rulesOf(kind).rank === 1

/** What can be done with those that have no rank, and can be debated: nothing else goes with one of the others. */
const OPEN_TO: Partial<Record<MotionKind, readonly MotionKind[]>> = {
  appeal: ['refer', 'postpone', 'limit-debate', 'close-debate', 'table'],
  reconsider: ['postpone', 'limit-debate', 'close-debate', 'table'],
}

/** How many of the motions on top of the pile are amendments: a motion can have one, and that one can have one. */
const amendmentsOnTop = (pending: readonly MotionKind[]): number => {
  let count = 0
  while (count < pending.length && pending[pending.length - 1 - count] === 'amend') count++
  return count
}

/** What keeps a motion from being made now; undefined where nothing does. */
export const notNow = (kind: MotionKind, { pending, debated = false, closed = false, ruled = false, voted = false, tabled = false, decided = false, nominating = false, quorum = true }: Now): NotNow | undefined => {
  const rules = rulesOf(kind)
  const top = pending.at(-1)
  if (!quorum && !rules.withoutQuorum) return 'no-quorum'

  switch (kind) {
    case 'main':
      return top ? 'something-pending' : undefined
    case 'amend':
      if (!top) return 'nothing-pending'
      if (closed) return 'debate-closed'
      // While it is proposed to drop the main motion, that one can still be made better.
      if (top === 'postpone-indefinitely') return undefined
      return rulesOf(top).amend && amendmentsOnTop(pending) < 2 ? undefined : 'not-amendable'
    case 'postpone-indefinitely':
      if (!top) return 'nothing-pending'
      if (closed) return 'debate-closed'
      return isMain(top) ? undefined : 'main-only'
    case 'object-to-considering':
      if (!top) return 'nothing-pending'
      if (top !== 'main') return 'main-only'
      return debated ? 'too-late' : undefined
    case 'appeal':
      return ruled ? undefined : 'no-ruling'
    case 'divide-assembly':
      return voted ? undefined : 'no-vote'
    case 'close-nominations':
      return nominating ? undefined : 'no-nominations'
    case 'divide-question':
    case 'by-paragraph':
      if (!top) return 'nothing-pending'
      return isMain(top) || top === 'amend' ? undefined : 'outranked'
    case 'withdraw':
      return top ? undefined : 'nothing-pending'
    case 'take-from-table':
      return top ? 'something-pending' : tabled ? undefined : 'nothing-tabled'
    case 'reconsider':
      return !decided ? 'nothing-decided' : top ? 'taken-up-later' : undefined
    case 'rescind':
    case 'change-adopted':
    case 'discharge-committee':
      return top ? 'something-pending' : undefined
    default:
  }

  // Those about the meeting itself, whenever they come up.
  if (rules.rank === undefined) return undefined
  // What can't wait can be moved with nothing pending as well.
  if (!top) return rules.class === 'privileged' ? undefined : 'nothing-pending'
  // Once debate is closed, all that is left to do with it is to lay it on the table.
  if (closed && rules.class === 'subsidiary' && kind !== 'table') return 'debate-closed'
  // One without a rank is dealt with before all that is under it, and is about none of that.
  const from = pending.findLastIndex((each) => rulesOf(each).rank === undefined)
  if (from === pending.length - 1 && rules.class !== 'privileged' && !OPEN_TO[top]?.includes(kind)) return 'outranked'
  const highest = Math.max(0, ...pending.slice(rules.class === 'privileged' ? 0 : Math.max(from, 0)).map((each) => rulesOf(each).rank ?? 0))
  return rules.rank > highest ? undefined : 'outranked'
}

/** Every motion there is, with what keeps it from being made now: those that can be first, in the order of the table. */
export const whatNow = (now: Now): { kind: MotionKind; why?: NotNow }[] => {
  const all = MOTION_KINDS.map((kind) => ({ kind, why: notNow(kind, now) }))
  return [...all.filter(({ why }) => !why).map(({ kind }) => ({ kind })), ...all.filter(({ why }) => why)]
}
