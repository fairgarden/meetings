import { goesOn } from '../carry-over.ts'
import { timeZoneOf, type Item } from '../meetings.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import { farAwayNext } from './gap.ts'
import type { Held } from './held.ts'

/**
 * What becomes of something on the agenda that nothing was decided about.
 *
 * - `next`: it is on the agenda of the next meeting.
 * - `ends`: it ends with this one, as the next is too far away.
 * - `minutes`: it was that somebody else approves the minutes of this one, and without it the next one does.
 */
export type LeftTo = 'next' | 'ends' | 'minutes'
export interface Ending {
  /** The day of the next meeting, where that is so far away that things end with this one. */
  farNext: string | undefined
  left: { item: Item; isLetGo: boolean; to: LeftTo }[]
}

/** The same for all of it, for whoever is about to end the meeting: it is what `next-agenda.ts` does then. What was asked of a committee, and taken back, is not of it. */
export const endingOf = async (site: Site, { meeting, items }: Pick<Held, 'meeting' | 'items'>): Promise<Ending> => {
  const [farNext, zone] = await Promise.all([farAwayNext(site, meeting), timeZoneOf(site.tenant)])
  const { day } = wallAt(meeting.startedAt ?? meeting.startsAt, zone ?? 'UTC')
  return {
    farNext,
    left: items
      .filter(({ state, outcome, asks }) => state === 'on' && (outcome === null || outcome === 'let-go') && !asks?.isBack)
      .map((item) => ({ item, isLetGo: item.outcome === 'let-go', to: item.year?.as === 'minutes' ? 'minutes' : goesOn(item, day, farNext) ? 'next' : 'ends' })),
  }
}
