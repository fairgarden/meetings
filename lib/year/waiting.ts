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
import type { YearLine } from './business.ts'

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
  /** Committees are to do it, and no meeting is there to ask them before. */
  isWork: boolean
  titles: string[]
}
/** The same by what there is to do about it: one meeting does for all that waits for one of the same body, and what a committee does by itself is each its own. */
export const byMeeting = (all: readonly Due[]): Due[][] =>
  all.reduce<Due[][]>((rows, one) => {
    const same = one.isToDo ? undefined : rows.find(([first]) => first.body === one.body && !first.isToDo)
    if (same) same.push(one)
    else rows.push([one])
    return rows
  }, [])
/** How long something is still asked after once its month is over. */
const MONTHS_LATE = 3

/** What whoever heads a body has to see to: what is the members' as long as they don't meet, what a committee does that has no regular day, and what committees would be asked to do by a meeting that there is none of. Of what was before the organization planned its first meeting here nobody asks. */
export const dueWithoutMeeting = async (site: Site, { seats }: Who, timeZone: string): Promise<Due[]> => {
  if (seats.chairs.length === 0) return []
  const [first] = await (await db()).select({ at: sql<Date | null>`min(${meetings.startsAt})`.mapWith(meetings.startsAt) }).from(meetings).where(eq(meetings.tenant, site.tenant))
  if (!first?.at) return []
  const bodies = await bodiesOf(site)
  const { day: today } = wallAt(new Date(), timeZone)
  const [now, since] = [monthOn(today), monthOn(wallAt(first.at, timeZone).day)]
  const months = Array.from({ length: MONTHS_LATE + 2 }, (_, nth) => monthOn(today, nth - MONTHS_LATE)).filter((month) => month >= since)
  // Of what is to be done, whoever meets by then sees to it, also on a regular day that nobody has planned yet.
  const until = `${monthOn(today, 1)}-31`
  const each = await Promise.all(
    seats.chairs.map(async (body): Promise<Due[]> => {
      const ahead = await yearAhead(site, body, until)
      if (!ahead) return []
      const { lines, regular } = ahead.known
      const due = (which: 'members' | 'to do' | 'work') =>
        months.flatMap((month): Due[] => {
          const isLate = month < now
          if (isLate && which !== 'members') return []
          // Until the month is over, one that is planned for later is too late for it.
          const planned = which === 'work' ? ahead.meetings : ahead.meetings.filter((one) => one.planned && (isLate || one.meeting.day.slice(0, 7) <= month))
          const isIt = { members: ({ isMembers }: YearLine) => isMembers, 'to do': ({ isStanding }: YearLine) => isStanding && regular === null, work: ({ as, isStanding }: YearLine) => as === 'task' && !isStanding }[which]
          const titles = lines.filter((line) => isIt(line) && isIn(line, month, ahead) && !isSeenTo(ahead, planned, turnIn(line, month))).map(({ title }) => title)
          return titles.length > 0 ? [{ body, bodyName: nameOfBody(body, bodies), month, isLate, isToDo: which === 'to do', isWork: which === 'work', titles }] : []
        })
      return [...due('members'), ...due('to do'), ...due('work')]
    })
  )
  return each.flat()
}
