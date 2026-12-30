import type { Offered } from '../ballots/offered.ts'
import type { Effect, ItemKind, ItemState, Outcome, Task, WorkFor } from '../kinds.ts'
import { inMonths, inOrder, monthsOf } from '../referrals/in-order.ts'
import { isSame } from '../same.ts'
import { MONTHS, monthOn, monthsApart, type Month } from '../times.ts'
import type { YearLine } from './business.ts'
import { isCalledAs, isCalledLike } from './called.ts'
import { isSameLine, isSameTurn, type Done, type FromYear, type Turn } from './kinds.ts'

/**
 * Which line of the year is on which agenda. A meeting has what is for its own
 * month, and for those before it in which nobody met; and what somebody is to
 * do in the months until the next one, since that is decided before it is done
 * and never after. Each is on an agenda once, however long it waited.
 *
 * Nothing is read or written here: `bringing.ts` gives this what there is, and
 * does what comes of it.
 */

/** As far as anybody looks back, or ahead. */
const MOST_MONTHS = 12
/** The months from after one to another, as `2027-09`. */
const monthsFrom = (after: string, to: string): string[] => {
  const many = Math.min(MOST_MONTHS, monthsApart(`${after}-01`, `${to}-01`))
  return Array.from({ length: Math.max(0, many) }, (_, nth) => monthOn(`${to}-01`, nth + 1 - many))
}
const monthIs = (day: string) => day.slice(0, 7)
/** The months a meeting is for: its own, and those since the one before it. Without one before it, its own alone. */
export const monthsUpTo = (day: string, before: string | undefined): string[] => (before === undefined ? [monthIs(day)] : monthsFrom(monthIs(before), monthIs(day)))
/** The months in which something is to be done that a meeting sees to: those after its own, up to that of the next. The one after it, where nobody knows of a next. */
export const monthsAhead = (day: string, next: string | undefined): string[] => (next === undefined ? [monthOn(day, 1)] : monthsFrom(monthIs(day), monthIs(next)))
/** Which of these a line is in. */
const itsMonths = ({ months }: Pick<YearLine, 'months'>, those: readonly string[]): string[] => those.filter((one) => months.includes(MONTHS[Number(one.slice(5)) - 1] as Month))

/** A meeting that comes by itself, as it is planned or was held. */
export interface AMeeting {
  code: string
  day: string
  /** What is on it can still be changed by the documents: nobody was told of it. */
  isOpen: boolean
}
/** What is on an agenda, as far as this goes by it. */
export interface OnIt {
  id: string
  meeting: string
  kind: ItemKind
  state: ItemState
  title: string | null
  reporter: string | null
  outcome: Outcome | null
  year: FromYear | null
  work: WorkFor[] | null
  effect: Effect | null
  /** Somebody did something with it since the year brought it: it is theirs by now, and stays. */
  isTouched: boolean
}

/** What is to be on an agenda by the year. */
export interface Wanted {
  kind: ItemKind
  title: string | null
  motion: string | null
  reporter: string | null
  effect: Effect | null
  /** Of something to do that the documents have words of their own for: whose it is. */
  work?: WorkFor[]
  year: FromYear
}
/** What there is to do with the agenda of one meeting. */
export interface Plan {
  code: string
  bring: Wanted[]
  /** What is there by the year, and is other by now. */
  change: { id: string; to: Wanted }[]
  /** What the year has there no more. */
  drop: OnIt[]
  /** What somebody put there themselves, and is that of the year. */
  tie: { id: string; year: FromYear }[]
  /** What goes to committees from there: with the item it is on, unless there is none yet. */
  work?: { on: OnIt | undefined; work: WorkFor[] }
}

