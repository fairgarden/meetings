import type { LastMeeting } from '../carry-over.ts'
import { isLeft } from '../carry-over.ts'
import type { ItemState, Task, WorkFor } from '../kinds.ts'
import { isSame } from '../same.ts'
import { isSameTurn } from '../year/kinds.ts'
import { inMonths, monthsOf } from './in-order.ts'

/**
 * What committees were to be asked for at a meeting that nobody held, or that
 * didn't get to it, by the time of a later one. Nobody votes in March on raking
 * the leaves of November: what is over by then isn't in the motion, and whoever
 * keeps that agenda has a list of it, as some of it can be worth doing late.
 */

const monthIs = (day: string) => day.slice(0, 7)

/** What is left of something to do by a day: nothing where its month is over, and of several months those that aren't. */
export const stillToDo = (task: Task, day: string): Task | undefined => {
  const { due, year } = task
  if (!due) return task
  const month = monthIs(day)
  if ('day' in due) return monthIs(due.day) < month ? undefined : task
  const [all, left] = [monthsOf(due), monthsOf(due).filter((one) => one >= month)]
  if (left.length === all.length) return task
  // Where somebody gave it other months, the year's are as they were.
  return left.length === 0 ? undefined : { ...task, due: inMonths(left), ...(year && isSame(year.months, all) ? { year: { ...year, months: left } } : {}) }
}
/** The same of all that goes to committees. */
export const workToDo = (work: readonly WorkFor[], day: string): WorkFor[] =>
  work.map(({ committee, tasks }) => ({ committee, tasks: tasks.flatMap((task) => stillToDo(task, day) ?? []) })).filter(({ tasks }) => tasks.length > 0)

/** Something that nobody asked a committee for, as it would be asked for now. */
export interface LeftWork {
  committee: string
  task: Task
}
/** All of that from one meeting, with its day, and whether it was called off. */
export interface LeftFrom {
  day: string
  isOff: boolean
  those: LeftWork[]
}
const isTheSame = (one: Task, other: Task): boolean => one.id === other.id || (one.year !== undefined && other.year !== undefined && isSameTurn(one.year, other.year))

/** What of some work isn't among what goes to committees by another item. */
export const workBesides = (work: readonly WorkFor[], had: readonly WorkFor[]): WorkFor[] => {
  const those = had.flatMap(({ tasks }) => tasks)
  return work.map(({ committee, tasks }) => ({ committee, tasks: tasks.filter((task) => !those.some((one) => isTheSame(one, task))) })).filter(({ tasks }) => tasks.length > 0)
}

/**
 * What of the meetings before one is on its agenda no more: of those that were
 * called off, what is over by its day; and of the last one that was held, where
 * that was so long ago that what it left ended with it, everything. Each is
 * there once, by the last meeting that had it, and as long as nobody has put it
 * on this one.
 */
export const workLeft = (before: readonly LastMeeting[], { day, items, isLongAgo }: { day: string; items: readonly { state: ItemState; work: WorkFor[] | null }[]; isLongAgo: (last: LastMeeting) => boolean }): LeftFrom[] => {
  const seen = items.flatMap(({ state, work }) => (state === 'on' || state === 'asked' ? (work ?? []) : [])).flatMap(({ tasks }) => tasks)
  const isNew = (task: Task) => {
    if (seen.some((one) => isTheSame(one, task))) return false
    seen.push(task)
    return true
  }
  return [...before]
    .sort((one, other) => other.day!.localeCompare(one.day!))
    .flatMap((one): LeftFrom[] => {
      const isOff = one.state === 'cancelled'
      if (!isOff && !isLongAgo(one)) return []
      const work = one.items.flatMap(({ state, work, asks, outcome }) => (work && !asks && state === 'on' && (isOff || isLeft(outcome) || outcome === 'tabled') ? work : []))
      const those = work.flatMap(({ committee, tasks }) =>
        tasks.flatMap((task): LeftWork[] => {
          const now = stillToDo(task, day)
          if ((isOff && now) || !isNew(task)) return []
          // What is late has no time any more by which anybody could ask for it.
          return [{ committee, task: now ?? { ...task, due: null } }]
        })
      )
      return those.length > 0 ? [{ day: one.day!, isOff, those }] : []
    })
    .reverse()
}
