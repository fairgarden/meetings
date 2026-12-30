'use server'

import { after } from 'next/server'
import { act, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { choiceIn } from '@fairgarden/meetings/lib/decisions/choosing'
import { PEOPLE, peopleChosen } from '@fairgarden/meetings/lib/decisions/people'
import { withoutTie, withTie } from '@fairgarden/meetings/lib/decisions/ties'
import { changeableAt, moverIn } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { correctRecord, doIt, fillingAt, makeIt, sayPeople, tieTo } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { madeOf, movedIn } from '@fairgarden/meetings/lib/live/moving'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { logError } from '@fairgarden/meetings/lib/log'
import { NotDone } from '@fairgarden/meetings/lib/not-done'

/** What whoever keeps a meeting presses, on `page` of it: which button it was is in the form. */
export async function press(place: Place, code: string, page: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}${page}`, form, async (acting: Acting) => {
    const became = await doIt({ ...acting, code, form })
    // While everybody is still there: nobody waits for it.
    after(() => tellVotes(acting.site, code).catch((error: unknown) => logError('[meetings] a vote could not be told', error)))
    return became
  })
}

/** Somebody moved something: `made` is the template it is made from, or its kind. */
export async function move(place: Place, code: string, made: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/keep/motion/${encodeURIComponent(made)}`, form, async (acting: Acting) => {
    const locale = languageOf(place)
    const held = await heldAt(acting.site.tenant, code)
    const what = held && (await madeOf(acting.site, held.meeting.body, made, locale))
    if (!what) throw new NotDone('gone')
    const about = topOf(held.motions)
    const said = await movedIn(form, what, { ...(await fillingAt(acting, code)), locale, reads: about && asText(about, locale), canWait: true })
    if ('wrong' in said) throw new NotTaken(said.wrong)
    await makeIt({ ...acting, code, form }, { ...said, ...(moverIn(form, held.attendees) ?? {}) })
    return { to: `/${code}/keep` }
  })
}

/** Something is not right in the minutes: `of` is what of them, and `which` one that was said already, and is to say something else. */
export async function correct(place: Place, code: string, page: string, item: string, of: string, which: string | null, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, page, form, async (acting: Acting) => {
    await correctRecord({ ...acting, code, form }, item, of, which)
    return { to: `/${code}/keep` }
  })
}

/** Say what a motion changes once it is adopted: `path` is what was chosen, after the page it is chosen on. */
export async function tie(place: Place, code: string, item: string, path: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/keep/changes/${item}/${path}`, form, async (acting: Acting) => {
    const { site } = acting
    const held = await heldAt(site.tenant, code)
    const its = held?.items.find(({ id }) => id === item)
    if (!held || !its) throw new NotDone('gone')
    const { filled } = held.motions.findLast(({ isItems, item: of }) => isItems && of === item) ?? its
    const { day, people } = await fillingAt(acting, code)
    const effect = await peopleChosen(site, form, { body: held.meeting.body, path, people })
    if (effect) await sayPeople({ ...acting, code, form }, item, effect)
    else {
      const chosen = await choiceIn(site, form, { body: held.meeting.body, where: 'motion', path }, { ...(await changeableAt(site)), blanks: filled?.blanks ?? [], people, locale: languageOf(place), day })
      await tieTo({ ...acting, code, form }, item, (ties) => withTie(ties, chosen))
    }
    return { to: `/${code}/keep` }
  })
}
export async function untie(place: Place, code: string, item: string, key: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/keep/changes/${item}`, form, async (acting: Acting) => {
    const press = { ...acting, code, form }
    await (key === PEOPLE ? sayPeople(press, item, null) : tieTo(press, item, (ties) => withoutTie(ties, key)))
  })
}
