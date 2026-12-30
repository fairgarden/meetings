import { Badge } from '@fairgarden/design/feedback/badge'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import type { Unsent } from '@fairgarden/meetings/lib/unsent'
import { Locale } from '../../../_locales'

const UNSENT = {
  printing: (
    <Badge status="info">
      <Locale.StateGoing />
    </Badge>
  ),
  waiting: (
    <Badge status="warning">
      <Locale.StateUnsent />
    </Badge>
  ),
  over: (
    <Badge status="warning">
      <Locale.StateNotSent />
    </Badge>
  ),
}

/** How far a meeting is, in a word and a glyph. `unsent` is what everybody is to be told of it that has not gone. */
export function Status({ meeting: { state, endsAt }, unsent = [] }: { meeting: Pick<Meeting, 'state' | 'endsAt'>; unsent?: readonly Unsent[] }) {
  if (state === 'cancelled') {
    return (
      <Badge status="danger">
        <Locale.StateCancelled />
      </Badge>
    )
  }
  if (state === 'gathering' || state === 'inSession') {
    return (
      <Badge status="warning">
        <Locale.StateOn />
      </Badge>
    )
  }
  if (state === 'adjourned' || endsAt < new Date()) {
    return (
      <Badge>
        <Locale.StateOver />
      </Badge>
    )
  }
  const notice = unsent.find(({ what }) => what === 'notice')
  if (state === 'noticed' && notice) return UNSENT[notice.is]
  return state === 'noticed' ? (
    <Badge status="success">
      <Locale.StateNoticed />
    </Badge>
  ) : (
    <Badge>
      <Locale.StatePlanned />
    </Badge>
  )
}
