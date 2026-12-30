import type { Choice } from '@fairgarden/meetings/lib/ui/fields'
import { Locale } from '../../../_locales'

/** An hour and a half, or forty minutes, in words. */
export const inHours = (minutes: number) => (minutes % 15 === 0 && minutes >= 60 ? Locale.Hours.text({ hours: minutes / 60 }) : Locale.Minutes.text({ minutes }))

const USUAL = [60, 90, 120, 180]
/** How long a meeting can be planned to take: what is usual, and what this one does. */
export const lengthsWith = async (lasts: number): Promise<Choice[]> =>
  Promise.all([...new Set([...USUAL, lasts])].sort((one, other) => one - other).map(async (minutes) => ({ value: String(minutes), label: await inHours(minutes) })))
