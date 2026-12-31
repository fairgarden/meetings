import { Alert } from '@fairgarden/design/feedback/alert'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import { outOfReachBefore } from '@fairgarden/meetings/lib/live/comes'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { Locale } from '../../../_locales'
import { WhyNever } from '../../../_told/WhyNever'
import { Locale as LocaleMeeting } from '../_locales'

/** While a meeting is planned: that nothing could be decided there though everybody came, as our documents ask for more. */
export async function NeverEnough({ here: { site, whole } }: { here: MeetingHere }) {
  if (!isToCome(whole.meeting.state)) return null
  const why = await outOfReachBefore(site, whole)
  return why ? (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<Locale.NeverTitle />} role="note">
      <WhyNever {...why} /> <LocaleMeeting.NeverMeans />
    </Alert>
  ) : null
}
