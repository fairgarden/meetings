import { setTimeout as wait } from 'node:timers/promises'
import { orNothing } from './asking.ts'
import { whenFree, type Availability } from './availability.ts'
import { bodiesOf, isAmong, nameOfBody, type Body, type BodyRef } from './bodies.ts'
import { logError } from './log.ts'
import { askForRoster, lastsOf, latestOf, timeZoneOf, type Meeting } from './meetings.ts'
import { noticeDueIs, noticeDueOn } from './planned-ahead.ts'
import { noticeFor, regularDayOf, type Notice } from './planning-rules.ts'
import type { Who } from './rights.ts'
import type { Site } from './site.ts'
import { addDays, instantAt, isRegularDay, minutesIn, nextOn, nextRegular, timeOf, wallAt, type Day, type Regular, type Wall } from './times.ts'

/** What a page has ready for somebody who schedules a meeting: whose they keep, on which days it could be, and when most of them are free. */

/** Every body they schedule the meetings of, the members first. */
export const bodiesKept = async (site: Site, { seats }: Who): Promise<Body[]> => {
  const known = await bodiesOf(site)
  const refs = seats.bodies.filter((ref) => isAmong(seats.chairs, ref) || isAmong(seats.keepsMinutes, ref))
  return refs.map((ref) => ({ ref, name: nameOfBody(ref, known) }))
}

/** A day and a time it could be at. */
export interface Offer extends Wall {
  /** The day the documents have, or one on which many are free. */
  why: 'documents' | 'free'
  /** Of the second kind: how many are, of how many who said. */
  free?: number
  answered?: number
  /** The last day the notice can go. Null where no document says one, and it is less than what is usual. */
  noticeBy: string | null
  isLate: boolean
}

/** When they are free, by the week. Or why nothing is known of it: too few have said, or it could not be asked. */
export type Week =
  | { of: number; answered: number; /** The hours it could start at, with none missing between. */ hours: string[]; free: (day: Day, starts: string) => number; most: number }
  | { why: 'too-few' | 'too-alike' | 'not-asked' }

/** Nobody waits longer than this for something they can go without. */
const PATIENCE_MS = 4_000
const FROM = '08:00'
const TO = '22:00'
const FEWEST = 3

const weekFrom = ({ of, answered, slots }: Availability): Week => {
  const free = new Map(slots.map((slot) => [`${slot.day} ${slot.starts}`, slot.free]))
  const some = slots.filter(({ free: many }) => many > 0).map(({ starts }) => minutesIn(starts))
  const onTheHour = some.filter((minutes) => minutes % 60 === 0)
  // On the half hour as well, only where nobody could come at any other.
  const [those, step] = onTheHour.length > 0 ? [onTheHour, 60] : [some, 30]
  const [first, last] = [Math.min(...those), Math.max(...those)]
  // Every one from the first that somebody is free at to the last: with one left out between, people read the wrong row.
  const hours = those.length > 0 ? Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, nth) => timeOf(first + nth * step)) : []
  return { of, answered, hours, free: (day, starts) => free.get(`${day} ${starts}`) ?? 0, most: Math.max(0, ...hours.flatMap((starts) => slots.filter((slot) => slot.starts === starts).map((slot) => slot.free))) }
}

/** How many of a body are free, and when: it only helps, so whatever goes wrong is why there is nothing to see. */
const askWhenFree = async (site: Site, body: BodyRef, minutes: number): Promise<{ week: Week; suggested: Availability['suggested'] }> => {
  const nothing = (week: Week) => ({ week, suggested: [] })
  try {
    const roster = await askForRoster(site, body)
    if (!roster) return nothing({ why: 'not-asked' })
    // So few of them can't be counted without saying who.
    if (roster.people.length < FEWEST) return nothing({ why: 'too-few' })
    const said = await orNothing(whenFree(site, { purpose: 'Meeting', accounts: roster.people.map(({ account }) => account), minutes, from: FROM, to: TO }))
    if (!said) return nothing({ why: 'not-asked' })
    if (said.reason !== undefined && said.reason !== 'TooFew') return nothing({ why: 'too-alike' })
    if (said.reason === 'TooFew' || said.answered < FEWEST || said.slots.length === 0) return nothing({ why: 'too-few' })
    return { week: weekFrom(said), suggested: said.suggested.slice(0, 3) }
  } catch (error) {
    logError('[meetings] when people are free could not be asked', error)
    return nothing({ why: 'not-asked' })
  }
}

