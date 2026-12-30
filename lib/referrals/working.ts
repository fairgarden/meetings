import { randomUUID } from 'node:crypto'
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { addItem, changeItem } from '../agenda.ts'
import { bodiesOf, isOneCommittee, type Body } from '../bodies.ts'
import { db } from '../db.ts'
import { lineIn } from '../form-fields.ts'
import { inTheirWords } from '../in-words.ts'
import { MOST, type Wrong } from '../item-forms.ts'
import { forCommittees, type Due, type Task, type WorkFor } from '../kinds.ts'
import type { LanguageTag } from '../languages.ts'
import { meetingAt, NotDone, type Item } from '../meetings.ts'
import { isAgendaOpen, type Who } from '../rights.ts'
import { items } from '../schema.ts'
import type { Site } from '../site.ts'
import { isDay } from '../times.ts'
import type { Off } from '../year/kinds.ts'
import { inMonths, inOrder, onceEach } from './in-order.ts'
import { workCalled, workMoved } from './in-words.ts'
import { boxesOf, monthsIn, newRows, NONE, UNSAID } from './work-boxes.ts'

/**
 * Work that goes to committees by a motion of whoever they answer to: what is
 * to be done, and when. All of it on one agenda is one item, for the chair to
 * ask about once.
 */

/** What a form has in those boxes, for one committee. What has no words any more is left out. */
export const tasksWritten = (form: FormData, committee: string, was: readonly Task[] = []): { tasks: Task[]; wrong: Wrong } => {
  const wrong: Wrong = {}
  const tasks = [...was, ...newRows(committee).map((id): Task => ({ id, title: '', due: null }))].flatMap((before): Task[] => {
    const { what, when, month } = boxesOf(before.id)
    const [title, day, inMonth] = [lineIn(form, what, MOST.title), lineIn(form, when, 20), lineIn(form, month, 120)]
    if (!title) return []
    if (day !== null && !isDay(day)) wrong[when] = 'not-a-day'
    const due: Due | null = day !== null ? { day } : inMonth && monthsIn(inMonth).every((one) => isDay(`${one}-01`)) ? inMonths(monthsIn(inMonth)) : null
    return [{ ...before, ...(before.title === '' ? { id: randomUUID() } : {}), title: title.replace(/[.;,]+$/, ''), due }]
  })
  return { tasks, wrong }
}

/** What a form has of all that is there: for whom each thing is by now, and what is nobody's any more, with why. */
export const workWritten = (form: FormData, was: readonly WorkFor[]): { work: WorkFor[]; off: { task: Task; why: string | null }[]; wrong: Wrong } => {
  const [work, off, wrong]: [WorkFor[], { task: Task; why: string | null }[], Wrong] = [[], [], {}]
  for (const { committee, tasks } of was) {
    const written = tasksWritten(form, committee, tasks)
    Object.assign(wrong, written.wrong)
    for (const task of written.tasks) {
      const { to, why } = boxesOf(task.id)
      const theirs = lineIn(form, to, MOST.name)
      if (theirs === NONE) off.push({ task, why: lineIn(form, why, MOST.note) })
      else work.push({ committee: theirs === UNSAID ? '' : (theirs ?? committee), tasks: [task] })
    }
    for (const task of tasks) if (!written.tasks.some(({ id }) => id === task.id)) off.push({ task, why: lineIn(form, boxesOf(task.id).why, MOST.note) })
  }
  return { work, off, wrong }
}

/** What it says as a motion, and what it is called. What nobody has said whose it is goes to nobody by that. */
export const workSays = async (work: WorkFor[], locale: LanguageTag): Promise<{ work: WorkFor[]; title: string; motion: string | null }> => {
  const called = (committee: string) => inTheirWords(committee, locale)
  const sent = forCommittees(work)
  const [title, motion] = await Promise.all([workCalled(work, called, locale), sent.length > 0 ? workMoved(sent, called, locale) : null])
  return { work, title, motion }
}
/** What goes to one committee is there once, by the first name that somebody wrote for it, and in the order it is done in. */
export const together = (work: readonly WorkFor[], bodies: readonly Body[]): WorkFor[] =>
  work
    .reduce<WorkFor[]>((all, one) => {
      const at = all.findIndex(({ committee }) => isOneCommittee(committee, one.committee, bodies))
      return at < 0 ? [...all, one] : all.map((other, nth) => (nth === at ? { ...other, tasks: [...other.tasks, ...one.tasks] } : other))
    }, [])
    .map(({ committee, tasks }) => ({ committee, tasks: inOrder(onceEach(tasks)) }))
const BLANK = { kind: 'motion', about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null } as const

/** Have a committee's work on the agenda: with what is there for others already, or as an item of its own. Once the agenda is closed everybody has the motion as it is, so what comes after that is one that waits for the meeting. It is nobody's motion, as whoever asks whether there is any objection needs no second. */
export const addWork = async (site: Site, code: string, who: Who, { committee, tasks }: WorkFor, locale: LanguageTag): Promise<{ id: string }> => {
  const meeting = await meetingAt(site.tenant, code)
  if (!meeting) throw new NotDone('gone')
  const [there] = await (await db())
    .select()
    .from(items)
    .where(and(eq(items.tenant, site.tenant), eq(items.meeting, code), isNotNull(items.work), sql`coalesce(${items.year}->>'as', '') <> 'motion'`, isNull(items.asks), isNull(items.outcome), eq(items.state, isAgendaOpen(meeting, new Date()) ? 'on' : 'asked')))
    .limit(1)
  const work = together([...(there?.work ?? []), { committee, tasks }], await bodiesOf(site))
  if (!there) return addItem(site, code, who, { ...BLANK, ...(await workSays(work, locale)) })
  await changeItem(site, code, who, there.id, await workSays(work, locale))
  return { id: there.id }
}

/** What is there to be done is another by now. A committee with nothing left goes with it, and nothing at all is no item. What the year brought and somebody took off stays off. */
export const changeWork = async (site: Site, code: string, who: Who, { id, work: was }: Pick<Item, 'id' | 'work'>, work: WorkFor[], locale: LanguageTag, { off = [], ...besides }: { about?: string | null; minutes?: number | null; off?: readonly { task: Task; why: string | null }[] } = {}): Promise<void> => {
  const left = together(work.filter(({ tasks }) => tasks.length > 0), await bodiesOf(site))
  const gone = off.flatMap(({ task: { title, year }, why }): Off[] => (year ? [{ routine: year.routine, line: year.line, months: year.months, title, why }] : []))
  if (!was || left.length === 0) throw new NotDone('wrong')
  await changeItem(site, code, who, id, { ...(await workSays(left, locale)), ...besides }, gone)
}
