import { Button } from '@fairgarden/design/actions/button'
import { Link } from '@fairgarden/meetings/lib/link'
import { Page, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale } from '../_locales'

/** Nothing is at this address: a link was copied without its end, most often, so it says where the rest is. */
export default function NotFound() {
  return (
    <Page title={<Locale.NothingHere />} lede={<Locale.NothingHereNote />}>
      <Stack row>
        <Button variant="solid" render={<Link href="/" />} nativeButton={false}>
          <Locale.GoToMeetings />
        </Button>
        <Button render={<Link href="/past" />} nativeButton={false}>
          <Locale.GoToPastMeetings />
        </Button>
      </Stack>
    </Page>
  )
}
