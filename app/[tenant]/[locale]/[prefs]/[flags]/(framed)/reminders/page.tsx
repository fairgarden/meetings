import type { Metadata } from 'next'
import { getsReminders } from '@fairgarden/meetings/lib/reminders'
import { Note, Page } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../_locales'
import { LocaleReminders } from './_locales'
import { remind } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleReminders.Title.text() }
}

/** Whether somebody is written to the day before a meeting. A reminder leads here. */
export default async function RemindersPage(props: PageProps) {
  const { site, place, standing } = await memberOf(props, '/reminders')
  const isOn = await getsReminders(site.tenant, standing.sub)
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }]} title={<LocaleReminders.Title />} lede={<LocaleReminders.Lede />}>
      <SendForm
        action={remind.bind(null, place)}
        on={{ page: '/reminders', whose: standing.sub }}
        inline
        submit={isOn ? <LocaleReminders.TurnOff /> : <LocaleReminders.TurnOn />}
        saved={isOn ? await LocaleReminders.TurnedOff.text() : await LocaleReminders.TurnedOn.text()}
        button={{ variant: 'outline', name: 'reminders', value: isOn ? 'off' : 'on' }}
      >
        <p>{isOn ? <LocaleReminders.Gets /> : <LocaleReminders.GetsNone />}</p>
        <Note>
          <LocaleReminders.NoticeNote />
        </Note>
      </SendForm>
    </Page>
  )
}
