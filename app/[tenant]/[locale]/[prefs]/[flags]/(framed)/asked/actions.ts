'use server'

import { act, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { NotDone, timeZoneOf } from '@fairgarden/meetings/lib/meetings'
import { askedOf } from '@fairgarden/meetings/lib/referrals/asked'
import { sayFor, sayTasksFor } from '@fairgarden/meetings/lib/referrals/reporting'
import { recommendedIn, saysFor, tasksIn } from '@fairgarden/meetings/lib/referrals/saying'
import { wallAt } from '@fairgarden/meetings/lib/times'

const PAGE = (id: string) => `/asked/${encodeURIComponent(id)}`

const theirs = async ({ site, who }: Acting, id: string) => {
  const found = await askedOf(site.tenant, who, id)
  if (!found) throw new NotDone('gone')
  return found
}

/** What the committee says of it, written by whoever speaks for it. With nothing in it, it is taken back. */
export async function say(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    const { item, referral } = await theirs(acting, id)
    const locale = languageOf(place)
    const reads = asText({ words: item.motion, filled: item.filled }, locale) || null
    const isDraft = item.kind === 'amendment'
    const read = await recommendedIn(form, saysFor({ hasMotion: isDraft || reads !== null }), { reads, isDraft, canBeNothing: referral.says !== null, locale })
    if ('wrong' in read) throw new NotTaken(read.wrong)
    await sayFor(acting.site, acting.who, id, read.says)
  })
}

/** How each thing stands that they are to do. */
export async function sayWork(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    const { referral } = await theirs(acting, id)
    const today = wallAt(new Date(), (await timeZoneOf(acting.site.tenant)) ?? 'UTC').day
    const read = tasksIn(form, referral.tasks ?? [], today)
    if ('wrong' in read) throw new NotTaken(read.wrong)
    // Somebody else may have said something meanwhile of what is not on this form.
    await sayTasksFor(acting.site, acting.who, id, (tasks) => tasks.map((task) => read.tasks.find((one) => one.id === task.id) ?? task))
  })
}
