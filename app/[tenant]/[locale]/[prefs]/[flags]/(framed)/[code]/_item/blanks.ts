import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import type { Blank } from '@fairgarden/meetings/lib/blanks'
import { namesOfThose, peopleToName, type Named } from '@fairgarden/meetings/lib/naming'
import type { Site } from '@fairgarden/meetings/lib/site'
import type { Known } from '../../_motion/Blanks'
import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'

/** What the blanks of a motion at a meeting can be filled in from. Who the members are is asked only where one of them is somebody. */
export const knownAt = async (site: Site, attendees: readonly Named[], blanks: readonly Pick<Blank, 'kind'>[], locale: string): Promise<Known> => ({
  people: blanks.some(({ kind }) => kind === 'person') ? namesOfThose(await peopleToName(site, attendees), locale) : [],
  committees: (await changeableAt(site)).committees,
})

/** A sentence for each thing that can be wrong with what is filled in. */
export const wordsOfBlanks = async (): Promise<Record<string, string>> => ({
  'needs-words': await LocaleAll.NeedsWords.text(),
  'needs-money': await LocaleAll.NeedsMoney.text(),
  'needs-money-now': await LocaleAll.NeedsMoneyNow.text(),
  'not-money': await LocaleAll.NotMoney.text(),
  'needs-date': await LocaleAll.NeedsDate.text(),
  'not-date': await LocaleAll.NotDate.text(),
  'date-over': await LocaleAll.DateOver.text(),
  'needs-number': await LocaleAll.NeedsNumber.text(),
  'not-number': await LocaleAll.NotNumber.text(),
  'needs-person': await LocaleAll.NeedsPerson.text(),
  'not-person': await LocaleAll.NotPerson.text(),
  'two-people': await LocaleAll.TwoPeople.text(),
  'needs-committee': await LocaleAll.NeedsCommittee.text(),
  'needs-document': await LocaleAll.NeedsDocument.text(),
})
