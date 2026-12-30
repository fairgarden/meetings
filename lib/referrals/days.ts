import { and, asc, eq, gt, inArray, ne } from 'drizzle-orm'
import { isBodyRef, isSameBody, type BodyRef } from '../bodies.ts'
import { db, type Executor } from '../db.ts'
import { TO_COME, type Task } from '../kinds.ts'
import type { Meeting } from '../meetings.ts'
import { regularDayOf } from '../planning-rules.ts'
import { meetings } from '../schema.ts'
import type { Site } from '../site.ts'
import { addDays, nextRegular, wallAt, type Regular } from '../times.ts'

/** When a body meets next: those that are scheduled, and after them the days its documents have. */

export interface NextDay {
  day: string
  /** The meeting, where that is scheduled already. */
  code: string | null
}

/** Its meetings that are scheduled, after a moment, the next first. A special one is about its purpose alone. */
export const scheduledAfter = async (database: Executor, tenant: string, body: string, after: Date): Promise<Meeting[]> =>
  (
    await database
      .select()
      .from(meetings)
      .where(and(eq(meetings.tenant, tenant), inArray(meetings.state, [...TO_COME]), ne(meetings.kind, 'special'), gt(meetings.startsAt, after)))
      .orderBy(asc(meetings.startsAt))
      .limit(300)
  ).filter((one) => isSameBody(one.body, body))

const daysFrom = (scheduled: readonly Pick<Meeting, 'code' | 'startsAt'>[], regular: Regular | null, { after, timeZone, most }: { after: Date; timeZone: string; most: number }): NextDay[] => {
  const dated = scheduled.map(({ code, startsAt }): NextDay => ({ code, day: wallAt(startsAt, timeZone).day }))
  // Somebody picks a day of these, so each is there once: the first meeting of it.
  const days = dated.filter(({ day }, at) => day !== dated[at - 1]?.day).slice(0, most)
  // The turn that they meet in now is over with this meeting, whatever day of it that is on.
  let last = days.at(-1)?.day ?? wallAt(after, timeZone).day
  while (regular && days.length < most) {
    const next = nextRegular(regular, { now: after, timeZone, last })
    if (!next) break
    days.push({ day: next.day, code: null })
    last = next.day
  }
  return days
}

/** The next days a body meets on, as far as anybody can know them. */
export const nextDaysOf = async (database: Executor, site: Site, body: BodyRef, { after, timeZone, most = 1 }: { after: Date; timeZone: string; most?: number }): Promise<NextDay[]> =>
  daysFrom(await scheduledAfter(database, site.tenant, body, after), await regularDayOf(site, body), { after, timeZone, most })

/** The day all of what a committee is to do is to be done by: the last of what is asked, and null where nothing of it has a time. */
export const doneBy = (tasks: readonly Task[]): string | null => {
  const days = tasks.flatMap(({ due }) => (!due ? [] : 'day' in due ? [due.day] : [addDays(`${addDays(`${due.month}-01`, 31).slice(0, 7)}-01`, -1)]))
  return days.sort().at(-1) ?? null
}

/** When a committee can have looked at what it is sent, beside the meetings of whoever sends it. */
export interface Ready {
  /** The day it meets next. Null where nobody knows of one. */
  theirs: string | null
  /** The next days of whoever sends it, the first first. */
  ours: readonly string[]
  /** The first of those by which it will have met: the second one, where nobody knows when it meets. */
  canBy: string | null
}
/** How many of their own meetings somebody can choose from. */
const MOST_OURS = 3
export const readyOf = (theirs: string | null, ours: readonly string[]): Ready => ({ theirs, ours, canBy: (theirs === null ? ours[1] : ours.find((day) => day > theirs)) ?? null })

/** The same for each committee there is, as a meeting of `body` sends something there. */
export const readyFor = async (site: Site, meeting: Pick<Meeting, 'body' | 'startsAt'>, committees: readonly BodyRef[], timeZone: string, now = new Date()): Promise<Map<string, Ready>> => {
  const database = await db()
  const own = isBodyRef(meeting.body) ? await nextDaysOf(database, site, meeting.body, { after: meeting.startsAt, timeZone, most: MOST_OURS }) : []
  const ours = own.map(({ day }) => day)
  return new Map(await Promise.all(committees.map(async (body) => [body, readyOf((await nextDaysOf(database, site, body, { after: now, timeZone }))[0]?.day ?? null, ours)] as const)))
}
