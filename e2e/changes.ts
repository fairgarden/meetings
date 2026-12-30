/**
 * Changes to the documents that are as long as there is room for on the screen
 * in the room, each of another kind. With one letter `more` each is too long.
 */

export interface ChangedText {
  title: string
  before: string
  after: string
}

const WORDS = 'a plot is kept by the member it was given to and by nobody else for as long as they are a member and the garden committee has a list of who that is'.split(' ')
/** One sentence of exactly that many letters. */
const sentence = (letters: number): string => {
  let words = 'Every'
  for (let nth = 0; words.length < letters; nth += 1) words += ` ${WORDS[nth % WORDS.length]}`
  return `${words.slice(0, letters - 1).trimEnd().padEnd(letters - 1, 'e')}.`
}
/** The same with a word in it that goes. */
const withAlways = (words: string) => words.replace(' kept ', ' always kept ')
const ALWAYS = 'always '.length

/** Short ones: their words are larger, and beside the names there is less room for that. */
export const SHORT_CHANGES: Record<string, ChangedText[]> = {
  'a few words': [{ title: 'Section 1.1: Our name', before: withAlways(sentence(82)), after: sentence(82) }],
  'a sentence of its own': [{ title: 'Section 1.2: Our purpose', before: withAlways(sentence(190)), after: sentence(190) }],
}

export const changesAt = (more = 0): Record<'a word that goes' | 'a sentence that comes' | 'a paragraph that goes' | 'two texts', ChangedText[]> => {
  const plot = sentence(420 - ALWAYS + more)
  const added = sentence(200)
  const gone = sentence(336 + more)
  const [first, second] = [sentence(168 - ALWAYS), sentence(168 - ALWAYS + more)]
  return {
    'a word that goes': [{ title: 'Section 2.1: Who keeps a plot', before: withAlways(plot), after: plot }],
    'a sentence that comes': [{ title: 'Section 2.2: Whose plot it is', before: added, after: `${added} ${sentence(219 + more)}` }],
    'a paragraph that goes': [{ title: 'Section 2.5: Water', before: `${sentence(80)}\n\nWatering\n\n${gone}`, after: `${sentence(80)}\n\nWatering` }],
    'two texts': [
      { title: 'Section 3.1: Tools', before: withAlways(first), after: first },
      { title: 'Section 3.2: The shed', before: withAlways(second), after: second },
    ],
  }
}
