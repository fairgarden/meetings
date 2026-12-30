import { Button } from '@fairgarden/design/actions/button'
import { allowedFromHome, isOpenFromHome, sentFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale as LocaleMeeting } from '../_locales'
import { unsend } from './actions'

/** Voting before the meeting, where the organization's documents have that: the way to the ballot, and back out of it. What somebody sent is shown to nobody any more, not to them either. */
export async function FromHome({ here: { site, who, whole, mine, place, on, can }, held, item, plain }: { here: MeetingHere; held: Held; item: Item; plain?: boolean }) {
  if (!isOpenFromHome(held, item.id) || !can('nominate') || !(await allowedFromHome(site, item, 'Show'))) return null
  const isKept = keeps(who, whole.meeting)
  if (!mine?.votes && !isKept) return null
  const { code, tenant } = whole.meeting
  const sent = await sentFromHome(tenant, item.id)
  const isSent = mine !== undefined && sent.includes(mine.id)
  return (
    <Section title={<LocaleMeeting.ElectionFromHome />} plain={plain}>
      {mine?.votes ? (
        isSent ? (
          <>
            <WithGlyph status="success">
              <LocaleMeeting.ElectionSent /> <LocaleMeeting.ElectionSentNote />
            </WithGlyph>
            <SendForm
              action={unsend.bind(null, place, code, item.id)}
              on={on}
              says={{ 'not-from-home': await LocaleMeeting.ElectionNotFromHome.text() }}
              saved={await LocaleMeeting.ElectionTakenBack.text()}
              inline
              submit={<LocaleMeeting.ElectionTakeBack />}
              button={{ variant: 'outline' }}
              besides={
                <Button nativeButton={false} render={<Link href={`/${code}/items/${item.id}/ballot`} />}>
                  <LocaleMeeting.ElectionChangeBallot />
                </Button>
              }
            />
          </>
        ) : (
          <>
            <p>
              <LocaleMeeting.ElectionFromHomeLede /> <LocaleMeeting.ElectionFromHomeCame />
            </p>
            <Stack row>
              <Button nativeButton={false} render={<Link href={`/${code}/items/${item.id}/ballot`} />}>
                <LocaleMeeting.ElectionVoteFromHome />
              </Button>
            </Stack>
          </>
        )
      ) : null}
      {isKept ? (
        <Note>
          {sent.length > 0 ? <LocaleMeeting.ElectionSentSome /> : <LocaleMeeting.ElectionSentNone />}
        </Note>
      ) : null}
    </Section>
  )
}
