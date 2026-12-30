import { numberTyped } from '../blanks.ts'

/**
 * What a motion's own words have, and what was chosen for it hasn't: a day that
 * nobody took over, or another amount. It is only said beside it, for somebody
 * to look again.
 */

const escaped = (words: string) => words.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
/** The months as a language writes them, by themselves and in a date, the longest first. */
const monthsIn = (locale: string): string[] => {
  const all = (['long', 'short'] as const).flatMap((month) =>
    Array.from({ length: 12 }, (_, nth) => new Date(Date.UTC(2026, nth, 15))).flatMap((day) => [
      new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' }).format(day),
      new Intl.DateTimeFormat(locale, { month, day: 'numeric', timeZone: 'UTC' }).formatToParts(day).find(({ type }) => type === 'month')?.value ?? '',
    ])
  )
  // A language that numbers its months has none to look for.
  return [...new Set(all)].filter((name) => /^\p{L}{2,}/u.test(name)).sort((one, other) => other.length - one.length)
}

/** "from March 1", "in April": each day or month in them, with the word before it. */
export const daysIn = (words: string, locale: string): string[] => {
  const before = String.raw`(?:(?<!\p{L})\p{Ll}{2,8}\s+)?`
  const names = monthsIn(locale)
  const days = names.length > 0 ? [String.raw`${before}(?:\d{1,2}\.?\s+)?(?<!\p{L})(?:${names.map(escaped).join('|')})(?!\p{L})\.?(?:\s+\d{1,2}(?!\d)(?:st|nd|rd|th)?)?(?:,?\s+\d{4}(?!\d))?`] : []
  const all = words.match(new RegExp([...days, String.raw`${before}(?<!\d)(?:\d{4}-\d\d-\d\d|\d{1,2}/\d{1,2}/\d{2,4})(?!\d)`].join('|'), 'gu')) ?? []
  // "May" can be the first word of a sentence, and no month at all.
  return [...new Set(all.map((one) => one.trim().replace(/[.,]$/, '')).filter((one) => /[\s\d]/.test(one)))]
}

/** "$30": each amount of money in them, as it stands there. */
export const amountsIn = (words: string, locale: string): { says: string; is: number }[] =>
  (words.match(/\p{Sc}\s?\d(?:[\d.,]*\d)?|(?<![\d.,])\d(?:[\d.,]*\d)?\s?\p{Sc}/gu) ?? []).flatMap((says) => {
    const is = numberTyped(says, locale)
    return is === undefined ? [] : [{ says, is }]
  })
/** Those amounts, where the one that was chosen is not among them. */
export const otherAmounts = (words: string, chosen: number | null, locale: string): string[] => {
  const all = amountsIn(words, locale)
  return all.some(({ is }) => is === chosen) ? [] : [...new Set(all.map(({ says }) => says))]
}
