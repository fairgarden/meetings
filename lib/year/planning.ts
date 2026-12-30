import type { Offered } from '../ballots/offered.ts'
import { isLeft } from '../carry-over.ts'
import type { Effect, ItemKind, ItemState, Outcome, Task, WorkFor } from '../kinds.ts'
import { inMonths, inOrder, monthsOf } from '../referrals/in-order.ts'
import { isSame } from '../same.ts'
import { isLongUntil, MONTHS, monthOn, monthsApart, type Month } from '../times.ts'
import type { YearLine } from './business.ts'
import { isCalledAs, isCalledLike } from './called.ts'
import { isSameLine, isSameTurn, type Done, type FromYear, type Turn } from './kinds.ts'

/**
 * Which line of the year is on which agenda. A meeting has what is for its own
 * month, and for those before it in which nobody met; and what somebody is to
 * do in the months until the next one, since that is decided before it is done,
 * or in its own where nobody was asked before. Each is on an agenda once,
 * however long it waited. What was on that of a meeting that was called off was
 * before nobody, so it is as if it had been on none; but what somebody took off
 * there stays off, and nobody is asked to do what was for a month that is over
 * by then. See `workLeft` in `referrals/over.ts` for that.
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
  /** What it came from, on an agenda before. */
  fromItem: string | null
  /** It was set aside, and nobody did that: another meeting has it. */
  goneByItself: boolean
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
  /** What is left of any other such item, now that this one has what is due. */
  besides?: { on: OnIt; work: WorkFor[] }[]
}

