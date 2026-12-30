import { isBodyRef } from '../bodies.ts'
import { db } from '../db.ts'
import { timeZoneOf, type Meeting } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { nextDaysOf } from '../referrals/days.ts'
import type { Site } from '../site.ts'
import { isLongUntil, wallAt } from '../times.ts'
import { LATER, type Moved } from './doing.ts'

/**
 * The next meeting of whoever meets, where that is more than a quarter of a
 * year away. By Robert's Rules nothing can be put off until then (14:6): a
 * committee can be sent it with power to act, or a meeting be held for it.
 */
export const farAwayNext = async (site: Site, { body, startsAt, startedAt }: Pick<Meeting, 'body' | 'startsAt' | 'startedAt'>): Promise<string | undefined> => {
  if (!isBodyRef(body)) return undefined
  const [database, zone] = await Promise.all([db(), timeZoneOf(site.tenant)])
  const timeZone = zone ?? 'UTC'
  const [next] = await nextDaysOf(database, site, body, { after: startsAt, timeZone })
  return next && isLongUntil(wallAt(startedAt ?? startsAt, timeZone).day, next.day) ? next.day : undefined
}

/** Nobody can move, or write down, that something waits for a meeting so far away. */
export const notAcrossGap = async (site: Site, meeting: Parameters<typeof farAwayNext>[1], { kind, until }: Pick<Moved, 'kind' | 'until'>): Promise<void> => {
  if (kind === 'postpone' && until !== LATER && (await farAwayNext(site, meeting))) throw new NotDone('next-too-far')
}
