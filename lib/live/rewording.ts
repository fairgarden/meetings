import { CURRENCY, numberTyped, openBlanks, readBlanks, valueInWords, type Blank, type Filled, type Value } from '../blanks.ts'
import type { Suggested } from './kinds.ts'

/**
 * The words of a motion as they are changed at a meeting, and the order in
 * which what was said for a blank is voted on. Free of what only a server has.
 */

/** What there is of a motion's words, on an agenda and once it is made: one or the other. */
export interface Worded {
  words: string | null
  filled: Filled | null
}

const same = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()

/** The words of a motion as somebody changes them: what is filled in stands there as it reads, and a blank that is open as its name between brackets. */
export const asText = ({ words, filled }: Worded, locale: string): string => {
  if (!filled) return words ?? ''
  const { atNoCost, blanks } = filled
  const its = (name: string) => blanks.find((blank) => same(blank.name, name))?.is
  const free = atNoCost && its(atNoCost.blank)
  return readBlanks(free && 'money' in free && free.money === 0 ? atNoCost.words : filled.words)
    .pieces.map((piece) => {
      if (typeof piece === 'string') return piece
      const is = its(piece.blank)
      return is ? valueInWords(is, locale) : `[${piece.blank}]`
    })
    .join('')
}

const isPartOf = (letter: string | undefined) => letter !== undefined && /[\p{L}\p{M}\p{N}]/u.test(letter)
/** Where a value stands in a text as it did: "$5" is not in "$50". */
const findIn = (text: string, value: string): number => {
  for (let at = text.indexOf(value); at >= 0; at = text.indexOf(value, at + 1)) if (!isPartOf(text[at - 1]) && !isPartOf(text[at + value.length]) && !/^[.,]\d/.test(text.slice(at + value.length))) return at
  return -1
}

/** A day as it is written out, with the day of the week or without. Undefined for anything else: no guess is made at what somebody meant. */
const dayWritten = (written: string, locale: string): string | undefined => {
  const at = new Date(`${written.replace(/^\p{L}+,\s*/u, '')} 12:00 UTC`)
  if (Number.isNaN(at.getTime())) return undefined
  const reads = (['full', 'long'] as const).map((dateStyle) => new Intl.DateTimeFormat(locale, { dateStyle, timeZone: 'UTC' }).format(at))
  return reads.includes(written) ? at.toISOString().slice(0, 10) : undefined
}
/** What stands where a value did, as one of the same kind. */
const valueWritten = (written: string, { kind, is }: Blank, locale: string): Value | undefined => {
  if (kind === 'words') return { words: written }
  if (kind === 'date') {
    const date = dayWritten(written, locale)
    return date === undefined ? undefined : { date }
  }
  if (kind === 'person') return { person: written, account: null }
  if (kind === 'committee') return { committee: written, id: null }
  const number = numberTyped(written, locale)
  if (number === undefined) return undefined
  return kind === 'money' ? { money: number, currency: is && 'money' in is ? is.currency : CURRENCY } : { number }
}

/** The same words with something else in their blanks: undefined where the words around those are others as well. */
const refilled = (said: string, filled: Filled, locale: string): Filled | undefined => {
  const { atNoCost, blanks, words } = filled
  const its = (name: string) => blanks.find((blank) => same(blank.name, name))
  const free = atNoCost && its(atNoCost.blank)?.is
  const { pieces } = readBlanks(free && 'money' in free && free.money === 0 ? atNoCost.words : words)
  const names = pieces.flatMap((piece) => (typeof piece === 'string' ? [] : [piece.blank]))
  if (names.length === 0 || names.some((name) => !its(name))) return undefined
  const whole = pieces.map((piece) => (typeof piece === 'string' ? piece.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&') : '([^]+?)')).join('')
  const found = new RegExp(`^${whole.replace(/\\\.$/, '')}\\.?$`, 'u').exec(said)
  if (!found) return undefined
  const now = new Map<string, Blank>()
  for (const [nth, name] of names.entries()) {
    const blank = its(name)!
    const written = found[nth + 1].trim()
    // "Acme Inc." at the end of a sentence ends it.
    if (blank.is && [written, `${written}.`].includes(valueInWords(blank.is, locale))) continue
    if (same(written, `[${blank.name}]`)) {
      if (blank.is) now.set(blank.name, { ...blank, is: null, waits: blank.waits ?? { for: 'meeting' } })
      continue
    }
    if (/[[\]]/.test(written)) return undefined
    const is = valueWritten(written, blank, locale)
    if (!is) return undefined
    now.set(blank.name, { ...blank, is })
  }
  return { ...filled, blanks: blanks.map((blank) => now.get(blank.name) ?? blank) }
}

/**
 * The same motion once its words are others. Where only what stood in a blank
 * is another, it is filled in with that. Otherwise what was filled in is still
 * known as an amount or a day where it stands there as it did; and a blank that
 * is open stays so for as long as its name is there between brackets.
 */
export const reworded = (text: string, { filled }: Pick<Worded, 'filled'>, locale: string): Worded => {
  const said = text.trim()
  if (!filled) return { words: said || null, filled: null }
  const onlyValues = refilled(said, filled, locale)
  if (onlyValues) return { words: null, filled: onlyValues }
  let words = said
  const kept: Blank[] = []
  // The longest first, so that no part of one is taken for another.
  const settled = filled.blanks.filter(({ is }) => is !== null).map((blank) => ({ blank, value: valueInWords(blank.is!, locale) }))
  for (const { blank, value } of settled.sort((one, other) => other.value.length - one.value.length)) {
    const at = value ? findIn(words, value) : -1
    if (at < 0) continue
    words = `${words.slice(0, at)}[${blank.name}]${words.slice(at + value.length)}`
    kept.push(blank)
  }
  const { pieces } = readBlanks(words)
  const names = pieces.flatMap((piece) => (typeof piece === 'string' ? [] : [piece.blank]))
  const blanks = names.map((name): Blank => kept.find((blank) => same(blank.name, name)) ?? openBlanks(filled).find((blank) => same(blank.name, name)) ?? { name, kind: 'words', canWait: true, is: null, waits: { for: 'meeting' } })
  if (blanks.length === 0 && !filled.document) return { words: said || null, filled: null }
  return { words: null, filled: { ...filled, words, atNoCost: null, blanks, isReworded: true } }
}

/** As it reads once its words are these: a day is written out whole, whichever way somebody typed it. */
export const asRead = (text: string, motion: Pick<Worded, 'filled'>, locale: string): string => asText(reworded(text, motion, locale), locale)

/** How much something is, for those that are voted on by that. */
const sizeOf = (is: Value): number | undefined => ('money' in is ? is.money : 'number' in is ? is.number : 'date' in is ? Date.parse(is.date) : undefined)

/**
 * What was said for one blank, in the order it is voted on: by the book the
 * largest amount and the latest day first, as most people are for something
 * less, or sooner; and anything else as it was said. `turned` is the other way
 * round, which is for the chair to say.
 */
export const inTurn = (all: readonly Suggested[], blank: string, turned = false): Suggested[] => {
  const its = all.filter((one) => same(one.blank, blank))
  const sizes = its.map(({ is }) => sizeOf(is))
  const ordered = sizes.every((size) => size !== undefined) ? its.map((one, nth) => ({ one, size: sizes[nth]! })).sort((one, other) => other.size - one.size).map(({ one }) => one) : its
  return turned ? ordered.reverse() : ordered
}
