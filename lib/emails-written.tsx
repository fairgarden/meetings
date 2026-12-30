import { stepsLeft } from './after-meeting.ts'
import { render } from 'react-email'
import { plainTextOptions } from '@fairgarden/design/email/email'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { Letter } from '@fairgarden/meetings/emails/Letter'
import { db } from './db.ts'
import { leftOf } from './decisions/left.ts'
import type { Email } from './delivering.ts'
import type { Row } from './emails.ts'
import { href } from './href.ts'
import { inSentence, inTheirWords, itemInWords, nameOfMeeting, namesAt, whenOf, whoInSentence } from './in-words.ts'
import { isToCome } from './kinds.ts'
import { heldAt as meetingHeldAt } from './live/holding.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from './languages.ts'
import { changedSince, datesOf, meetingAt, timeZoneOf, wholeMeeting, type Item, type Meeting } from './meetings.ts'
import { capital, ended } from './motion-words.ts'
import { bookingsOf, isPlaceOpen, namesOfPlaces, toTell } from './placing.ts'
import { minutesDueOn, minutesRules } from './minutes/due.ts'
import { draftOf, draftsSent, keptOf, rightNow } from './minutes/keeping.ts'
import { isToGoAgain } from './notices.ts'
import { tellOf } from './opening.ts'
import { noticeDueIs, noticeDueOn } from './planned-ahead.ts'
import { askedOne, askedTogether, asTheyHaveIt } from './referrals/asked.ts'
import { taskInWords } from './referrals/in-words.ts'
import { scheduledAfter } from './referrals/days.ts'
import { closesOn, isAnswered, type Referral } from './referrals/linking.ts'
import { bookersOf, isByYear } from './rights.ts'
import { brandOf } from './site-brand.ts'
import type { Site } from './site.ts'
import { asDate, instantAt, wallAt } from './times.ts'
import { isWaiting, takenBackOf } from './waiting-notice.ts'
import { isWordless } from './year/asking.ts'
import { isOpenToYear } from './year/touched.ts'

/**
 * What each email this service sends says. How it looks is in `emails/`, made
 * of the design system's email components.
 *
 * Whoever looks after deliveries can read every one of them, and they may be
 * nobody who may know the rest. What an email leads to says that.
 */

export interface Written {
  subject: string
  /** What its first line says: an inbox shows that too. */
  paragraphs: string[]
  /** A page of this app's, and what the button to it says. */
  leads: { to: string; label: string }
  as: Pick<Email, 'category' | 'readBy' | 'expiresAt' | 'tags'> & { mailbox: string; digest?: string }
}

/** What an email is written for: the site by its name, and the language it is in. */
export interface Writing {
  site: Site
  name: string
  words: { locale: LanguageTag }
}

/** Says what an email about something says; undefined where it is not so any more, and there is nothing to send. */
export type Writer = (row: Pick<Row, 'sub' | 'about'>, writing: Writing) => Promise<Written | undefined>

/** The meeting something is about, as long as it is still to be held, with what is needed to write of it. */
const toCome = async ({ tenant }: Site, code: unknown, { locale }: Writing['words']) => {
  const whole = await wholeMeeting(tenant, String(code))
  if (!whole || !isToCome(whole.meeting.state) || whole.meeting.startsAt < new Date()) return undefined
  const { meeting, timeZone, items, attendees } = whole
  const around = { locale, timeZone, dates: await datesOf(tenant, items.map(({ minutesOf }) => minutesOf)), names: namesAt(attendees), body: meeting.body, bodyName: meeting.bodyName }
  return { ...whole, around, name: await nameOfMeeting(meeting, { locale }), date: { value: meeting.startsAt, timeZone } }
}
const NOTICES = { mailbox: 'notices' }
type Found = NonNullable<Awaited<ReturnType<typeof toCome>>>

/** The same, for whoever books its place, as long as that is still to do. */
const toBook = async (site: Site, sub: string, code: unknown, words: Writing['words']) => {
  const found = await toCome(site, code, words)
  return found && isPlaceOpen(found.meeting) && bookersOf(found.meeting).includes(sub) ? found : undefined
}
/** By when it is to be done: the notice waits for it, or has gone and is to be corrected. */
const bookedBy = async ({ meeting, timeZone }: Found, words: Writing['words']) =>
  meeting.state === 'noticed' ? Locale.PlaceToBookCorrected.text({}, words) : Locale.PlaceToBookBy.text({ by: { value: instantAt({ day: noticeDueOn(meeting, timeZone), time: '12:00' }, timeZone), timeZone } }, words)
const heldAt = async ({ meeting, timeZone }: Found, words: Writing['words']) => Locale.NoticeDueWhen.text({ meeting: whenOf(meeting, { ...words, timeZone }) }, words)
/** What a place that something is about is called. No email has more of one than that and its address: whom to ask there is on a page. */
const placeCalled = async ({ tenant }: Site, id: unknown) => (await namesOfPlaces(await db(), tenant, [String(id)])).get(String(id))
/** To whoever keeps the minutes, as long as they do. */
const toSecretary = async (site: Site, sub: string, { code, place }: Row['about'], words: Writing['words']) => {
  const [found, called] = await Promise.all([toCome(site, code, words), placeCalled(site, place)])
  return found && called !== undefined && found.meeting.secretary === sub ? { ...found, called } : undefined
}

