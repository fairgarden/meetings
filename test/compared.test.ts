import { describe, expect, it } from 'vitest'
import { rowText, type TextDiffRow } from '@fairgarden/design/content/text-diff'
import { compareTexts } from '@fairgarden/meetings/lib/compared'

const read = (rows: readonly TextDiffRow[]) => rows.map((row) => (row.type === 'changed' ? row.segments.map(({ type, text }) => (type === 'equal' ? text : type === 'deleted' ? `[-${text}-]` : `[+${text}+]`)).join('') : `${row.type}: ${row.text}`))
const compared = (before: string, after: string) => read(compareTexts(before, after)).join(' / ')

describe('two texts that are compared', () => {
  it.each([
    ['for up to $400.', 'for up to $450.', 'for up to [-$400-][+$450+].'],
    ['It costs $1,400.50, once.', 'It costs $1,450.50, once.', 'It costs [-$1,400.50-][+$1,450.50+], once.'],
    ['from 5:30 to 7 PM', 'from 6:30 to 7 PM', 'from [-5:30-][+6:30+] to 7 PM'],
    ['A reserve of 10% is kept.', 'A reserve of 15% is kept.', 'A reserve of [-10%-][+15%+] is kept.'],
    ['Dues are 20 € a year.', 'Dues are 25 € a year.', 'Dues are [-20 €-][+25 €+] a year.'],
    ['A plot is 100 square feet.', 'A plot is 80 square feet.', 'A plot is [-100-][+80+] square feet.'],
    ['On the 3rd Tuesday.', 'On the 4th Tuesday.', 'On the [-3rd-][+4th+] Tuesday.'],
  ])('have an amount whole: %s', (before, after, is) => {
    expect(compared(before, after)).toBe(is)
  })

  it('have what stays the same as it is, and paragraphs that come and go', () => {
    expect(compared('Dues are $20.\n\nThey are due in May.', 'Dues are $20.\n\nThey are due in June.\n\nThe fee is $5.')).toBe('equal: Dues are $20. / They are due in [-May-][+June+]. / inserted: The fee is $5.')
  })

  it('give back every letter of both', () => {
    const [before, after] = ['We pay $5, $5, and 7.5%, at 10:00.', 'We pay $5, $6, and 7.5%, at 11:00, or $5.']
    const [row] = compareTexts(before, after)
    expect([rowText(row, 'before'), rowText(row, 'after')]).toEqual([before, after])
  })

  it('are compared as they are where somebody has the characters in them that stand for an amount', () => {
    const odd = String.fromCodePoint(0xf0000)
    expect(compared(`A ${odd} for $5.`, `A ${odd} for $6.`)).toBe(`A ${odd} for $[-5-][+6+].`)
  })
})
