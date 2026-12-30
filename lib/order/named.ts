/**
 * The names of people who were at a meeting, in a text: a summary says what was
 * done, and never who said what, so whoever writes one is shown each name that
 * is in it. Free of anything that only runs on the server: it looks as they type.
 */

export interface Named {
  /** Where it is in the text. */
  from: number
  to: number
  /** The whole name of whoever it may be: more than one, where two are called the same. */
  people: string[]
}

/** What goes before a name and is none itself. */
const TITLES = new Set(['mr', 'mrs', 'ms', 'mx', 'dr', 'rev', 'sr', 'jr'])
/** One letter with its full stop, as in "Maya O.", says nothing by itself. */
const LONG_ENOUGH = 2

const plain = (word: string) => word.normalize('NFKC').replace(/[’ʼ]/g, "'")
const same = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0
/** A letter that has no capital, as in Chinese, is written the same in a name as anywhere. */
const hasCase = (word: string) => word.toLowerCase() !== word.toUpperCase()
const isCapital = (word: string) => hasCase(word) && word[0] !== word[0].toLowerCase()

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’ʼ-][\p{L}\p{M}\p{N}]+)*/gu
/** Written without spaces between words: a name is looked for anywhere in it. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u

interface Part {
  word: string
  person: string
}

const partsOf = (names: readonly string[]): Part[] =>
  names.flatMap((person) =>
    [...person.matchAll(WORD)]
      .map(([word]) => plain(word))
      .filter((word) => [...word].length >= LONG_ENOUGH && !TITLES.has(word.toLowerCase()))
      .map((word) => ({ word, person }))
  )

/**
 * Every name of somebody in `names` that a text has: the whole, or a part of it.
 * A part counts only as it is written in a name, with a capital, so that "will"
 * and "rose" are words; at the start of a sentence it can't be told, and is
 * shown. "Maya's" has her name in it. Two next to each other that are of one
 * person are one.
 */
export const namesIn = (text: string, names: readonly string[]): Named[] => {
  const parts = partsOf(names)
  const found: Named[] = []
  for (const match of text.matchAll(WORD)) {
    const word = plain(match[0])
    const bare = word.replace(/'s$/i, '')
    const people = [...new Set(parts.filter((part) => (!hasCase(part.word) || isCapital(word)) && (same(part.word, word) || same(part.word, bare))).map(({ person }) => person))]
    if (people.length > 0) found.push({ from: match.index, to: match.index + match[0].length - (parts.some((part) => same(part.word, word)) ? 0 : word.length - bare.length), people })
  }
  for (const { word, person } of parts) {
    if (!UNSPACED.test(word)) continue
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) if (!found.some(({ from, to }) => from < at + word.length && at < to)) found.push({ from: at, to: at + word.length, people: [person] })
  }
  found.sort((one, other) => one.from - other.from)
  return found.reduce<Named[]>((all, next) => {
    const last = all.at(-1)
    const both = last?.people.filter((person) => next.people.includes(person)) ?? []
    // The full stop of an initial is between them at most.
    if (last && both.length > 0 && /^[\s.]*$/.test(text.slice(last.to, next.from))) all[all.length - 1] = { from: last.from, to: next.to, people: both }
    else all.push(next)
    return all
  }, [])
}
