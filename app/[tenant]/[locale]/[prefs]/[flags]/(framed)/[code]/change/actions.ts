'use server'

import { act, askedAt, atWhere, NotTaken, orToNotice } from '@fairgarden/meetings/lib/acting'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { accountIn, MOST, saidIn } from '@fairgarden/meetings/lib/meeting-forms'
import { addPerson, askNoticeAgain, changedSince, changeDetails, isPurposeTooLate, NotDone, removePerson, wholeMeeting, type Meeting } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import { whereIn } from '@fairgarden/meetings/lib/place-forms'
import { firstInTime, noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { askAboutSeason } from '@fairgarden/meetings/lib/season'
import { asDate, instantAt, isDay, isTime, monthIn, wallAt } from '@fairgarden/meetings/lib/times'
import { LocaleChange } from './_locales'

const PAGE = (code: string) => `/${code}/change`

/** Everybody was told already, and is to be told again of another day in time by the documents: until when that is, or that it is over, and what can be done. Each is asked about by its own name. */
const whenToTell = async (moved: Meeting, timeZone: string, place: Place): Promise<{ tell: string } | { late: string } | undefined> => {
  const by = asDate(noticeDueOn(moved, timeZone))
  const is = noticeDueIs(moved, timeZone)
  if (!moved.noticeInDocuments) return undefined
  const words = { locale: languageOf(place) }
  return is === 'late' ? { late: await LocaleChange.TellTooLate.text({ first: asDate(firstInTime(moved, timeZone)) }, words) } : { tell: await LocaleChange.TellBy.text({ by }, words) }
}
/** They were asked just that about the day in the form, and said yes. With a script nothing else comes back of what they typed. */
const hasSaidYes = ({ wrong }: Answer, form: FormData, asks: Readonly<Record<string, string>>): boolean => Object.entries(asks).every(([name, says]) => form.has(name) && wrong?.[name] === says)

/** When and where it is, what it is called, and who runs it. Where everybody was told something else, or was about to be, on to the page of the notice. */
export async function change(place: Place, code: string, before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    const { site, who } = acting
    await askNoticeAgain(site, code)
    const whole = await wholeMeeting(site.tenant, code)
    if (!whole) throw new NotDone('gone')
    const { meeting, attendees, timeZone } = whole
    const { title, joinUrl, lasts } = saidIn(form)
    const purpose = meeting.kind === 'special' ? lineIn(form, 'purpose', MOST.purpose) : meeting.purpose
    const [day, time] = [form.get('day'), form.get('time')]
    const chair = accountIn(form, 'chair', attendees, meeting.chair)
    const secretary = accountIn(form, 'secretary', attendees, meeting.secretary)
    const wrong = {
      ...(meeting.kind === 'special' && !purpose ? { purpose: 'needs-purpose' } : {}),
      ...(isDay(day) ? {} : { day: 'needs-day' }),
      ...(isTime(time) ? {} : { time: 'needs-time' }),
      ...(joinUrl === undefined ? { link: 'not-a-link' } : {}),
      ...(chair === undefined ? { chair: 'not-there' } : {}),
      ...(secretary === undefined ? { secretary: 'not-there' } : {}),
    }
    if (!isDay(day) || !isTime(time) || Object.keys(wrong).length > 0) throw new NotTaken(wrong)
    const at = { day, time }
    const startsAt = instantAt(at, timeZone)
    if (startsAt.getTime() !== meeting.startsAt.getTime() && startsAt <= new Date()) throw new NotTaken({ day: 'is-past' })
    const isOtherMonth = monthIn(day) !== monthIn(wallAt(meeting.startsAt, timeZone).day)
    const asksSeason = isOtherMonth && !form.has('all-the-same') ? await askAboutSeason(site, { body: meeting.body, kind: meeting.kind, day }, languageOf(place)) : undefined
    if (asksSeason) throw new NotTaken({ 'all-the-same': asksSeason })
    if (meeting.state === 'noticed') {
      const moved = { ...meeting, startsAt, purpose }
      if ((startsAt.getTime() !== meeting.startsAt.getTime() || purpose !== meeting.purpose) && isPurposeTooLate(moved, timeZone)) throw new NotTaken({ purpose: await LocaleChange.PurposeTooLate.text({ by: asDate(noticeDueOn(moved, timeZone)), first: asDate(firstInTime(moved, timeZone)) }, { locale: languageOf(place) }) })
      const asks = startsAt.getTime() === meeting.startsAt.getTime() ? undefined : await whenToTell(moved, timeZone, place)
      if (asks && !hasSaidYes(before, form, asks)) throw new NotTaken(asks)
    }
    return orToNotice(acting, code, async () => {
      await atWhere(changeDetails(site, code, who, { title, purpose, at, lasts, where: whereIn(form), joinUrl: joinUrl ?? null, chair: chair ?? null, secretary: secretary ?? null }))
      const now = await wholeMeeting(site.tenant, code)
      return { to: now?.meeting.state === 'noticed' && changedSince(now.meeting).length > 0 ? `/${code}/notice` : `/${code}` }
    })
  })
}

/** Somebody with no account, who is expected all the same. */
export async function expect(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async ({ site, who }) => {
    const name = lineIn(form, 'name', MOST.name)
    if (!name) throw new NotTaken({ name: 'needs-name' })
    await askedAt('another', addPerson(site, code, who, { name, votes: form.has('votes'), isAnother: form.has('another') }))
  })
}

export async function expectNoMore(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, ({ site, who }) => removePerson(site, code, who, id))
}

export async function cancel(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async ({ site, who }) => {
    await cancelMeeting(site, code, who, lineIn(form, 'because', MOST.because))
    return { to: `/${code}` }
  })
}
