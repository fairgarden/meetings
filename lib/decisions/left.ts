import { and, desc, eq, gt, inArray, isNull, lt, ne, sql } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { db } from '../db.ts'
import { takeBackEmails, writeTo } from '../emails.ts'
import type { Reading } from '../in-words.ts'
import type { LanguageTag } from '../languages.ts'
import { meetingsOver, timeZoneOf, type Meeting } from '../meetings.ts'
import { keeps, type Who } from '../rights.ts'
import { meetings, ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { addDays, instantAt, wallAt } from '../times.ts'
import { isTheirs } from './carrying.ts'
import { decisionsIn, type Decision } from './reading.ts'
import { isOpen, type Stands } from './standing.ts'

/**
 * What a meeting decided that still needs whoever keeps it. A meeting is
 * finished once its minutes are out and there is none of that: until then its
 * page says so, the two who kept it are reminded once a week, and so is the
 * next meeting of the same people, on its agenda. What somebody does by hand
 * holds nothing up, and what somebody put in the archive is let go. A change to
 * the documents is an officer's to put into force, and holds up nothing either;
 * but it isn't in force by the vote alone. The page says that beside it, and the
 * two who kept the meeting are asked to see to it.
 */

export const isLeft = ({ stands, archived }: Pick<Decision, 'stands' | 'archived'>): boolean => isOpen(stands) && archived === null

/** A change to the documents that was adopted, and that Procedure doesn't have in force. */
export interface NotInForce {
  decision: string
  title: string
  /** Where an officer puts it into force. Null as long as Procedure hasn't heard of it. */
  url: string | null
  /** An officer can do that now: it waits for nothing else, as for an approval or the minutes. */
  isReady: boolean
}
const IS_CHANGE: ReadonlySet<string> = new Set(['amendment', 'setting', 'draft'])
const NOT_YET: ReadonlySet<Stands> = new Set(['officer', 'waiting', 'on-its-way'])
export const notInForceOf = ({ id, title, ways: its, each, archived }: Pick<Decision, 'id' | 'title' | 'ways' | 'each' | 'archived'>): NotInForce[] =>
  archived !== null ? [] : its.flatMap(({ does, says }, nth) => (IS_CHANGE.has(does.what) && NOT_YET.has(each[nth]) ? [{ decision: id, title: says?.draft?.title ?? title, url: says?.draft?.editUrl ?? says?.url ?? null, isReady: each[nth] === 'officer' }] : []))
/** How many of them wait for nothing but an officer. */
const forOfficerIn = (those: readonly Decision[]): number => those.flatMap(notInForceOf).filter(({ isReady }) => isReady).length

/** How much of what a meeting decided needs whoever kept it, and how many changes wait for an officer. */
export const leftOf = async (site: Site, meeting: Meeting, locale: LanguageTag): Promise<{ left: number; forOfficer: number }> => {
  const all = await decisionsIn(site, [meeting], locale)
  return { left: all.filter(isLeft).length, forOfficer: forOfficerIn(all) }
}

export interface Before {
  code: string
  /** When it was. */
  at: Date
  count: number
}
const MOST_BEFORE = 100

/** What is left of the meetings before this one, for its agenda, the oldest first: only for the next of the same people, and not for one that is called for something of its own. */
export const leftBefore = async (site: Site, { body, startsAt, state, kind }: Pick<Meeting, 'body' | 'startsAt' | 'state' | 'kind'>, locale: LanguageTag): Promise<Before[]> => {
  if (kind === 'special' || state === 'adjourned' || state === 'cancelled') return []
  const database = await db()
  const sooner = and(eq(meetings.tenant, site.tenant), eq(meetings.body, body), lt(meetings.startsAt, startsAt))
  // One that was never held, and never called off, is not the next one for ever.
  const isToCome = and(ne(meetings.kind, 'special'), inArray(meetings.state, ['planned', 'noticed', 'gathering', 'inSession']), gt(meetings.endsAt, sql`now() - interval '1 day'`))
  const [next] = await database.select({ code: meetings.code }).from(meetings).where(and(sooner, isToCome)).limit(1)
  if (next) return []
  const over = await database.select().from(meetings).where(and(sooner, eq(meetings.state, 'adjourned'))).orderBy(desc(meetings.startsAt)).limit(MOST_BEFORE)
  const left = (await decisionsIn(site, over, locale)).filter(isLeft)
  return over.toReversed().flatMap(({ code, startedAt, startsAt: at }) => {
    const count = left.filter(({ meeting }) => meeting.code === code).length
    return count > 0 ? [{ code, at: startedAt ?? at, count }] : []
  })
}

/** The same in a sentence each: "From January 12: two decisions are not carried out yet." */
export const leftInWords = async (site: Site, meeting: Pick<Meeting, 'body' | 'startsAt' | 'state' | 'kind'>, { locale, timeZone }: Reading): Promise<string[]> =>
  Promise.all((await leftBefore(site, meeting, locale)).map(({ at, count }) => Locale.NotCarriedOut.text({ date: { value: at, timeZone }, count }, { locale })))

/** Whether there is something for them to do about it, and not only for the other of the two who has yet to agree. */
const isForThem = ({ sub }: Who, { ways: its, each }: Decision): boolean => {
  const open = its.filter((_, nth) => isOpen(each[nth]))
  return open.length === 0 || open.some((way) => each[its.indexOf(way)] !== 'agree' || (way.chair?.account !== sub && way.secretary?.account !== sub))
}

export interface Waiting {
  /** The meetings they keep of which something is left, each with how much. */
  kept: { meeting: Meeting; count: number }[]
  /** The meetings they keep that adopted a change to the documents which waits for an officer, each with how many. */
  forOfficer: { meeting: Meeting; count: number }[]
  /** What is theirs to do by hand, and is not done yet. */
  theirs: Decision[]
}

/** What there is to do for somebody about what was decided. */
export const waitingFor = async (site: Site, who: Who, roles: readonly string[], locale: LanguageTag): Promise<Waiting> => {
  const { tenant } = site
  const byHand = (await (await db()).select({ id: ways.id, meeting: ways.meeting, does: ways.does }).from(ways).where(and(eq(ways.tenant, tenant), isNull(ways.ended), sql`${ways.does}->>'what' = 'hand'`))).filter(({ does }) => does.what === 'hand' && isTheirs(who, roles, does.doer))
  const over = (await meetingsOver(tenant, who, 500)).filter((meeting) => keeps(who, meeting) || byHand.some((one) => one.meeting === meeting.code))
  const all = await decisionsIn(site, over, locale)
  return {
    forOfficer: over.flatMap((meeting) => {
      const count = keeps(who, meeting) ? forOfficerIn(all.filter((one) => one.meeting.code === meeting.code)) : 0
      return count > 0 ? [{ meeting, count }] : []
    }),
    kept: over.flatMap((meeting) => {
      const left = keeps(who, meeting) ? all.filter((one) => one.meeting.code === meeting.code && isLeft(one)) : []
      return left.some((one) => isForThem(who, one)) ? [{ meeting, count: left.length }] : []
    }),
    theirs: all.filter(({ archived, ways: its, each }) => archived === null && its.some(({ id }, nth) => each[nth] === 'recorded' && byHand.some((one) => one.id === id))),
  }
}

/** When the two are reminded, on a clock there. */
const IN_THE_MORNING = '09:00'
/** For as long as that is of use: by then the next meetings have heard of it often enough. */
const WEEKS = 26

/** Once a meeting is over: whoever ran it and whoever kept its minutes are reminded once a week of what is left of it, and of what an officer has yet to put into force. Each of those emails says nothing where nothing is by then. */
export const remindOfLeft = async (site: Site, { code, startsAt, startedAt, chair, secretary }: Pick<Meeting, 'code' | 'startsAt' | 'startedAt' | 'chair' | 'secretary'>, now = new Date()): Promise<void> => {
  const { tenant } = site
  const zone = (await timeZoneOf(tenant)) ?? 'UTC'
  const { day } = wallAt(startedAt ?? startsAt, zone)
  const times = Array.from({ length: WEEKS }, (_, nth) => instantAt({ day: addDays(day, 7 * (nth + 1)), time: IN_THE_MORNING }, zone)).filter((at) => at > now)
  const whom = [...new Set([chair, secretary])].filter((sub) => sub !== null)
  await (await db()).transaction(async (tx) => {
    // It can have been ended before, and gone on with.
    await takeBackEmails(tx, tenant, 'decisions-left', code)
    await writeTo(tx, tenant, times.flatMap((at) => whom.map((sub) => ({ sub, at, about: { what: 'decisions-left', code } }))))
  })
}
