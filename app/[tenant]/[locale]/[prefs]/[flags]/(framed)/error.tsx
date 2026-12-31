'use client'

import { Trouble } from '@fairgarden/meetings/lib/ui/Trouble'
import { Locale } from '../_locales'

/** Any page that failed, in the frame somebody has already. */
export default function PageFailed() {
  return (
    <Trouble>
      <Locale.TroubleFramed />
    </Trouble>
  )
}
