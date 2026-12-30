import { readAmount } from '@fairgarden/design/forms/currency-field'
import { boxOf, CURRENCY, DOCUMENT, DOCUMENT_FOLLOWS, isToFill, numberTyped, type Blank, type BlankAsked, type Document, type Filled, type Value, type Waits } from './blanks.ts'
import { lineIn } from './form-fields.ts'
import { MOST, type Wrong } from './item-forms.ts'
import { personCalled, type Named } from './naming.ts'
import { isSame } from './same.ts'

/** What somebody fills the blanks of a motion in with, as a form posts it. Each box is by the name of its blank: see `boxOf`. */

/** What a number of any kind can be at most. */
const LARGEST = 1_000_000_000

export interface FillingContext {
  /** Everybody who can be named: see `peopleToName`. */
  people: readonly Named[]
  committees: readonly { id: string; name: string }[]
  locale: string
  /** The day of the meeting, as `2027-05-15`. */
  day: string
  /** Who fills them in, and when. */
  by: string
  now?: Date
  /** The committee they speak for, which the motion was sent to. */
  says?: string | null
}

const typedIn = (form: FormData, name: string): string => lineIn(form, name, MOST.name * 2) ?? ''

const isDay = (typed: string): boolean => /^\d{4}-\d\d-\d\d$/.test(typed) && !Number.isNaN(Date.parse(`${typed}T00:00:00Z`)) && new Date(`${typed}T00:00:00Z`).toISOString().startsWith(typed)

/** What is typed for one, or a word for what is wrong with it. */
const valueIn = (typed: string, { kind, isMoreThanNothing, isAhead }: BlankAsked, { people, committees, locale, day }: FillingContext): Value | string => {
  if (kind === 'words') return { words: typed }
  if (kind === 'date') {
    if (!isDay(typed)) return 'not-date'
    return isAhead && typed < day ? 'date-over' : { date: typed }
  }
  if (kind === 'person') {
    const found = personCalled(people, typed)
    return typeof found === 'string' ? found : { person: found.name, account: found.account }
  }
  if (kind === 'committee') {
    const known = committees.find(({ id }) => id === typed)
    return { committee: known?.name ?? typed, id: known?.id ?? null }
  }
  if (kind === 'number') {
    const number = numberTyped(typed, locale)
    return number === undefined || number > LARGEST ? 'not-number' : { number }
  }
  const money = readAmount(typed, locale, CURRENCY)
  if (money === null || !(money >= 0 && money <= LARGEST)) return 'not-money'
  return money === 0 && isMoreThanNothing ? 'needs-money-now' : { money, currency: CURRENCY }
}

/** Who is to find out what is left open, or nothing where that is not said whole. */
const waitsIn = (form: FormData, name: string, committees: FillingContext['committees'], wrong: Wrong): Waits | null => {
  const box = boxOf(name)
  if (form.get(box.waits) !== 'committee') return { for: 'meeting' }
  const typed = typedIn(form, box.committee)
  if (!typed) {
    wrong[box.committee] = 'needs-committee'
    return null
  }
  return { for: 'committee', committee: committees.find(({ id }) => id === typed)?.name ?? typed }
}

/** The word for one that there has to be something in. Where an amount can't wait, nobody is told that it could. */
const needs = ({ kind }: BlankAsked, canWait: boolean) => (kind === 'money' && !canWait ? 'needs-money-now' : `needs-${kind}`)

/** The blanks as a form fills them in. With `openOnly` it asks for those that were left open, and one with nothing in it stays so, but not all of them. */
export const filledIn = (form: FormData, was: Filled, context: FillingContext, { openOnly = false }: { openOnly?: boolean } = {}): { filled: Filled } | { wrong: Wrong } => {
  const { committees, by, now = new Date(), says = null } = context
  const wrong: Wrong = {}
  const blanks = was.blanks.map((blank): Blank => {
    if (openOnly && !isToFill(blank)) return blank
    const box = boxOf(blank.name)
    const nothing = { is: null, by: null, at: null, says: null }
    if (blank.canWait && !openOnly && form.has(box.open)) return { ...blank, ...nothing, waits: waitsIn(form, blank.name, committees, wrong) }
    const typed = typedIn(form, box.is)
    if (openOnly && !typed) return blank.is === null ? blank : { ...blank, ...nothing }
    const is = typed ? valueIn(typed, blank, context) : needs(blank, blank.canWait)
    if (typeof is === 'string') {
      wrong[box.is] = is
      return blank
    }
    return isSame(is, blank.is) && says === (blank.says ?? null) ? blank : { ...blank, is, by, at: now.toISOString(), says }
  })
  const asked = was.blanks.filter(isToFill)
  if (openOnly && asked.length > 0 && asked.every(({ name, is }) => is === null && !typedIn(form, boxOf(name).is))) wrong[boxOf(asked[0].name).is] = needs(asked[0], false)
  return Object.keys(wrong).length > 0 ? { wrong } : { filled: { ...was, blanks } }
}

/** What becomes of the document that goes with it. A page with a script sends that right after this, and one without leads to where it is added. */
export const documentIn = (form: FormData, document: Document, { committees }: Pick<FillingContext, 'committees'>, { hasScript }: { hasScript: boolean }): { document: Document } | { wrong: Wrong } => {
  const wrong: Wrong = {}
  if (document.file) return { document }
  if (form.has(boxOf(DOCUMENT).open)) {
    const waits = waitsIn(form, DOCUMENT, committees, wrong)
    return waits ? { document: { ...document, waits } } : { wrong }
  }
  if (hasScript && !form.has(DOCUMENT_FOLLOWS)) return { wrong: { [boxOf(DOCUMENT).is]: 'needs-document' } }
  return { document: { ...document, waits: null } }
}
