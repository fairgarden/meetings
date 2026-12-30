import type { Item } from '../meetings.ts'
import type { Task } from '../kinds.ts'
import { isSame } from '../same.ts'

/**
 * How something stands is said at the members' meeting, at the committee's own,
 * and without one, and each has it as it was said there. Whoever said it later
 * has the word, so it is written down when each was said.
 */

interface When {
  /** An ISO time. */
  on: string
  /** The item it was said at, where that was at a meeting. */
  at?: string
}

const stands = ({ done, says }: Task) => [done ?? null, says ?? null]
/** Those of which somebody says something else than before say when. */
export const saidOn = (was: readonly Task[], is: readonly Task[], said: When): Task[] =>
  is.map((task) => {
    const before = was.find(({ id }) => id === task.id)
    return before && isSame(stands(before), stands(task)) ? task : { ...task, said }
  })

/** How each stands, with what was said of it at one item: where that is the later word, or was the last one and is another there by now. */
export const withWordOf = (tasks: readonly Task[], at: Pick<Item, 'id' | 'tasks'>): Task[] =>
  tasks.map((task) => {
    const theirs = at.tasks?.find(({ id }) => id === task.id)
    if (!theirs || !(task.said?.at === at.id || (theirs.said?.on ?? '') > (task.said?.on ?? ''))) return task
    const { done, says, said, ...what } = { ...task, done: theirs.done, says: theirs.says, said: theirs.said }
    return { ...what, ...(done === undefined ? {} : { done }), ...(says === undefined ? {} : { says }), ...(said ? { said } : {}) }
  })

/** What was said at a meeting of something that is between it and a committee, with when that was. */
export const withTimes = (was: readonly Item[], is: readonly Item[], now: Date): Item[] => {
  const before = new Map(was.map((one) => [one.id, one]))
  return is.map((item) => {
    const one = before.get(item.id)
    if (!one || one === item || item.referral === null) return item
    const isSaid = !isSame([one.recommends, one.report], [item.recommends, item.report])
    const tasks = item.tasks && saidOn(one.tasks ?? [], item.tasks, { on: now.toISOString(), at: item.id })
    return { ...item, tasks, ...(isSaid ? { saidAt: now } : {}) }
  })
}
