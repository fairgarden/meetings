import { numberTyped, type BlankAsked, type BlankKind } from '../blanks.ts'
import type { Changeable } from '../item-forms.ts'
import type { LanguageTag } from '../languages.ts'
import type { Named } from '../naming.ts'
import type { Template, TemplateSaid } from '../templates.ts'
import { askedOf, type AskedValue } from './choosing.ts'
import type { From, GivenAs, Tie } from './kinds.ts'
import { amountsIn, daysIn } from './noticing.ts'
import { valueOfSetting } from './words.ts'

/**
 * From a motion in somebody's own words to a template, and back. A template
 * that says nearly the same is offered to begin with, with what the motion has
 * for its blanks; and what was made of a motion without one can be kept as a
 * template, with blanks where the next motion will say something else.
 */

/*
 * A template that comes close.
 */

/** The words that say something: a short one is in every motion. */
const tellingIn = (words: string, locale: string): string[] => [...new Set((words.replaceAll(/\[[^\]]*\]/g, ' ').toLocaleLowerCase(locale).match(/\p{L}{4,}/gu) ?? []))]
/** "due" and "dues", "member" and "membership". */
const isSameWord = (one: string, other: string) => one.startsWith(other) || other.startsWith(one)
const shareOf = (of: readonly string[], among: readonly string[]): number => (of.length === 0 ? 0 : of.filter((one) => among.some((other) => isSameWord(one, other))).length / of.length)

const ENOUGH = 0.5
const AT_MOST = 3
/** Those that a motion could have been made from, by the words the two share, the closest first: only ones that say what is to come of it. */
export const closeTo = <Its extends Pick<Template, 'name' | 'motion' | 'changes' | 'isOffered'>>(words: string, all: readonly Its[], locale: string): Its[] => {
  const its = tellingIn(words, locale)
  return all
    .filter(({ changes, isOffered }) => isOffered && changes.length > 0)
    .map((one) => ({ one, share: Math.max(shareOf(tellingIn(one.motion, locale), its), shareOf(tellingIn(one.name, locale), its)) }))
    .filter(({ share }) => share >= ENOUGH)
    .sort((one, other) => other.share - one.share)
    .slice(0, AT_MOST)
    .map(({ one }) => one)
}

export interface Known extends Changeable {
  people: readonly Named[]
  locale: LanguageTag
}

/** Each number in the words that isn't in an amount or a day. */
const numbersIn = (words: string, locale: string): { says: string; is: number }[] => {
  const without = [...amountsIn(words, locale).map(({ says }) => says), ...daysIn(words, locale)].reduce((rest, one) => rest.replace(one, ' '), words)
  return (without.match(/(?<![\d.,\p{L}])\d(?:[\d.,]*\d)?(?![\d\p{L}])/gu) ?? []).flatMap((says) => {
    const is = numberTyped(says, locale)
    return is === undefined ? [] : [{ says, is }]
  })
}

const only = <One>(all: readonly One[]): One | undefined => (all.length === 1 ? all[0] : undefined)
const isIn = (words: string, name: string) => new RegExp(String.raw`(?<!\p{L})${name.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)}(?!\p{L})`, 'iu').test(words)

/** What the words have for something that is asked for, where they have one such thing and no more. */
const saidFor = async (asked: AskedValue, words: string, { people, committees, positions, locale }: Known): Promise<GivenAs | undefined> => {
  const { kind, unit } = asked
  if (kind === 'person') {
    const found = only(people.filter(({ account, name }) => account && name && isIn(words, name)))
    return found && { is: found.account!, says: found.name! }
  }
  if (kind === 'committee') {
    const found = only(committees.filter(({ name }) => isIn(words, name)))
    return found && { is: found.id, says: found.name }
  }
  if (kind === 'position') {
    const found = only(positions.filter(({ title }) => isIn(words, title)))
    return found && { is: found.id, says: found.title }
  }
  if (kind === 'money' || kind === 'amount') {
    const found = only(amountsIn(words, locale))
    if (found) return { is: found.is, says: found.says }
  }
  if (kind === 'number' || kind === 'amount') {
    const found = only(numbersIn(words, locale))
    return found && { is: found.is, says: await valueOfSetting(found.is, { type: 'number', unit }, locale) }
  }
  return undefined
}

