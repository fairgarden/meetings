'use server'

import { act, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import { stepIn } from '@fairgarden/meetings/lib/agenda-order'
import { MEMBERSHIP } from '@fairgarden/meetings/lib/bodies'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import type { Opener } from '@fairgarden/meetings/lib/kinds'
import { askForRoster, NotDone } from '@fairgarden/meetings/lib/meetings'
import { ONLY, placeSaidIn } from '@fairgarden/meetings/lib/place-forms'
import { addPlace, changePlace, keepNoMore, movePlace, placeOf, placesOf, placesRights, takeOff } from '@fairgarden/meetings/lib/places'

const LIST = '/places'
const PAGE = (id: string) => `${LIST}/${id}`

/** The list is for whoever may book a place to change, as the documents have it by now. */
const forBookers = async ({ site, who, roles }: Acting) => {
  if (!(await placesRights(site, who, roles, 'Act')).books) throw new NotDone('not-yours')
}
/** What is said of it. `now` is who can open it so far; who else could is only asked where that is said. */
const saidIn = async ({ site }: Acting, form: FormData, now: readonly Opener[] = []) => {
  const taken = placeSaidIn(form, now, form.get('opens') === ONLY ? (await askForRoster(site, MEMBERSHIP))?.people : [])
  if ('wrong' in taken) throw new NotTaken(taken.wrong)
  return taken.said
}

export async function add(place: Place, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `${LIST}/new`, form, async (acting) => {
    await forBookers(acting)
    await addPlace(acting.site, await saidIn(acting, form), acting.who.sub)
    return { to: LIST }
  })
}

export async function change(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    await forBookers(acting)
    const was = await placeOf(acting.site.tenant, id)
    await changePlace(acting.site, id, await saidIn(acting, form, was?.openers), acting.who.sub)
  })
}

/** Put one after another, or first. */
export async function moveTo(place: Place, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, LIST, form, async (acting) => {
    await forBookers(acting)
    await movePlace(acting.site, String(form.get('line')), lineIn(form, 'after', 40))
  })
}
/** One place up or down from where it is. */
export async function step(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    await forBookers(acting)
    const after = stepIn(await placesOf(acting.site.tenant), id, form.get('way') === 'up' ? 'up' : 'down')
    if (after !== undefined) await movePlace(acting.site, id, after)
  })
}

export async function endKept(place: Place, id: string, body: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    await forBookers(acting)
    await keepNoMore(acting.site, id, body)
  })
}

export async function takeItOff(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    await forBookers(acting)
    await takeOff(acting.site, id)
    return { to: LIST }
  })
}
