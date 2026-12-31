import { Locale } from '@fairgarden/meetings/app/_locales'
import type { NoticeProps } from '@fairgarden/meetings/emails/Notice'
import { inSections } from './agenda-order.ts'
import { attachedTo } from './attached.ts'
import { votableAtHome } from './ballots/offered-at-home.ts'
import { daysOf } from './decisions/ahead.ts'
import { leftInWords } from './decisions/left.ts'
import type { Email, ToOne } from './delivering.ts'
import { keptAt } from './files.ts'
import { calendarEntry, inSentence, itemInWords, nameOfMeeting, namesAt, placeInWords, whenOf, whereOf, type Around, type Reading } from './in-words.ts'
import { isToCome, purposeOf, type MailingKind, type MeetingState, type NoticeSaid, type Told } from './kinds.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from './languages.ts'
import { db } from './db.ts'
import type { Row } from './mailings.ts'
import { datesOf, toldOf, wholeMeeting, type File, type Meeting, type WholeMeeting } from './meetings.ts'
import { minutesFor } from './minutes/mailing.tsx'
import { suggestedOn } from './minutes/suggesting.ts'
import { withoutEnd } from './motion-words.ts'
import { noticeEmail, pagesOf, type Said, type Written } from './notice-email.tsx'
import { otherThan, saidOf } from './notice-said.ts'
import { openersOf } from './placing.ts'
import { tokenFor, turnedOff, unsubscribeAt } from './reminders.ts'
import { unfinishedOf } from './section-names.ts'
import type { Site } from './site.ts'
import { wallAt } from './times.ts'
import { opensIt } from './usable.ts'
import { isWaiting, takenBackOf } from './waiting-notice.ts'
import { isWordless } from './year/asking.ts'

/**
 * What everybody a meeting is of is told about it, and who that is. It is
 * written as it goes, from the meeting as it is by then; and the page that has
 * the notice before it is sent shows this very one.
 *
 * An email can be read by whoever looks after deliveries. It has what is on the
 * agenda, as a notice does, and nothing of what is in the files, or of who
 * can't come.
 */

const LOCALE: LanguageTag = DEFAULT_LANGUAGE

interface Writing extends Around {
  whole: WholeMeeting
  name: string
  /** Where a page is, whole. */
  at: (path: string) => string
  /** What the meetings before it decided that nothing carries out yet, in a sentence for each. */
  left?: readonly string[]
  /** What can be voted on from home, each as the agenda calls it. */
  atHome?: readonly string[]
  /** In the reminder to somebody who can open the place: whether nobody else can. */
  opens?: { alone: boolean }
}

/** At the foot of a notice and a reminder: what whoever can't come can do. */
const notesOf = async ({ whole: { meeting }, timeZone, atHome = [] }: Writing): Promise<string[]> => {
  const words = { locale: LOCALE }
  const what = new Intl.ListFormat(LOCALE).format(await Promise.all(atHome.map((title) => Locale.VoteAtHomeWhat.text({ title }, words))))
  return [await Locale.CannotCome.text({}, words), ...(atHome.length > 0 ? [await Locale.VoteAtHome.text({ what, date: { value: meeting.startsAt, timeZone } }, words)] : [])]
}

const agendaOf = async ({ whole, at, left = [], ...around }: Writing, hasPrinted: boolean): Promise<NoticeProps['agenda']> => {
  const words = { locale: LOCALE }
  const { sections, items, files } = whole
  const unfinished = unfinishedOf(sections)
  const parts = await Promise.all(
    inSections(sections, items.filter(({ state }) => state === 'on')).map(async ({ section, items: its }) => ({
      ...(section ? { name: section.name } : {}),
      ...(section && section === unfinished && left.length > 0 ? { left } : {}),
      items: await Promise.all(
        its.map(async (item) => {
          // What has no words to vote on by now is there to be talked about.
          const { title, motion, notes, changes, isNamed, from, since, parts: each, policies } = await itemInWords(isWordless(item) ? { ...item, kind: 'report' } : item, around)
          const byWhom = (await Promise.all(each.map(async ({ name, lines }) => (name ? [await Locale.PartInLine.text({ name, lines: lines.map(({ says }) => says).join('; ') }, words)] : lines.map(({ says }) => says))))).flat()
          const besides = [...(item.kind === 'minutes' ? changes : notes.length + changes.length > 0 ? [[...notes, ...changes].join(' ')] : []), ...byWhom]
          const itsYear = await Promise.all(policies.map(({ title: policy }) => Locale.FromPolicy.text({ policy }, words)))
          const attached = (await attachedTo(item, files, around))?.list ?? []
          return { title, ...(motion && each.length === 0 ? { motion } : {}), ...(besides.length > 0 ? { blanks: besides } : {}), notes: [isNamed ? null : from, since, ...itsYear].filter((note) => note !== null), attached: attached.map(({ name, after, to }) => ({ name, after, url: at(to) })) }
        })
      ),
    }))
  )
  const [label, attached, empty, note, printed] = await Promise.all([Locale.LabelAgenda.text({}, words), Locale.LabelAttached.text({}, words), Locale.AgendaEmpty.text({}, words), Locale.AgendaOnPage.text({}, words), Locale.AgendaAttached.text({}, words)])
  return { label, parts, ...(unfinished || left.length === 0 ? {} : { left }), attached, empty, note: hasPrinted ? `${note} ${printed}` : note }
}

