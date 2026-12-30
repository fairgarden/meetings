'use server'

import { act, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import type { Casting } from '@fairgarden/meetings/lib/ballots/ballot-form'
import { accountsOf, asVoter, heldWith, lookedOver, onBallot } from '@fairgarden/meetings/lib/ballots/casting-form'
import { cast } from '@fairgarden/meetings/lib/ballots/casting'
import { answerFrom, nominateFrom } from '@fairgarden/meetings/lib/ballots/nominating'
import { lineIn, oneOf } from '@fairgarden/meetings/lib/form-fields'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { fillingAt } from '@fairgarden/meetings/lib/live/deeds'
import * as doing from '@fairgarden/meetings/lib/live/doing'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { heldAt, hold } from '@fairgarden/meetings/lib/live/holding'
import { notAcrossGap } from '@fairgarden/meetings/lib/live/gap'
import { madeOf, movedIn } from '@fairgarden/meetings/lib/live/moving'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { NotDone } from '@fairgarden/meetings/lib/not-done'

/** What somebody at a meeting does for themselves, by the button they pressed. */
export async function take(place: Place, code: string, page: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}${page}`, form, async (acting: Acting) => {
    const { site, who, pressed } = acting
    const locale = languageOf(place)
    const does = form.get('do')
    if (does === 'stand') return nominateFrom(acting, code, String(form.get('item')))
    if (does === 'answer-nomination') return answerFrom(acting, code, String(form.get('candidate')), form.get('says') === 'yes' ? 'yes' : 'no')
    const deed = oneOf(form, 'do', ['be', 'raise', 'lower', 'unwrite'] as const)
    if (!deed) throw new NotDone('wrong')
    await hold(site, code, who, 'join', { locale, deed: deed === 'lower' ? 'unraise' : deed, pressed }, (held, by) => {
      const how = form.get('how')
      if (does === 'be' && (how === 'here' || how === 'online')) return doing.join(held, who.sub, how)
      if (does === 'raise') return doing.raise(held, who.sub, 'speak', by)
      if (does === 'lower') return doing.lower(held, who.sub, 'speak')
      if (does === 'unwrite') return doing.unwrite(held, String(form.get('motion')), who.sub)
      throw new NotDone('wrong')
    })
  })
}

/** Send the secretary a motion: `made` is the template it is made from, or its kind. */
export async function write(place: Place, code: string, made: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/live/motion/${encodeURIComponent(made)}`, form, async (acting: Acting) => {
    const { site, who, pressed } = acting
    const locale = languageOf(place)
    const held = await heldAt(site.tenant, code)
    const what = held && (await madeOf(site, held.meeting.body, made, locale))
    if (!what) throw new NotDone('gone')
    const top = topOf(held.motions)
    const said = await movedIn(form, what, { ...(await fillingAt(acting, code)), locale, reads: top && asText(top, locale) })
    if ('wrong' in said) throw new NotTaken(said.wrong)
    await notAcrossGap(site, held.meeting, said)
    await hold(site, code, who, 'join', { locale, deed: 'write', pressed }, (now, by) => doing.write(now, { ...said, mover: who.sub }, by))
    return { to: `/${code}/live` }
  })
}

/** Nominate somebody by their name: whoever that is on the meeting's list, or a name and no more. */
export async function nominate(place: Place, code: string, election: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/live/nominate`, form, async (acting: Acting) => {
    const name = lineIn(form, 'candidate', MOST.name)
    if (!name) throw new NotTaken({ candidate: 'needs-name' })
    await nominateFrom(acting, code, election, name)
    return { to: `/${code}/live` }
  })
}

/** Somebody votes, on their own phone or computer. */
export async function vote(place: Place, code: string, id: string, seats: number, _before: Casting, form: FormData): Promise<Casting> {
  const page = `/${code}/live/ballot`
  return onBallot(
    form,
    { seats },
    (picks) =>
      asVoter(place, page, form, async ({ site }) => {
        const { held, its } = await heldWith(site.tenant, code, id)
        lookedOver(held, its, picks)
      }),
    (picks) =>
      asVoter(place, page, form, async ({ site, who }) => {
        const { held } = await heldWith(site.tenant, code, id)
        const mine = held.attendees.find(({ account }) => account === who.sub)
        if (!mine) throw new NotDone('no-vote')
        const wrong = await cast(site, code, id, { person: mine.id, how: 'own', picks, accountOf: accountsOf(held) })
        if (wrong) throw new NotTaken(wrong.wrong)
        return { to: `/${code}/live` }
      })
  )
}
