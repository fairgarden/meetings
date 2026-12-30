import { Badge } from '@fairgarden/design/feedback/badge'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import { Locale } from '../../../_locales'

export const NotBookedYet = () => (
  <Badge status="warning">
    <Locale.NotBookedYet />
  </Badge>
)

/** Where a meeting is, and that nobody there has said yes yet, for as long as that is so. */
export function Where({ meeting: { place, placeIs, joinUrl, state } }: { meeting: Pick<Meeting, 'place' | 'placeIs' | 'joinUrl' | 'state'> }) {
  if (place) {
    return placeIs === 'proposed' && isToCome(state) ? (
      <>
        {place} <NotBookedYet />
      </>
    ) : (
      place
    )
  }
  return placeIs === 'sought' ? <Locale.WhereSought /> : joinUrl ? <Locale.OnTheCall /> : <Locale.NowhereYet />
}