/** The last day for the notice, and whether that is over. */
const lastDay = ({ meeting, timeZone }: Pick<Found, 'meeting' | 'timeZone'>) => {
  const day = noticeDueOn(meeting, timeZone)
  return { by: { value: instantAt({ day, time: '12:00' }, timeZone), timeZone }, is: noticeDueIs(meeting, timeZone) }
}
/** To whoever books its place or sends its notice: nobody who can open that is coming, and what there is to do. */
const nobodyOpens = async (site: Site, { sub, about }: Pick<Row, 'sub' | 'about'>, words: Writing['words']) => {
  const [found, called] = await Promise.all([toCome(site, about.code, words), placeCalled(site, about.place)])
  // Somebody is by now, or it is somewhere else.
  if (!found || called === undefined || found.meeting.nobodyOpens?.place !== about.place || !tellOf(found.meeting).includes(sub)) return undefined
  const { meeting, timeZone, name } = found
  const was = isToGoAgain(found) ? takenBackOf(found.mailings).at(-1)!.goesAt : null
  const { by, is } = lastDay(found)
  const isTold = meeting.state === 'noticed'
  return {
    found,
    place: inSentence(called, words),
    paragraphs: [
      await Locale.NobodyOpensAbout.text({ name, meeting: whenOf(meeting, { ...words, timeZone }) }, words),
      await (isTold ? Locale.NobodyOpensTold.text({}, words) : was ? Locale.NobodyOpensBack.text({ was: { value: was, timeZone } }, words) : Locale.NobodyOpensWaits.text({}, words)),
      // Past what is usual alone nothing is late.
      ...(isTold || is === 'past-usual' ? [] : [await (is === 'late' ? Locale.NobodyOpensLate : Locale.NobodyOpensBy).text({ by }, words)]),
      await Locale.NobodyOpensWhat.text({}, words),
    ],
    leads: { to: `/${meeting.code}/place`, label: await Locale.SeeThePlace.text({}, words) },
    as: { ...NOTICES, tags: ['Place'] },
  }
}

/** Somebody who was nominated, or elected, as long as they have not answered. */
const toAnswer = async ({ tenant }: Site, { sub, about }: Pick<Row, 'sub' | 'about'>, isElected: boolean, words: Writing['words']) => {
  const [held, timeZone] = await Promise.all([meetingHeldAt(tenant, String(about.code)), timeZoneOf(tenant)])
  const one = held?.candidates.find(({ id }) => id === about.candidate)
  const election = held?.elections.find(({ id }) => id === one?.election)
  if (!held || !one || !election || one.account !== sub || one.withdrawn || held.meeting.state === 'cancelled') return undefined
  if (isElected ? one.round === null || one.takes !== null : one.round !== null || one.accepts !== null || one.mayServe === false || election.state === 'decided' || held.meeting.state === 'adjourned') return undefined
  const { meeting, attendees } = held
  return {
    position: election.title,
    by: one.fromCommittee ?? one.byName ?? (one.by ? (attendees.find(({ account }) => account === one.by)?.name ?? null) : null),
    meeting: { name: await nameOfMeeting(meeting, words), date: { value: meeting.startsAt, timeZone: timeZone ?? 'UTC' } },
    leads: { to: `/${meeting.code}/items/${election.id}`, label: await Locale.AnswerNow.text({}, words) },
    as: { ...NOTICES, tags: ['Election'] },
  }
}

