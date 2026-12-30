import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { bodiesOf, isBodyRef, MEMBERSHIP, nameOfBody } from './bodies.ts'
import { whoInSentence } from './in-words.ts'
import type { MeetingKind } from './kinds.ts'
import type { LanguageTag } from './languages.ts'
import { capital } from './motion-words.ts'
import { regularDayOf } from './planning-rules.ts'
import type { Site } from './site.ts'
import { asMonth, asWeekday, isInSeason, MONTHS, type Month, type Regular } from './times.ts'

/**
 * The months somebody meets in, as they are said: "from March to October". A
 * body that meets through a season does so because its documents say so, and
 * can hold a meeting in any other month all the same.
 */

const nth = (month: Month) => MONTHS.indexOf(month)
/** Each `step` months after the one before it, over the end of a year as well. */
const areApart = (months: readonly Month[], step: number): boolean => months.every((month, at) => at === 0 || (nth(month) - nth(months[at - 1]) + 12) % 12 === step)

/** How the months of a body are said: all that the word means, from one to another, every other one, or each by its name. */
export const monthsAre = ({ months }: Pick<Regular, 'months'>): 'usual' | 'row' | 'other' | 'some' =>
  !months || months.length === MONTHS.length ? 'usual' : months.length > 2 && areApart(months, 1) ? 'row' : months.length > 2 && areApart(months, 2) ? 'other' : 'some'

const ofMonth = (month: Month) => asMonth(`2001-${String(nth(month) + 1).padStart(2, '0')}`)
/** What a sentence takes that says in which months. */
export const seasonFacts = (regular: Pick<Regular, 'often' | 'months'>, locale: LanguageTag) => {
  const { often, months = [] } = regular
  const name = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' })
  const [from, to] = [months[0] ?? 'january', months.at(-1) ?? 'december']
  return {
    // Named one by one, all of them are every month, whatever else is said of how often.
    often: months.length === MONTHS.length && often !== 'weekly' ? 'monthly' : often,
    months: monthsAre(regular),
    from: ofMonth(from),
    to: ofMonth(to),
    names: new Intl.ListFormat(locale, { type: 'conjunction' }).format(months.map((month) => name.format(ofMonth(month).value))),
  }
}
/** What one takes that says which day it is. */
export const regularFacts = (regular: Regular, locale: LanguageTag) => ({ ...seasonFacts(regular, locale), week: regular.week ?? '', day: asWeekday(regular.day) })

/** The question about a meeting on a day in whose month they do not meet; undefined where there is none to ask. A special meeting is called for something, in whatever month that is. */
export const askAboutSeason = async (site: Site, { body, kind, day }: { body: string; kind: MeetingKind; day: string }, locale: LanguageTag): Promise<string | undefined> => {
  if (kind === 'special' || !isBodyRef(body)) return undefined
  const regular = await regularDayOf(site, body)
  if (!regular || isInSeason(day, regular)) return undefined
  const who = body === MEMBERSHIP ? '' : capital(await whoInSentence({ body, bodyName: nameOfBody(body, await bodiesOf(site)) }, locale), locale)
  return Locale.OutOfSeason.text({ ...seasonFacts(regular, locale), body, who }, { locale })
}
