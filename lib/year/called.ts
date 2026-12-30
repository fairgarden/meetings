/** Whether two things on an agenda are the same, or could be, by what somebody called each. */

const SMALL = new Set(['the', 'a', 'an', 'and', 'of', 'for', 'to', 'in', 'on', 'our', 'by', 'with', 'at', 'is', 'be', 'new', 'report', 'motion', 'item', 'that', 'this', 'year', 'annual', 'yearly', 'monthly', 'quarterly'])
const wordsIn = (text: string): string[] =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’]s?\b/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
const asCalled = (text: string): string => wordsIn(text).filter((word) => word !== 'the').join(' ')
/** Whether two things on an agenda are one by what they are called, and whether they could be. */
export const isCalledAs = (one: string, other: string): boolean => asCalled(one) !== '' && asCalled(one) === asCalled(other)
const telling = (text: string) => new Set(wordsIn(text).filter((word) => !SMALL.has(word) && !/^\d+$/.test(word)).map((word) => word.replace(/(?<=\p{L}{3})s$/u, '')))
export const isCalledLike = (one: string, other: string): boolean => {
  const [these, those] = [telling(one), telling(other)]
  const both = [...these].filter((word) => those.has(word)).length
  return both * 2 > Math.min(these.size, those.size)
}
