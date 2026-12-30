'use server'

import { headers } from 'next/headers'
import { after } from 'next/server'
import { act, NotTaken } from '@fairgarden/meetings/lib/acting'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { takeSummary } from '@fairgarden/meetings/lib/live/holding'
import { MOST as LONGEST } from '@fairgarden/meetings/lib/item-forms'
import { DEFAULT_LANGUAGE } from '@fairgarden/meetings/lib/languages'
import { meetingAt, NotDone, timeZoneOf, whoIs } from '@fairgarden/meetings/lib/meetings'
import { moveToCorrect, putForApproval } from '@fairgarden/meetings/lib/minutes/approved-where'
import { nameOfEdition, printAndSendMinutes, putIn, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { RIGHTS, type RightAs } from '@fairgarden/meetings/lib/minutes/kinds'
import { printMinutes } from '@fairgarden/meetings/lib/minutes/print'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { currentSession } from '@fairgarden/meetings/lib/session'
import { siteOf } from '@fairgarden/meetings/lib/site-request'
import { LocaleMinutes } from './_locales'

const PAGE = (code: string) => `/${code}/minutes/edit`
/** As much as a box holds. */
const MOST = 60_000

/** What somebody typed of one thing, where nothing on the page saves that as they go. */
export async function saveSummary(place: Place, code: string, item: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async ({ site, who }) => void (await takeSummary(site, code, who, item, { from: String(form.get('from') ?? '').slice(0, MOST), to: String(form.get('summary') ?? '').slice(0, MOST) })))
}

export async function include(place: Place, code: string, motion: string, is: boolean, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, ({ site, who }) => putIn(site, code, who, motion, is))
}

/** `from` is the page they look at them on: that of whoever writes them, or the minutes themselves. */
export async function right(place: Place, code: string, as: RightAs, from: 'edit' | 'read', _before: Answer, form: FormData): Promise<Answer> {
  return act(place, from === 'edit' ? PAGE(code) : `/${code}/minutes`, form, async ({ site, who }) => {
    if (!RIGHTS.includes(as)) throw new NotDone('wrong')
    await sayRight(site, code, who, as, String(form.get('digest') ?? ''))
  })
}

export async function send(place: Place, code: string, from: 'edit' | 'read', _before: Answer, form: FormData): Promise<Answer> {
  return act(place, from === 'edit' ? PAGE(code) : `/${code}/minutes`, form, async ({ site, who }) => {
    const sent = await sendDraft(site, code, who, String(form.get('digest') ?? ''))
    if (sent) {
      const asked = { headers: new Headers(await headers()) }
      const whole = await wholeMeeting(site.tenant, code)
      after(() => printAndSendMinutes(site, sent, (edition) => printMinutes(site, place, whole!, nameOfEdition(edition), asked)))
    }
    return { to: `/${code}/minutes` }
  })
}

/** Have them come up at a meeting of somebody else, where there is no next one of the same people. */
export async function approveAt(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async ({ site, who }) => void (await putForApproval(site, who, code, String(form.get('at') ?? ''))))
}

/** Something in minutes that are approved is wrong: a motion for the next meeting. */
export async function correctLater(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/minutes`, form, async ({ site, who }) => {
    const words = String(form.get('words') ?? '').trim().slice(0, LONGEST.note)
    if (!words) throw new NotTaken('needed')
    const [theirs, timeZone] = await Promise.all([meetingAt(site.tenant, code), timeZoneOf(site.tenant)])
    if (!theirs) throw new NotDone('gone')
    const motion = await LocaleMinutes.MotionCorrectMinutes.text({ date: { value: theirs.startedAt ?? theirs.startsAt, timeZone: timeZone ?? 'UTC' }, words }, { locale: DEFAULT_LANGUAGE })
    const { meeting } = await moveToCorrect(site, who, code, motion)
    return { to: `/${meeting}` }
  })
}
