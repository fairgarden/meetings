import { and, desc, eq, isNotNull, lt } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/_locales'
import type { NoticeProps } from '@fairgarden/meetings/emails/Notice'
import { diffText } from '@fairgarden/design/content/text-diff/diff'
import { db } from '../db.ts'
import { keptAt } from '../files.ts'
import { nameOfMeeting } from '../in-words.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { ToMany } from '../mailings-written.tsx'
import type { WholeMeeting } from '../meetings.ts'
import { noticeEmail, pagesOf, type Said } from '../notice-email.tsx'
import { editions, mailings } from '../schema.ts'
import type { Site } from '../site.ts'
import { approvedWhere } from './approved-where.ts'
import { isApproved } from './approving.ts'
import { fileOfEdition } from './called.ts'
import type { Edition } from './keeping.ts'
import { asText, decidedIn } from './text.ts'
import { writtenMinutes } from './written.ts'

/**
 * A draft of the minutes as everybody who was invited is sent it: what was
 * decided in short, the PDF, and where all of it is. Where they were sent one
 * before, what reads otherwise is said first.
 */

const words = { locale: DEFAULT_LANGUAGE } as const
/** Of what reads otherwise: more than this is read on the page. An email that is too long is cut off by whoever shows it. */
const MOST_DIFFERENT = 6000
/** Together with the email it is no more than one request can be. */
const MOST_ATTACHED = 2.9 * 1024 * 1024

/** The last draft before this one that did go to everybody. */
const sentBefore = async ({ tenant, meeting, nth }: Edition): Promise<Edition | undefined> => {
  const [before] = await (await db())
    .select({ edition: editions })
    .from(editions)
    .innerJoin(mailings, and(eq(mailings.tenant, editions.tenant), eq(mailings.id, editions.id)))
    .where(and(eq(editions.tenant, tenant), eq(editions.meeting, meeting), eq(editions.kind, 'draft'), lt(editions.nth, nth), isNotNull(mailings.sentAt)))
    .orderBy(desc(editions.nth))
    .limit(1)
  return before?.edition
}

/** What reads otherwise than in the one before, where anybody was sent one. */
const differentFrom = async (was: Edition | undefined, edition: Edition, timeZone: string): Promise<NoticeProps['different']> => {
  if (!was) return undefined
  const [before, after] = (await Promise.all([was, edition].map(({ minutes }) => writtenMinutes(minutes, DEFAULT_LANGUAGE)))).map(asText)
  const title = await Locale.MinutesDifferent.text({}, words)
  const what = await Locale.MinutesInstead.text({ date: { value: was.madeAt, timeZone } }, words)
  const length = diffText(before, after)
    .filter(({ type }) => type !== 'equal')
    .reduce((many, row) => many + JSON.stringify(row).length, 0)
  // Only what goes with it is other: nothing of the text is.
  if (length === 0) return { title, what: `${what} ${await Locale.MinutesDifferentBesides.text({}, words)}` }
  if (length > MOST_DIFFERENT) return { title, what: `${what} ${await Locale.MinutesDifferentMuch.text({}, words)}` }
  const [deleted, inserted] = await Promise.all([Locale.WordDeleted.text({}, words), Locale.WordInserted.text({}, words)])
  const counts = await unchangedIn(diffText(before, after).length)
  return { title, what, texts: { before, after, deleted, inserted, unchanged: (count) => counts[count] } }
}
/** How it is said that so many paragraphs are left out: an email is drawn with nothing to wait for. */
const unchangedIn = (most: number): Promise<string[]> => Promise.all(Array.from({ length: most + 1 }, (_, count) => Locale.MinutesUnchanged.text({ count }, words)))

/** What the email says. */
export const minutesEmail = async (site: Site, edition: Edition, { meeting, timeZone }: Pick<WholeMeeting, 'meeting' | 'timeZone'>, { was, hasPrinted }: { was?: Edition; hasPrinted: boolean }): Promise<Said> => {
  const [written, at, name] = await Promise.all([writtenMinutes(edition.minutes, DEFAULT_LANGUAGE), approvedWhere(site.tenant, meeting.code), nameOfMeeting(meeting, words)])
  const heading = await Locale.MinutesSubject.text({ name, date: { value: meeting.startedAt ?? meeting.startsAt, timeZone } }, words)
  const [until, read, label, attached, empty, note, printed, open] = await Promise.all([
    at ? Locale.MinutesDraftUntil.text({ date: { value: at.startsAt, timeZone } }, words) : Locale.MinutesDraft.text({}, words),
    Locale.MinutesReadThem.text({}, words),
    Locale.MinutesDecided.text({}, words),
    Locale.LabelAttached.text({}, words),
    Locale.MinutesNothingDecided.text({}, words),
    Locale.MinutesOnPage.text({}, words),
    Locale.MinutesPrinted.text({}, words),
    Locale.MinutesOpen.text({}, words),
  ])
  const different = await differentFrom(was, edition, timeZone)
  const items = decidedIn(written).map(({ entry: { nth, title }, says, end }) => ({ nth, title, motion: says, blanks: end ? [end] : [], notes: [], attached: [] }))
  return {
    subject: heading,
    heading,
    lede: [until, read],
    ...(different ? { different } : {}),
    facts: [],
    agenda: { label, parts: [{ items }], attached, empty, note: hasPrinted ? `${printed} ${note}` : note },
    link: { url: pagesOf(site)(`/${meeting.code}/minutes`), label: open },
    notes: [],
  }
}

/** What is to be sent of the edition that a mailing is about, and to whom; undefined where that is no draft any more. */
export const minutesFor = async (site: Site, id: string, whole: WholeMeeting): Promise<ToMany | undefined> => {
  const { tenant } = site
  const { meeting, attendees, timeZone } = whole
  const database = await db()
  const [edition] = await database.select().from(editions).where(and(eq(editions.tenant, tenant), eq(editions.id, id)))
  if (!edition || meeting.state !== 'adjourned' || (await isApproved(database, tenant, meeting.code))) return undefined
  const content = edition.printed ? await keptAt(edition.printed) : undefined
  const isAttached = content !== undefined && content.length <= MOST_ATTACHED
  const said = await minutesEmail(site, edition, whole, { was: await sentBefore(edition), hasPrinted: isAttached })
  return {
    email: {
      from: { mailbox: 'minutes' },
      ...(await noticeEmail(site, said)),
      category: 'Required',
      tags: ['Minutes'],
      ...(isAttached ? { files: [{ name: await fileOfEdition(edition, { meeting, timeZone }), contentType: 'application/pdf', content }] } : {}),
    },
    to: attendees.flatMap(({ account }) => (account === null ? [] : [{ account }])),
  }
}
