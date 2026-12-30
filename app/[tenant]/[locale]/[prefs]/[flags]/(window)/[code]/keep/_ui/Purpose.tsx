import { Alert } from '@fairgarden/design/feedback/alert'
import { purposeOf } from '@fairgarden/meetings/lib/kinds'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { Locale as LocalePages } from '../../../../_locales'
import { Press } from '../../../_live/Keeping'
import { LocaleKeep as Locale } from '../_locales'
import type { Kept } from './kept'

/** At a special meeting, of something that its notice did not have: whether it belongs to what everybody was told that the meeting is for. Nobody votes on it before that. */
export function DoesItBelong({ kept: { held }, item, title }: { kept: Kept; item: Item; /** Where the page doesn't say already what it is about. */ title?: string }) {
  return (
    <Stack>
      <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.PurposeAsk purpose={ended(purposeOf(held.meeting) ?? '')} />} role="note">
        {title ? <strong>{title}</strong> : null} <Locale.PurposeAskNote />
      </Alert>
      <Stack row>
        <Press does="belongs" about={{ item: item.id, is: 'yes' }} size="lg">
          <Locale.PurposeYes />
        </Press>
        <Press does="belongs" about={{ item: item.id, is: 'no' }} size="lg">
          <Locale.PurposeNo />
        </Press>
      </Stack>
    </Stack>
  )
}
