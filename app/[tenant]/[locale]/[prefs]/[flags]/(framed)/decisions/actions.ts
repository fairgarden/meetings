'use server'

import { act, NotTaken } from '@fairgarden/meetings/lib/acting'
import { agree, archive, askAgain, choose, decisionHere, doesOf, end, giveTo, goFurther, leave, settleAgainst } from '@fairgarden/meetings/lib/decisions/carrying'
import { choiceIn } from '@fairgarden/meetings/lib/decisions/choosing'
import { doerCalled } from '@fairgarden/meetings/lib/decisions/doers'
import { replaceWith } from '@fairgarden/meetings/lib/decisions/later'
import { lineIn, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import type { Does } from '@fairgarden/meetings/lib/decisions/kinds'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { changeableAt, MOST } from '@fairgarden/meetings/lib/item-forms'
import { peopleToName } from '@fairgarden/meetings/lib/naming'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { timeZoneOf } from '@fairgarden/meetings/lib/meetings'
import type { RightAs } from '@fairgarden/meetings/lib/minutes/kinds'
import { motionIn } from '@fairgarden/meetings/lib/motion-sentences'
import { isDay, wallAt } from '@fairgarden/meetings/lib/times'

const PAGE = (id: string) => `/decisions/${encodeURIComponent(id)}`

/** *This Is What Was Decided*, of what they looked at. */
export async function agreeTo(place: Place, id: string, way: string, as: RightAs, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => agree(site, who, id, way, as, String(form.get('digest'))))
}

/** *It Goes Further*: on the next agenda, for everybody there to vote on. */
export async function further(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => {
    const [title, motion, about] = [lineIn(form, 'title', MOST.title), await motionIn(wordsIn(form, 'motion', MOST.motion), languageOf(place)), wordsIn(form, 'about', MOST.about)]
    const wrong = { ...(title ? {} : { title: 'needs-title' }), ...(motion ? {} : { motion: 'needs-motion' }), ...(about ? {} : { about: 'needs-why' }) }
    if (!title || !motion || !about) throw new NotTaken(wrong)
    await goFurther(site, who, id, way, { title, motion, about })
  })
}

/** How it is carried out: `path` is what was chosen, as its address has it. */
export async function carry(place: Place, id: string, path: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `${PAGE(id)}/carry/${path}`, form, async ({ site, who }) => {
    const { held } = await decisionHere(site, who, id)
    const chosen = async (): Promise<Does> => {
      if (path === 'hand') {
        const doer = await doerCalled(site, id, lineIn(form, 'who', MOST.name))
        if (!doer) throw new NotTaken({ who: 'needs-who' })
        return { what: 'hand', doer }
      }
      const { meeting, attendees } = held
      const tie = await choiceIn(site, form, { body: meeting.body, where: 'decision', path }, { ...(await changeableAt(site)), blanks: [], people: await peopleToName(site, attendees), locale: languageOf(place), day: wallAt(meeting.startedAt ?? meeting.startsAt, (await timeZoneOf(site.tenant)) ?? 'UTC').day })
      return doesOf(tie, { filled: null })!
    }
    await choose(site, who, id, await chosen())
    return { to: PAGE(id) }
  })
}

export async function again(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => askAgain(site, who, id, way))
}

/** Something decided later took its place. */
export async function replaced(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => replaceWith(site, who, id, way, lineIn(form, 'later', 100), languageOf(place)))
}

export async function takeOut(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => leave(site, who, id, way))
}

/** Whose it is to do, by what they are called. */
export async function give(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => {
    const doer = await doerCalled(site, id, lineIn(form, 'who', MOST.name))
    if (!doer) throw new NotTaken({ who: 'needs-who' })
    await giveTo(site, who, id, way, doer)
  })
}

/** *It's Done*, and on which day. */
export async function done(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who, roles }) => {
    const on = form.get('on')
    if (!isDay(on) || on > wallAt(new Date(), (await timeZoneOf(site.tenant)) ?? 'UTC').day) throw new NotTaken({ on: 'needs-day' })
    await end(site, who, roles, id, way, { how: 'done', on, why: null })
  })
}
export async function wont(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who, roles }) => {
    const why = wordsIn(form, 'why', MOST.note)
    if (!why) throw new NotTaken({ why: 'needs-why' })
    await end(site, who, roles, id, way, { how: 'wont', on: wallAt(new Date(), (await timeZoneOf(site.tenant)) ?? 'UTC').day, why })
  })
}
/** It was said too early, or by mistake. */
export async function notOver(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who, roles }) => end(site, who, roles, id, way, null))
}

/** What it went against is settled. */
export async function settled(place: Place, id: string, way: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who }) => {
    const how = wordsIn(form, 'how', MOST.note)
    if (!how) throw new NotTaken({ how: 'needs-why' })
    await settleAgainst(site, who, id, way, how)
  })
}

export async function putAway(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who, roles }) => archive(site, who, roles, id, { why: wordsIn(form, 'archive-why', MOST.note) }))
}
export async function bringBack(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async ({ site, who, roles }) => archive(site, who, roles, id, null))
}
