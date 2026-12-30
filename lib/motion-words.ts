/**
 * How the words of a motion are put together. What is kept of one is what goes
 * on from "I move": "the organization buy two hoses.", which a "that" is put
 * before, or "to ask the city for a second line.", which has none. Who moves it
 * is put in front by `itemInWords`; the form shows the same sentence as it is
 * typed. The words of each language for it are in `motion-sentences.ts`.
 *
 * Free of imports: the browser has these too.
 */

/** Stand in for the name and for the rest in a sentence that is filled in later, wherever a language puts them. */
export const HOLES = { name: '\u0002', what: '\u0003' } as const

/** Whether a motion says that something be so, or to do something. */
export type Asks = 'that' | 'to'

/** The same sentence for either, with `HOLES` in it, and the word that what somebody is to do begins with. */
export interface Sentence extends Record<Asks, string> {
  word: string
}

const beginsWith = (words: string, start: string): boolean => words.slice(0, start.length).toLowerCase() === start.toLowerCase() && /^(?:$|[\s:,])/.test(words.slice(start.length))

/** What somebody does, in English, and is nobody's name: "Sterling" ends like one of them. */
const DOING: ReadonlySet<string> = new Set(('adding aerating applying arranging asking assembling attending baking balancing booking bringing building burning buying calling carrying changing checking choosing ' +
  'cleaning clearing closing collecting comparing composting cooking copying counting covering cutting decorating deciding delivering digging distributing doing drafting ' +
  'draining dressing dusting emptying exchanging feeding fertilizing filing filling finding finishing fixing folding gathering getting giving greeting grinding ' +
  'hanging harvesting hauling helping hosting inspecting installing insulating inviting joining keeping labeling laying learning leading lending leveling lifting lighting listing ' +
  'loading locking looking making marking measuring mending mixing mounting moving mowing mulching numbering oiling opening ordering organizing packing ' +
  'painting patching paying picking planning planting polishing posting potting preparing printing pruning publishing pulling putting raising raking reading ' +
  'receiving recording recycling recruiting registering removing renewing repairing replacing reporting reseeding resetting restocking returning reviewing rinsing running sanding saving ' +
  'scheduling scraping screening scrubbing sealing searching securing seeding selecting sending servicing setting sharing sharpening shoveling showing shredding ' +
  'shutting sifting signing sorting sowing splitting spraying spreading staining staking starting stocking storing straightening submitting surveying swapping sweeping switching ' +
  'taking talking teaching telling testing thanking thinning tidying training transplanting treating trimming turning tying unloading unlocking unpacking updating ' +
  'using visiting washing watching watering weeding weighing winterizing wiping working wrapping writing').split(' '))
/** What something to do is called, as it goes within a sentence: "Raking the leaves" as "raking the leaves". Whatever else begins with a capital may be a name, and is quoted as it is. */
export const asThing = (called: string, locale: string): string => {
  if (!locale.startsWith('en') || !/^\p{Lu}/u.test(called)) return called
  const [first] = called.split(/\s/, 1)
  return DOING.has(first.toLowerCase()) ? first.toLowerCase() + called.slice(first.length) : `“${called}”`
}

export const asksOf = (what: string, word: string): Asks => (word !== '' && beginsWith(what.trimStart(), word) ? 'to' : 'that')

/** What stands before the words of a motion, and what comes after them. `what` is how they begin. */
export const aroundWhat = (sentence: Sentence, name: string, what: string): [before: string, after: string] => {
  const [before, after = ''] = sentence[asksOf(what, sentence.word)].replace(HOLES.name, () => name).split(HOLES.what)
  return [before, after]
}

/** The words without one that they begin with, if they do. */
export const withoutStart = (typed: string, start: string): string => {
  const words = typed.trim()
  return start && beginsWith(words, start) ? words.slice(start.length).replace(/^[\s:,]+/, '') : words
}

/** What people type before a motion though it is there already. Each is one of a list with `BETWEEN` between them. */
export interface Starts {
  /** "I move that", "move to", "that" */
  plain: string
  /** The same after a name: "moves that", "moved to" */
  named: string
  /** The word that what somebody is to do begins with, and which stays: "to" */
  word: string
  /** What the box begins with, which is nothing by itself: "the organization" */
  begins: string
}
const BETWEEN = ' / '
/** One word of a name. A motion that begins with the like is not cut off: nothing in it moves anything. */
const NAME = /^\p{Lu}[\p{L}\p{M}.'’-]*\s+/u
const MOST_OF_A_NAME = 4

const alike = (words: string) => words.replaceAll('’', "'").replace(/\s/g, ' ')
const without = (words: string, all: string, word: string): string | undefined => {
  const flat = alike(words)
  // The longest that is there: "I move that" before "I move".
  const start = all.split(BETWEEN).sort((a, b) => b.length - a.length).find((one) => beginsWith(flat, alike(one)))
  if (start === undefined) return undefined
  const rest = words.slice(start.length).replace(/^[\s:,]+/, '')
  return word && rest && alike(start).toLowerCase().split(' ').at(-1) === word.toLowerCase() ? `${word} ${rest}` : rest
}

/** What somebody typed for a motion, without what stands before it already and what some type all the same: "I move that", "Dan W. moves that". Empty where nothing is left but what the box began with. */
export const motionFrom = (typed: string, { plain, named, word, begins }: Starts): string => {
  let words = typed.trim().replace(/[^\S\n]+/g, ' ')
  const once = (): string | undefined => {
    const found = without(words, plain, word)
    if (found !== undefined) return found
    let rest = words
    for (let nth = 0; nth <= MOST_OF_A_NAME; nth += 1) {
      const after = without(rest, named, word)
      if (after !== undefined) return after
      const cut = rest.replace(NAME, '')
      if (cut === rest) return undefined
      rest = cut
    }
    return undefined
  }
  // Some type it twice: "that I move that".
  for (let nth = 0; nth < 3; nth += 1) words = once() ?? words
  // A sentence goes on: "The organization" is "the organization" in it.
  const [article] = begins.split(' ')
  if (article && beginsWith(words, article)) words = article + words.slice(article.length)
  return words.replace(/[\s:,]+$/, '') === begins ? '' : words
}

/** A name can end in a period of its own, and what somebody typed with a mark: with that of the sentence it is one. */
export const withOneEnd = (text: string): string => text.replaceAll(/(?<!\.)\.\.(?!\.)/g, '.').replaceAll(/([!?]”)\./g, '$1')

/** The same words to go on within another sentence. */
export const withoutEnd = (words: string): string => words.replace(/[.\s]+$/u, '')
/** The end of a sentence, where nobody typed one. */
export const ended = (words: string): string => (/[.!?…][)\]"'”’»]*$/u.test(words) ? words : `${words}.`)
/** The same words as a sentence of their own. */
export const capital = (words: string, locale: string): string => words.charAt(0).toLocaleUpperCase(locale) + words.slice(1)
