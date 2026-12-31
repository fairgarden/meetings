'use client'

import { useParams } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link } from '@fairgarden/meetings/lib/link'
import { Trouble } from '@fairgarden/meetings/lib/ui/Trouble'
import { Window } from '@fairgarden/meetings/lib/ui/Window'
import { Locale } from './_locales'

/** A page of a meeting that is being held failed: people sit there and wait, so it says how they go on without it. An app on a phone has no way back of its own, and this window none to anywhere else. */
export default function RoomFailed() {
  // In the monolith there may be none.
  const params: { code?: string } | null = useParams<{ code?: string }>()
  const code = params?.code
  return (
    <Window width="step">
      <Trouble
        other={
          code ? (
            <Button size="lg" nativeButton={false} render={<Link href={`/${code}`} />}>
              <Locale.TroubleToMeeting />
            </Button>
          ) : null
        }
      >
        <Locale.TroubleHeld />
      </Trouble>
    </Window>
  )
}
