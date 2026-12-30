/** What a form and the action that takes it say to each other. Free of imports: the browser has these too. */

/** Why nothing came of a form. The last four are the browser's to say, as there was no answer. */
export type Refused = 'signed-out' | 'someone-else' | 'gone' | 'not-yours' | 'begun' | 'over' | 'wrong' | 'outdated' | 'not-sent' | 'failed' | 'long'

/** What was typed, by the name of each box. */
export type Typed = Record<string, string[]>

export interface Answer {
  /** Why it was not taken: one of `Refused`, or a word that this form has a sentence for. */
  error?: string
  /** What is wrong with each box, by its name, in such a word. */
  wrong?: Record<string, string>
  /** What they typed, for a page that is drawn anew with it. */
  typed?: Typed
  /** It was taken, and they stay where they are. */
  done?: true
  /** It was taken, and there is more to send before they go on to `to`. */
  item?: string
  to?: string
  /** When, which tells one answer from the next. */
  at?: number
}

/** Sent along by a form that can stay as it is while it is answered, which one without JavaScript can't. */
export const STAYS = 'stays'
/** Sent along where files follow what was written: see `AddForm`. */
export const FOLLOWS = 'files-follow'
/** Sent along with the number of a press, by a page with JavaScript: the same one where the same is sent again because nothing answered. See `lib/live/pressed.ts`. */
export const PRESSED = 'press-number'
/** Whose form it is, by their account. */
export const WHOSE = 'whose-form'

/** A box holds this much at most when it is given back: more than any of them takes. */
const MOST_GIVEN_BACK = 60_000
/** What somebody typed in a form, without what the page has in it for itself. */
export const typedIn = (form: FormData): Typed => {
  const typed: Typed = {}
  for (const [name, value] of form) {
    if (typeof value === 'string' && !name.startsWith('$') && name !== WHOSE && name !== STAYS && name !== PRESSED) (typed[name] ??= []).push(value.slice(0, MOST_GIVEN_BACK))
  }
  return typed
}

/** Which page a form is on, and whose that is. */
export interface OnPage {
  page: string
  whose: string
}