export interface Around {
  lines: readonly YearLine[]
  /** All of a body's that come by themselves, the first first. */
  meetings: readonly AMeeting[]
  /** What is on them, and on those that were called off. */
  items: readonly OnIt[]
  /** The day of the next one after the last there is. */
  next?: string
  /** Who is up for election at a meeting; undefined where nobody can tell. */
  offered: ReadonlyMap<string, readonly Offered[]>
  /** What another body did for the members before a meeting, and since when. */
  between: ReadonlyMap<string, { since: string; did: readonly Done[] }>
  /** Who approves the minutes of a meeting that has none after it for a long time. */
  handed: ReadonlyMap<string, { ref: string; name: string; motion: string; title: string }>
  /** What a committee is called, and who somebody is that brings something. */
  nameOf: (ref: string) => string
  /** Whether two names are of one committee. */
  isOne: (one: string, other: string) => boolean
  /** What the item is called that says what was done in the meantime. */
  betweenIs: (since: string) => string
}

/** The one item that has what goes to committees from a meeting, all together. */
const isAllWork = ({ year, work }: OnIt) => year?.as === 'task' && work !== null
const isOn = ({ state }: OnIt) => state === 'on' || state === 'asked' || state === 'waits'
const turnOf = ({ routine, line }: Pick<YearLine, 'routine' | 'line'>, months: string[]): Turn => ({ routine, line, months })
/** Two that are by no document: there is one of each at a meeting. */
const BY_ITSELF = { routine: '', months: [] }

/** What something is called where that is written down: an election has no title, and goes by what is elected. */
export const calledIn = ({ title, effect }: Pick<OnIt, 'title' | 'effect'>): string => title ?? (effect?.what === 'office' ? effect.position.title : '')
const electionOf = ({ position, ends, empty }: Offered): Effect => ({ what: 'office', position: { id: position.id, title: position.title }, how: 'elected', who: [], sits: [...position.on], seats: Math.max(1, ends.length + empty), kind: 'term', from: null, until: null })
const positionOf = ({ kind, effect }: Pick<OnIt, 'kind' | 'effect'>): string | undefined => (kind === 'election' && effect?.what === 'office' ? effect.position.id : undefined)

/** Whether a line that comes up every few years does so in a month: by the year it was dealt with last, whatever day that was. */
export const isYearOf = (line: YearLine, month: string, items: readonly OnIt[]): boolean => {
  if (line.years === 1) return true
  const last = Math.max(0, ...items.filter((one) => one.year && isSameLine(one.year, line) && one.state === 'on' && one.outcome !== null).flatMap(({ year }) => year!.months.map((one) => Number(one.slice(0, 4)))))
  return last === 0 || Number(month.slice(0, 4)) - last >= line.years
}