const factsOf = async ({ whole: { meeting, at: there }, locale, timeZone }: Writing, { isNew = false }: { /** It is what tells them of a new purpose, if there is one. */ isNew?: boolean } = {}) => {
  const words = { locale: LOCALE }
  const { joinUrl, kind } = meeting
  const purpose = isNew ? meeting.purpose : purposeOf(meeting)
  const place = await whereOf(meeting, words)
  const [when, where, call, what] = await Promise.all([Locale.LabelWhen.text({}, words), Locale.LabelWhere.text({}, words), Locale.LabelCall.text({}, words), Locale.LabelPurpose.text({}, words)])
  return [
    { label: when, value: whenOf(meeting, { locale, timeZone }) },
    ...(place ? [{ label: where, value: place }] : []),
    // To somebody who was going there. Nobody goes to one that was called off.
    ...(there && isToCome(meeting.state) ? await placeInWords(there, words) : []),
    ...(joinUrl ? [{ label: call, value: new URL(joinUrl).host, href: joinUrl }] : []),
    ...(kind === 'special' && purpose ? [{ label: what, value: purpose }] : []),
  ]
}

const calendarOf = async ({ whole: { meeting }, at, timeZone }: Writing): Promise<NoticeProps['calendar']> => {
  const words = { locale: LOCALE }
  const [google, outlook, file] = await Promise.all([Locale.CalendarGoogle.text({}, words), Locale.CalendarOutlook.text({}, words), Locale.CalendarFile.text({}, words)])
  const { code } = meeting
  return { event: await calendarEntry(meeting, { locale: LOCALE, timeZone }, at(`/${code}`)), google, outlook, file, fileHref: at(`/calendar/${code}.ics`) }
}

/** Another day, another hour, or another length: what it is, and what it was. */
const whenChanged = ({ startsAt, endsAt }: Told, now: Told, { locale, timeZone }: Reading): Promise<string>[] => {
  const words = { locale }
  const at = (one: Told['startsAt']) => ({ value: new Date(one), timeZone })
  const [was, is] = [startsAt, now.startsAt].map((one) => wallAt(new Date(one), timeZone))
  const lasts = (one: Pick<Told, 'startsAt' | 'endsAt'>) => new Date(one.endsAt).getTime() - new Date(one.startsAt).getTime()
  const starts = { now: at(now.startsAt), before: at(startsAt) }
  return [
    ...(was.day !== is.day ? [(was.time === is.time ? Locale.ChangedDay : Locale.ChangedDayAndTime).text(starts, words)] : was.time !== is.time ? [Locale.ChangedStart.text(starts, words)] : []),
    ...(lasts({ startsAt, endsAt }) === lasts(now) ? [] : [Locale.ChangedEnd.text({ now: at(now.endsAt), before: at(endsAt) }, words)]),
  ]
}

