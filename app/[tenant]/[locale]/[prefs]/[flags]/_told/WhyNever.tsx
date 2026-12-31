import type { OutOfReach } from '@fairgarden/meetings/lib/live/held'
import { Locale } from '../_locales'

/** Why nothing can be decided at a meeting, whoever comes to it: how many our documents ask for, and how many there are; and what they say themselves. */
export const WhyNever = ({ needed, voters, because }: OutOfReach) => (
  <>
    {needed === null ? <Locale.NeverWhoever /> : <Locale.NeverCount needed={needed} voters={voters} />} {because.join(' ')}
  </>
)