export interface Around {
  lines: readonly YearLine[]
  /** All of a body's that come by themselves, the first first, and none that was called off. */
  meetings: readonly AMeeting[]
  /** What is on them, and on those that were called off: of those that are open and the ones before them everything, and of the others what the year has. */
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
const isOn = ({ state }: Pick<OnIt, 'state'>) => state === 'on' || state === 'asked' || state === 'waits'
const turnOf = ({ routine, line }: Pick<YearLine, 'routine' | 'line'>, months: string[]): Turn => ({ routine, line, months })
/** Two that are by no document: there is one of each at a meeting. */
const BY_ITSELF = { routine: '', months: [] }

/** What something is called where that is written down: an election has no title, and goes by what is elected. */
export const calledIn = ({ title, effect }: Pick<OnIt, 'title' | 'effect'>): string => title ?? (effect?.what === 'office' ? effect.position.title : '')
const electionOf = ({ position, ends, empty }: Offered): Effect => ({ what: 'office', position: { id: position.id, title: position.title }, how: 'elected', who: [], sits: [...position.on], seats: Math.max(1, ends.length + empty), kind: 'term', from: null, until: null })
const positionOf = ({ kind, effect }: Pick<OnIt, 'kind' | 'effect'>): string | undefined => (kind === 'election' && effect?.what === 'office' ? effect.position.id : undefined)

/** Every thing that the year has somebody do, by an item that has some of them. */
const tasksOf = ({ work }: Pick<OnIt, 'work'>) => (work ?? []).flatMap(({ committee, tasks }) => tasks.map((task) => ({ committee, task })))
/** Whoever keeps an agenda took it off, or whoever had asked for it took it back. What went by itself is on another one. */
const isTakenOff = ({ state, goneByItself }: Pick<OnIt, 'state' | 'goneByItself'>) => state === 'withdrawn' || (state === 'aside' && !goneByItself)

/** Whether a line that comes up every few years does so in a month: by the year it was dealt with last, whatever day that was. */
export const isYearOf = (line: YearLine, month: string, items: readonly OnIt[]): boolean => {
  if (line.years === 1) return true
  const dealtWith = items.filter(({ state, outcome }) => state === 'on' && outcome !== null && !isLeft(outcome)).flatMap((one) => [one.year, ...tasksOf(one).map(({ task }) => task.year)])
  const last = Math.max(0, ...dealtWith.flatMap((turn) => (turn && isSameLine(turn, line) ? turn.months.map((month) => Number(month.slice(0, 4))) : [])))
  return last === 0 || Number(month.slice(0, 4)) - last >= line.years
}
/** Whether something to do was sent to somebody by an item, or was taken off with it. A meeting that didn't get to it left it for the next one. */
export const wasSentBy = (one: Pick<OnIt, 'state' | 'goneByItself' | 'outcome'>): boolean => isTakenOff(one) || (isOn(one) && !isLeft(one.outcome))

/** What is to be done with each agenda that is still open, for the year to be on it as the documents have it by now. */
export const planOf = ({ lines, meetings, items, next, offered, between, handed, nameOf, isOne, betweenIs }: Around): Plan[] => {
  const known = new Map(meetings.map((one) => [one.code, one]))
  const isOff = ({ meeting }: OnIt) => !known.has(meeting)
  const isOpen = ({ meeting }: OnIt) => known.get(meeting)?.isOpen === true
  /** What stays whatever the documents say now. Nobody was asked anything at a meeting that was called off, so only what was taken off there does. */
  const settled = items.filter((one) => one.year && !isAllWork(one) && (isOff(one) ? isTakenOff(one) : !one.goneByItself && (!isOpen(one) || one.isTouched)))
  const dealtWith = items.filter((one) => !isOff(one))
  const isItsYear = (line: YearLine) => (month: string) => isYearOf(line, month, dealtWith)
  /** What the meetings before the one that is looked at have by now, by this same plan. */
  const given: (Turn & { position?: string })[] = []
  const hasTurn = (those: readonly (Turn & { position?: string })[], turn: Turn, position?: string) => those.some((one) => isSameTurn(one, turn) && (position === undefined || one.position === undefined || one.position === position))
  const had = (turn: Turn) => hasTurn(given, turn) || hasTurn(settled.map(({ year }) => year!), turn)
  /** The same of one position that is to be elected, but for what this meeting has of it: another one is elected at each. */
  const wasElected = (turn: Turn, at: string, position?: string) => hasTurn(given, turn, position) || hasTurn(settled.flatMap(({ meeting, year }) => (meeting === at ? [] : [year!])), turn, position)
  /** The months in which something was on the agenda of a meeting that was called off, up to one: of what a committee would be asked to do, only that one. */
  const owed = ({ routine, line, as, isStanding }: YearLine, upTo: string): string[] =>
    items.flatMap((one) => (isOff(one) && !isTakenOff(one) ? [...(one.year && !isAllWork(one) ? [one.year] : []), ...tasksOf(one).flatMap(({ task }) => task.year ?? [])] : [])).flatMap((turn) => (isSameLine(turn, { routine, line }) ? turn.months.filter((month) => (as === 'task' && !isStanding ? month === upTo : month <= upTo)) : []))
  const inTurn = (months: readonly string[]) => [...new Set(months)].sort()

  const plans: Plan[] = []
  for (const [nth, meeting] of meetings.entries()) {
    if (!meeting.isOpen) continue
    const { code, day } = meeting
    const plan: Plan = { code, bring: [], change: [], drop: [], tie: [] }
    const before = meetings[nth - 1]
    const month = monthIs(day)
    const upTo = monthsUpTo(day, before?.day)
    // What somebody is to do is decided before it is done; or late, where nobody was asked.
    const ahead = [month, ...monthsAhead(day, meetings[nth + 1]?.day ?? next)]
    const here = items.filter((one) => one.meeting === code)
    const ours = here.filter((one) => one.year && !isAllWork(one) && !one.isTouched)
    const theirs = here.filter((one) => one.year === null && isOn(one) && one.kind !== 'minutes' && one.kind !== 'election' && !one.work)
    const isCalled = ({ title, as, from }: YearLine) => (one: OnIt) => isCalledAs(one.title ?? one.reporter ?? '', title) || (one.kind === 'report' && as === 'report' && one.title === null && from !== undefined && one.reporter === nameOf(from) && isCalledAs(title, `${nameOf(from)} report`))
    /** The documents can have named it only once the one before was on its way: then it is for this one, unless that had it all the same. */
    const isMissed = (line: YearLine) => before !== undefined && !items.some((one) => one.meeting === before.code && one.year === null && isOn(one) && isCalled(line)(one))

    /** What of a line is there already for a month before this: the meeting was to be sooner, or it came from one that didn't get to it. Nobody else has it, so it stays. */
    const late = (line: YearLine, turns: readonly Turn[]) => turns.flatMap((turn) => (isSameLine(turn, line) ? turn.months.filter((one) => one <= month) : []))

    const wanted: Wanted[] = []
    for (const line of lines) {
      // What the documents have words of their own for is a motion by itself.
      if (line.as === 'task' && !line.isStanding && !line.motion) continue
      const isElection = line.as === 'election'
      const those = inTurn([...itsMonths(line, line.as === 'task' ? ahead : [...(!isElection && isMissed(line) ? [monthIs(before.day)] : []), ...upTo]), ...owed(line, month), ...late(line, ours.map(({ year }) => year!))]).filter(isItsYear(line))
      const months = those.filter((month) => (isElection ? !wasElected(turnOf(line, [month]), code, '') : !had(turnOf(line, [month]))))
      if (months.length === 0) continue
      const { title, as, motion = null, from, policy } = line
      const year: FromYear = { ...turnOf(line, months), as, ...(policy ? { policy } : {}), ...(from ? { from: { ref: from, name: nameOf(from) } } : {}), ...(line.isMembers ? { isMembers: true as const } : {}) }
      if (isElection) {
        const up = offered.get(code)
        // Nobody can tell just now who is up for election: what is there stays.
        if (!up) {
          for (const one of ours) if (one.year!.as === 'election' && isSameTurn(one.year!, year)) wanted.push({ kind: one.kind, title: one.title, motion: null, reporter: null, effect: one.effect, year: one.year! })
          if (here.some((one) => positionOf(one) !== undefined || (one.year?.as === 'election' && isSameTurn(one.year, year)))) continue
        }
        const set = here.filter((one) => positionOf(one) !== undefined && !ours.includes(one))
        for (const one of set) if (one.year === null && isOn(one)) plan.tie.push({ id: one.id, year: { ...year, position: positionOf(one)! } })
        const open = (up ?? []).filter(({ position }) => !set.some((one) => positionOf(one) === position.id) && !wasElected(year, code, position.id))
        for (const one of open) wanted.push({ kind: 'election', title: null, motion: null, reporter: null, effect: electionOf(one), year: { ...year, position: one.position.id } })
        // Something is to be elected, and nobody can tell what: whoever keeps the agenda says so.
        if (open.length === 0 && set.length === 0 && !wasElected(year, code) && !here.some((one) => one.year?.as === 'election' && one.isTouched)) wanted.push({ kind: 'report', title, motion: null, reporter: null, effect: null, year })
        continue
      }
      const same = theirs.find(isCalled(line))
      if (same && !plan.tie.some(({ id }) => id === same.id)) {
        plan.tie.push({ id: same.id, year })
        continue
      }
      const was = ours.find((one) => isSameTurn(one.year!, year))
      const not = was?.year?.not
      const like = theirs.find((one) => !not?.includes(one.id) && (isCalledLike(one.title ?? one.reporter ?? '', title) || (as === 'report' && from !== undefined && one.kind === 'report' && one.reporter === nameOf(from))))
      const isMoved = as === 'motion' || (as === 'task' && !line.isStanding)
      const kind: ItemKind = isMoved ? 'motion' : 'report'
      if (as === 'task' && isMoved) year.as = 'motion'
      wanted.push({ ...(as === 'task' && isMoved ? { work: workFrom([], [{ line, months }], { nameOf, isOne }).work } : {}), kind, title, motion: isMoved ? motion : null, reporter: as === 'report' && from ? nameOf(from) : null, effect: null, year: { ...year, ...(like ? { like: like.id } : {}), ...(not ? { not } : {}) } })
    }
    given.push(...wanted.map(({ year }) => year), ...plan.tie.map(({ year }) => year))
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

    // All that is to be done is on one item: the one that came from the meeting before, or that the year has there; or that somebody asked for.
    const which = (one: OnIt) => Number(isAllWork(one)) + Number(isAllWork(one) && one.fromItem !== null)
    const works = here.filter((one) => one.work && one.state === 'on' && one.outcome === null && (one.year === null || isAllWork(one))).sort((one, other) => which(other) - which(one))
    const elsewhere = items.filter((one) => one.work && !works.includes(one))
    /** Whether somebody was asked to do it, or it was taken off, at a meeting that nothing changes any more. */
    const isGone = (turn: Turn) => elsewhere.some((one) => !isOpen(one) && (isOff(one) ? isTakenOff(one) : wasSentBy(one)) && tasksOf(one).some(({ task }) => task.year && isSameTurn(task.year, turn))) || items.some(({ year }) => year?.off?.some((off) => isSameTurn(off, turn)))
    /** Or it is another one's all the same: one before this has it, somebody changed it there, or has it as a motion of its own here. */
    const isSent = (turn: Turn) => isGone(turn) || hasTurn(given, turn) || elsewhere.some((one) => isOpen(one) && wasSentBy(one) && tasksOf(one).some(({ committee, task }) => task.year && isSameTurn(task.year, turn) && (one.meeting === code || isTakenOff(one) || isOthers(task, committee, isOne))))
    const isUndone = (one: OnIt) => !isOff(one) && isOn(one) && isLeft(one.outcome) && !isLongUntil(known.get(one.meeting)!.day, day)
    const there = [...works, ...elsewhere.filter(isUndone)].flatMap(tasksOf).flatMap(({ task }) => task.year ?? [])
    let due = lines
      .filter((line) => line.as === 'task' && !line.isStanding && !line.motion)
      .map((line) => ({ line, months: inTurn([...itsMonths(line, ahead), ...owed(line, month), ...late(line, there)]).filter(isItsYear(line)).filter((one) => !isSent(turnOf(line, [one]))) }))
      .filter(({ months }) => months.length > 0)
    const [first, ...others] = works
    const theirOwn = others.map((on) => {
      const { work, left } = workFrom(on.work!, due, { nameOf, isOne, isGone, isBeside: true })
      due = left
      return { on, work }
    })
    const { work } = workFrom(first?.work ?? [], due, { nameOf, isOne, isGone })
    if (first ? !isSame(work, first.work) : work.length > 0) plan.work = { on: first, work }
    const besides = theirOwn.filter(({ on, work }) => !isSame(work, on.work))
    if (besides.length > 0) plan.besides = besides
    given.push(...[...theirOwn.map((one) => one.work), work].flat().flatMap(({ tasks }) => tasks.flatMap(({ year }) => year ?? [])))
    plans.push(plan)
  }
  return plans
}

/** What a line has somebody do, in which months of those until the next meeting: one thing, however many they are. */
interface Dueable {
  line: YearLine
  months: string[]
}
interface Working extends Pick<Around, 'nameOf' | 'isOne'> {
  /** Whether somebody was asked to do it elsewhere: then it is no more here, whoever changed it. */
  isGone?: (turn: Turn) => boolean
  /** It is another item that has what is due: on this one is only what somebody put there, or changed. */
  isBeside?: boolean
}
/** What goes to committees, with what is due by the year in it: as somebody has it who changed it, and as the documents do where nobody did. And what is still due besides. */
const workFrom = (was: readonly WorkFor[], due: readonly Dueable[], { nameOf, isOne, isGone = () => false, isBeside = false }: Working): { work: WorkFor[]; left: Dueable[] } => {
  const left = [...due]
  const work: WorkFor[] = was.map(({ committee, tasks }) => ({
    committee,
    tasks: tasks.flatMap((task): Task[] => {
      const { year } = task
      const isTheirs = isOthers(task, committee, isOne)
      if (year && isTheirs && isGone(year)) return []
      if (year && !isTheirs && isBeside) return []
      const at = left.findIndex(({ line, months }) => (year ? isSameTurn(year, turnOf(line, months)) : isCalledAs(task.title, line.title) && (task.due === null || ('day' in task.due ? [monthIs(task.due.day)] : monthsOf(task.due)).some((month) => months.includes(month))) && (!line.to || isOne(nameOf(line.to), committee))))
      const [found] = at < 0 ? [] : left.splice(at, 1)
      if (year && isTheirs) return [task]
      if (!found) return year ? [] : [task]
      return [{ ...task, ...asTask(found, nameOf), id: task.id, ...(year ? {} : { title: task.title }) }]
    }),
  }))
  for (const one of isBeside ? [] : left.splice(0)) {
    const task: Task = { id: `${one.line.routine}/${one.line.line}/${one.months[0]}`, ...asTask(one, nameOf) }
    const committee = task.year!.said.committee
    const theirs = work.find((other) => isOne(other.committee, committee))
    if (theirs) theirs.tasks.push(task)
    else work.push({ committee, tasks: [task] })
  }
  return { work: work.filter(({ tasks }) => tasks.length > 0).map(({ committee, tasks }) => ({ committee, tasks: inOrder(tasks) })), left }
}
const asTask = ({ line, months }: Dueable, nameOf: Around['nameOf']): Omit<Task, 'id'> => ({
  title: line.title,
  due: inMonths(months),
  year: { ...turnOf(line, months), ...(line.policy ? { policy: line.policy } : {}), said: { title: line.title, committee: line.to ? nameOf(line.to) : '' } },
})
/** Somebody changed it since, or gave it to others. */
const isOthers = ({ title, year, due }: Task, committee: string, isOne: Around['isOne']): boolean => year !== undefined && (title !== year.said.title || !isOne(committee, year.said.committee) || !isSame(monthsOf(due), year.months))
