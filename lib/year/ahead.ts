import type { Body, BodyRef } from '../bodies.ts'
import { bringerInSentence, itemInWords, type Part, type Shown } from '../in-words.ts'
import type { LanguageTag } from '../languages.ts'
import type { Meeting } from '../meetings.ts'
import type { Site } from '../site.ts'
import { MONTHS, monthOn, wallAt } from '../times.ts'
import { yearAhead, type YearAhead } from './bringing.ts'
import type { YearLine } from './business.ts'
import { isSameTurn, type Turn } from './kinds.ts'
import { isYearOf, wasSentBy } from './planning.ts'

/** The year ahead of whoever meets, month by month: each meeting, planned or not, with what comes before it; and what there is in a month in which nobody plans to meet. */

export interface LineAhead {
  id: string
  title: string
  /** Who brings it, within a sentence. */
  by: string | null
}
export interface MeetingAhead {
  id: string
  body: BodyRef
  bodyName: string | null
  /** Null where there is no meeting for what is under it. */
  day: string | null
  planned: Meeting | null
  lines: LineAhead[]
  /** What goes to committees from there. */
  work: readonly Part[]
}
export interface MonthAhead {
  month: string
  meetings: MeetingAhead[]
}

const MONTHS_AHEAD = 12
/** What of a line there is in a month, and whether it has any. */
export const turnIn = ({ routine, line }: YearLine, month: string): Turn => ({ routine, line, months: [month] })
export const isIn = (line: YearLine, month: string, { items }: YearAhead) => line.months.includes(MONTHS[Number(month.slice(5)) - 1]) && isYearOf(line, month, items)

/** Whether something of the year is on the agenda of one of these meetings, was, or was taken off of it; or is about to be, as soon as somebody opens it. What a committee is to do and the meeting didn't get to, nobody asked of it. */
export const isSeenTo = ({ items }: YearAhead, meetings: YearAhead['meetings'], turn: Turn): boolean => {
  const has = (tasks: readonly { year?: Turn }[]) => tasks.some(({ year }) => year && isSameTurn(year, turn))
  return meetings.some(
    ({ meeting: { code }, plan }) =>
      items.some((one) => one.meeting === code && one.state !== 'withdrawn' && ((one.year !== null && isSameTurn(one.year, turn)) || (wasSentBy(one) && one.work?.some(({ tasks }) => has(tasks))) || one.year?.off?.some((off) => isSameTurn(off, turn)))) ||
      plan?.bring.some(({ year }) => isSameTurn(year, turn)) ||
      plan?.work?.work.some(({ tasks }) => has(tasks))
  )
}

type OfMonth = MeetingAhead & { month?: string }
const lineOf = ({ title, line, routine, from }: YearLine, { known: { nameOf } }: YearAhead, locale: LanguageTag): LineAhead => ({ id: `${routine}/${line}`, title, by: from ? bringerInSentence({ ref: from, name: nameOf(from) }, locale) : null })

/** What is on one, or comes to it. */
const linesAt = async ({ there, plan }: YearAhead['meetings'][number], timeZone: string, body: BodyRef, locale: LanguageTag): Promise<Pick<MeetingAhead, 'lines' | 'work'>> => {
  const around = { locale, timeZone, dates: new Map(), names: new Map(), body }
  const plain: Shown = { kind: 'motion', title: null, motion: null, mover: null, moverName: null, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null }
  const now = there.filter(({ id }) => !plan?.drop.some((one) => one.id === id)).map((one) => ({ ...one, ...plan?.change.find(({ id }) => id === one.id)?.to }))
  // That somebody approves the minutes is a matter of that meeting alone, and nothing to plan by.
  const those = [...now.map(({ id, ...one }) => ({ ...one, id })), ...(plan?.bring ?? []).map((one) => ({ ...one, id: `${one.year.routine}/${one.year.line}/${one.year.position ?? ''}` }))].filter(({ year }) => year && year.as !== 'minutes' && !(year.as === 'task' && year.line === 'work'))
  const works = there.filter(({ work, year }) => work && year?.as !== 'motion')
  const isPlanned = (id: string) => [plan?.work, ...(plan?.besides ?? [])].find((one) => one?.on?.id === id)?.work
  const work = [...(plan?.work && !plan.work.on ? plan.work.work : []), ...works.flatMap(({ id, work }) => isPlanned(id) ?? work!)]
  return {
    lines: await Promise.all(
      those.map(async ({ id, kind, title, effect, year, reporter }) => ({
        id,
        title: (await itemInWords({ ...plain, kind, title, effect, year, reporter }, around)).title,
        by: year?.from ? bringerInSentence(year.from, locale) : null,
      }))
    ),
    work: work.length > 0 ? (await itemInWords({ ...plain, work }, around)).parts : [],
  }
}

/** The year ahead of these bodies. Without an answer of the documents there is nothing of theirs but their meetings. */
export const monthsAheadOf = async (site: Site, bodies: readonly Body[], locale: LanguageTag, timeZone: string): Promise<MonthAhead[]> => {
  const { day: today } = wallAt(new Date(), timeZone)
  const months = Array.from({ length: MONTHS_AHEAD }, (_, nth) => monthOn(today, nth))
  const until = `${months.at(-1)!}-31`
  const all: OfMonth[] = (
    await Promise.all(
      bodies.map(async ({ ref, name }): Promise<OfMonth[]> => {
        const ahead = await yearAhead(site, ref, until)
        if (!ahead) return []
        const of = { body: ref, bodyName: name }
        const meetings = await Promise.all(
          ahead.meetings
            .filter(({ meeting: { day } }) => day >= today && day <= until)
            .map(async (one): Promise<MeetingAhead> => ({ ...of, id: `${ref} ${one.meeting.code}`, day: one.meeting.day, planned: one.planned ?? null, ...(await linesAt(one, timeZone, ref, locale)) }))
        )
        const without = months.flatMap((month): OfMonth[] => {
          const lines = ahead.known.lines.filter((line) => (line.as !== 'task' || line.isStanding) && isIn(line, month, ahead) && !isSeenTo(ahead, ahead.meetings, turnIn(line, month))).map((line) => lineOf(line, ahead, locale))
          return lines.length > 0 ? [{ ...of, id: `${ref} ${month}`, day: null, planned: null, lines, work: [], month }] : []
        })
        return [...meetings, ...without]
      })
    )
  ).flat()
  const monthOf = (one: OfMonth) => one.month ?? one.day!.slice(0, 7)
  return months.map((month) => ({ month, meetings: all.filter((one) => monthOf(one) === month).sort((one, other) => (one.day ?? '~').localeCompare(other.day ?? '~')) }))
}
