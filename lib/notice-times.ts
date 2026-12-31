import type { Meeting } from './meetings.ts'
import { isNoticeDueOver, noticeDueAt, noticeDueIs, noticeDueOn, type DueBy } from './planned-ahead.ts'
import { isEarlyEnough } from './planning-rules.ts'
import type { Site } from './site.ts'
import { addDays, instantAt, timeOf, wallAt, type Wall } from './times.ts'

/** When a notice goes, as a form offers it: some days from now, so that letters can be mailed until then, but by the last day there is; and what is wrong with another time that somebody typed. */

const DAYS_FROM_NOW = 3
const IN_THE_MORNING = '09:00'

export interface Offered {
  /** That day is here, or over: the sooner it goes the better. */
  now?: 'last-day' | 'late'
  /** The day and the time that are filled in already, for whoever would have it wait. */
  at: Wall
  /** That is when one was to go that was taken back since. */
  isAsBefore?: boolean
}

/** A full hour later that day, as long as there is one before the meeting; or else halfway to that, to the minute. */
const laterOn = (now: Date, timeZone: string, { startsAt }: Pick<DueBy, 'startsAt'>): Wall => {
  const { day, time } = wallAt(now, timeZone)
  const hour = Number(time.slice(0, 2)) + 2
  const at = { day, time: hour < 24 ? timeOf(hour * 60) : '23:59' }
  return instantAt(at, timeZone) < startsAt ? at : wallAt(new Date((now.getTime() + Math.max(now.getTime(), startsAt.getTime())) / 2), timeZone)
}

/** What to offer now. `had` is when one was to go that was taken back since: that again, where it is still ahead and early enough. */
export const offeredFor = (meeting: DueBy, timeZone: string, now = new Date(), had?: Date | null): Offered => {
  const today = wallAt(now, timeZone).day
  const last = noticeDueOn(meeting, timeZone)
  const isOver = isNoticeDueOver(meeting, timeZone, now)
  if (had && had > now && had < meeting.startsAt && (isOver || !isNoticeDueOver(meeting, timeZone, had))) return { at: wallAt(had, timeZone), isAsBefore: true }
  const morning = (day: string) => ({ day, time: IN_THE_MORNING })
  if (isOver) {
    const tomorrow = morning(addDays(today, 1))
    return { now: 'late', at: instantAt(tomorrow, timeZone) < meeting.startsAt ? tomorrow : laterOn(now, timeZone, meeting) }
  }
  // Where that is by the hour, no later than its hour.
  const inTime = (at: Wall): Wall => (isNoticeDueOver(meeting, timeZone, instantAt(at, timeZone)) ? wallAt(noticeDueAt(meeting)!, timeZone) : at)
  if (today === last) return { now: 'last-day', at: inTime(laterOn(now, timeZone, meeting)) }
  const soon = addDays(today, DAYS_FROM_NOW)
  return { at: inTime(morning(soon < last ? soon : last)) }
}

/** In the form that sends it: where that stood as the page was drawn. */
export const STOOD = 'stood'
/** It has become late since then, by the documents: at midnight, say, or as the meeting was moved. Whoever sends it has a page that says it isn't. */
export const becameLate = (stood: unknown, meeting: DueBy, timeZone: string, now = new Date()): boolean => stood === 'ahead' && noticeDueIs(meeting, timeZone, now) === 'late'

/** The service that delivers it takes nothing that is to go later than this, in days. */
export const MOST_AHEAD_DAYS = 40
const DAY_MS = 24 * 60 * 60 * 1000
const isTooFar = (goesAt: Date, now: Date) => goesAt.getTime() > now.getTime() + MOST_AHEAD_DAYS * DAY_MS
/** Whether a notice can be given that time: it is still to come, before the meeting, and not too far away. */
export const canGoAt = (goesAt: Date, { startsAt }: Pick<Meeting, 'startsAt'>, now = new Date()): boolean => goesAt > now && goesAt < startsAt && !isTooFar(goesAt, now)

export type WhyNot = 'is-past' | 'after-it' | 'too-far' | 'too-late' | 'too-late-hour'
/**
 * What is wrong with a time for the notice to go at, by the box to put that
 * right in. Too late is what the documents say so of: of the day it goes on,
 * and not of today. Once it is late anyway, any day before the meeting will do.
 */
export const whyNotAt = async (site: Site, meeting: Pick<Meeting, 'body' | 'kind' | 'startsAt' | 'noticeDays' | 'noticeInDocuments'> & DueBy, goesAt: Date, timeZone: string, now = new Date()): Promise<{ day?: WhyNot; time?: WhyNot } | undefined> => {
  const { day } = wallAt(goesAt, timeZone)
  if (goesAt <= now) return { [day < wallAt(now, timeZone).day ? 'day' : 'time']: 'is-past' }
  if (goesAt >= meeting.startsAt) return { [day > wallAt(meeting.startsAt, timeZone).day ? 'day' : 'time']: 'after-it' }
  if (isTooFar(goesAt, now)) return { day: 'too-far' }
  if ((await isEarlyEnough(site, meeting, goesAt, timeZone)) || !(await isEarlyEnough(site, meeting, now, timeZone))) return undefined
  return day > noticeDueOn(meeting, timeZone) ? { day: 'too-late' } : { time: 'too-late-hour' }
}