/** What a committee is asked, as a list of what each of it is called: of work, each thing that is to be done. */
const askedFor = async (those: readonly { referral: Referral; item: Item }[], from: Meeting, { locale }: Writing['words'], timeZone: string): Promise<string[]> => {
  const around = { locale, timeZone, dates: new Map(), names: new Map<string, string>(), body: from.body, bodyName: from.bodyName }
  const each = await Promise.all(those.map(async ({ referral, item }) => (referral.tasks ? Promise.all(referral.tasks.filter(({ done }) => !done).map((task) => taskInWords(task, locale))) : [(await itemInWords(asTheyHaveIt(referral, item, from), around)).title])))
  return each.flat()
}
/** What there is to write about something that a committee was asked: who asked, when, and what. */
const askedWriting = async ({ tenant }: Site, from: Meeting, words: Writing['words']) => {
  const timeZone = (await timeZoneOf(tenant)) ?? 'UTC'
  return { timeZone, who: await whoInSentence(from, words.locale), date: { value: from.startedAt ?? from.startsAt, timeZone } }
}
/** What an email is of, where that is several things that one meeting asked of one committee, as its agenda has them: `about` has their ids. */
const thoseOf = async ({ tenant }: Site, ids: unknown) => (await Promise.all(String(ids).split(' ').map((id) => askedOne(tenant, id)))).flatMap((one) => one ?? []).sort((one, other) => one.item.position - other.item.position)
type Asking = NonNullable<Awaited<ReturnType<typeof askedOne>>>
/** The same for whoever hears of it instead of the committee, and where they see it: whoever added a draft has asked for that. */
const instead = async (site: Site, sub: string, those: readonly Asking[], words: Writing['words']) => {
  const [{ referral, item, from }] = those
  const { timeZone, who, date } = await askedWriting(site, from, words)
  const isDraft = referral.what === 'approval'
  const label = !isDraft ? Locale.SeeWhatWasSent : item.askedBy === sub ? Locale.SeeWhatYouAsked : Locale.SeeTheAgenda
  const isOne = those.length === 1 && (!isDraft || item.askedBy === sub)
  return { referral, who, date, titles: await askedFor(those, from, words, timeZone), leads: { to: isOne ? `/${from.code}/items/${item.id}` : isDraft ? `/${from.code}/agenda` : `/${from.code}`, label: await label.text({}, words) } }
}
const inQuotes = (titles: readonly string[], { locale }: Writing['words']): string => new Intl.ListFormat(locale).format(titles.map((title) => `“${title}”`))
const dayBy = (by: string | null) => ({ has: by ? ('yes' as const) : ('no' as const), by: asDate(by ?? '1970-01-01') })

