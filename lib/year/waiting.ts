import { and, asc, eq, isNotNull, sql } from 'drizzle-orm'
import { bodiesOf, nameOfBody, type BodyRef } from '../bodies.ts'
import { db } from '../db.ts'
import type { Item, Meeting } from '../meetings.ts'
import { closesOn } from '../referrals/linking.ts'
import { may, type Who } from '../rights.ts'
import { items, meetings } from '../schema.ts'
import type { Site } from '../site.ts'
import { monthOn, wallAt } from '../times.ts'
import { isIn, isSeenTo, turnIn } from './ahead.ts'
import { isWordless, wasAsked } from './asking.ts'
import { yearAhead } from './bringing.ts'

/** What of the year is somebody's to see to, on their first page: the words of what they bring, and what is due while nobody plans to meet. */

/** What is on an agenda without anything to vote on yet, for whoever brings it, as long as they can still write that. */
export const wordsToWrite = async (tenant: string, who: Who, timeZone: string): Promise<{ item: Item; meeting: Meeting; by: string }[]> => {
  const rows = await (await db())
    .select({ item: items, meeting: meetings })
    .from(items)
    .innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting)))
    .where(and(eq(items.tenant, tenant), isNotNull(items.year), eq(meetings.state, 'planned')))
    .orderBy(asc(meetings.startsAt), asc(items.position))
  return rows.flatMap(({ item, meeting }) => (item.year!.whom?.includes(who.sub) && isWordless(item) && wasAsked(item) && may('change-item', who, meeting, { item }) ? [{ item, meeting, by: closesOn(meeting, timeZone) }] : []))
}

/** Something that is due this month or the next, or was before that, and is on the agenda of no meeting. */
export interface Due {
  body: BodyRef
  bodyName: string | null
  month: string
  /** That month is over. */
  isLate: boolean
  /** A committee sees to it by itself, and needs no meeting for that. */
  isToDo: boolean
  titles: string[]
}
/** How long something is still asked after once its month is over. */
const MONTHS_LATE = 3

/** What whoever heads a body has to see to: what is the members' as long as they don't meet, and what a committee does that has no regular day. Of what was before the organization planned its first meeting here nobody asks. */
export const dueWithoutMeeting = async (site: Site, { seats }: Who, timeZone: string): Promise<Due[]> => {
  if (seats.chairs.length === 0) return []
  const [first] = await (await db()).select({ at: sql<Date | null>`min(${meetings.startsAt})`.mapWith(meetings.startsAt) }).from(meetings).where(eq(meetings.tenant, site.tenant))
  if (!first?.at) return []
  const bodies = await bodiesOf(site)
  const { day: today } = wallAt(new Date(), timeZone)
  const [now, since] = [monthOn(today), monthOn(wallAt(first.at, timeZone).day)]
  const months = Array.from({ length: MONTHS_LATE + 2 }, (_, nth) => monthOn(today, nth - MONTHS_LATE)).filter((month) => month >= since)
  const each = await Promise.all(
    seats.chairs.map(async (body): Promise<Due[]> => {
      const ahead = await yearAhead(site, body, today)
      if (!ahead) return []
      const { lines, regular } = ahead.known
      const due = (isToDo: boolean) =>
        months.flatMap((month): Due[] => {
          const isLate = month < now
          if (isLate && isToDo) return []
          // Until the month is over, one that is planned for later is too late for it.
          const planned = ahead.meetings.filter((one) => one.planned && (isLate || one.meeting.day.slice(0, 7) <= month))
          const titles = lines.filter((line) => (isToDo ? line.isStanding && regular === null : line.isMembers) && isIn(line, month, ahead) && !isSeenTo(ahead, planned, turnIn(line, month))).map(({ title }) => title)
          return titles.length > 0 ? [{ body, bodyName: nameOfBody(body, bodies), month, isLate, isToDo, titles }] : []
        })
      return [...due(false), ...due(true)]
    })
  )
  return each.flat()
}