/** What is different from what was said before, each as a part of one sentence: see `inOne`. `isSought` where nobody knows where it is now. */
export const whatChanged = async (before: Told, now: Told, { locale, timeZone }: Reading, { isSought = false, of }: { isSought?: boolean; /** The meeting, for what it is called. */ of?: Meeting } = {}): Promise<string[]> => {
  const words = { locale }
  const named = (title: string | null) => nameOfMeeting({ ...of!, title }, { locale })
  const lines = whenChanged(before, now, { locale, timeZone })
  if (before.place !== now.place) {
    if (!before.place) lines.push(Locale.ChangedPlaceFirst.text({ now: now.place! }, words))
    else if (now.place) lines.push(Locale.ChangedPlace.text({ now: now.place, before: before.place }, words))
    else lines.push((isSought ? Locale.ChangedPlaceNotKnown : Locale.ChangedOnlyCall).text({ before: before.place }, words))
  }
  if (before.joinUrl !== now.joinUrl) lines.push((!before.joinUrl ? Locale.ChangedLinkFirst : now.joinUrl ? Locale.ChangedLink : Locale.ChangedNoCall).text({}, words))
  if (of && before.title !== undefined && before.title !== now.title) lines.push(Locale.ChangedName.text({ now: await named(now.title ?? null), before: await named(before.title) }, words))
  if (before.purpose !== undefined && before.purpose !== now.purpose) lines.push(before.purpose ? Locale.ChangedPurpose.text({ before: withoutEnd(before.purpose) }, words) : Locale.ChangedPurposeFirst.text({}, words))
  return Promise.all(lines)
}

/** The same of the drafts that read otherwise: each by what it is called. */
export const otherWords = async ({ drafts = [] }: Pick<Told, 'drafts'>, { whole: { items }, ...around }: { whole: Pick<WholeMeeting, 'items'> } & Around): Promise<string[]> =>
  Promise.all(items.filter(({ id }) => drafts.includes(id)).map(async (item) => Locale.ChangedDraft.text({ title: (await itemInWords(item, around)).title }, { locale: around.locale })))

/** All that is different in one sentence, to come after what says that this is it. */
export const inOne = async ([first, ...rest]: readonly string[], { locale }: Pick<Reading, 'locale'>): Promise<string> => {
  let changes = first
  for (const next of rest) changes = await Locale.ChangesBoth.text({ before: changes, next }, { locale })
  return Locale.Changes.text({ changes }, { locale })
}
const changedIn = async (lines: readonly string[]): Promise<Pick<Written, 'changed'>> => {
  const words = { locale: LOCALE }
  if (lines.length === 0) return {}
  return { changed: { title: await Locale.ChangedTitle.text({}, words), statusLabel: await Locale.StatusChanged.text({}, words), what: await inOne(lines, words) } }
}

/** The same of what a letter said that somebody was mailed: of when and where, what it is called and for, and what it is about. */
export const whatIsNew = async (before: NoticeSaid, whole: WholeMeeting, reading: Reading): Promise<string[]> => {
  const words = { locale: reading.locale }
  const { meeting } = whole
  const other = otherThan(before, saidOf(whole))
  return [
    ...(await whatChanged(before, toldOf(meeting), reading, { of: meeting })),
    ...(other.includes('agenda') ? [await Locale.ChangedAgenda.text({}, words)] : []),
  ]
}

/** To whoever has a letter of a notice that was taken back since: that this one is in its place, and what is new. It is in everybody's, as nobody here is told whose letter that was. */
const insteadOf = async ({ whole, locale, timeZone }: Writing): Promise<Pick<Written, 'changed'> & { lede: string[] }> => {
  const words = { locale: LOCALE }
  const mailed = takenBackOf(whole.mailings).filter(({ lettersMailed, said }) => lettersMailed > 0 && said !== null)
  if (mailed.length === 0) return { lede: [] }
  const lines = [...new Set((await Promise.all(mailed.map(({ said }) => whatIsNew(said!, whole, { locale, timeZone })))).flat())]
  // It was taken back for something that no letter says: whoever has one needs no other.
  if (lines.length === 0) return { lede: [] }
  return { lede: [await Locale.NoticeInstead.text({}, words)], ...(await changedIn(lines)) }
}

