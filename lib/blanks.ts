import type { Tie } from './decisions/kinds.ts'
import type { OfCommittee } from './effects.ts'
import type { LanguageTag } from './languages.ts'
import { ended } from './motion-words.ts'

/**
 * The blanks in the words of a motion: where they are, what each is filled in
 * with, and how that reads. A blank is a name between square brackets, "the
 * organization allocate [how much] to the purchase of [what]."
 *
 * The browser has these too: a page shows the motion as it is typed.
 */

export const BLANK_KINDS = ['words', 'money', 'date', 'number', 'person', 'committee'] as const
export type BlankKind = (typeof BLANK_KINDS)[number]

/** What a blank asks for, as its template has it. */
export interface BlankAsked {
  /** As it is in the words: "how much". */
  name: string
  kind: BlankKind
  /** What is said under its box. */
  help?: string | null
  /** The motion can be on the agenda without it, and it is filled in at the meeting. */
  canWait: boolean
  /** Nothing is no amount for it: there would be nothing to decide. */
  isMoreThanNothing?: true
  /** It is a day that is still to come at the meeting. */
  isAhead?: true
}

/** What one was filled in with. Money is in the main unit of its currency, as the documents have it: 12.5 is $12.50. */
export type Value = { words: string } | { money: number; currency: string } | { date: string } | { number: number } | { person: string; account: string | null } | { committee: string; id: string | null }

/** Who is to find out what was left open, as whoever moves it suggests. A committee is one by its name. */
export type Waits = { for: 'meeting' } | { for: 'committee'; committee: string }

export interface Blank extends BlankAsked {
  is: Value | null
  /** It was left open, whether or not it still is. */
  waits: Waits | null
  /** Who filled it in, by their account, and when. */
  by?: string | null
  at?: string | null
  /** The committee that recommends what it is filled in with, which the motion was sent to. */
  says?: string | null
}

/** The document that goes with a motion, by what it is called: "the project document". */
export interface DocumentAsked {
  name: string
}

export interface Document extends DocumentAsked {
  /** Which of the files beside the motion it is. */
  file: string | null
  waits: Waits | null
}

/** The words for where an amount is nothing. */
export interface AtNoCost {
  blank: string
  words: string
}

/** The words of a motion with what its template asks for, as it was when somebody made it: a template that is changed or taken away changes nothing about it. */
export interface Filled {
  /** Which template it is from. */
  from: string
  /** What comes after "that", with the blanks in it. */
  words: string
  atNoCost?: AtNoCost | null
  blanks: Blank[]
  document?: Document | null
  /** What is to come of it once it is adopted. */
  changes?: Tie[]
  /** It takes somebody into a committee, or lets them go: whoever its one person is. */
  people?: OfCommittee
  /** The meeting put it otherwise, and not only what is in its blanks. */
  isReworded?: true
}

/** A piece of a motion: words, or a blank by its name. */
export type Piece = string | { blank: string }

/** What can be wrong with a motion's brackets. */
export type Miswritten = 'not-closed' | 'not-opened' | 'no-name' | 'long-name' | 'twice' | 'too-many'

/** The brackets of a keyboard, and the wide ones of a Chinese or a Japanese one. */
const [OPENS, CLOSES] = ['[［', ']］']
export const MOST_BLANKS = 12
const LONGEST_NAME = 60

const same = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()

/** The pieces of a motion in the order they are read in, whichever way that runs, and the first thing that is wrong with its brackets. */
export const readBlanks = (motion: string): { pieces: Piece[]; wrong?: Miswritten; /** The name it is about. */ name?: string } => {
  const pieces: Piece[] = []
  let wrong: { wrong: Miswritten; name?: string } | undefined
  const say = (what: Miswritten, name?: string) => (wrong ??= { wrong: what, ...(name === undefined ? {} : { name }) })
  let [words, name] = ['', undefined as string | undefined]
  for (const letter of motion) {
    if (OPENS.includes(letter)) {
      if (name !== undefined) say('not-closed', name.trim())
      if (words) pieces.push(words)
      ;[words, name] = ['', '']
    } else if (CLOSES.includes(letter)) {
      if (name === undefined) {
        say('not-opened')
        continue
      }
      const blank = name.replace(/\s+/g, ' ').trim()
      if (!blank) say('no-name')
      else if (blank.length > LONGEST_NAME) say('long-name', blank)
      else if (pieces.some((one) => typeof one === 'object' && same(one.blank, blank))) say('twice', blank)
      if (blank) pieces.push({ blank })
      name = undefined
    } else if (name === undefined) words += letter
    else name += letter
  }
  if (name !== undefined) say('not-closed', name.trim())
  if (words) pieces.push(words)
  if (pieces.filter((one) => typeof one === 'object').length > MOST_BLANKS) say('too-many')
  return { pieces, ...wrong }
}

/** The names of the blanks in a motion, in order. */
export const namesIn = (motion: string): string[] => readBlanks(motion).pieces.flatMap((piece) => (typeof piece === 'object' ? [piece.blank] : []))

/** The first letter as it begins a label: "How much". */
export const asLabel = (name: string, locale: string): string => {
  const [first = '', ...rest] = name
  return first.toLocaleUpperCase(locale) + rest.join('')
}