/** What is to be done with each agenda that is still open, for the year to be on it as the documents have it by now. */
export const planOf = ({ lines, meetings, items, next, offered, between, handed, nameOf, isOne, betweenIs }: Around): Plan[] => {
  const isOpen = new Set(meetings.filter((one) => one.isOpen).map(({ code }) => code))
  /** What stays whatever the documents say now. */
  const stays = (one: OnIt) => !isOpen.has(one.meeting) || one.isTouched
  const settled = items.filter((one) => one.year && !isAllWork(one) && stays(one))
  const had = (turn: Turn, at: string, isElection: boolean) => settled.some((one) => one.year && isSameTurn(one.year, turn) && !(isElection && one.meeting === at))
  const isItsYear = (line: YearLine) => (month: string) => isYearOf(line, month, settled)
  const works = items.flatMap((one) => (one.work ? [{ on: one, tasks: one.work.flatMap(({ committee, tasks }) => tasks.map((task) => ({ committee, task }))) }] : []))
  /** Whether something to do was sent to somebody already, or is about to be, or was taken off. */
  const sent = (turn: Turn, at: string) =>
    works.some(({ on, tasks }) => !(on.meeting === at && isOn(on)) && tasks.some(({ committee, task }) => task.year && isSameTurn(task.year, turn) && (!isOpen.has(on.meeting) || !isOn(on) || isOthers(task, committee, isOne)))) || items.some(({ year }) => year?.off?.some((off) => isSameTurn(off, turn)))

  const plans: Plan[] = []
  for (const [nth, meeting] of meetings.entries()) {
    if (!meeting.isOpen) continue
    const { code, day } = meeting
    const plan: Plan = { code, bring: [], change: [], drop: [], tie: [] }
    const upTo = monthsUpTo(day, meetings[nth - 1]?.day)
    const ahead = monthsAhead(day, meetings[nth + 1]?.day ?? next)
    const here = items.filter((one) => one.meeting === code)
    const ours = here.filter((one) => one.year && !isAllWork(one) && !one.isTouched)
    const theirs = here.filter((one) => one.year === null && isOn(one) && one.kind !== 'minutes' && one.kind !== 'election' && !one.work)

    const wanted: Wanted[] = []
    for (const line of lines) {
      // What the documents have words of their own for is a motion by itself.
      if (line.as === 'task' && !line.isStanding && !line.motion) continue
      const months = itsMonths(line, line.as === 'task' ? ahead : upTo).filter(isItsYear(line)).filter((month) => !had(turnOf(line, [month]), code, line.as === 'election'))
      if (months.length === 0) continue
      const { title, as, motion = null, from, policy } = line
      const year: FromYear = { ...turnOf(line, months), as, ...(policy ? { policy } : {}), ...(from ? { from: { ref: from, name: nameOf(from) } } : {}), ...(line.isMembers ? { isMembers: true as const } : {}) }
      if (as === 'election') {
        const up = offered.get(code)
        // Nobody can tell just now who is up for election: what is there stays.
        if (!up) {
          for (const one of ours) if (one.year!.as === 'election' && isSameTurn(one.year!, year)) wanted.push({ kind: one.kind, title: one.title, motion: null, reporter: null, effect: one.effect, year: one.year! })
          if (here.some((one) => positionOf(one) !== undefined || (one.year?.as === 'election' && isSameTurn(one.year, year)))) continue
        }
        const set = here.filter((one) => positionOf(one) !== undefined && !ours.includes(one))
        for (const one of set) if (one.year === null && isOn(one)) plan.tie.push({ id: one.id, year: { ...year, position: positionOf(one)! } })
        const open = (up ?? []).filter(({ position }) => !set.some((one) => positionOf(one) === position.id))
        for (const one of open) wanted.push({ kind: 'election', title: null, motion: null, reporter: null, effect: electionOf(one), year: { ...year, position: one.position.id } })
        // Something is to be elected, and nobody can tell what: whoever keeps the agenda says so.
        if (open.length === 0 && set.length === 0 && !here.some((one) => one.year?.as === 'election' && one.isTouched)) wanted.push({ kind: 'report', title, motion: null, reporter: null, effect: null, year })
        continue
      }
      const same = theirs.find((one) => isCalledAs(one.title ?? one.reporter ?? '', title) || (one.kind === 'report' && as === 'report' && one.title === null && from && one.reporter === nameOf(from) && isCalledAs(title, `${nameOf(from)} report`)))
      if (same && !plan.tie.some(({ id }) => id === same.id)) {
        plan.tie.push({ id: same.id, year })
        continue
      }
      const before = ours.find((one) => isSameTurn(one.year!, year))
      const not = before?.year?.not
      const like = theirs.find((one) => !not?.includes(one.id) && (isCalledLike(one.title ?? one.reporter ?? '', title) || (as === 'report' && from !== undefined && one.kind === 'report' && one.reporter === nameOf(from))))
      const isMoved = as === 'motion' || (as === 'task' && !line.isStanding)
      const kind: ItemKind = isMoved ? 'motion' : 'report'
      if (as === 'task' && isMoved) year.as = 'motion'
      wanted.push({ ...(as === 'task' && isMoved ? { work: workFrom([], [{ line, months }], { nameOf, isOne }) } : {}), kind, title, motion: isMoved ? motion : null, reporter: as === 'report' && from ? nameOf(from) : null, effect: null, year: { ...year, ...(like ? { like: like.id } : {}), ...(not ? { not } : {}) } })
    }
    const meantime = between.get(code)
    if (meantime && meantime.did.length > 0 && !here.some((one) => one.year?.as === 'between' && one.isTouched)) wanted.push({ kind: 'report', title: betweenIs(meantime.since), motion: null, reporter: null, effect: null, year: { ...BY_ITSELF, line: 'between', as: 'between', since: meantime.since, did: [...meantime.did] } })
    const hands = handed.get(code)
    if (hands && !here.some((one) => one.year?.as === 'minutes' && one.isTouched)) wanted.push({ kind: 'motion', title: hands.title, motion: hands.motion, reporter: null, effect: null, year: { ...BY_ITSELF, line: 'minutes', as: 'minutes', to: hands.ref } })

    const left = [...ours]
    for (const one of wanted) {
      const at = left.findIndex(({ year }) => year!.as === one.year.as && isSameLine(year!, one.year) && year!.position === one.year.position)
      if (at < 0) plan.bring.push(one)
      else plan.change.push({ id: left.splice(at, 1)[0].id, to: one })
    }
    plan.drop.push(...left)

    const due = lines
      .filter((line) => line.as === 'task' && !line.isStanding && !line.motion)
      .map((line) => ({ line, months: itsMonths(line, ahead).filter(isItsYear(line)).filter((month) => !sent(turnOf(line, [month]), code)) }))
      .filter(({ months }) => months.length > 0)
    const on = here.find((one) => one.work && one.state === 'on' && one.outcome === null && (one.year === null || isAllWork(one)))
    const work = workFrom(on?.work ?? [], due, { nameOf, isOne })
    if (on ? !isSame(work, on.work) : work.length > 0) plan.work = { on, work }
    plans.push(plan)
  }
  return plans
}

