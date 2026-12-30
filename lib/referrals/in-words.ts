import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from '../languages.ts'
import type { AskedOf, Recommends, Task, WorkFor } from '../kinds.ts'
import { asThing, capital, ended, withoutEnd } from '../motion-words.ts'
import { asDate, monthsApart } from '../times.ts'
import { monthsOf } from './in-order.ts'

/**
 * What a committee is asked, what it says of that, and what it is to do, in
 * sentences: the same in an email, on a page, and in the minutes. `committee`
 * and `who` are what each is called within a sentence: "the Tool Committee",
 * "the members".
 */

const NONE = asDate('1970-01-01')
const onDay = (day: string | null) => ({ has: day ? ('yes' as const) : ('no' as const), by: day ? asDate(day) : NONE })

/** What a committee moves about what it was sent, by what that is called: the words that go after "that". */
export const recommendationMoved = ({ what, words }: Recommends, { committee, title }: { committee: string; title: string }, locale: LanguageTag): Promise<string> => {
  const [facts, its] = [{ committee, title }, { locale }]
  if (what === 'adopt') return Locale.RecommendAdopt.text(facts, its)
  if (what === 'not') return Locale.RecommendNot.text(facts, its)
  return what === 'more-time' ? Locale.RecommendMoreTime.text(facts, its) : Locale.RecommendOther.text({ ...facts, words: withoutEnd(words ?? '') }, its)
}

/** The same once it is so: "The Tool Committee recommends that it be adopted." */
export const recommendationInWords = async ({ what }: Recommends, committee: string, locale: LanguageTag): Promise<string> => Locale.CommitteeRecommends.text({ committee: capital(committee, locale), what }, { locale })

/** What it has to do with a committee, for whoever sent it there. */
export const sentInWords = (committee: string, { recommends, report }: { recommends?: Recommends | null; report?: string | null }, locale: LanguageTag): Promise<string> =>
  Locale.SentTo.text({ committee, said: recommends?.what ?? (report ? 'report' : 'nothing') }, { locale })

/** And for the committee: who asks for it, and by when. */
export const askedInWords = ({ what, by, isBack }: Pick<AskedOf, 'what' | 'by' | 'isBack'>, who: string, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  if (isBack) return Locale.SentByTakenBack.text({ who }, words)
  if (what === 'approval') return Locale.SentForApproval.text({ who, ...onDay(by) }, words)
  return (what === 'work' ? Locale.SentAsWork : Locale.SentForReport).text({ who, ...onDay(by) }, words)
}

/** From how many months on, one after another, only the first and the last are said. */
const A_ROW = 3
const dueOf = ({ due }: Pick<Task, 'due'>, locale: LanguageTag) => {
  if (!due) return { when: 'none' as const, date: NONE, until: NONE, months: '' }
  if ('day' in due) return { when: 'day' as const, date: asDate(due.day), until: NONE, months: '' }
  const those = monthsOf(due)
  const [first, last] = [those[0], due.month].map((month) => asDate(`${month}-01`))
  if (those.length === 1) return { when: 'month' as const, date: last, until: NONE, months: '' }
  if (those.length >= A_ROW && monthsApart(`${those[0]}-01`, `${due.month}-01`) === those.length - 1) return { when: 'row' as const, date: first, until: last, months: '' }
  const named = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  return { when: 'some' as const, date: first, until: last, months: new Intl.ListFormat(locale, { type: 'conjunction' }).format(those.map((month) => named.format(new Date(`${month}-01T00:00:00Z`)))) }
}

/** One thing that is to be done, with when: "Raking the leaves, in January" */
export const taskInWords = async (task: Pick<Task, 'title' | 'due'>, locale: LanguageTag): Promise<string> => Locale.TaskDue.text({ task: capital(task.title, locale), ...dueOf(task, locale) }, { locale })

/** The same with how it stands, where somebody has said so: "Raking the leaves, in January: done on January 16." */
export const taskStands = async (task: Task, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  const what = await taskInWords(task, locale)
  if (task.done) return Locale.TaskDone.text({ task: what, date: asDate(task.done) }, words)
  return task.says ? Locale.TaskSays.text({ task: what, says: ended(task.says) }, words) : what
}

/** What goes to committees, as one motion: the words that go after "that". Or as the chair says that it goes there, and as the minutes have it by then. */
const WORK_FOR = { moved: [Locale.WorkForOne, Locale.WorkForSeveral], goes: [Locale.WorkGoesToOne, Locale.WorkGoesToSeveral], went: [Locale.WorkWentToOne, Locale.WorkWentToSeveral] } as const
export const workMoved = async (work: readonly WorkFor[], called: (committee: string) => string, locale: LanguageTag, as: keyof typeof WORK_FOR = 'moved'): Promise<string> => {
  const [toOne, toSeveral] = WORK_FOR[as]
  const words = { locale }
  const all = new Intl.ListFormat(locale, { type: 'conjunction' })
  const each = await Promise.all(work.map(async ({ committee, tasks }) => ({ committee: called(committee), tasks: all.format(await Promise.all(tasks.map((task) => Locale.TaskInMotion.text({ task: asThing(task.title, locale), ...dueOf(task, locale) }, words)))) })))
  if (each.length === 1) return toOne.text(each[0], words)
  // What each is to do has commas of its own.
  const parts = await Promise.all(each.map((one) => Locale.WorkPart.text(one, words)))
  return toSeveral.text({ parts: `${parts.slice(0, -1).join('; ')}; ${await Locale.WorkLast.text({ part: parts.at(-1)! }, words)}` }, words)
}
/** And what it is called on the agenda. */
export const workCalled = (work: readonly WorkFor[], called: (committee: string) => string, locale: LanguageTag): Promise<string> =>
  work.length === 1 && work[0].committee ? Locale.WorkTitleOne.text({ committee: called(work[0].committee) }, { locale }) : Locale.WorkTitle.text({}, { locale })
