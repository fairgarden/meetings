import { and, eq } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { failure, resource } from '../api.ts'
import { isCode } from '../code.ts'
import { db } from '../db.ts'
import { aheadOf, draftAhead, type Ahead } from '../decisions/ahead.ts'
import { isAsTied } from '../decisions/decided.ts'
import { tiesOf } from '../decisions/ties.ts'
import { indicators } from '../indicators.ts'
import { itemInWords, namesAt } from '../in-words.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from '../languages.ts'
import { datesOf, latestOf, timeZoneOf, whoIs, wholeMeeting, type Item } from '../meetings.ts'
import { titlesFor } from '../minutes/keeping.ts'
import { comesOfEach } from '../minutes/worked-out.ts'
import { standingOf } from '../people.ts'
import { giversOf } from '../referrals/heads.ts'
import { remembering } from '../remembering.ts'
import { may } from '../rights.ts'
import { attendees, meetings } from '../schema.ts'
import { currentSession } from '../session.ts'
import { resolveSite, type Site } from '../site.ts'
import type { Held } from './held.ts'
import { heldAt } from './holding.ts'
import { elected } from './electing.ts'
import { screenOf, type AroundScreen } from './screen.ts'
import type { Screen, ShownDecision } from './screen-shape.ts'
import { itemOf } from './steps.ts'

/** What is on the screen of a meeting, read together, for its pages and for the API. */

/** What was adopted at the meeting whose minutes these are, each as it was moved there, and who was elected. */
export const decidedAt = async (site: Site, code: string | null, locale: LanguageTag): Promise<ShownDecision[]> => {
  const [last, held] = code ? await Promise.all([wholeMeeting(site.tenant, code), heldAt(site.tenant, code)]) : []
  if (!last || !held) return []
  const { items, timeZone, attendees: people, meeting } = last
  const around = { locale, timeZone, dates: await datesOf(site.tenant, items.map(({ minutesOf }) => minutesOf)), names: namesAt(people), body: meeting.body, bodyName: meeting.bodyName }
  const adopted = items.filter(({ id, outcome, kind, state }) => state === 'on' && (kind === 'election' ? elected(held, id).length > 0 : outcome === 'adopted' && kind !== 'minutes'))
  const all = await Promise.all(
    adopted.map(async (item): Promise<ShownDecision[]> => {
      const motion = held.motions.findLast((one) => one.item === item.id && one.isItems && one.outcome === 'adopted')
      const { motion: reads, title } = await itemInWords(item, around)
      if (item.kind === 'election') {
        const names = elected(held, item.id).map(({ name }) => name)
        return [{ id: item.id, reads: await Locale.ScreenElected.text({ title, count: names.length, names: new Intl.ListFormat(locale).format(names) }, { locale }) }]
      }
      return [{ id: motion?.id ?? item.id, reads: reads ?? title }]
    })
  )
  return all.flat()
}

/**
 * What the item that is up changes in the documents, as it reads now: a draft
 * that is voted on as one, or what is tied to a motion. Undefined where that is
 * nothing, and `null` where procedure could not be asked: then the page says so.
 */
const changeUp = async (site: Site, held: Held, up: Item | undefined): Promise<Ahead | null | undefined> => {
  if (!up) return undefined
  const motion = held.motions.findLast(({ item, isItems }) => isItems && item === up.id)
  if (up.kind === 'amendment') return up.draft ? draftAhead(site, up.draft, motion?.version ?? up.version) : undefined
  // Once the meeting has put it otherwise in words of its own, nobody knows any more whether it is the same.
  if (up.kind !== 'motion' || (motion && isAsTied(motion, motion) === false)) return undefined
  const its = { body: held.meeting.body, title: motion?.title ?? up.title ?? '', text: motion?.words ?? up.motion ?? '', filled: motion ? motion.filled : up.filled }
  const all = await Promise.all(tiesOf({ changes: up.changes, filled: its.filled }).flatMap((tie) => aheadOf(site, tie, its) ?? []))
  const there = all.filter((one) => one !== null)
  if (there.length < all.length) return null
  return there.length === 0 ? undefined : { texts: there.flatMap(({ texts }) => texts), version: null, effectiveOn: there.find(({ effectiveOn }) => effectiveOn !== null)?.effectiveOn ?? null }
}