/** What a line has somebody do, in which months of those until the next meeting: one thing, however many they are. */
interface Dueable {
  line: YearLine
  months: string[]
}
/** What goes to committees, with what is due by the year in it: as somebody has it who changed it, and as the documents do where nobody did. */
const workFrom = (was: readonly WorkFor[], due: readonly Dueable[], { nameOf, isOne }: Pick<Around, 'nameOf' | 'isOne'>): WorkFor[] => {
  const left = [...due]
  const work: WorkFor[] = was.map(({ committee, tasks }) => ({
    committee,
    tasks: tasks.flatMap((task): Task[] => {
      const { year } = task
      const at = left.findIndex(({ line, months }) => (year ? isSameTurn(year, turnOf(line, months)) : isCalledAs(task.title, line.title) && (task.due === null || ('day' in task.due ? [monthIs(task.due.day)] : monthsOf(task.due)).some((month) => months.includes(month))) && (!line.to || isOne(nameOf(line.to), committee))))
      const [found] = at < 0 ? [] : left.splice(at, 1)
      if (!found) return year && !isOthers(task, committee, isOne) ? [] : [task]
      if (year && isOthers(task, committee, isOne)) return [task]
      return [{ ...task, ...asTask(found, nameOf), id: task.id, ...(year ? {} : { title: task.title }) }]
    }),
  }))
  for (const one of left) {
    const task: Task = { id: `${one.line.routine}/${one.line.line}/${one.months[0]}`, ...asTask(one, nameOf) }
    const committee = task.year!.said.committee
    const theirs = work.find((other) => isOne(other.committee, committee))
    if (theirs) theirs.tasks.push(task)
    else work.push({ committee, tasks: [task] })
  }
  return work.filter(({ tasks }) => tasks.length > 0).map(({ committee, tasks }) => ({ committee, tasks: inOrder(tasks) }))
}
const asTask = ({ line, months }: Dueable, nameOf: Around['nameOf']): Omit<Task, 'id'> => ({
  title: line.title,
  due: inMonths(months),
  year: { ...turnOf(line, months), ...(line.policy ? { policy: line.policy } : {}), said: { title: line.title, committee: line.to ? nameOf(line.to) : '' } },
})
/** Somebody changed it since, or gave it to others. */
const isOthers = ({ title, year, due }: Task, committee: string, isOne: Around['isOne']): boolean => year !== undefined && (title !== year.said.title || !isOne(committee, year.said.committee) || !isSame(monthsOf(due), year.months))