/** A quarter of an hour to a day: what a meeting is let last. */
export const SHORTEST = 15
export const LONGEST = 24 * 60
const USUAL = 120

export interface Offers {
  /** Null before the first meeting: it is asked with that one. */
  timeZone: string | null
  notice: Notice
  regular: Regular | null
  /** The day their documents have, where nothing says at what time: the hour is for whoever schedules it to say. */
  dayAlone: string | null
  offers: Offer[]
  /** How long it is to take, to begin with. */
  lasts: number
  week: Week
  /** The last there is of theirs, held or to come. */
  last: Meeting | undefined
}

/** `YYYY-MM-DDTHH:MM`, as a form posts one. */
export const offerAs = ({ day, time }: Wall): string => `${day}T${time}`

/** With `on`, the day of the documents that somebody picked in the year ahead, in place of the next one. */
export const offersFor = async (site: Site, body: BodyRef, now = new Date(), on?: string): Promise<Offers> => {
  const [timeZone, notice, regular, { last, lastRegular, toCome }] = await Promise.all([timeZoneOf(site.tenant), noticeFor(site, body, 'regular'), regularDayOf(site, body), latestOf(site.tenant, body)])
  const zone = timeZone ?? 'UTC'
  const today = wallAt(now, zone).day
  const between = regular?.starts && regular.ends ? minutesIn(regular.ends) - minutesIn(regular.starts) : 0
  const lasts = between >= SHORTEST ? between : last ? lastsOf(last) : USUAL
  const { week, suggested } = (await Promise.race([askWhenFree(site, body, lasts), wait(PATIENCE_MS, undefined, { ref: false })])) ?? { week: { why: 'not-asked' as const }, suggested: [] }
  const offered = (wall: Wall, more: Pick<Offer, 'why' | 'free' | 'answered'>): Offer => {
    const its = { startsAt: instantAt(wall, zone), noticeDays: notice.days, noticeHours: notice.hours, noticeInDocuments: notice.inDocuments }
    const is = noticeDueIs(its, zone, now)
    return { ...wall, ...more, noticeBy: is === 'past-usual' ? null : noticeDueOn(its, zone), isLate: is === 'late' }
  }
  const before = lastRegular && wallAt(lastRegular.startsAt, zone)
  // Nobody is offered a day on which they meet already.
  const taken = new Set(toCome.map((startsAt) => wallAt(startsAt, zone).day))
  const picked = regular && on && on > today && !taken.has(on) && isRegularDay(on, regular) ? { day: on, time: regular.starts } : undefined
  const next = picked ?? (regular && nextRegular(regular, { now, timeZone: zone, ...(before && { last: before.day }) }))
  // Where the documents say the day alone, it is at the hour of the last one.
  const time = next?.time ?? before?.time
  const byDocuments = next && time ? { day: next.day, time } : undefined
  // The first of each that everybody can still be told of in time.
  const soonest = addDays(today, notice.days + 1)
  const answered = 'answered' in week ? week.answered : 0
  const firstFree = (day: Day): string => {
    let on = nextOn(soonest, day)
    while (taken.has(on)) on = addDays(on, 7)
    return on
  }
  const offers = [
    ...(byDocuments ? [offered(byDocuments, { why: 'documents' })] : []),
    ...suggested.map(({ day, starts, free }) => offered({ day: firstFree(day), time: starts }, { why: 'free', free, answered })).filter((one) => instantAt(one, zone) > now),
  ]
  return { timeZone, notice, regular, dayAlone: next && !time ? next.day : null, lasts, week, last, offers: offers.filter((one, place) => offers.findIndex((other) => offerAs(other) === offerAs(one)) === place) }
}