/** What is to come of a motion by a template that it wasn't made from, with what its words have in place of the blanks. What they don't have is left for somebody to say. */
export const tiesFrom = async (ties: readonly Tie[], words: string, known: Known): Promise<Tie[]> => {
  const found = async (from: From, asked: AskedValue): Promise<GivenAs | undefined> => ('is' in from ? from : saidFor(asked, words, known))
  const all = await Promise.all(
    ties.map(async (tie): Promise<Tie | undefined> => {
      if (tie.what !== 'setting' && tie.what !== 'service') return tie
      // A day is never taken over: somebody looks at the motion for it.
      const { begins: _, ...rest } = tie
      if (rest.what === 'setting') {
        const value = await found(rest.value, askedOf(rest)[0])
        return value && { ...rest, value }
      }
      const values = await Promise.all(askedOf(rest).map(async (asked): Promise<[string, GivenAs][]> => {
        const from = rest.values[asked.name]
        const is = from ? await found(from, asked) : await saidFor(asked, words, known)
        return is ? [[asked.name, is]] : []
      }))
      return { ...rest, values: Object.fromEntries(values.flat()) }
    })
  )
  return all.filter((tie) => tie !== undefined)
}

/*
 * A template of what was made of a motion.
 */

/** What a blank is called, by its kind. */
export type Names = Record<Exclude<BlankKind, 'words'>, string>

const KINDS: Partial<Record<AskedValue['kind'], readonly (keyof Names)[]>> = { money: ['money'], amount: ['money', 'number'], number: ['number'], date: ['date'], person: ['person'], committee: ['committee'] }
/** Each way a day is written. */
const daysOf = (day: string, locale: string): string[] => {
  const at = new Date(`${day}T12:00:00Z`)
  return (['long', 'short'] as const).flatMap((month) => [{ month, day: 'numeric', year: 'numeric' } as const, { month, day: 'numeric' } as const]).map((as) => new Intl.DateTimeFormat(locale, { ...as, timeZone: 'UTC' }).format(at)).concat(new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: 'UTC' }).format(at), day)
}
/** Where the words have a value, if they have it once. */
const placeOf = (words: string, { is, says }: GivenAs, kind: keyof Names, locale: string): string | undefined => {
  const all =
    kind === 'money' ? amountsIn(words, locale).filter((one) => one.is === is).map((one) => one.says)
    : kind === 'number' ? numbersIn(words, locale).filter((one) => one.is === is).map((one) => one.says)
    : kind === 'date' ? daysOf(String(is), locale).filter((one) => words.includes(one)).sort((one, other) => other.length - one.length).slice(0, 1)
    : isIn(words, says) ? [says] : []
  const found = only(all)
  return found !== undefined && words.split(found).length === 2 ? found : undefined
}

/**
 * The template that the next motion of the kind can be made from: its words,
 * with a blank for whatever was a value of this one, and what came of it. Only
 * this one was about that person and that day, so what isn't in the words of
 * those two kinds is for each motion to say.
 */
export const templateFrom = (title: string, said: string, ties: readonly Tie[], names: Names, locale: LanguageTag): TemplateSaid & { changes: Tie[] } => {
  const blanks: BlankAsked[] = []
  let motion = said.replaceAll(/[[\]]/g, '')
  const asBlank = (from: From | undefined, kinds: readonly (keyof Names)[] = []): From | undefined => {
    if (!from || !('is' in from)) return from
    const [found] = kinds.flatMap((kind) => {
      // What was chosen can be another than the only amount in the words: those are what the next one says it in.
      const place = placeOf(motion, from, kind, locale) ?? (kind === 'money' ? only(amountsIn(motion, locale))?.says : undefined)
      return place === undefined || motion.split(place).length !== 2 ? [] : [{ kind, place }]
    })
    if (!found) return kinds.includes('person') || kinds.includes('date') ? undefined : from
    const { kind, place } = found
    // Two of a kind are told apart by a number.
    const nth = blanks.filter((one) => one.kind === kind).length
    const name = nth === 0 ? names[kind] : `${names[kind]} ${nth + 1}`
    blanks.push({ name, kind, canWait: false })
    motion = motion.replace(place, () => `[${name}]`)
    return { blank: name }
  }
  const changes = ties.flatMap((tie): Tie[] => {
    // Only this one was written in that draft.
    if (tie.what === 'draft') return [{ what: 'write' }]
    if (tie.what !== 'setting' && tie.what !== 'service') return [tie]
    const { begins, ...rest } = tie
    const day = asBlank(begins, KINDS.date)
    const beginning = day ? { begins: day } : {}
    if (rest.what === 'setting') return [{ ...rest, ...beginning, value: asBlank(rest.value, KINDS[askedOf(rest)[0].kind]) ?? rest.value }]
    const values = askedOf(rest).flatMap((asked) => {
      const from = asBlank(rest.values[asked.name], KINDS[asked.kind])
      return from ? [[asked.name, from] as const] : []
    })
    return [{ ...rest, ...beginning, values: Object.fromEntries(values) }]
  })
  const order = (name: string) => motion.indexOf(`[${name}]`)
  return { name: title, motion, blanks: blanks.sort((one, other) => order(one.name) - order(other.name)), document: null, changes: changes.filter((tie, nth) => tie.what !== 'write' || changes.findIndex(({ what }) => what === 'write') === nth) }
}