/** An amount as it is said: "$5", "$12.50". */
export const moneyInWords = (money: number, currency: string, locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', trailingZeroDisplay: 'stripIfInteger' }).format(money)

export const valueInWords = (is: Value, locale: LanguageTag | string): string => {
  if ('words' in is) return is.words
  if ('money' in is) return moneyInWords(is.money, is.currency, locale)
  if ('date' in is) return new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(`${is.date}T12:00:00Z`))
  if ('number' in is) return new Intl.NumberFormat(locale).format(is.number)
  return 'person' in is ? is.person : is.committee
}

/** A motion that is begun from a template, with nothing in its blanks. */
export const begunFrom = ({ id, motion, atNoCost, blanks, document, changes, people }: { id: string; motion: string; atNoCost?: AtNoCost | null; blanks: readonly BlankAsked[]; document: DocumentAsked | null; changes?: Tie[] | null; people?: OfCommittee | null }): Filled => ({
  from: id,
  words: motion,
  ...(atNoCost ? { atNoCost } : {}),
  blanks: blanks.map((blank) => ({ ...blank, is: null, waits: null })),
  document: document && { ...document, file: null, waits: null },
  ...(changes?.length ? { changes } : {}),
  ...(people ? { people } : {}),
})

/** Which of the blanks there were each of these names is, as somebody types them: the one with that name, or the one that was where it is where there are as many as before. */
export const followed = <Its extends { name: string }>(names: readonly string[], was: readonly Its[]): (Its | undefined)[] => {
  const left = was.filter((one) => !names.some((name) => same(name, one.name)))
  return names.map((name, nth) => was.find((one) => same(one.name, name)) ?? (names.length === was.length && left.includes(was[nth]) ? was[nth] : undefined))
}

/** One that nothing is in yet. */
export type OpenBlank = Pick<Blank, 'name' | 'kind' | 'waits'>

/** The words after "that" to the end of the sentence, with every blank filled in as far as it is. */
export const piecesOf = ({ words, atNoCost, blanks }: Pick<Filled, 'words' | 'atNoCost' | 'blanks'>, locale: string): (string | OpenBlank)[] => {
  const named = (name: string) => blanks.find((one) => same(one.name, name))
  const free = atNoCost && named(atNoCost.blank)?.is
  const { pieces } = readBlanks(free && 'money' in free && free.money === 0 ? atNoCost.words : words)
  const last = pieces.length - 1
  const filled = pieces.map((piece, nth) => {
    if (typeof piece === 'string') return nth === last ? ended(piece) : piece
    const { name, kind, waits, is } = named(piece.blank) ?? { name: piece.blank, kind: 'words' as const, waits: null, is: null }
    if (!is) return { name, kind, waits }
    // "Acme Inc." at the end of a sentence ends it.
    const next = pieces[nth + 1]
    return typeof next === 'string' && next.startsWith('.') ? valueInWords(is, locale).replace(/\.$/, '') : valueInWords(is, locale)
  })
  return typeof pieces[last] === 'object' ? [...filled, '.'] : filled
}

/** Those that whoever may only fill them in is asked for: the ones that were left open, also once they are filled in. */
export const isToFill = ({ waits }: Pick<Blank, 'waits'>): boolean => waits !== null

/** Those that are still to be filled in. */
export const openBlanks = ({ blanks }: Pick<Filled, 'blanks'>): Blank[] => blanks.filter(({ is }) => is === null)

/** What is typed for a number, in the marks of a language and with the sign of a currency or without: "1,500", "$250.50". Undefined where it is none. */
export const numberTyped = (typed: string, locale: string): number | undefined => {
  const marks = new Intl.NumberFormat(locale).formatToParts(12345.6)
  const [group, decimal] = (['group', 'decimal'] as const).map((which) => marks.find(({ type }) => type === which)?.value ?? '')
  const bare = typed.normalize('NFKC').replace(/[\s\p{Sc}]/gu, '').replace(/^[A-Z]{1,3}|[A-Z]{3}$/g, '')
  // A page with a script sends it with a point, whatever the language: that is one where it is not what stands between the thousands.
  const isGrouped = group === '.' && /^\d{1,3}(?:\.\d{3})+$/.test(bare)
  const [whole, part, ...more] = isGrouped ? [bare] : bare.split(bare.includes(decimal) ? decimal : '.')
  if (more.length > 0) return undefined
  const thousands = group ? whole.split(group.normalize('NFKC').trim() || ' ') : [whole]
  if (thousands.length > 1 && !thousands.every((digits, nth) => (nth === 0 ? /^\d{1,3}$/ : /^\d{3}$/).test(digits))) return undefined
  const plain = thousands.join('')
  if (!/^\d+$/.test(plain) || (part !== undefined && !/^\d+$/.test(part))) return undefined
  return Number(part === undefined ? plain : `${plain}.${part}`)
}

/** What a new amount is in. Procedure writes every organization's documents in it, and an amount that is written down says its own. */
export const CURRENCY = 'USD'

/** The boxes of one blank, by their names in a form. The document has the same, by `DOCUMENT`. */
export const boxOf = (name: string) => ({ is: `is:${name}`, open: `open:${name}`, waits: `waits:${name}`, committee: `committee:${name}` })
export const DOCUMENT = '#document'
/** Sent along with a document that follows what was written. */
export const DOCUMENT_FOLLOWS = 'document-follows'
