import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { begunFrom, boxOf, openBlanks, valueInWords, type Filled } from '../blanks.ts'
import { filledIn, type FillingContext } from '../filling.ts'
import { lineIn, numberIn, oneOf, wordsIn } from '../form-fields.ts'
import { MOST, type Wrong } from '../item-forms.ts'
import type { LanguageTag } from '../languages.ts'
import { motionIn, startsIn } from '../motion-sentences.ts'
import { capital, withoutStart } from '../motion-words.ts'
import { isMotionKind, type MotionKind } from '../order/motions.ts'
import type { Site } from '../site.ts'
import { templateAt, type Template } from '../templates.ts'
import { isDay } from '../times.ts'
import { LATER, type Moved } from './doing.ts'
import { isMain } from './held.ts'

/**
 * What somebody moves at a meeting, as a form posts it: whoever keeps it writes
 * down what was said aloud, and a member what they are about to say. It is as
 * short as it can be, since a room waits for it. What is wrong is a word for
 * each box, which the page has a sentence for.
 */

/** What a motion is made of: a template, or a kind of the book's. `main` is one in somebody's own words. */
export type Made = { template: Template } | { kind: MotionKind }

/** Which one an address is of. */
export const madeOf = async (site: Site, body: string, segment: string, locale: LanguageTag): Promise<Made | undefined> => {
  // `divide-assembly` is the vote itself, taken again: there is nothing to write down of it.
  if (isMotionKind(segment)) return segment === 'divide-assembly' || segment === 'close-nominations' ? undefined : { kind: segment }
  const template = await templateAt(site, body, segment, locale)
  return template && { template }
}

/** How much of a motion is what it is called, where nobody says. */
const TITLE_LETTERS = 60
/** What a motion is called by its words: without whose it is to do, and no longer than a title. */
export const titleFromWords = async (words: string, locale: LanguageTag): Promise<string> => {
  const { begins, word } = await startsIn(locale)
  const [first] = withoutStart(withoutStart(words, begins), word).split(/(?<=[.!?])\s|\n/)
  const said = first.trim().replace(/[.;,:]+$/, '')
  const called = capital(said, locale)
  if (called.length <= TITLE_LETTERS) return called
  const cut = called.slice(0, TITLE_LETTERS)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), TITLE_LETTERS / 2)).replace(/[\s.,;:–—-]+$/, '')}…`
}

/** What one from a template is called: by the first thing in it that is said in words, "Buy two combination locks". Nobody is asked, as the room waits. */
export const titleFromBlanks = async ({ from, blanks }: Pick<Filled, 'from' | 'blanks'>, name: string, locale: LanguageTag): Promise<string> => {
  const first = blanks.find(({ is }) => is !== null && !('money' in is) && !('number' in is) && !('date' in is))?.is
  if (!first) return name
  const what = { what: valueInWords(first, locale) }
  const words = { locale }
  const title = from === 'buy' ? await LocalePages.TitleBuy.text(what, words) : from === 'project' ? await LocalePages.TitleProject.text(what, words) : from === 'event' ? await LocalePages.TitleEvent.text(what, words) : from === 'join' ? await LocalePages.TitleJoin.text(what, words) : from === 'leave' ? await LocalePages.TitleLeave.text(what, words) : `${name}: ${what.what}`
  return title.slice(0, MOST.title)
}

/** The blanks of one, of which any can stay open: it is on the screen at once, and the rest is filled in as it is said. */
const filledSoFar = (form: FormData, was: Filled, context: FillingContext): { filled: Filled } | { wrong: Wrong } => {
  const all = new FormData()
  for (const [name, value] of form) all.append(name, value)
  for (const { name } of was.blanks) {
    const box = boxOf(name)
    if (!form.getAll(box.is).some((one) => typeof one === 'string' && one.trim())) all.set(box.open, 'yes')
  }
  const read = filledIn(all, { ...was, blanks: was.blanks.map((blank) => ({ ...blank, canWait: true })) }, context)
  if ('wrong' in read) return read
  return { filled: { ...read.filled, blanks: read.filled.blanks.map((blank, nth) => ({ ...blank, canWait: was.blanks[nth].canWait })) } }
}

/** The longest a break is, in minutes. */
const LONGEST_BREAK = 240

export interface MovingContext extends FillingContext {
  locale: LanguageTag
  /** How what is amended reads as it is. */
  reads?: string
  /** One in somebody's own words can be on the screen before there are any: the secretary writes them down as they come. */
  canWait?: boolean
}

const amendedTo = (words: string | null, { reads }: MovingContext): Moved | { wrong: Wrong } => {
  if (!words) return { wrong: { words: 'needs-new-words' } }
  return words === reads?.trim() ? { wrong: { words: 'same-words' } } : { kind: 'amend', words }
}

/** What a form for one says, but for whose it is. */
export const movedIn = async (form: FormData, made: Made, context: MovingContext): Promise<Moved | { wrong: Wrong }> => {
  const { locale, committees } = context
  const words = { locale }
  if ('template' in made) {
    const read = filledSoFar(form, begunFrom(made.template), context)
    if ('wrong' in read) return read
    return { kind: 'main', filled: read.filled, title: await titleFromBlanks(read.filled, made.template.name, locale) }
  }
  const { kind } = made
  if (isMain(kind)) {
    const motion = await motionIn(wordsIn(form, 'motion', MOST.motion), locale)
    if (!motion) return context.canWait ? { kind, words: null, title: null } : { wrong: { motion: 'needs-motion' } }
    return { kind, words: motion, title: await titleFromWords(motion, locale) }
  }
  const said = wordsIn(form, 'words', MOST.motion)
  switch (kind) {
    case 'amend':
      return amendedTo(await motionIn(said, locale), context)
    case 'refer': {
      const picked = lineIn(form, 'committee', MOST.name)
      const committee = committees.find(({ id }) => id === picked)?.name ?? picked
      const until = lineIn(form, 'until', 20)
      return committee ? { kind, committee, words: said, until: isDay(until) ? until : null } : { wrong: { committee: 'needs-committee' } }
    }
    case 'postpone':
      return { kind, until: oneOf(form, 'until', ['next', LATER]) ?? 'next' }
    case 'recess': {
      const lasts = numberIn(form, 'lasts', LONGEST_BREAK)
      return lasts === undefined ? { wrong: { lasts: 'not-minutes' } } : { kind, lasts }
    }
    case 'reconsider': {
      const on = lineIn(form, 'on', 60)
      return on ? { kind, on } : { wrong: { on: 'needs-which' } }
    }
    case 'take-from-table': {
      const item = lineIn(form, 'item', 60)
      return item ? { kind, item } : { wrong: { item: 'needs-which' } }
    }
    default:
      return { kind, words: said }
  }
}

/** Whether what a motion is called was made from its blanks: then it follows them as they are filled in. */
export const calledAfter = async (motion: { title: string | null; filled: Filled | null }, now: Filled, name: string | undefined, locale: LanguageTag): Promise<string | null> => {
  if (!motion.filled || !name || motion.title !== (await titleFromBlanks(motion.filled, name, locale))) return motion.title
  return titleFromBlanks(now, name, locale)
}

/** Which blank is asked about now: the first that is open. */
export const askedNow = ({ filled }: { filled: Filled | null }) => (filled ? openBlanks(filled)[0] : undefined)
