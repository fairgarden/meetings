import { and, asc, eq, gt, inArray, ne } from 'drizzle-orm'
import { isBodyRef, isSameBody, type BodyRef } from '../bodies.ts'
import { db, type Executor } from '../db.ts'
import { TO_COME, type Task } from '../kinds.ts'
import type { Meeting } from '../meetings.ts'
import { regularDayOf } from '../planning-rules.ts'
import { meetings } from '../schema.ts'
import type { Site } from '../site.ts'
import { addDays, daysLeft, wallAt } from '../times.ts'

/** When a body meets next: on the days of its meetings that are scheduled, and on those its documents have, whether or not somebody has planned to meet on them yet. */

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

/** As far back as a meeting can have been held that is the one of a turn to come: of a body that meets once a year, a year. */
const TURN_DAYS = 366
/** The days of all its meetings that count for that, from long enough ago: also of those that were called off, on which nobody meets again. */
const metOn = async (database: Executor, tenant: string, body: string, after: Date, timeZone: string): Promise<string[]> =>
  (
    await database
      .select({ body: meetings.body, startsAt: meetings.startsAt })
      .from(meetings)
      .where(and(eq(meetings.tenant, tenant), ne(meetings.kind, 'special'), gt(meetings.startsAt, new Date(after.getTime() - TURN_DAYS * 24 * 60 * 60 * 1000))))
  ).flatMap((one) => (isSameBody(one.body, body) ? [wallAt(one.startsAt, timeZone).day] : []))

/**
 * The next days a body meets on, as far as anybody can know them. The next one
 * is the next regular day also where only a later meeting is planned by now, as
 * the yearly one can be long ahead. `after` is when they meet, whose turn is
 * over with that; or any moment, where it `isNow`.
 */
export const nextDaysOf = async (database: Executor, site: Site, body: BodyRef, { after, timeZone, most = 1, isNow = false }: { after: Date; timeZone: string; most?: number; isNow?: boolean }): Promise<NextDay[]> => {
  const [scheduled, regular] = [await scheduledAfter(database, site.tenant, body, after), await regularDayOf(site, body)]
  const dated = scheduled.map(({ code, startsAt }): NextDay => ({ code, day: wallAt(startsAt, timeZone).day }))
  // Somebody picks a day of these, so each is there once: the first meeting of it.
  const planned = dated.filter(({ day }, at) => day !== dated[at - 1]?.day)
  const left = regular ? daysLeft(regular, await metOn(database, site.tenant, body, after, timeZone), { now: after, timeZone, most, ...(isNow ? {} : { last: wallAt(after, timeZone).day }) }) : []
  return [...planned, ...left.map((day): NextDay => ({ code: null, day }))].sort((one, other) => one.day.localeCompare(other.day)).slice(0, most)
}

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
  return new Map(await Promise.all(committees.map(async (body) => [body, readyOf((await nextDaysOf(database, site, body, { after: now, timeZone, isNow: true }))[0]?.day ?? null, ours)] as const)))
}
