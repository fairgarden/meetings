import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import type { ShownMotion } from '@fairgarden/meetings/lib/live/screen-shape'

/** What somebody wrote on their phone, in a list: the same words there, for whoever keeps the meeting, and on the screen. */
export const AsMoved = ({ reads, says }: Pick<ShownMotion, 'reads' | 'says'>) => (
  <>
    <MotionWords pieces={reads} />
    {says ? ` ${says}` : null}
  </>
)
