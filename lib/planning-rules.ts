import { z } from 'zod'
import { BOARD, bodiesOf, isSameBody, MEMBERSHIP, type BodyRef } from './bodies.ts'
import type { MeetingKind, Named } from './kinds.ts'
import { askRules, type Statement } from './policy.ts'
import { RegularTerms } from './regular.ts'
import type { Site } from './site.ts'
import { daysBetween, wallAt, type Regular } from './times.ts'

/**
 * What the organization's documents say that a meeting is planned by: when a
 * body meets, how long before everybody is told, until when somebody can add to
 * the agenda, what its sections are, who puts it in order, and which positions
 * are elected. Where they say nothing it is null, or what is usual, and the
 * page says which of the two it is.
 */

/** What a rule's terms are, where they are what was agreed; nothing of them else. */
export const termsIn = <Terms>(said: ({ answered: boolean } & Statement) | undefined, schema: z.ZodType<Terms>): Terms | undefined => (said?.answered ? schema.safeParse(said.terms ?? {}).data : undefined)

const NoticeTerm = z.object({ notice: z.coerce.number().int().min(0).max(365).nullable().catch(null) })

const WHEN = { [MEMBERSHIP]: 'when-the-members-meet', [BOARD]: 'when-the-board-meets' } as const
const whenOf = async (site: Site, body: BodyRef) => (body === MEMBERSHIP || body === BOARD ? askRules(site, WHEN[body], {}, { purpose: 'Show' }) : undefined)

/** The day a body meets by itself: what is said of the members or the board, and else what is said beside it in the list of bodies. Null where no document says one. */
export const regularDayOf = async (site: Site, body: BodyRef): Promise<Regular | null> =>
  termsIn(await whenOf(site, body), RegularTerms) ?? (await bodiesOf(site)).find(({ ref }) => isSameBody(ref, body))?.meets ?? null

/** How many days before a meeting everybody is told of it. */
export interface Notice {
  days: number
  /** The same by the hour, where the documents say it so. */
  hours?: number
  /** Whether the documents ask for it. Otherwise it is only what is usual, and nothing is late. */
  inDocuments: boolean
}
/** A week, where nothing is said: Robert's Rules have it that everybody is told a reasonable time before. */
const USUAL: Notice = { days: 7, inDocuments: false }
const LONGEST_NOTICE = 60

/** The least of 0 to `most` that they are fine with, for a rule that is fine with anything more than that. Undefined where there is none, or the rule is not there. */
export const least = async (most: number, isFine: (many: number) => Promise<boolean | undefined>): Promise<number | undefined> => {
  if (!(await isFine(most))) return undefined
  let [low, high] = [0, most]
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    const fine = await isFine(middle)
    if (fine === undefined) return undefined
    if (fine) high = middle
    else low = middle + 1
  }
  return high
}

export const allows = (said: { answered: boolean; allow?: boolean } | undefined) => (said?.answered ? said.allow === true : undefined)

/** Whether a meeting of the members can be held with a notice that many days before it. Undefined where no document says. */
const isMembersNotice = async (site: Site, kind: MeetingKind, days: number, isPurposeStated = true): Promise<boolean | undefined> =>
  allows(await askRules(site, 'notice', { 'notice-days': days, 'annual-meeting': kind === 'annual', 'special-meeting': kind === 'special', 'nominees-listed': true, 'purpose-stated': isPurposeStated }, { purpose: 'Show' }))
/**
 * Whether the notice of a meeting has to say what is to be decided there, so
 * that a motion with a blank in it says too little: where the documents have a
 * notice that doesn't be none, and always for a special meeting. Robert's Rules
 * have it that nothing is taken up there but what everybody was told of.
 */
export const noticeAsksForWords = async (site: Site, body: BodyRef, kind: MeetingKind): Promise<boolean> => {
  if (kind === 'special') return true
  if (body !== MEMBERSHIP) return false
  const [said, unsaid] = await Promise.all([true, false].map((isStated) => isMembersNotice(site, kind, LONGEST_NOTICE, isStated)))
  // One that is not enough either way is not so for want of that.
  return said === true && unsaid === false
}

/** The same of the board, by the hour. */
const isBoardNotice = async (site: Site, kind: MeetingKind, hours: number): Promise<boolean | undefined> =>
  allows(await askRules(site, 'board-notice', { 'notice-hours': hours, 'regular-meeting': kind !== 'special', 'agenda-sent': true, 'fixed-by-the-board': false, 'must-be-held-sooner': false, waived: false }, { purpose: 'Show' }))

/** The least notice that a meeting of theirs is held on. */
export const noticeFor = async (site: Site, body: BodyRef, kind: MeetingKind): Promise<Notice> => {
  const days =
    body === MEMBERSHIP
      ? await least(LONGEST_NOTICE, (many) => isMembersNotice(site, kind, many))
      : body === BOARD
        ? await least(LONGEST_NOTICE, (many) => isBoardNotice(site, kind, many * 24))
        : undefined
  if (days !== undefined && body === BOARD) {
    // The least number of hours is among those of the last of these days.
    const before = Math.max(0, days - 1) * 24
    const more = await least(days * 24 - before, (many) => isBoardNotice(site, kind, before + many))
    return { days, ...(more === undefined ? {} : { hours: before + more }), inDocuments: true }
  }
  if (days !== undefined) return { days, inDocuments: true }
  const stated = termsIn(await whenOf(site, body), NoticeTerm)?.notice
  return stated == null ? USUAL : { days: stated, inDocuments: true }
}

