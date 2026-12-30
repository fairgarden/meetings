'use server'

import { act, NotTaken } from '@fairgarden/meetings/lib/acting'
import { allowedFromHome, sendFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import type { Casting } from '@fairgarden/meetings/lib/ballots/ballot-form'
import { asVoter, lookedOver, onBallot } from '@fairgarden/meetings/lib/ballots/casting-form'
import { answerFrom, nominateFrom, sayFrom, takeFrom } from '@fairgarden/meetings/lib/ballots/nominating'
import { lineIn, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import type { Place } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { versionAt } from '@fairgarden/meetings/lib/sent'
import { headedBy } from './headed'
import { MOST_WORDS, type SaidOn } from './said-on'

const ITEM = (code: string, item: string) => `/${code}/items/${encodeURIComponent(item)}`

/** What somebody says for themselves by the button they pressed: that they stand, whether they would, or whether they take it. */
export async function say(place: Place, code: string, election: string, on: SaidOn, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, on === 'home' ? '/' : ITEM(code, election), form, async (acting) => {
    const [does, candidate, says] = [form.get('do'), String(form.get('candidate')), form.get('says') === 'yes' ? ('yes' as const) : ('no' as const)]
    if (does === 'stand') return nominateFrom(acting, code, election)
    if (does === 'answer') return answerFrom(acting, code, candidate, says)
    if (does === 'take') return takeFrom(acting, code, candidate, says)
    throw new NotDone('wrong')
  })
}

/** Nominate somebody by their name, in their own or in that of a committee they head. */
export async function nominate(place: Place, code: string, election: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEM(code, election), form, async (acting) => {
    const name = lineIn(form, 'candidate', MOST.name)
    if (!name) throw new NotTaken({ candidate: 'needs-name' })
    const committee = headedBy(acting.who).find((one) => one === form.get('for'))
    await nominateFrom(acting, code, election, name, committee ?? null)
  })
}

/** What somebody who stands writes about themselves. */
export async function write(place: Place, code: string, election: string, candidate: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEM(code, election), form, (acting) => sayFrom(acting, code, candidate, wordsIn(form, 'words', MOST_WORDS)))
}

/** Somebody votes from home: what they picked is sealed as it comes. */
export async function send(place: Place, code: string, item: string, seats: number, _before: Casting, form: FormData): Promise<Casting> {
  const page = `${ITEM(code, item)}/ballot`
  const its = async (tenant: string) => {
    const held = await heldAt(tenant, code)
    const one = held?.items.find(({ id }) => id === item)
    if (!held || !one) throw new NotDone('gone')
    return { held, one }
  }
  return onBallot(
    form,
    { seats },
    (picks) =>
      asVoter(place, page, form, async ({ site }) => {
        const { held } = await its(site.tenant)
        const isElection = held.elections.some(({ id }) => id === item)
        const choices = isElection ? held.candidates.filter(({ election }) => election === item).map(({ id, name }) => ({ id, name })) : [{ id: 'yes', name: 'yes' }, { id: 'no', name: 'no' }]
        lookedOver(held, { seats, choices, motion: isElection ? null : item }, picks)
      }),
    (picks) =>
      asVoter(place, page, form, async ({ site, who }) => {
        const { one } = await its(site.tenant)
        if (!(await allowedFromHome(site, one, 'Act'))) throw new NotDone('not-from-home')
        const wrong = await sendFromHome(site, code, { account: who.sub, item, digest: String(form.get('digest')), picks }, { version: await versionAt(site, one.draft) })
        if (wrong) throw new NotTaken(wrong.wrong)
        return { to: ITEM(code, item) }
      })
  )
}

/** Take back what they sent. */
export async function unsend(place: Place, code: string, item: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEM(code, item), form, async ({ site, who }) => {
    await sendFromHome(site, code, { account: who.sub, item, digest: '', picks: null })
  })
}
