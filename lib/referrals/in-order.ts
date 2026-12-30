import type { Due, Task } from '../kinds.ts'
import { isCalledAs } from '../year/called.ts'

/** What a committee is to do, as it is listed wherever somebody reads it: what comes first, first; and what is to be done in several months, once. */

/** Every month of one, the first first. */
export const monthsOf = (due: Due | null): string[] => (due && 'month' in due ? [...(due.also ?? []), due.month] : [])
/** Sometime in these: by the end of the last of them, as far as anybody asks how it stands. */
export const inMonths = (months: readonly string[]): Due | null => {
  const those = [...new Set(months)].sort()
  const month = those.pop()
  return month === undefined ? null : { month, ...(those.length > 0 ? { also: those } : {}) }
}

/** By a day in a month is before sometime in it, and what has no time is last. */
const [IN_A_MONTH, NEVER] = ['99', '9999']
const beginsOn = ({ due }: Pick<Task, 'due'>): string => (!due ? NEVER : 'day' in due ? due.day : `${monthsOf(due)[0]}-${IN_A_MONTH}`)
export const inOrder = <T extends Pick<Task, 'due'>>(tasks: readonly T[]): T[] => [...tasks].sort((one, other) => beginsOn(one).localeCompare(beginsOn(other)))

/** The same in another month is no other thing to do. What the year has is that by itself. */
export const onceEach = (tasks: readonly Task[]): Task[] =>
  tasks.reduce<Task[]>((all, one) => {
    const at = one.year || monthsOf(one.due).length === 0 ? -1 : all.findIndex((other) => !other.year && monthsOf(other.due).length > 0 && isCalledAs(other.title, one.title))
    return at < 0 ? [...all, one] : all.map((other, nth) => (nth === at ? { ...other, due: inMonths([...monthsOf(other.due), ...monthsOf(one.due)]) } : other))
  }, [])