/** The same as they are now, for a meeting that was scheduled by what they said then. Undefined where they can't be read, and what was known stays. */
export const noticeNow = async (site: Site, body: BodyRef, kind: MeetingKind): Promise<Notice | undefined> => {
  const [notice, isRead] = await Promise.all([noticeFor(site, body, kind), askRules(site, body === BOARD ? 'board-notice' : 'notice', body === BOARD ? { 'notice-hours': 0 } : { 'notice-days': 0 }, { purpose: 'Show' })])
  return isRead && notice
}

const HOUR_MS = 60 * 60 * 1000
/** Whether a notice that goes at a time is early enough, by when it goes and not by when somebody arranges that. Where no document says, any is. */
export const isEarlyEnough = async (site: Site, { body, kind, startsAt, noticeDays, noticeInDocuments }: { body: string; kind: MeetingKind; startsAt: Date; noticeDays: number; noticeInDocuments: boolean }, goesAt: Date, timeZone: string): Promise<boolean> => {
  const days = daysBetween(wallAt(goesAt, timeZone).day, wallAt(startsAt, timeZone).day)
  const said =
    body === MEMBERSHIP ? await isMembersNotice(site, kind, days) : body === BOARD ? await isBoardNotice(site, kind, Math.floor((startsAt.getTime() - goesAt.getTime()) / HOUR_MS)) : undefined
  return said ?? (!noticeInDocuments || days >= noticeDays)
}

/** How many days before a meeting its agenda closes. Null where no document says, and it is open until the notice goes out. */
export const agendaClosesBefore = async (site: Site): Promise<number | null> =>
  (await least(LONGEST_NOTICE, async (many) => allows(await askRules(site, 'agenda', { 'days-before-meeting': many, urgent: false, 'members-agreed': false }, { purpose: 'Show' })))) ?? null

const OrderTerm = z.object({ order: z.array(z.string().trim().min(1).max(200)).max(30) })
/** What an agenda is made of, in order: "Reports", "New business". Empty where no document says. */
export const orderOfBusiness = async (site: Site): Promise<string[]> => termsIn(await askRules(site, 'order-of-business', {}, { purpose: 'Show' }), OrderTerm)?.order ?? []

/**
 * Whether somebody may put the agenda of a body in order, by their roles there.
 * Null where no document says, and it is for whoever keeps the meeting; and
 * undefined where they could not be read, and it is for nobody but the chair
 * and the secretary of this one.
 */
export const mayOrder = async (site: Site, { sub, roles, body }: { sub: string; roles: readonly string[]; body: string }, purpose: 'Show' | 'Act'): Promise<boolean | null | undefined> => {
  const said = await askRules(site, 'ordering-the-agenda', { roles, body }, purpose === 'Act' ? { purpose, by: sub } : { purpose })
  return said && (said.answered ? said.allow : null)
}

/** The same of who may book a place for a body's meeting, and write down what they said there. */
export const mayBook = async (site: Site, { sub, roles, body }: { sub: string; roles: readonly string[]; body: string }, purpose: 'Show' | 'Act'): Promise<boolean | null | undefined> => {
  const said = await askRules(site, 'booking-the-place', { roles, body }, purpose === 'Act' ? { purpose, by: sub } : { purpose })
  return said && (said.answered ? said.allow : null)
}

/** Whose job it is to book the places. */
export interface PlaceKeepers {
  /** Whoever holds one of these, by its title. */
  positions: string[]
  /** Whether the head of a committee does it for that committee. */
  heads: boolean
}
const KeepersTerms = z.object({ positions: z.array(z.string().trim().min(1).max(200)).max(50), 'committee-heads': z.boolean().catch(false) })
/** Whose the documents say it is. Null where they say nothing of it, and undefined where they could not be read. */
export const placeKeepersOf = async (site: Site): Promise<PlaceKeepers | null | undefined> => {
  const said = await askRules(site, 'place-keepers', {}, { purpose: 'Show' })
  const terms = termsIn(said, KeepersTerms)
  return terms ? { positions: terms.positions, heads: terms['committee-heads'] } : said && null
}

/** A position the documents have, as far as they say. */
export interface Position extends Named {
  elected: boolean
  /** What it sits on, in the documents' own words: `officers`, `board`, a committee, or nothing. */
  on: string[]
  /** For how many years. */
  term?: number
  /** How many hold it at once. */
  seats?: number
}
const PositionsTerms = z.object({
  positions: z.array(
    z
      .object({
        id: z.string().trim().min(1).max(100),
        title: z.string().trim().min(1).max(200),
        elected: z.boolean().catch(false),
        on: z.array(z.string().max(200)).max(50).catch([]),
        term: z.number().positive().max(100).optional().catch(undefined),
        seats: z.number().int().positive().max(1000).optional().catch(undefined),
      })
      .nullable()
      .catch(null)
  ),
})
/** Every position there is: none where the documents don't say, and undefined where they could not be read. */
export const positionsAsRead = async (site: Site): Promise<Position[] | undefined> => {
  const said = await askRules(site, 'positions', {}, { purpose: 'Show' })
  return said && (termsIn(said, PositionsTerms)?.positions ?? []).filter((one) => one !== null)
}
/** The same for a page that does without where nobody can tell. */
export const positionsOf = async (site: Site): Promise<Position[]> => (await positionsAsRead(site)) ?? []
