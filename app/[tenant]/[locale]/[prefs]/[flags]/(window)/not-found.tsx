import { Button } from '@fairgarden/design/actions/button'
import { Link } from '@fairgarden/meetings/lib/link'
import { Page, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Window } from '@fairgarden/meetings/lib/ui/Window'
import { Locale as LocaleLive } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(window)/_locales'
import { Locale } from '../_locales'

/** There is no meeting by that code: somebody typed it in, most often, so it says to look again. */
export default function NoSuchMeeting() {
  return (
    <Window width="step">
      <Page title={<LocaleLive.NoSuchMeeting />} lede={<LocaleLive.NoSuchMeetingNote />}>
        <Stack row>
          <Button variant="solid" size="lg" render={<Link href="/" />} nativeButton={false}>
            <Locale.GoToMeetings />
          </Button>
        </Stack>
      </Page>
    </Window>
  )
}
