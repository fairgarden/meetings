import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from './languages.ts'
import { asksOf, capital, HOLES, motionFrom, type Asks, type Sentence, type Starts } from './motion-words.ts'

/** What each language has for the words around a motion: see `motion-words.ts`. */

interface Holes extends Record<string, string> {
  name: string
  what: string
  as: Asks
}
/** One of the sentences that a motion reads as, for wherever its words are still to come. */
export const sentenceOf = async (message: (values: Holes, options: { locale: LanguageTag }) => Promise<string>, locale: LanguageTag): Promise<Sentence> => {
  const [that, to, word] = await Promise.all([message({ ...HOLES, as: 'that' }, { locale }), message({ ...HOLES, as: 'to' }, { locale }), Locale.MotionTo.text({}, { locale })])
  return { that, to, word }
}

/** Whether these words go after "that" in a sentence of this language. */
export const asksIn = async (what: string, locale: LanguageTag): Promise<Asks> => asksOf(what, await Locale.MotionTo.text({}, { locale }))

export const startsIn = async (locale: LanguageTag): Promise<Starts> => {
  const words = { locale }
  const [plain, named, word, begins] = await Promise.all([Locale.MotionStarts.text({}, words), Locale.MotionStartsNamed.text({}, words), Locale.MotionTo.text({}, words), Locale.MotionBegins.text({}, words)])
  return { plain, named, word, begins }
}

/** The motion that somebody typed, as it is kept: null where there is none in it. */
export const motionIn = async (typed: string | null, locale: LanguageTag): Promise<string | null> => (typed && motionFrom(typed, await startsIn(locale))) || null

/** What a motion says, as a sentence of its own: "That the dues be $30 a year.", "To ask the city for a second line." */
export const thatIs = async (words: string, locale: LanguageTag): Promise<string> => {
  const as = await asksIn(words, locale)
  return as === 'to' ? capital(words, locale) : Locale.ThatWords.text({ words }, { locale })
}
