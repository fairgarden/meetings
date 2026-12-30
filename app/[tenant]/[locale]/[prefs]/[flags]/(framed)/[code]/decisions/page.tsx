import { after } from 'next/server'
import { redirect } from 'next/navigation'
import { refresh } from '@fairgarden/meetings/lib/decisions/telling'
import { isLeft } from '@fairgarden/meetings/lib/decisions/left'
import { afterwards } from '@fairgarden/meetings/lib/afterwards'
import { href } from '@fairgarden/meetings/lib/href'
import { nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { DecisionRows } from '../../_decisions/Rows'
import { Locale as LocaleMeeting } from '../_locales'
import { decidedAt, HowFar } from '../_ui/Decided'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleMeeting.Decided.text())

/** Everything one meeting decided, for whoever kept it: first what still needs them. Everybody else has it among all that was ever decided. */
export default async function DecidedPage(props: Props) {
  const here = await meetingHere(props, '/decisions')
  const { site, place, who, whole, name, around } = here
  const { meeting } = whole
  if (!keeps(who, meeting)) redirect(href('/decisions', place))
  const { all, left, isOut } = await decidedAt(here)
  const rest = all.filter((one) => !isLeft(one))
  afterwards(site)
  after(() => refresh(site, all.flatMap(({ ways }) => ways)))
  return (
    <Page
      trail={[
        { label: <Locale.Meetings />, href: '/' },
        { label: name, href: `/${meeting.code}` },
      ]}
      eyebrow={nameOfWho(meeting.body, meeting.bodyName, { locale: around.locale })}
      title={<LocaleMeeting.Decided />}
    >
      {all.length === 0 ? (
        <Empty title={<LocaleMeeting.DecidedNothing />}>{meeting.state === 'adjourned' ? <LocaleMeeting.DecidedNothingNote /> : <LocaleMeeting.DecidedNotOver />}</Empty>
      ) : (
        <HowFar left={left} isOut={isOut} />
      )}
      {left.length > 0 ? (
        <Section title={<LocaleMeeting.DecidedStill />}>
          <Note>
            <LocaleMeeting.DecidedStillNote />
          </Note>
          <DecisionRows those={left} locale={around.locale} isOfOne />
        </Section>
      ) : null}
      {rest.length > 0 ? (
        <Section title={left.length > 0 ? <LocaleMeeting.DecidedRest /> : <LocaleMeeting.DecidedAll />}>
          <Note>
            <LocaleMeeting.DecidedRestNote />
          </Note>
          <DecisionRows those={rest} locale={around.locale} isOfOne />
        </Section>
      ) : null}
    </Page>
  )
}
