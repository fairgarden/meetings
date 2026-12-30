import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import { namesOf } from '@fairgarden/meetings/lib/people'
import { bookersOf } from '@fairgarden/meetings/lib/rights'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { Locale as LocaleMeeting } from '../_locales'

/** Whose job it is to book the place, by their name and by what they are. */
export async function Bookers({ meeting, locale }: { meeting: Meeting; locale: LanguageTag }) {
  const accounts = bookersOf(meeting)
  const names = await namesOf(meeting.tenant, accounts)
  const somebody = await LocaleApp.AMember.text()
  const each = await Promise.all(
    accounts.map((account) => {
      const [name, title] = [names.get(account) ?? somebody, meeting.bookers.find((one) => one.account === account)?.title]
      return title ? LocaleMeeting.NameAndTitle.text({ name, title }) : name
    })
  )
  return <LocaleMeeting.PlaceWhose names={new Intl.ListFormat(locale).format(each)} />
}
