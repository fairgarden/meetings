import { NotTaken } from '../acting.ts'
import { lineIn, oneOf, wordsIn } from '../form-fields.ts'
import { moverIn, MOST } from '../item-forms.ts'
import { isMain, type Held } from '../live/held.ts'
import { ROLL_ANSWERS } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { motionFrom, type Starts } from '../motion-words.ts'
import { NotDone } from '../not-done.ts'
import { moverOf } from './in-record.ts'
import type { MotionSaid } from './came-of-it.ts'
import { ballotsOf, CAME_OF_IT, hasNumbers, keyOf, lacksMethod, onRollOf, SAID_HOW, votesOn, type PeoplePutRight } from './correcting.ts'
import type { ElectionSaid } from './who-was-elected.ts'

/** What somebody writes down as what happened, as the fields of `_record` post it: to put the record right before the minutes are approved, and as they are. */

const MOST_VOTES = 100_000
/** How many there were: none is a number too. */
const countIn = (form: FormData, name: string): number | undefined => {
  const line = lineIn(form, name, 10)
  return line !== null && /^\d+$/.test(line) && Number(line) <= MOST_VOTES ? Number(line) : undefined
}

/** Whether whoever puts it right has read what comes of it, and ticked that: this very sentence, as `to-be-sure.ts` has it. */
export const sureIn = (form: FormData) => (says: string): void => {
  if (says && form.get('comes') !== says) throw new NotTaken({ comes: says })
}

/** The box of what somebody answered as the roll was called: one of these, or that they gave no answer. */
export const answerBox = (person: string): string => `answer:${person}`
export const NO_ANSWER = 'none'
/** Whatever is posted of a vote that wasn't by name is not read: nobody says how somebody else voted. */
const answersIn = (form: FormData, held: Held, id: string) =>
  Object.fromEntries(
    onRollOf(held, id).flatMap((one) => {
      const answer = oneOf(form, answerBox(one.id), [...ROLL_ANSWERS, NO_ANSWER] as const)
      return answer ? [[one.id, answer === NO_ANSWER ? null : answer] as const] : []
    })
  )

export const motionRightIn = (form: FormData, held: Held, id: string, { locale, starts }: { locale: string; starts: Starts }): MotionSaid => {
  const was = held.motions.find((one) => one.id === id)
  if (!was || was.outcome === null) throw new NotDone('gone')
  // Without it, it is as the count has it, or as it was: only what can be picked is read.
  const outcome = oneOf(form, 'outcome', [...CAME_OF_IT, was.outcome])
  const isLacking = lacksMethod(was, outcome ?? was.outcome)
  const method = isLacking ? oneOf(form, 'method', SAID_HOW) : undefined
  if (isLacking && !method) throw new NotTaken({ method: 'needs-how' })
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
  // The box is there only where our documents ask for some of all the members.
  const suspended = countIn(form, 'suspended')
  if (lineIn(form, 'suspended', 10) !== null && suspended === undefined) throw new NotTaken({ suspended: 'needs-number' })
  return {
    ...(mover ? { mover } : {}),
    text: text ?? (asText(was, locale) || null),
    ...(outcome ? { outcome } : {}),
    count: isNumbered && isCounted ? { for: inFavor, against } : null,
    ...(was.method === 'roll-call' ? { answers: answersIn(form, held, id) } : {}),
    ...(method ? { method } : {}),
    ...(suspended === undefined ? {} : { suspended }),
  }
}

/** The box of how many voted for somebody. */
export const votesBox = (one: Parameters<typeof keyOf>[0]): string => `votes ${keyOf(one)}`
/** What somebody says of whoever was written in on a ballot: whether they may serve. */
const MAY = 'may:'
export const mayBox = (choice: string): string => `${MAY}${choice}`
/** What somebody says of all of those, by the ballots' own names for them. */
export const mayIn = (form: FormData): Record<string, boolean> => Object.fromEntries([...form.keys()].flatMap((name) => (name.startsWith(MAY) && form.get(name) ? [[name.slice(MAY.length), form.get(name) === 'yes'] as const] : [])))
export const electionRightIn = (form: FormData, held: Held, id: string): ElectionSaid => {
  const its = held.elections.find((one) => one.id === id)
  if (!its) throw new NotDone('gone')
  const ballots = ballotsOf(held, id)
  // Where they voted on it, who has it follows from the votes, and there is nothing to tick.
  const who = ballots.length === 0 || form.has('elected') ? form.getAll('elected').map(String) : undefined
  if (who && who.length > its.seats) throw new NotTaken({ elected: 'too-many-elected' })
  const votes: Record<string, number> = {}
  const may: Record<string, boolean> = {}
  for (const one of ballots.flatMap((ballot) => votesOn(held, ballot))) {
    const name = votesBox(one)
    const is = oneOf(form, mayBox(one.choice), ['yes', 'no'] as const)
    if (is) may[one.choice] = is === 'yes'
    if (!form.has(name)) continue
    const count = countIn(form, name)
    if (count === undefined) throw new NotTaken({ [name]: 'needs-number' })
    votes[keyOf(one)] = count
  }
  return { ...(who ? { who } : {}), votes, may }
}

export const peopleRightIn = (form: FormData): PeoplePutRight => {
  const name = lineIn(form, 'besides', MOST.name)
  return { there: form.getAll('there').map(String), besides: name ? [{ name, votes: form.get('besides-votes') === 'yes', ...(form.get('besides-another') === 'yes' ? { isAnother: true } : {}) }] : [] }
}