/** Of all but the minutes, which are not about a meeting to come: see `minutes/mailing.tsx`. */
export type NoticeKind = Exclude<MailingKind, 'minutes'>
const WRITTEN: Record<NoticeKind, (writing: Writing, before: Told | null, hasPrinted: boolean) => Promise<Said>> = {
  notice: async (writing, _, hasPrinted) => {
    const words = { locale: LOCALE }
    const { whole, name, at, timeZone } = writing
    const { meeting } = whole
    const heading = await Locale.NoticeSubject.text({ name, date: { value: meeting.startsAt, timeZone } }, words)
    const { lede, ...instead } = await insteadOf(writing)
    return {
      subject: heading,
      heading,
      lede: [await (meeting.kind === 'special' ? Locale.NoticeLedeSpecial : Locale.NoticeLede).text({}, words), ...lede],
      ...instead,
      facts: await factsOf(writing),
      calendar: await calendarOf(writing),
      // A special meeting has its purpose, and may have nothing else.
      ...(meeting.kind === 'special' && !whole.items.some(({ state }) => state === 'on') ? {} : { agenda: await agendaOf(writing, hasPrinted) }),
      link: { url: at(`/${meeting.code}`), label: await Locale.OpenTheMeeting.text({}, words) },
      notes: await notesOf(writing),
    }
  },
  // The very same, a little later.
  'notice-besides': (...asked) => WRITTEN.notice(...asked),
  correction: async (writing, before, hasPrinted) => {
    const words = { locale: LOCALE }
    const { whole, name, timeZone, locale } = writing
    const { changed: _, ...notice } = await WRITTEN.notice(writing, null, hasPrinted)
    const lines = before ? [...(await whatChanged(before, toldOf(whole.meeting), { locale, timeZone }, { of: whole.meeting })), ...(await otherWords(before, writing))] : []
    return {
      ...notice,
      facts: await factsOf(writing, { isNew: true }),
      subject: await Locale.CorrectionSubject.text({ name, date: { value: whole.meeting.startsAt, timeZone } }, words),
      lede: [await Locale.CorrectionLede.text({}, words)],
      ...(await changedIn(lines)),
    }
  },
  cancellation: async (writing) => {
    const words = { locale: LOCALE }
    const { whole, name, at, timeZone } = writing
    const { meeting, items } = whole
    const date = { value: meeting.startsAt, timeZone }
    const isCarried = meeting.kind !== 'special' && items.some(({ state }) => state === 'on')
    const subject = await Locale.CancellationSubject.text({ name, date }, words)
    return {
      subject,
      heading: subject,
      lede: [await Locale.CancellationLede.text({}, words), ...(meeting.cancelledBecause ? [meeting.cancelledBecause] : []), ...(isCarried ? [await Locale.CancellationAgenda.text({}, words)] : [])],
      facts: await factsOf(writing),
      link: { url: at(`/${meeting.code}`), label: await Locale.OpenTheMeeting.text({}, words) },
      notes: [],
    }
  },
  reminder: async (writing) => {
    const words = { locale: LOCALE }
    const { whole, name, at, timeZone, opens } = writing
    const { meeting } = whole
    const date = { value: meeting.startsAt, timeZone }
    const place = opens && whole.at && inSentence(whole.at.name, words)
    return {
      subject: await Locale.ReminderSubject.text({ name, date }, words),
      heading: await Locale.NoticeSubject.text({ name, date }, words),
      lede: [...(place ? [await (opens.alone ? Locale.OpensAlone : Locale.OpensToo).text({ place }, words)] : []), await Locale.ReminderLede.text({}, words)],
      facts: await factsOf(writing),
      calendar: await calendarOf(writing),
      link: { url: at(`/${meeting.code}`), label: await Locale.OpenTheMeeting.text({}, words) },
      notes: await notesOf(writing),
      off: { text: await Locale.ReminderOff.text({}, words), link: { url: at('/reminders'), label: await Locale.ReminderTurnOff.text({}, words) } },
    }
  },
}

/** How each goes: only the reminder can be turned off. */
const AS: Record<NoticeKind, Pick<Email, 'category' | 'tags'>> = {
  notice: { category: 'Required', tags: ['Notice'] },
  'notice-besides': { category: 'Required', tags: ['Notice'] },
  correction: { category: 'Required', tags: ['Correction'] },
  cancellation: { category: 'Required', tags: ['Cancellation'] },
  reminder: { category: 'AtOnce', tags: ['Reminder'] },
}

/** Which of them have the agenda in them. */
const HAS_AGENDA: ReadonlySet<NoticeKind> = new Set(['notice', 'notice-besides', 'correction'])

