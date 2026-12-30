import { diffText, type TextDiffRow } from '@fairgarden/design/content/text-diff'

/**
 * What goes and what comes between two texts, as the design system compares
 * them, but for what is read as one: an amount, a time, a share. "$400" that
 * is to be "$450" goes and comes whole, and not as a "$" that stays with other
 * figures after it.
 */

const FIGURES = String.raw`\d+(?:[.,:]\d+)*`
/** Figures with what belongs to them, where no letter does: "3rd" is a word. */
const AMOUNT = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:\p{Sc}\s?${FIGURES}|${FIGURES}(?:\s?\p{Sc}|\s?%)?)(?![\p{L}\p{N}])`, 'gu')

/** Characters that no text has: each stands for one amount, as one character is compared as one word. */
const FIRST = 0xf0000
const LAST = 0xffffd
const STANDS_FOR_ONE = /[\u{f0000}-\u{ffffd}]/gu

export const compareTexts = (before: string, after: string): TextDiffRow[] => {
  if (before.search(STANDS_FOR_ONE) >= 0 || after.search(STANDS_FOR_ONE) >= 0) return diffText(before, after)
  const amounts: string[] = []
  const known = new Map<string, string>()
  const put = (amount: string): string => {
    const one = known.get(amount)
    if (one) return one
    if (FIRST + amounts.length > LAST) return amount
    const stands = String.fromCodePoint(FIRST + amounts.length)
    amounts.push(amount)
    known.set(amount, stands)
    return stands
  }
  const back = (text: string) => text.replace(STANDS_FOR_ONE, (stands) => amounts[stands.codePointAt(0)! - FIRST])
  return diffText(before.replace(AMOUNT, put), after.replace(AMOUNT, put)).map((row) => (row.type === 'changed' ? { ...row, segments: row.segments.map((segment) => ({ ...segment, text: back(segment.text) })) } : { ...row, text: back(row.text) }))
}
