import { onTheTable, takenUp, type Says } from '../carry-over.ts'
import { previousOf, timeZoneOf } from '../meetings.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import type { Held } from './held.ts'

/** What lies on the table: nothing takes it up again but somebody who moves that. */
export interface Lying {
  /** The item, here or at the last meeting. */
  id: string
  title: string | null
  says: Says
}

/** What was laid there at the last meeting, and not taken up since: nothing, where that was a long time ago. */
export const tableAt = async ({ tenant }: Pick<Site, 'tenant'>, { meeting, items }: Pick<Held, 'meeting' | 'items'>): Promise<Lying[]> =>
  onTheTable(
    await previousOf(tenant, meeting),
    items.map(({ fromItem }) => fromItem),
    wallAt(meeting.startedAt ?? meeting.startsAt, (await timeZoneOf(tenant)) ?? 'UTC').day
  ).map((item) => ({ id: item.id, title: item.title, says: takenUp(item) }))
