import type { Transaction } from './db.ts'
import { takeBackEmails, writeTo } from './emails.ts'
import { callOff, mailLater } from './mailings.ts'
import type { Meeting } from './meetings.ts'
import { tellOf } from './opening.ts'
import { isPlaceOpen } from './placing.ts'
import { seeToDays } from './referrals/linking.ts'
import { bookersOf } from './rights.ts'
import { addDays, instantAt, wallAt } from './times.ts'
import { askBringers } from './year/asking.ts'

/**
 * What is sent about a meeting at a time that is known already: to whoever
 * keeps it that the notice is due, to whoever books its place that it waits
 * for that, and to everybody the day before. It is
 * written down as the meeting is planned, and anew whenever that changes. So
 * there is one of each, whatever a schedule does twice.
 */

/** How many days before the last day for the notice whoever keeps the meeting is told of it. */
const DAYS_LEFT = [3, 1]
/** When they are, on a clock there. */
const IN_THE_MORNING = '09:00'
const DAY_MS = 24 * 60 * 60 * 1000

type Planned = Pick<Meeting, 'tenant' | 'code' | 'state' | 'startsAt' | 'noticeDays' | 'noticeHours' | 'noticeInDocuments' | 'noticeGoesAt' | 'chair' | 'secretary' | 'placeIs' | 'nobodyOpens' | 'bookers' | 'scheduledBy'>

/** How early everybody is to be told of a meeting, as it is written down with that. */
export interface DueBy {
  startsAt: Date
  noticeDays: number
  noticeHours?: number | null
  noticeInDocuments?: boolean
}
const HOUR_MS = 60 * 60 * 1000
/** The moment after which it is too late, where the documents say it by the hour. */
export const noticeDueAt = ({ startsAt, noticeHours }: DueBy): Date | null => (noticeHours == null ? null : new Date(startsAt.getTime() - noticeHours * HOUR_MS))
/** The last day on which everybody can be told in time. */
export const noticeDueOn = (meeting: DueBy, timeZone: string): string => {
  const at = noticeDueAt(meeting)
  return at ? wallAt(at, timeZone).day : addDays(wallAt(meeting.startsAt, timeZone).day, -meeting.noticeDays)
}
/** Whether that is over at a moment. */
export const isNoticeDueOver = (meeting: DueBy, timeZone: string, now = new Date()): boolean => {
  const at = noticeDueAt(meeting)
  return at ? now > at : wallAt(now, timeZone).day > noticeDueOn(meeting, timeZone)
}
/** The first day from now on which a meeting at that time could be held, for everybody to be told of it in time. */
export const firstInTime = (meeting: DueBy, timeZone: string, now = new Date()): string => {
  const { time } = wallAt(meeting.startsAt, timeZone)
  let day = wallAt(now, timeZone).day
  while (instantAt({ day, time }, timeZone) <= now || isNoticeDueOver({ ...meeting, startsAt: instantAt({ day, time }, timeZone) }, timeZone, now)) day = addDays(day, 1)
  return day
}
/** Where that stands. It is late by the documents alone: past what is usual it is less than that, and nothing is wrong with it. */
export type DueIs = 'ahead' | 'late' | 'past-usual'
export const noticeDueIs = (meeting: DueBy, timeZone: string, now = new Date()): DueIs => (!isNoticeDueOver(meeting, timeZone, now) ? 'ahead' : meeting.noticeInDocuments ? 'late' : 'past-usual')

/** The day before the last one for the notice, once more: nobody who can open the place is coming, and it waits for that. */
const remindWhoOpens = async (tx: Transaction, meeting: Planned, timeZone: string): Promise<string[]> => {
  const { tenant, code, state, nobodyOpens } = meeting
  await takeBackEmails(tx, tenant, 'nobody-opens-due', code)
  if (state !== 'planned' || !nobodyOpens) return []
  const whom = tellOf(meeting)
  const at = instantAt({ day: addDays(noticeDueOn(meeting, timeZone), -1), time: IN_THE_MORNING }, timeZone)
  if (at > new Date()) await writeTo(tx, tenant, whom.map((sub) => ({ sub, at, about: { what: 'nobody-opens-due', code, place: nobodyOpens.place } })))
  return whom
}

/** Some days before the notice is due, whoever books the place is told once more, where that is still to do. */
export const remindOfPlace = async (tx: Transaction, meeting: Planned, timeZone: string): Promise<void> => {
  const { tenant, code, state } = meeting
  await takeBackEmails(tx, tenant, 'place-due', code)
  if (state !== 'planned' || !isPlaceOpen(meeting)) return
  const at = instantAt({ day: addDays(noticeDueOn(meeting, timeZone), -DAYS_LEFT[0]), time: IN_THE_MORNING }, timeZone)
  if (at > new Date()) await writeTo(tx, tenant, bookersOf(meeting).map((sub) => ({ sub, at, about: { what: 'place-due', code } })))
}

export const planAhead = async (tx: Transaction, meeting: Meeting, timeZone: string): Promise<void> => {
  const { tenant, code, state, startsAt, noticeGoesAt, chair, secretary } = meeting
  await takeBackEmails(tx, tenant, 'notice-due', code)
  const toldWhoOpens = await remindWhoOpens(tx, meeting, timeZone)
  // One that waits for its time is seen to.
  if (state === 'planned' && !noticeGoesAt) {
    const due = noticeDueOn(meeting, timeZone)
    const keepers = [...new Set([chair, secretary])].filter((sub) => sub !== null)
    const times = DAYS_LEFT.map((left) => ({ left, at: instantAt({ day: addDays(due, -left), time: IN_THE_MORNING }, timeZone) })).filter(({ at }) => at > new Date())
    // On the day before the last one they have it with why it can't go.
    const isTold = (sub: string, left: number) => left === 1 && toldWhoOpens.includes(sub)
    await writeTo(tx, tenant, times.flatMap(({ left, at }) => keepers.filter((sub) => !isTold(sub, left)).map((sub) => ({ sub, at, about: { what: 'notice-due', code, left } }))))
  }
  await remindOfPlace(tx, meeting, timeZone)
  await seeToDays(tx, meeting, timeZone)
  await askBringers(tx, meeting, timeZone)
  await callOff(tx, tenant, code, 'reminder')
  const reminded = new Date(startsAt.getTime() - DAY_MS)
  const told = state === 'noticed' ? new Date() : state === 'planned' ? noticeGoesAt : null
  // Moved after everybody was reminded once, it is another day, and they are again. Nobody is of what they are told of later.
  if (told && reminded > told && reminded > new Date()) await mailLater(tx, { tenant, meeting: code, what: 'reminder', at: reminded, expiresAt: startsAt })
}
