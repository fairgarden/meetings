'use server'

import { act, atWhere, NotTaken } from '@fairgarden/meetings/lib/acting'
import { isBodyRef } from '@fairgarden/meetings/lib/bodies'
import { lineIn, oneOf } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { kindsOf, MOST, saidIn } from '@fairgarden/meetings/lib/meeting-forms'
import { NotDone, scheduleMeeting, timeZoneOf } from '@fairgarden/meetings/lib/meetings'
import { whereIn } from '@fairgarden/meetings/lib/place-forms'
import { askAboutSeason } from '@fairgarden/meetings/lib/season'
import { instantAt, isDay, isTime, timeZoneIn, type Wall } from '@fairgarden/meetings/lib/times'

/** One of the days that were offered, as it was; or another, typed in. */
const whenIn = (form: FormData): Partial<Wall> => {
  const [day, time] = String(form.get('when') ?? 'other').split('T')
  if (isDay(day) && isTime(time)) return { day, time }
  const [typedDay, typedTime] = [form.get('day'), form.get('time')]
  return { ...(isDay(typedDay) ? { day: typedDay } : {}), ...(isTime(typedTime) ? { time: typedTime } : {}) }
}

/** Schedule a meeting of a body, and go on to its page. */
export async function schedule(place: Place, body: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/new/${String(body).replace(':', '/')}`, form, async ({ site, who }) => {
    if (!isBodyRef(body)) throw new NotDone('wrong')
    const kind = oneOf(form, 'kind', kindsOf(body)) ?? 'regular'
    const { day, time } = whenIn(form)
    const purpose = kind === 'special' ? lineIn(form, 'purpose', MOST.purpose) : null
    const { title, joinUrl, lasts } = saidIn(form)
    const known = await timeZoneOf(site.tenant)
    const timeZone = known ?? timeZoneIn(lineIn(form, 'zone', 100) ?? '')
    const wrong = {
      ...(kind === 'special' && !purpose ? { purpose: 'needs-purpose' } : {}),
      ...(day ? {} : { day: 'needs-day' }),
      ...(time ? {} : { time: 'needs-time' }),
      ...(joinUrl === undefined ? { link: 'not-a-link' } : {}),
      ...(timeZone ? {} : { zone: 'needs-zone' }),
    }
    if (Object.keys(wrong).length > 0) throw new NotTaken(wrong)
    const at = { day: day!, time: time! }
    if (instantAt(at, timeZone!) <= new Date()) throw new NotTaken(form.has('day') && form.get('when') !== `${at.day}T${at.time}` ? { day: 'is-past' } : 'is-past')
    const asks = form.has('all-the-same') ? undefined : await askAboutSeason(site, { body, kind, day: at.day }, languageOf(place))
    if (asks) throw new NotTaken({ 'all-the-same': asks })
    const code = await atWhere(scheduleMeeting(site, who, { body, kind, title, purpose, at, lasts, where: whereIn(form), joinUrl: joinUrl ?? null, timeZone }))
    return { to: `/${code}` }
  })
}
