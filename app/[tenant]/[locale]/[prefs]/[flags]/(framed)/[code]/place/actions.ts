'use server'

import { act, bookingOf, NotTaken } from '@fairgarden/meetings/lib/acting'
import { askedAt, fellThrough, meetAt, noteDown, saidNo, saidYes, tryAnother, wereTold } from '@fairgarden/meetings/lib/booking'
import { lineIn, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { NotDone, timeZoneOf } from '@fairgarden/meetings/lib/meetings'
import { anotherIn, learnedIn, MOST } from '@fairgarden/meetings/lib/place-forms'
import { isDay, wallAt } from '@fairgarden/meetings/lib/times'

const PAGE = (code: string) => `/${code}/place`

/** What somebody did about one place, or what they said there: each is a button of its own. */
export async function answer(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    const { site, who } = acting
    const booking = await bookingOf(acting, code)
    const learned = learnedIn(form)
    switch (form.get('do')) {
      case 'asked':
        return askedAt(site, code, who, id, learned, booking)
      case 'yes':
        return saidYes(site, code, who, id, learned, booking)
      case 'no':
        return saidNo(site, code, who, id, learned, booking)
      case 'there':
        return meetAt(site, code, who, id, booking)
      case 'lost':
        return fellThrough(site, code, who, id, booking)
      case 'told':
        return wereTold(site, code, who, id, booking)
      default:
        throw new NotDone('wrong')
    }
  })
}

/** Who said yes, what else to know, and until when they keep it for every regular meeting. */
export async function note(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    const { site, who } = acting
    const until = form.has('until') ? lineIn(form, 'until', 10) : undefined
    if (until && (!isDay(until) || until < wallAt(new Date(), (await timeZoneOf(site.tenant)) ?? 'UTC').day)) throw new NotTaken({ until: 'until-past' })
    await noteDown(site, code, who, id, { saidBy: lineIn(form, 'said-by', MOST.contact), toKnow: wordsIn(form, 'to-know', MOST.toKnow), until }, learnedIn(form), await bookingOf(acting, code))
  })
}

/** One that is not on the list, or not yet. */
export async function another(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    const typed = anotherIn(form)
    if (!typed) throw new NotTaken({ 'place-name': 'needs-name' })
    await tryAnother(acting.site, code, acting.who, typed.said, typed.isListed, await bookingOf(acting, code))
  })
}