/** Each by the name it goes by in `about.what`. */
export const WRITERS: Record<string, Writer> = {
  /** To whoever runs a meeting, or keeps its minutes: the last day to tell everybody is near. */
  'notice-due': async ({ sub, about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    if (!found || found.meeting.state !== 'planned' || isWaiting(found.meeting) || ![found.meeting.chair, found.meeting.secretary].includes(sub)) return undefined
    const { meeting, timeZone, name, at } = found
    const days = meeting.noticeDays
    const date = { value: instantAt({ day: noticeDueOn(meeting, timeZone), time: '12:00' }, timeZone), timeZone }
    return {
      subject: await Locale.NoticeDueSubject.text({ name, date }, words),
      paragraphs: [await heldAt(found, words), ...(isPlaceOpen(meeting) ? [await Locale.NoticeDuePlace.text({}, words)] : []), ...(meeting.nobodyOpens && at ? [await Locale.NoticeDueOpens.text({ place: inSentence(at.name, words) }, words)] : []), await (meeting.noticeInDocuments ? Locale.NoticeDueDocuments : Locale.NoticeDueUsual).text({ days }, words)],
      leads: { to: `/${meeting.code}/notice`, label: await Locale.SeeTheNotice.text({}, words) },
      as: { ...NOTICES, tags: ['Notice due'] },
    }
  },
  /** To whoever sends the notice: it was to go at a time, and somebody else changed what it says. */
  'notice-taken-back': async ({ sub, about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    // It has a time again by now, or has gone.
    if (!found || !isToGoAgain(found) || (found.meeting.secretary ?? found.meeting.chair) !== sub) return undefined
    const { meeting, timeZone, name, date } = found
    const { by, is } = lastDay(found)
    return {
      subject: await Locale.NoticeBackSubject.text({ name, date }, words),
      paragraphs: [await heldAt(found, words), await Locale.NoticeBack.text({ was: { value: new Date(String(about.was)), timeZone } }, words), await (isPlaceOpen(meeting) ? Locale.NoticeBackPlace.text({}, words) : is === 'past-usual' ? Locale.NoticeBackAny.text({}, words) : Locale.NoticeBackBy.text({ by }, words))],
      leads: { to: `/${meeting.code}/notice`, label: await Locale.SeeTheNotice.text({}, words) },
      as: { ...NOTICES, tags: ['Notice due'] },
    }
  },
  /** To whoever books its place: there is one to book, and why. */
  'place-to-book': async ({ sub, about }, { site, words }) => {
    const found = await toBook(site, sub, about.code, words)
    if (!found) return undefined
    const { meeting, name, date, at } = found
    const lost = about.why === 'lost' && about.place ? await placeCalled(site, about.place) : undefined
    const subject = { moved: Locale.PlaceToBookMovedSubject, lost: Locale.PlaceToBookLostSubject }[String(about.why)] ?? Locale.PlaceToBookSubject
    return {
      subject: await subject.text({ name, date }, words),
      paragraphs: [
        await heldAt(found, words),
        ...(about.why === 'moved' ? [await Locale.PlaceToBookMoved.text({}, words)] : []),
        ...(lost ? [await Locale.PlaceToBookLost.text({ place: lost }, words)] : []),
        await (at ? Locale.PlaceToBookFirst.text({ place: at.name }, words) : Locale.PlaceToBookNowhere.text({}, words)),
        await bookedBy(found, words),
      ],
      leads: { to: `/${meeting.code}/place`, label: await Locale.BookThePlace.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To the same, once more: the notice is due soon, and waits for it. */
  'place-due': async ({ sub, about }, { site, words }) => {
    const found = await toBook(site, sub, about.code, words)
    if (!found) return undefined
    const { meeting, name, date, at, timeZone } = found
    const asked = at && (await bookingsOf(await db(), site.tenant, [meeting.code])).find(({ place, state, askedAt }) => place === at.id && state === 'asked' && askedAt !== null)
    return {
      subject: await Locale.PlaceDueSubject.text({ name, date }, words),
      paragraphs: [await heldAt(found, words), ...(at && asked ? [await Locale.PlaceDueAsked.text({ place: at.name, since: { value: asked.askedAt!, timeZone } }, words)] : []), await bookedBy(found, words)],
      leads: { to: `/${meeting.code}/place`, label: await Locale.BookThePlace.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To the same: somebody keeps a room free for a meeting that is not there, or not held. */
  'place-to-tell': async ({ sub, about }, { site, words }) => {
    const whole = await wholeMeeting(site.tenant, String(about.code))
    if (!whole || whole.meeting.startsAt < new Date() || !bookersOf(whole.meeting).includes(sub)) return undefined
    const { meeting, timeZone } = whole
    const database = await db()
    const those = toTell(meeting, await bookingsOf(database, site.tenant, [meeting.code]))
    if (those.length === 0) return undefined
    const called = await namesOfPlaces(database, site.tenant, those.map(({ place }) => place))
    const [name, date] = [await nameOfMeeting(meeting, words), { value: meeting.startsAt, timeZone }]
    return {
      subject: await (meeting.state === 'cancelled' ? Locale.PlaceToTellCancelledSubject.text({ name, date }, words) : Locale.PlaceToTellSubject.text({ name }, words)),
      paragraphs: [...(await Promise.all([...called.values()].map((place) => Locale.PlaceToTellOne.text({ place }, words)))), await Locale.PlaceToTellNote.text({}, words)],
      leads: { to: `/${meeting.code}/place`, label: await Locale.SeeWhomToTell.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To whoever keeps the minutes: it is booked, and the notice can go. */
  'place-booked': async ({ sub, about }, { site, words }) => {
    const found = await toSecretary(site, sub, about, words)
    if (!found || isPlaceOpen(found.meeting) || found.meeting.placeId !== about.place) return undefined
    const { meeting, called, name, date } = found
    const isTold = meeting.state === 'noticed'
    return {
      subject: await Locale.PlaceBookedSubject.text({ place: called, name, date }, words),
      paragraphs: [await heldAt(found, words), await (!isTold ? Locale.PlaceBookedNotice : changedSince(meeting).length > 0 ? Locale.PlaceBookedCorrection : Locale.PlaceBookedOnly).text({}, words)],
      leads: { to: `/${meeting.code}/notice`, label: await Locale.SeeTheNotice.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To the same: every place has said no. */
  'place-none': async ({ sub, about }, { site, words }) => {
    const found = await toSecretary(site, sub, about, words)
    if (!found || found.meeting.placeIs !== 'sought') return undefined
    const { meeting, name, date } = found
    return {
      subject: await Locale.PlaceNoneSubject.text({ name, date }, words),
      paragraphs: [await heldAt(found, words), await Locale.PlaceNone.text({}, words), await Locale.PlaceNoneNote.text({}, words)],
      leads: { to: `/${meeting.code}/change`, label: await Locale.ChangeTheMeeting.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To the same: they had said yes, and it can't be there. */
  'place-lost': async ({ sub, about }, { site, words }) => {
    const found = await toSecretary(site, sub, about, words)
    if (!found || !isPlaceOpen(found.meeting)) return undefined
    const { meeting, called, name, date, timeZone } = found
    const was = isToGoAgain(found) ? takenBackOf(found.mailings).at(-1)!.goesAt : null
    return {
      subject: await Locale.PlaceLostSubject.text({ place: called, name, date }, words),
      paragraphs: [await heldAt(found, words), await Locale.PlaceLost.text({}, words), await (was ? Locale.PlaceLostBack.text({ was: { value: was, timeZone } }, words) : (meeting.state === 'noticed' ? Locale.PlaceLostNote : Locale.PlaceLostPlanned).text({}, words))],
      leads: { to: `/${meeting.code}`, label: await Locale.OpenTheMeeting.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To whoever books the place, and whoever sends the notice: nobody gets in. */
  'nobody-opens': async (row, { site, words }) => {
    const said = await nobodyOpens(site, row, words)
    if (!said) return undefined
    const { found, place, ...written } = said
    return { subject: await Locale.NobodyOpensSubject.text({ place, date: found.date }, words), ...written }
  },
  /** To the same, once more: the last day for the notice is the next, and it waits for that. */
  'nobody-opens-due': async (row, { site, words }) => {
    const said = await nobodyOpens(site, row, words)
    if (!said || said.found.meeting.state !== 'planned') return undefined
    const { found: _, place, ...written } = said
    return { subject: await Locale.NobodyOpensDueSubject.text({ place }, words), ...written }
  },
  /** To those of them who were told: somebody who can open it is coming. */
  'somebody-opens': async ({ sub, about }, { site, words }) => {
    const [found, called] = await Promise.all([toCome(site, about.code, words), placeCalled(site, about.place)])
    if (!found || called === undefined || found.meeting.nobodyOpens || found.meeting.placeId !== about.place || isPlaceOpen(found.meeting)) return undefined
    const { meeting, timeZone, name, date } = found
    const { by, is } = lastDay(found)
    const isPlanned = meeting.state === 'planned'
    return {
      subject: await Locale.SomebodyOpensSubject.text({ place: inSentence(called, words), date }, words),
      paragraphs: [
        await Locale.NobodyOpensAbout.text({ name, meeting: whenOf(meeting, { ...words, timeZone }) }, words),
        await (isToGoAgain(found) ? (is === 'past-usual' ? Locale.SomebodyOpensAgainAny.text({}, words) : (is === 'late' ? Locale.SomebodyOpensAgainLate : Locale.SomebodyOpensAgain).text({ by }, words)) : (isPlanned ? Locale.PlaceBookedNotice : Locale.PlaceBookedOnly).text({}, words)),
      ],
      // Whoever books may be somebody who is not to see the notice.
      leads: [meeting.chair, meeting.secretary].includes(sub) && isPlanned ? { to: `/${meeting.code}/notice`, label: await Locale.SeeTheNotice.text({}, words) } : { to: `/${meeting.code}/place`, label: await Locale.SeeThePlace.text({}, words) },
      as: { ...NOTICES, tags: ['Place'] },
    }
  },
  /** To whoever keeps the meeting: what was asked for within a few minutes. */
  'items-asked': async ({ sub, about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    if (!found) return undefined
    const { meeting, items, around, name, date } = found
    const since = new Date(String(about.since))
    const asked = items.filter(({ askedAt, askedBy, state, fromItem }) => askedAt >= since && askedBy !== sub && fromItem === null && (state === 'on' || state === 'asked' || state === 'waits'))
    if (asked.length === 0) return undefined
    const somebody = await Locale.AMember.text({}, words)
    const each = await Promise.all(asked.map(async (item) => Locale.ItemsAskedOne.text({ title: (await itemInWords(item, around)).title, name: around.names.get(item.askedBy) ?? somebody }, words)))
    const isClosed = asked.some(({ state }) => state === 'asked')
    return {
      subject: await Locale.ItemsAskedSubject.text({ count: asked.length }, words),
      paragraphs: [await Locale.ItemsAskedFor.text({ name, date }, words), ...each, await (isClosed ? Locale.ItemsAskedClosed : Locale.ItemsAskedNote).text({}, words)],
      leads: { to: `/${meeting.code}/agenda`, label: await Locale.SeeTheAgenda.text({}, words) },
      as: { ...NOTICES, tags: ['Agenda'] },
    }
  },
  /** To whoever was nominated by somebody else: whether they would serve. */
  nominated: async (row, { site, words }) => {
    const found = await toAnswer(site, row, false, words)
    if (!found) return undefined
    const { position, by, meeting, ...written } = found
    return {
      subject: await Locale.NominatedSubject.text({ position }, words),
      paragraphs: [await (by ? Locale.NominatedBy.text({ name: by, position }, words) : Locale.NominatedByNobody.text({ position }, words)), await Locale.NominatedVote.text(meeting, words), await Locale.NominatedAsk.text({}, words)],
      ...written,
    }
  },
  /** To whoever was elected and was not there. */
  elected: async (row, { site, words }) => {
    const found = await toAnswer(site, row, true, words)
    if (!found) return undefined
    const { position, by: _, meeting, ...written } = found
    return { subject: await Locale.ElectedSubject.text({ position }, words), paragraphs: [await Locale.ElectedAt.text(meeting, words), await Locale.ElectedAsk.text({}, words)], ...written }
  },
  /** To whoever ran a meeting, and whoever kept its minutes: a draft is to be sent, or was. */
  'minutes-due': async ({ sub, about }, { site, words }) => {
    const { tenant } = site
    const code = String(about.code)
    const [draft, sent, kept, { due }] = await Promise.all([draftOf(site, code), draftsSent(tenant, code), keptOf(tenant, code), minutesRules(site)])
    if (!draft || sent.length > 0 || kept?.approvedAt || due === null) return undefined
    const { meeting, timeZone, attendees } = draft.whole
    const { chair, secretary } = meeting
    if (![chair, secretary].includes(sub)) return undefined
    const day = minutesDueOn(meeting, due, timeZone)
    const today = wallAt(new Date(), timeZone).day
    const by = { value: instantAt({ day, time: '12:00' }, timeZone), timeZone }
    const right = rightNow(kept, draft.digest)
    const missing = (['chair', 'secretary'] as const).filter((as) => right[as] === null)
    // Once somebody has said it, whoever has not is what it waits for.
    const waitsFor = missing.length === 1 ? (missing[0] === 'chair' ? chair : secretary) : undefined
    const name = waitsFor ? (attendees.find(({ account }) => account === waitsFor)?.name ?? (await Locale.AMember.text({}, words))) : ''
    const what = missing.length === 0 ? Locale.MinutesDueSend.text({}, words) : waitsFor === undefined ? Locale.MinutesDueWrite.text({}, words) : waitsFor === sub ? Locale.MinutesDueMissingYou.text({}, words) : Locale.MinutesDueMissing.text({ name }, words)
    return {
      subject: await Locale.MinutesDueSubject.text({ name: await nameOfMeeting(meeting, words), date: { value: meeting.startedAt ?? meeting.startsAt, timeZone } }, words),
      paragraphs: [await (day < today ? Locale.MinutesDueWas.text({ by }, words) : day === today ? Locale.MinutesDueToday.text({}, words) : Locale.MinutesDueBy.text({ by }, words)), await what],
      leads: { to: `/${code}/minutes/edit`, label: await Locale.MinutesDueOpen.text({}, words) },
      as: { mailbox: 'minutes', tags: ['Minutes due'] },
    }
  },
  /** To the same two: something that comes after a meeting by itself has failed for hours. */
  'steps-left': async ({ about }, { site, words }) => {
    const code = String(about.code)
    const [meeting, timeZone, those] = await Promise.all([meetingAt(site.tenant, code), timeZoneOf(site.tenant), stepsLeft(site.tenant, code)])
    if (meeting?.state !== 'adjourned' || those.length === 0) return undefined
    return {
      subject: await Locale.StepsLeftSubject.text({ name: await nameOfMeeting(meeting, words), date: { value: meeting.startedAt ?? meeting.startsAt, timeZone: timeZone ?? 'UTC' } }, words),
      paragraphs: [...(await Promise.all(those.map((step) => Locale.StepsLeftWhat.text({ step }, words)))), await Locale.StepsLeftAgain.text({}, words)],
      leads: { to: `/${code}`, label: await Locale.StepsLeftSee.text({}, words) },
      as: { mailbox: 'minutes', tags: ['Meeting'] },
    }
  },
  /** To the same two, once a week: how much of what it decided still needs them, and which changes wait for an officer. Which it is, is on the page. */
  'decisions-left': async ({ sub, about }, { site, words }) => {
    const [meeting, timeZone] = await Promise.all([meetingAt(site.tenant, String(about.code)), timeZoneOf(site.tenant)])
    if (meeting?.state !== 'adjourned' || ![meeting.chair, meeting.secretary].includes(sub)) return undefined
    const { left, forOfficer } = await leftOf(site, meeting, words.locale)
    if (left + forOfficer === 0) return undefined
    const which = { name: await nameOfMeeting(meeting, words), date: { value: meeting.startedAt ?? meeting.startsAt, timeZone: timeZone ?? 'UTC' } }
    return {
      subject: left > 0 ? await Locale.DecisionsLeftSubject.text({ count: left, ...which }, words) : await Locale.ChangesLeftSubject.text({ count: forOfficer, ...which }, words),
      paragraphs: [
        ...(left > 0 ? [await Locale.DecisionsLeftWhat.text({}, words)] : []),
        ...(forOfficer > 0 ? [await Locale.ChangesLeftWhat.text({ count: forOfficer }, words)] : []),
        left > 0 ? await Locale.DecisionsLeftUntil.text({}, words) : await Locale.ChangesLeftUntil.text({ count: forOfficer }, words),
      ],
      leads: { to: `/${meeting.code}/decisions`, label: await Locale.DecisionsLeftOpen.text({}, words) },
      as: { mailbox: 'minutes', tags: ['Decisions'] },
    }
  },
  /** To everybody on a committee: what a meeting asked of it. */
  'sent-to-committee': async ({ about }, { site, words }) => {
    const { tenant } = site
    const found = await askedTogether(tenant, { code: String(about.code), body: String(about.body), as: String(about.as) })
    if (!found) return undefined
    const { from, those } = found
    const [{ referral: first }] = those
    const { what, name } = first
    const committee = inTheirWords(name, words.locale)
    const { timeZone, who, date } = await askedWriting(site, from, words)
    const titles = await askedFor(those, from, words, timeZone)
    const [theirs] = await scheduledAfter(await db(), tenant, first.body, new Date())
    const days = [...new Set(those.map(({ referral: { by } }) => by))]
    const until = dayBy(days.length === 1 ? days[0] : null)
    return {
      subject: await Locale.AskedSubject.text({ as: what, committee, who, title: titles[0], count: those.length }, words),
      paragraphs: [
        await Locale.AskedWhat.text({ as: what, committee: capital(committee, words.locale), who, date, ...until }, words),
        ...(what === 'work' || those.length > 1 || first.words ? await Promise.all(titles.map((title, nth) => (what !== 'work' && those[nth].referral.words ? Locale.AskedEachSays.text({ title, words: ended(those[nth].referral.words) }, words) : Locale.AskedEach.text({ title }, words)))) : []),
        await (theirs ? Locale.AskedOnTheirs.text({ date: { value: theirs.startsAt, timeZone } }, words) : Locale.AskedOnNone.text({ as: what }, words)),
      ],
      leads: those.length === 1 ? { to: `/asked/${first.id}`, label: await Locale.SeeWhatIsAsked.text({}, words) } : { to: '/', label: await Locale.SeeAllAsked.text({}, words) },
      as: { ...NOTICES, tags: ['Committee'] },
    }
  },
  /** To whoever heads it, once, as the day comes near and nothing was said. */
  'report-due': async ({ about }, { site, words }) => {
    const found = await askedOne(site.tenant, String(about.referral))
    if (!found || found.referral.endedAt || isAnswered(found.referral)) return undefined
    const { referral, item, from } = found
    const { what, name, by, id } = referral
    const { timeZone, who } = await askedWriting(site, from, words)
    const [title] = what === 'work' ? [''] : await askedFor([{ referral, item }], from, words, timeZone)
    const committee = inTheirWords(name, words.locale)
    return {
      subject: await Locale.ReportDueSubject.text({ as: what, title, committee }, words),
      paragraphs: [await Locale.ReportDueWhat.text({ as: what, who, committee, ...dayBy(by) }, words), await Locale.ReportDueHow.text({ as: what }, words)],
      leads: { to: `/asked/${id}`, label: await Locale.SeeWhatIsAsked.text({}, words) },
      as: { ...NOTICES, tags: ['Committee'] },
    }
  },
  /** To whoever ran the meeting that asked, and whoever added a draft that waits for it: nobody could be told of it. */
  'committee-missing': async ({ sub, about }, { site, words }) => {
    const those = (await thoseOf(site, about.referrals)).filter(({ referral }) => !referral.toldAt && !referral.endedAt)
    if (those.length === 0) return undefined
    const { referral, who, date, titles, leads } = await instead(site, sub, those, words)
    const facts = { as: referral.what, committee: inTheirWords(referral.name, words.locale), name: referral.name, why: referral.waits === 'no-head' ? ('head' as const) : ('committee' as const) }
    return {
      subject: await Locale.CommitteeMissingSubject.text(facts, words),
      paragraphs: [await Locale.CommitteeMissingSent.text({ ...facts, committee: capital(facts.committee, words.locale), sentTo: facts.committee, who, date, count: titles.length, titles: inQuotes(titles, words) }, words), await Locale.CommitteeMissingWaits.text(facts, words)],
      leads,
      as: { ...NOTICES, tags: ['Committee'] },
    }
  },
  /** The same once it has gone on as if there were somebody, and nobody heads them by the day it is wanted. */
  'nobody-answers': async ({ sub, about }, { site, words }) => {
    const those = (await thoseOf(site, about.referrals)).filter(({ referral }) => !referral.endedAt && !isAnswered(referral))
    if (those.length === 0) return undefined
    const { referral, who, date, titles, leads } = await instead(site, sub, those, words)
    const committee = inTheirWords(referral.name, words.locale)
    return {
      subject: await Locale.NobodyAnswersSubject.text({ committee }, words),
      paragraphs: [await Locale.NobodyAnswersWhat.text({ as: referral.what, committee, who, date, ...dayBy(referral.by), count: titles.length, titles: inQuotes(titles, words) }, words), await Locale.NobodyAnswersStays.text({}, words)],
      leads,
      as: { ...NOTICES, tags: ['Committee'] },
    }
  },
  /** To everybody on a committee that was told what it was asked, and is asked no more. */
  'taken-back': async ({ about }, { site, words }) => {
    // It can have been asked again since.
    const those = (await thoseOf(site, about.referrals)).filter(({ referral }) => referral.endedAt)
    if (those.length === 0) return undefined
    const [{ referral: first, from }] = those
    const { what, name } = first
    const committee = inTheirWords(name, words.locale)
    const { timeZone, who, date } = await askedWriting(site, from, words)
    const titles = await askedFor(those, from, words, timeZone)
    return {
      subject: await Locale.TakenBackSubject.text({ committee, title: titles[0], count: titles.length }, words),
      paragraphs: [await Locale.TakenBackWhat.text({ as: what, committee: capital(committee, words.locale), who, date }, words), ...(titles.length > 1 ? await Promise.all(titles.map((title) => Locale.AskedEach.text({ title }, words))) : [])],
      leads: those.length === 1 ? { to: `/asked/${first.id}`, label: await Locale.SeeWhatIsAsked.text({}, words) } : { to: '/', label: await Locale.SeeAllAsked.text({}, words) },
      as: { ...NOTICES, tags: ['Committee'] },
    }
  },
  /** To whoever added a draft that its committee had yet to approve as the agenda closed. */
  'not-approved': async ({ about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    const item = found?.items.find(({ id }) => id === about.item)
    if (!found || item?.state !== 'waits') return undefined
    const { meeting, around, name, date } = found
    const missing = (item.approvals ?? []).filter(({ met }) => !met).map((one) => one.name)
    if (missing.length === 0) return undefined
    const who = new Intl.ListFormat(words.locale).format(missing)
    return {
      subject: await Locale.NotApprovedSubject.text({ title: (await itemInWords(item, around)).title }, words),
      paragraphs: [await Locale.NotApprovedWhy.text({ who, name, date }, words), await Locale.NotApprovedNext.text({ who }, words), ...(item.wordForWord === false ? [await Locale.NotApprovedThere.text({}, words)] : [])],
      leads: { to: `/${meeting.code}/items/${item.id}`, label: await Locale.SeeWhatYouAsked.text({}, words) },
      as: { ...NOTICES, tags: ['Agenda'] },
    }
  },
  /** To whoever brings something by the year that has no words yet to vote on: what it is, and until when they can write them. */
  'year-asks': async ({ sub, about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    if (!found || !isOpenToYear(found.meeting)) return undefined
    const { meeting, items, around, date, timeZone } = found
    const those = items.filter((item) => isWordless(item) && item.year?.whom?.includes(sub))
    if (those.length === 0) return undefined
    const titles = await Promise.all(those.map(async (item) => (await itemInWords(item, around)).title))
    const what = inQuotes(titles, words)
    const policy = those.find(({ year }) => year?.policy)?.year?.policy?.title
    return {
      subject: await Locale.YearAsksSubject.text({ what }, words),
      paragraphs: [
        await Locale.YearAsks.text({ what, count: those.length, date, who: await whoInSentence(meeting, words.locale) }, words),
        await Locale.YearAsksBy.text({ by: { value: instantAt({ day: closesOn(meeting, timeZone), time: '12:00' }, timeZone), timeZone } }, words),
        ...(policy ? [await Locale.YearAsksWhy.text({ policy }, words)] : []),
      ],
      leads: { to: those.length === 1 ? `/${meeting.code}/items/${those[0].id}` : `/${meeting.code}`, label: await Locale.YearWrite.text({}, words) },
      as: { ...NOTICES, tags: ['Agenda'] },
    }
  },
  /** To whoever asked for something that the secretary or the chair left off the agenda. */
  'item-set-aside': async ({ about }, { site, words }) => {
    const found = await toCome(site, about.code, words)
    const item = found?.items.find(({ id }) => id === about.item)
    if (!found || item?.state !== 'aside') return undefined
    const { meeting, around, name, date } = found
    const { title } = await itemInWords(item, around)
    return {
      subject: await Locale.ItemAsideSubject.text({ title }, words),
      paragraphs: [await (isByYear(item) ? Locale.ItemAsideYear.text({ name, date, title }, words) : Locale.ItemAside.text({ name, date }, words)), ...(item.asideNote ? [await Locale.ItemAsideNote.text({ note: item.asideNote }, words)] : []), await Locale.ItemAsideWhatNow.text({}, words)],
      leads: { to: `/${meeting.code}/items/${item.id}`, label: await Locale.SeeWhatYouAsked.text({}, words) },
      as: { ...NOTICES, tags: ['Agenda'] },
    }
  },
}

/** A name that ends in a full stop, as “Inc.” does, has no other after it at the end of a sentence. */
const oneStop = (sentence: string): string => sentence.replace(/(?<!\.)\.(\u2069?)\.(?=\s|$)/g, '.$1')

/**
 * The email to send about something, or undefined where there is none to send
 * by now. What nothing here writes throws, and so waits: another release of
 * this service, running beside this one, may know it.
 */
export const emailFor = async (site: Site, row: Pick<Row, 'sub' | 'about'>): Promise<Email | undefined> => {
  const writer = Object.hasOwn(WRITERS, row.about.what) ? WRITERS[row.about.what] : undefined
  if (!writer) throw new Error(`Nothing here writes an email about ${row.about.what}`)
  const locale: LanguageTag = DEFAULT_LANGUAGE
  const place = { tenant: site.segment, locale }
  const name = (await brandOf(site, place))?.name ?? site.tenant
  const written = await writer(row, { site, name, words: { locale } })
  if (!written) return undefined
  const { subject, leads, as } = written
  const paragraphs = written.paragraphs.map(oneStop)
  const { mailbox, digest, ...others } = as
  const at = (path: string) => `${new URL(site.url).origin}${href(path, place)}`
  const url = at(leads.to)
  const letter = { site: { name, url: at('/') }, locale, heading: subject, paragraphs, link: { url, label: leads.label }, note: oneStop(await Locale.AnswerThis.text({ name }, { locale })) }
  return {
    from: { mailbox },
    subject,
    html: await render(<Letter {...letter} preview={paragraphs[0]} />),
    text: await render(<Letter {...letter} />, { plainText: true, htmlToTextOptions: plainTextOptions }),
    ...others,
    ...(digest ? { digest: { summary: digest, url } } : {}),
  }
}
