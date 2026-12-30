'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { after } from 'next/server'
import { act, NotTaken, orderingOf, type Acting } from '@fairgarden/meetings/lib/acting'
import { wholePrint } from '@fairgarden/meetings/lib/agenda-print'
import { href, type Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { keepMailing } from '@fairgarden/meetings/lib/mailings'
import { NotDone, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { becameLate, STOOD, whyNotAt } from '@fairgarden/meetings/lib/notice-times'
import { changeWhen, printAndSend, scheduleNotice, sendCorrection, sendItNow, sendNotice, sendToJoined, takeBackNotice } from '@fairgarden/meetings/lib/notices'
import type { Site } from '@fairgarden/meetings/lib/site'
import { instantAt, isDay, isTime } from '@fairgarden/meetings/lib/times'
import { tryAgain } from '@fairgarden/meetings/lib/unsent'

const PAGE = (code: string) => `/${code}/notice`

/** Something the meeting has to have first is not there. */
const orMissing = (error: unknown): never => {
  throw error instanceof NotDone && error.why === 'wrong' ? new NotTaken('is-missing') : error
}

/** What goes with it is printed as whoever pressed the button sees it. */
const printerOf = async ({ site, place }: Acting, code: string) => {
  const asked = { headers: new Headers(await headers()) }
  return () => wholePrint(site, place, code, asked)
}

/** It goes at once, and what goes with it is printed once they have their answer. */
const goes = async (acting: Acting, code: string, send: (site: Site, code: string, who: Acting['who']) => Promise<string | undefined>) => {
  const { site, who } = acting
  const mailing = await send(site, code, who).catch(orMissing)
  if (!mailing) return
  const print = await printerOf(acting, code)
  after(async () => {
    if (await printAndSend(site, mailing, print)) await keepMailing(site)
  })
}

/** The time in a form, where the notice can go then: by the clock where the organization is, and early enough by its documents. */
const timeIn = async ({ site }: Acting, code: string, form: FormData): Promise<Date> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole) throw new NotDone('gone')
  const { meeting, timeZone } = whole
  const [day, time] = [form.get('day'), form.get('time')]
  if (!isDay(day) || !isTime(time)) throw new NotTaken({ ...(isDay(day) ? {} : { day: 'needs-day' }), ...(isTime(time) ? {} : { time: 'needs-time' }) })
  const goesAt = instantAt({ day, time }, timeZone)
  const wrong = await whyNotAt(site, meeting, goesAt, timeZone)
  if (wrong) throw new NotTaken(wrong)
  return goesAt
}

/** Whoever has the page open from before it was late is told so once, and has a page that says it too. Then it is for them. */
const orLateSince = async ({ site, place }: Acting, code: string, form: FormData): Promise<void> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole || !becameLate(form.get(STOOD), whole.meeting, whole.timeZone)) return
  revalidatePath(href(PAGE(code), place), 'layout')
  throw new NotTaken('late-since')
}

export async function send(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await orLateSince(acting, code, form)
    if (form.get('when') !== 'day') return goes(acting, code, sendNotice)
    const goesAt = await timeIn(acting, code, form)
    // Whoever scheduled it hears whether it is: so it is printed, and handed in, before they have their answer.
    await scheduleNotice(acting.site, code, acting.who, goesAt, await printerOf(acting, code)).catch((error: unknown) => {
      // That service may have it all the same, and then it is to be taken back before it goes.
      after(() => keepMailing(acting.site))
      return orMissing(error)
    })
  })
}
export async function correct(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, (acting) => goes(acting, code, sendCorrection))
}

/** What the service that delivers it has not taken, once more. */
export async function tryIt(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async ({ site, who }) => {
    await tryAgain(site, code, who)
    after(() => keepMailing(site))
  })
}

/** The notice that went, to whoever joined since. */
export async function sendToThem(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, ({ site, who }) => sendToJoined(site, code, who))
}

/** The same notice, at another time. */
export async function moveIt(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => changeWhen(acting.site, code, acting.who, await timeIn(acting, code, form)))
}
export async function sendNow(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, ({ site, who }) => sendItNow(site, code, who))
}

/** Have it not go: on its own page, or on that of the agenda, for whoever may put that in order. */
export async function takeItBack(place: Place, code: string, from: 'notice' | 'agenda', _before: Answer, form: FormData): Promise<Answer> {
  return act(place, from === 'agenda' ? `/${code}/agenda` : PAGE(code), form, async (acting) => takeBackNotice(acting.site, code, acting.who, from === 'agenda' ? await orderingOf(acting, code) : undefined))
}
