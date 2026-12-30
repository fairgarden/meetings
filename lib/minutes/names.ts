/**
 * Finds the names of whoever was at a meeting in what is written about it: a
 * summary says what was done, and not who said what. The page marks them as
 * they are typed, and says what could be there instead.
 *
 * Free of imports: the browser has this too.
 */

/** Somebody who was there, as the others know them, and what they are in the organization. */
export interface Named {
  name: string
  positions: readonly string[]
}
/** One name in a text, from where until where, and whose it can be. */
export interface Found {
  from: number
  to: number
  who: readonly Named[]
}

/**
 * First names that are words of the language as well. By itself such a word is
 * taken for what it says: "It may rain", "a rose by the gate". It is a name
 * where a last name or its first letter comes after it.
 */
const WORDS_TOO = new Set(
  `ace al amber an angel april art ash aspen aurora autumn basil bay bill birch blossom bo bob bridge brook brooks buck bud buddy bunny candy carol case cash chance charity chase cherry chip christian
  clay cliff clover cooper coral crystal daisy dale dawn dean denim destiny dick do dolly don dove drew duke earl east eden ember ernest eve faith fern finch fleur flora forest forrest fox frank gale garland garnet gene ginger
  glen grace grant gray guy harmony haven hazel heath heather herb holly honey hope hunter iris ivy jack jade jasmine jay jewel joy june junior juniper kale kitty lance lane lark laurel lee liberty lily linden long
  love lucky mace major maple marina mark marsh mason may melody mercy merry miles mint misty mo money moss my myrtle nick noble norm oak olive opal page paige pansy parker patience pat pearl peg penny pepper peony petal phil piper
  poppy porter price prince pru queen rain ray red reed rich rick river rob robin rock rod roman rose rosemary rowan ruby rue rush rusty rye sage sandy satin savannah scout serenity shade shelly sienna skip sky so sonny spike spring star stone
  stormy sue summer sun sunny taylor teal temple terra tiger timber trace trip troy true trinity tucker van victor violet vine wade walker wane ward warren west wheat will willow win winter woody wren zinnia`.split(/\s+/)
)

/** Letters of other alphabets that nobody can tell from ours by looking, and those that no accent is taken from. */
const LOOKS_LIKE: Readonly<Record<string, string>> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', һ: 'h', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', ԁ: 'd', ԛ: 'q', ԝ: 'w', ӏ: 'l',
  α: 'a', β: 'b', ε: 'e', ζ: 'z', η: 'n', ι: 'i', κ: 'k', μ: 'm', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
  ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', æ: 'ae', œ: 'oe', ı: 'i', ħ: 'h',
  '’': "'", '‘': "'", ʼ: "'", '`': "'", '´': "'", '‐': '-', '‑': '-', '–': '-', '\u00a0': ' ', '\u202f': ' ',
}
/** Without accents, in small letters, and with nothing that can't be seen; and where in the text each letter of it came from. */
const plain = (text: string): { letters: string; at: number[] } => {
  let letters = ''
  const at: number[] = []
  let index = 0
  for (const character of text) {
    // A capital can look like one of ours where its small letter does not: Н is an H, and н is none.
    const bare = character.normalize('NFKD').replace(/[\p{M}\p{Cf}]/gu, '')
    for (const one of bare.toLowerCase()) {
      const same = LOOKS_LIKE[one] ?? one
      for (const letter of same) {
        letters += letter
        at.push(index)
      }
    }
    index += character.length
  }
  at.push(text.length)
  return { letters, at }
}

const isLetter = (character: string | undefined): boolean => character !== undefined && /[\p{L}\p{N}]/u.test(character)
const isCapital = (character: string | undefined): boolean => character !== undefined && character !== character.toLowerCase()
const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every way somebody is written, and whether it can be a word that means something else. */
const waysOf = (name: string): { is: string; isWord: boolean }[] => {
  const parts = plain(name).letters.split(/\s+/).map((part) => part.replace(/[.,]+$/, '')).filter(Boolean)
  const [first, ...rest] = parts
  if (!first) return []
  const last = rest.at(-1)
  return [
    ...(rest.length > 0 ? [{ is: parts.join(' '), isWord: false }] : []),
    ...(rest.length > 1 && last ? [{ is: `${first} ${last}`, isWord: false }] : []),
    // "Ana C." of somebody who is called "Ana Costa" here.
    ...(last && last.length > 1 ? [{ is: `${first} ${last[0]}`, isWord: false }] : []),
    ...(first.length > 1 ? [{ is: first, isWord: WORDS_TOO.has(first) || first.length < 3 }] : []),
    // A last name alone, unless that is a letter.
    ...rest.filter((part) => part.length > 2).map((part) => ({ is: part, isWord: WORDS_TOO.has(part) })),
  ]
}

/**
 * Every name of these people in a text, in the order they are in it. It goes by
 * whole words, whatever accents and capitals somebody typed them with.
 */
export const namesIn = (text: string, people: readonly Named[]): Found[] => {
  const { letters, at } = plain(text)
  const all = people.flatMap((one) => waysOf(one.name).map((way) => ({ ...way, one })))
  const found: { from: number; to: number; who: Set<Named> }[] = []
  // The longest first: "Ana C." is one name, and not "Ana" with something after it.
  for (const { is, isWord, one } of all.sort((some, other) => other.is.length - some.is.length)) {
    for (const match of letters.matchAll(new RegExp(escaped(is).replace(/ /g, '\\.?\\s+'), 'gu'))) {
      const [start, end] = [match.index, match.index + match[0].length]
      const [from, to] = [at[start], at[end]]
      const typed = text.slice(from, to)
      if (isLetter(letters[start - 1]) || isLetter(letters[end])) continue
      // "Ana-Maria" is somebody else; "Ana-led" is not.
      if ((letters[end] === '-' && isCapital(text[at[end + 1]])) || (letters[start - 1] === '-' && isLetter(letters[start - 2]))) continue
      if (isWord || (is.length < 4 && !is.includes(' ') && !isCapital(typed[0]))) continue
      const same = found.find((other) => other.from === from && other.to === to)
      if (same) same.who.add(one)
      else if (!found.some((other) => from < other.to && to > other.from)) found.push({ from, to, who: new Set([one]) })
    }
  }
  return found.sort((some, other) => some.from - other.from).map(({ from, to, who }) => ({ from, to: takesDot(text, to, [...who]), who: [...who] }))
}

/** "Ana C." with its period: that is part of the name, unless the sentence ends with it. */
const takesDot = (text: string, to: number, who: readonly Named[]): number => (text[to] === '.' && /\s\S$/u.test(text.slice(0, to)) && who.length > 0 && !/^\.\s*$/.test(text.slice(to)) ? to + 1 : to)

/** Whether a sentence begins there, so that what is put there has a capital. */
const beginsSentence = (text: string, at: number): boolean => /(?:^|[.!?…]["”’)]*\s+|\n\s*)$/u.test(text.slice(0, at))

/** The text with something else in place of a name. */
export const putInstead = (text: string, { from, to }: Pick<Found, 'from' | 'to'>, words: string): string => {
  const said = beginsSentence(text, from) ? words.slice(0, 1).toLocaleUpperCase() + words.slice(1) : words
  return text.slice(0, from) + said + text.slice(to)
}