/** The screen of a meeting whose rows were just read. */
export const showing = async (site: Site, held: Held, locale: LanguageTag, now = new Date()): Promise<Screen> => {
  const { tenant } = site
  const { meeting, items } = held
  const up = items.find(({ id }) => id === itemOf(meeting.step))
  const [whole, timeZone, dates, decided, titles, comes, change, givers, latest] = await Promise.all([
    wholeMeeting(tenant, meeting.code),
    timeZoneOf(tenant),
    datesOf(tenant, items.map(({ minutesOf }) => minutesOf)),
    up?.kind === 'minutes' ? decidedAt(site, up.minutesOf, locale) : null,
    up?.kind === 'minutes' ? titlesFor(tenant, [up]) : undefined,
    up?.kind === 'minutes' && up.outcome === null ? comesOfEach(site, up, locale) : undefined,
    changeUp(site, held, up),
    giversOf(site, items),
    meeting.step === 'next' || meeting.step === 'adjourn' || meeting.step === 'closed' ? latestOf(tenant, meeting.body) : null,
  ])
  const next = latest?.last && latest.last.startsAt > meeting.startsAt ? latest.last : null
  return screenOf(held, { locale, timeZone: timeZone ?? 'UTC', dates, files: whole?.files ?? [], filled: whole?.filled, decided, givers, titles, comes, change, address: `${site.url.replace(/^\w+:\/\//, '')}/${meeting.code}`, next, now })
}

/** As long as one that nothing was done at since is shown to the next who asks: a file can have been added to it. */
const screens = remembering<Screen | undefined>(5_000, 200)
export const screenAt = async (site: Site, code: string, revision: number, locale: LanguageTag): Promise<Screen | undefined> => {
  const screen = await screens(`${site.tenant} ${code} ${revision} ${locale}`, async () => {
    const held = await heldAt(site.tenant, code)
    return held && showing(site, held, locale)
  })
  return screen && { ...screen, now: new Date().toISOString() }
}

const HEADERS = { 'cache-control': 'private, no-cache', vary: 'accept-language, cookie' }

/**
 * The same, for a page that is open: whoever may see the meeting. With the
 * `ETag` of what they have, and where nothing was done since, it is answered
 * with no more than who asks and the meeting's own row.
 */
export const answerScreen = async (request: Request, segment: string, code: string): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  const none = () => failure(404, 'NotFound', 'There is no such meeting, or it is not for you to see.')
  if (!site || !isCode(code)) return none()
  const session = await currentSession(site)
  if (!session) return failure(401, 'Unauthorized', 'Sign in to see this meeting.')
  const { tenant } = site
  const [row] = await (await db())
    .select({ meeting: meetings, mine: attendees.id })
    .from(meetings)
    .leftJoin(attendees, and(eq(attendees.tenant, meetings.tenant), eq(attendees.meeting, meetings.code), eq(attendees.account, session.sub)))
    .where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))
  if (!row) return none()
  if (!may('see', await whoIs(site, await standingOf(tenant, session.sub)), row.meeting, { isExpected: row.mine !== null })) return none()
  const { revision } = row.meeting
  const locale = indicators.negotiate(request.headers.get('accept-language')) ?? DEFAULT_LANGUAGE
  const etag = `"${revision}-${locale}"`
  const headers = { ...HEADERS, etag }
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })
  const screen = await screenAt(site, code, revision, locale)
  if (!screen) return none()
  const { meeting, ...status } = screen
  return Response.json(resource('Screen', { name: meeting, spec: {}, status }), { headers: { ...headers, etag: `"${status.revision}-${locale}"` } })
}
