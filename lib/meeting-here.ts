import { cache } from 'react'
import type { Metadata } from 'next'
import { after } from 'next/server'
import { notFound } from 'next/navigation'
import { afterwards } from './afterwards'
import { isCode } from './code'
import type { Place } from './href'
import { namesAt, nameOfMeeting, type Around } from './in-words'
import type { OnPage } from './kept-form'
import type { LanguageTag } from './languages'
import { isToCome } from './kinds'
import { logError } from './log'
import { askNoticeAgain, datesOf, isRosterOld, refreshRoster, whoIs, wholeMeeting, type Attendee, type Meeting, type WholeMeeting } from './meetings'
import { mayBook, mayOrder } from './planning-rules'
import { bookersOf, may, type Action, type ItsItem, type Who } from './rights'
import { standingOf } from './people'
import { approvalsAfter } from './referrals/approving'
import { lookAtDrafts } from './sent'
import type { Site } from './site'
import { memberOf, viewerOf, type PageProps } from './viewer'
import { bringYearIfAtAll } from './year/bringing'
import { isOpenToYear } from './year/touched'

/** What every page of one meeting is given: the meeting, who is looking, and what they may do with it. */
export interface MeetingHere {
  site: Site
  place: Place
  who: Who
  whole: WholeMeeting
  /** What it is called. */
  name: string
  /** What is there of them on its list. */
  mine: Attendee | undefined
  /** Whether they may do something with it as it is now: what a change to it is let through by. */
  can: (action: Action, item?: ItsItem) => boolean
  /** What its items are said with. */
  around: Around
  on: OnPage
}

type Looked = Omit<MeetingHere, 'place' | 'on'>

/** Whether the page on which its place is booked is for them: whoever may, and whose job it is. They can be somebody who is not to know the rest of it. */
const isForBooking = (can: MeetingHere['can'], { sub }: Who, meeting: Meeting) => can('book') || bookersOf(meeting).includes(sub)

/** Once for a page and its title. Undefined where there is none that they may see. */
const look = cache(async (segment: string, locale: string, code: string): Promise<Looked | undefined> => {
  const { site, session } = await viewerOf(segment)
  if (!session || !isCode(code)) return undefined
  const standing = await standingOf(site.tenant, session.sub)
  const [who, found] = await Promise.all([whoIs(site, standing), wholeMeeting(site.tenant, code)])
  if (!found) return undefined
  // Until everybody is told of it, its agenda is as the documents have the year by now.
  const whole = isOpenToYear(found.meeting) && (await bringYearIfAtAll(site, found.meeting.body)) ? ((await wholeMeeting(site.tenant, code)) ?? found) : found
  const { meeting, attendees, timeZone, items, standing: stands, filled } = whole
  const mine = attendees.find(({ account }) => account === who.sub)
  const now = new Date()
  const theirs = { sub: who.sub, roles: standing.roles, body: meeting.body }
  const [ordering, booking] = await Promise.all([mayOrder(site, theirs, 'Show'), mayBook(site, theirs, 'Show')])
  const asked = { now, isExpected: mine !== undefined, mayOrder: ordering, mayBook: booking }
  const can = (action: Action, item?: ItsItem) => may(action, who, meeting, { ...asked, ...(item ? { item } : {}) })
  if (!can('see') && !isForBooking(can, who, meeting)) return undefined
  const reading = { locale: locale as LanguageTag, timeZone }
  const [name, dates] = await Promise.all([nameOfMeeting(meeting, reading), datesOf(site.tenant, items.map(({ minutesOf }) => minutesOf))])
  return { site, who, whole, name, mine, can, around: { ...reading, dates, names: namesAt(attendees), body: meeting.body, bodyName: meeting.bodyName, stands, filled } }
})

/** The page `below` a meeting's own, for a member who may see it: for anybody else there is no such page. With `toBook` it is for whoever books its place as well. */
export const meetingHere = async (props: PageProps<{ code: string }>, below = '', { toBook = false }: { toBook?: boolean } = {}): Promise<MeetingHere> => {
  const { tenant, code, locale } = await props.params
  const page = `/${encodeURIComponent(code)}${below}`
  const { place } = await memberOf(props, page)
  const looked = await look(tenant, locale, code)
  if (!looked || (!toBook && !looked.can('see'))) notFound()
  const { site, who, whole } = looked
  afterwards(site)
  // For the next one who looks: nobody waits for it.
  after(async () => {
    await refreshRoster(site, whole.meeting).catch((error: unknown) => logError('[meetings] who is on a body could not be looked up', error))
    await approvalsAfter(site, { code, items: whole.items }).catch((error: unknown) => logError('[meetings] whether a draft is approved could not be asked', error))
    if (isToCome(whole.meeting.state)) await lookAtDrafts(site, [code]).catch((error: unknown) => logError('[meetings] what a draft is by now could not be asked', error))
    if (isRosterOld(whole.meeting)) await askNoticeAgain(site, code).catch((error: unknown) => logError('[meetings] how early a notice is to go could not be asked again', error))
  })
  return { ...looked, place, on: { page, whose: who.sub } }
}

/** What a page of a meeting is called in the window's title: by the meeting, after what the page is of it. */
export const titleOf = async ({ params }: Pick<PageProps<{ code: string }>, 'params'>, of?: (looked: Pick<MeetingHere, 'site' | 'whole' | 'around' | 'who'>) => string | undefined | Promise<string | undefined>, { toBook = false }: { toBook?: boolean } = {}): Promise<Metadata> => {
  const { tenant, code, locale } = await params
  const looked = await look(tenant, locale, code)
  if (!looked || (!toBook && !looked.can('see'))) return {}
  const own = await of?.(looked)
  return { title: own ? `${own} | ${looked.name}` : looked.name }
}
