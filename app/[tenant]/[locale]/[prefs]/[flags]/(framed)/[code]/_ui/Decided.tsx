import { Button } from '@fairgarden/design/actions/button'
import { db } from '@fairgarden/meetings/lib/db'
import { isLeft } from '@fairgarden/meetings/lib/decisions/left'
import { decisionsIn } from '@fairgarden/meetings/lib/decisions/reading'
import { Link } from '@fairgarden/meetings/lib/link'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { isApproved } from '@fairgarden/meetings/lib/minutes/approving'
import { draftsSent } from '@fairgarden/meetings/lib/minutes/keeping'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale as LocaleMeeting } from '../_locales'

/** Everything a meeting that is over decided, and whether it is finished: once its minutes are out, and nothing it decided needs anybody any more. */
export const decidedAt = async ({ site, whole: { meeting }, around }: Pick<MeetingHere, 'site' | 'whole' | 'around'>) => {
  const [all, drafts, approved] = await Promise.all([decisionsIn(site, [meeting], around.locale), draftsSent(site.tenant, meeting.code), isApproved(await db(), site.tenant, meeting.code)])
  const left = all.filter(isLeft)
  return { all, left, isOut: approved || drafts.length > 0 }
}

export const HowFar = ({ left, isOut }: Pick<Awaited<ReturnType<typeof decidedAt>>, 'left' | 'isOut'>) =>
  left.length > 0 ? (
    <WithGlyph status="warning">
      <LocaleMeeting.DecidedLeft count={left.length} />
    </WithGlyph>
  ) : (
    <WithGlyph status={isOut ? 'success' : 'info'}>{isOut ? <LocaleMeeting.DecidedFinished /> : <LocaleMeeting.DecidedNoneLeft />}</WithGlyph>
  )

/** The same on its page, and beside its minutes, with the way to all of it. */
export async function Decided({ here }: { here: MeetingHere }) {
  const { meeting } = here.whole
  const { all, ...its } = await decidedAt(here)
  if (all.length === 0) return null
  return (
    <Section title={<LocaleMeeting.Decided />}>
      <HowFar {...its} />
      <Stack row>
        <Button variant="outline" nativeButton={false} render={<Link href={keeps(here.who, meeting) ? `/${meeting.code}/decisions` : '/decisions'} />}>
          <LocaleMeeting.DecidedSee />
        </Button>
      </Stack>
    </Section>
  )
}
