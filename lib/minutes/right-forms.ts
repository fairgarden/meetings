import { NotTaken } from '../acting.ts'
import { lineIn, oneOf, wordsIn } from '../form-fields.ts'
import { moverIn, MOST } from '../item-forms.ts'
import { isMain, type Held } from '../live/held.ts'
import { asText } from '../live/rewording.ts'
import { motionFrom, type Starts } from '../motion-words.ts'
import { NotDone } from '../not-done.ts'
import { moverOf } from './in-record.ts'
import { CAME_OF_IT, hasNumbers, isForSomebody, keyOf, lacksMethod, SAID_HOW, type ElectionPutRight, type MotionPutRight, type PeoplePutRight } from './correcting.ts'

/** What somebody writes down as what happened, as the fields of `_record` post it: to put the record right before the minutes are approved, and as they are. */

const MOST_VOTES = 100_000
/** How many there were: none is a number too. */
const countIn = (form: FormData, name: string): number | undefined => {
  const line = lineIn(form, name, 10)
  return line !== null && /^\d+$/.test(line) && Number(line) <= MOST_VOTES ? Number(line) : undefined
}

export const motionRightIn = (form: FormData, held: Held, id: string, { locale, starts }: { locale: string; starts: Starts }): MotionPutRight => {
  const was = held.motions.find((one) => one.id === id)
  if (!was || was.outcome === null) throw new NotDone('gone')
  const outcome = oneOf(form, 'outcome', CAME_OF_IT) ?? was.outcome
  const method = lacksMethod(was, outcome) ? oneOf(form, 'method', SAID_HOW) : undefined
  if (lacksMethod(was, outcome) && !method) throw new NotTaken({ method: 'needs-how' })
  const isNumbered = hasNumbers({ method: was.method ?? method ?? null, for: was.for })
  const [inFavor, against] = [countIn(form, 'for'), countIn(form, 'against')]
  // Where nobody had written a count down, they need not know it now.
  const isLeftOpen = was.for === null && was.method !== null && lineIn(form, 'for', 10) === null && lineIn(form, 'against', 10) === null
  const isCounted = inFavor !== undefined && against !== undefined
  if (isNumbered && !isCounted && !isLeftOpen) throw new NotTaken({ [inFavor === undefined ? 'for' : 'against']: 'needs-count' })
  const typed = wordsIn(form, 'words', MOST.motion)
  const text = typed && isMain(was.kind) ? motionFrom(typed, starts) || null : typed
  if (form.has('words') && !text) throw new NotTaken({ words: 'needs-words' })
  // A name that is as it was is the same person, also where two are called that.
  const mover = lineIn(form, 'mover', MOST.name) === moverOf(held, was) ? undefined : moverIn(form, held.attendees)
  return { ...(mover ? { mover } : {}), text: text ?? (asText(was, locale) || null), outcome, count: isNumbered && isCounted ? { for: inFavor, against } : null, ...(method ? { method } : {}) }
}

/** The box of how many voted for somebody. */
export const votesBox = (one: Parameters<typeof keyOf>[0]): string => `votes ${keyOf(one)}`
export const electionRightIn = (form: FormData, held: Held, id: string): ElectionPutRight => {
  const its = held.elections.find((one) => one.id === id)
  if (!its) throw new NotDone('gone')
  const who = form.getAll('elected').map(String)
  if (who.length > its.seats) throw new NotTaken({ elected: 'too-many-elected' })
  const votes: Record<string, number> = {}
  for (const one of held.counts.filter(isForSomebody)) {
    const name = votesBox(one)
    if (!form.has(name)) continue
    const count = countIn(form, name)
    if (count === undefined) throw new NotTaken({ [name]: 'needs-number' })
    votes[keyOf(one)] = count
  }
  return { who, votes }
}

export const peopleRightIn = (form: FormData): PeoplePutRight => {
  const name = lineIn(form, 'besides', MOST.name)
  return { there: form.getAll('there').map(String), besides: name ? [{ name, votes: form.get('besides-votes') === 'yes', ...(form.get('besides-another') === 'yes' ? { isAnother: true } : {}) }] : [] }
}
