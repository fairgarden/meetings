'use server'

import { act } from '@fairgarden/meetings/lib/acting'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { answerFor } from '@fairgarden/meetings/lib/meetings'

/** Say that they come, or can't: on the first page, or on the meeting's own. */
export async function answer(place: Place, code: string, from: 'home' | 'meeting', _before: Answer, form: FormData): Promise<Answer> {
  return act(place, from === 'home' ? '/' : `/${code}`, form, async ({ site, who, session }) => {
    const coming = form.get('coming') !== 'no'
    await answerFor(site, code, who, { coming, reason: coming ? null : lineIn(form, 'reason', 300) }, session.name ?? null)
  })
}