/** One of them about a meeting as it is now, before anybody is told: for the page that has it to be read. */
export const written = async (site: Site, whole: WholeMeeting, what: NoticeKind, { before = null, hasPrinted = false, opens }: { before?: Told | null; hasPrinted?: boolean; opens?: Writing['opens'] } = {}): Promise<{ subject: string; html: string; text: string }> => {
  const { meeting, timeZone, items, attendees } = whole
  const name = await nameOfMeeting(meeting, { locale: LOCALE })
  const hasAgenda = HAS_AGENDA.has(what)
  const [dates, days, left, suggested] = await Promise.all([datesOf(site.tenant, items.map(({ minutesOf }) => minutesOf)), hasAgenda ? daysOf(site, items, { asSent: true }) : undefined, hasAgenda ? leftInWords(site, meeting, { locale: LOCALE, timeZone }) : [], hasAgenda ? suggestedOn(site, items, LOCALE) : undefined])
  const around = { dates, names: namesAt(attendees), locale: LOCALE, timeZone, body: meeting.body, bodyName: meeting.bodyName }
  const atHome = what === 'cancellation' ? [] : await Promise.all((await votableAtHome(site, items)).map(async (item) => (await itemInWords(item, around)).title))
  const said = await WRITTEN[what]({ whole, atHome, name, at: pagesOf(site), locale: LOCALE, timeZone, dates, days, suggested, names: namesAt(attendees), body: meeting.body, bodyName: meeting.bodyName, stands: whole.standing, filled: whole.filled, left, ...(opens ? { opens } : {}) }, before, hasPrinted)
  return noticeEmail(site, said)
}

/** What fits in one request, beside the email itself: see `MOST_AT_A_TIME`. */
const MOST_ATTACHED = 2.9 * 1024 * 1024
const PDF = 'application/pdf'

/** The agenda, printed, and what is read beside it that is a PDF, as far as there is room. The rest is a link away. */
const filesWith = async ({ meeting, timeZone, files, items }: WholeMeeting, printed: string | null): Promise<NonNullable<Email['files']>> => {
  const attached: NonNullable<Email['files']> = []
  if (!printed) return attached
  let room = MOST_ATTACHED
  const add = (name: string, content: Uint8Array) => {
    attached.push({ name, contentType: PDF, content })
    room -= content.length
  }
  add(await Locale.AgendaFile.text({ day: wallAt(meeting.startsAt, timeZone).day }, { locale: LOCALE }), await keptAt(printed))
  const isRead = ({ item, type }: File) => type === PDF && items.some(({ id, state }) => id === item && state === 'on')
  for (const file of files.filter(isRead)) {
    // As many as an email can have.
    if (file.size <= room && attached.length < 10) add(file.name, await keptAt(file.key))
  }
  return attached
}

const isTimeFor = (what: NoticeKind, state: MeetingState): boolean => state === (what === 'cancellation' ? 'cancelled' : 'noticed')

export interface ToMany {
  email: Email
  to: ToOne[]
}

/** What is to be sent now, or handed in for its time, and to whom; undefined where there is nothing to say any more. `apart` is a reminder with another word in it, for whoever can open the place. */
export const mailingFor = async (site: Site, row: Pick<Row, 'id' | 'meeting' | 'what' | 'before' | 'printed' | 'goesAt' | 'whom'>): Promise<(ToMany & { apart?: ToMany }) | undefined> => {
  const { tenant } = site
  const { what } = row
  const whole = await wholeMeeting(tenant, row.meeting)
  if (what === 'minutes') return whole && minutesFor(site, row.id, whole)
  if (!whole || !(isTimeFor(what, whole.meeting.state) || (row.goesAt !== null && isWaiting(whole.meeting)))) return undefined
  const isReminder = what === 'reminder'
  const there = row.whom ?? whole.attendees.filter(({ account, said }) => account !== null && !(isReminder && said === 'cannot')).map(({ account }) => account!)
  const off = isReminder ? await turnedOff(tenant, there) : new Set<string>()
  const all = await Promise.all(there.filter((account) => !off.has(account)).map(async (account) => ({ account, ...(isReminder ? { who: await tokenFor(tenant, account) } : {}) })))
  const files = await filesWith(whole, row.printed)
  const mailing = async (to: ToOne[], opens?: Writing['opens']): Promise<ToMany> => {
    const said = await written(site, whole, what, { before: row.before, hasPrinted: files.length > 0, opens })
    return { email: { from: { mailbox: 'notices' }, ...said, ...AS[what], ...(files.length > 0 ? { files } : {}), ...(isReminder ? { unsubscribe: unsubscribeAt(site) } : {}) }, to }
  }
  const openers = isReminder ? await openersOf(await db(), tenant, whole.meeting.placeId) : []
  const opens = (account: string) => opensIt({ openers }, account, { people: whole.attendees, isKnown: true })
  const apart = all.filter(({ account }) => opens(account) !== undefined)
  if (apart.length === 0) return mailing(all)
  return { ...(await mailing(all.filter((one) => !apart.includes(one)))), apart: await mailing(apart, opens(apart[0].account)) }
}
