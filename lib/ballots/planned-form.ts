import { numberIn, oneOf } from '../form-fields.ts'
import type { Effect, Named } from '../kinds.ts'
import { isDay } from '../times.ts'
import { MOST_SEATS } from './kinds.ts'

/** How many are elected, what for, and from when until when, as a form posts it. A day that is left empty is worked out once somebody is elected. */

const KINDS = ['term', 'vacancy'] as const

export const electionIn = (form: FormData, position: Named, { sits, day }: { /** What it sits on, by the documents. */ sits: readonly string[]; /** The meeting's own. */ day: string }): { effect: Effect } | { wrong: Record<string, string> } => {
  const wrong: Record<string, string> = {}
  const dayIn = (name: string): string | null => {
    const typed = form.get(name)
    if (typeof typed !== 'string' || typed === '') return null
    if (isDay(typed)) return typed
    wrong[name] = 'needs-day'
    return null
  }
  const seats = numberIn(form, 'seats', MOST_SEATS)
  const [from, until] = [dayIn('from'), dayIn('until')]
  if (!seats) wrong.seats = 'needs-seats'
  if (until && !wrong.from && until <= (from ?? day)) wrong.until = 'needs-later'
  if (Object.keys(wrong).length > 0) return { wrong }
  return { effect: { what: 'office', position: { id: position.id, title: position.title }, how: 'elected', who: [], sits: [...sits], seats: seats!, kind: oneOf(form, 'kind', KINDS) ?? 'term', from, until } }
}
