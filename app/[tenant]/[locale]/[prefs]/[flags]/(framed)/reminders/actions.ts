'use server'

import { act } from '@fairgarden/meetings/lib/acting'
import type { Place } from '@fairgarden/meetings/lib/href'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { setReminders } from '@fairgarden/meetings/lib/reminders'

export async function remind(place: Place, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, '/reminders', form, ({ site, who }) => setReminders(site.tenant, who.sub, form.get('reminders') === 'on'))
}
