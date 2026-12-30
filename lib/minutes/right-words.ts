import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { Does, GivenAs } from '../decisions/kinds.ts'
import { valueOfSetting } from '../decisions/words.ts'
import type { LanguageTag } from '../languages.ts'
import { candidatesOf, elected } from '../live/electing.ts'
import type { Held } from '../live/held.ts'
import type { InRecord } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { asksIn } from '../motion-sentences.ts'
import { ended } from '../motion-words.ts'
import { asDate } from '../times.ts'
import { NotDone } from '../not-done.ts'
import { keyOf } from './correcting.ts'
import { moverOf, namesOf } from './in-record.ts'

/** With both of them in it, the sentence would be too long to follow: what it was is in the draft that everybody has. */
const LONG = 240
const bare = (words: string) => words.replace(/\.$/, '')

/**
 * What a correction of the record says, as a sentence or two that stand beside
 * the minutes for good: what happened, and what they had in its place. `held`
 * is how it was written down.
 */
export const rightInWords = async (held: Held, about: string | null, right: InRecord, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  const all = (names: readonly string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
  const says: (string | Promise<string>)[] = []
  if (right.of === 'motion') {
    const was = held.motions.find(({ id }) => id === about)
    if (!was) throw new NotDone('gone')
    if (right.mover) {
      const [name, before] = [moverOf(held, right.mover), moverOf(held, was)]
      says.push(before ? LocaleApp.RightMover.text({ name, was: before }, words) : LocaleApp.RightMoverOnly.text({ name }, words))
    }
    if (right.text) {
      const [text, before] = [bare(right.text), bare(asText(was, locale))]
      says.push(before && text.length + before.length < LONG ? LocaleApp.RightWords.text({ words: text, was: before, as: await asksIn(text, locale), wasAs: await asksIn(before, locale) }, words) : LocaleApp.RightWordsOnly.text({ words: text, as: await asksIn(text, locale) }, words))
    }
    if (right.outcome) says.push(LocaleApp.RightOutcome.text({ is: right.outcome, was: was.outcome ?? 'none' }, words))
    if (right.method) says.push(LocaleApp.RightMethod.text({ method: right.method }, words))
    if (right.count) says.push(was.for === null || was.against === null ? LocaleApp.RightCountOnly.text({ yes: right.count.for, no: right.count.against }, words) : LocaleApp.RightCount.text({ yes: right.count.for, no: right.count.against, wasYes: was.for, wasNo: was.against }, words))
  } else if (right.of === 'election') {
    const stood = candidatesOf(held, about!)
    const nameOf = (those: (id: string) => boolean) => stood.filter(({ id }) => those(id)).map(({ name }) => name)
    if (right.who) {
      const before = elected(held, about!).map(({ id }) => id)
      const { who } = right
      const [now, gone] = [nameOf((id) => who.includes(id)), nameOf((id) => before.includes(id) && !who.includes(id))]
      if (now.length === 0) says.push(LocaleApp.RightNotElected.text({ names: all(gone), count: gone.length }, words))
      else says.push(gone.length > 0 ? LocaleApp.RightElected.text({ names: all(now), count: now.length, was: all(gone) }, words) : LocaleApp.RightElectedOnly.text({ names: all(now), count: now.length }, words))
    }
    for (const one of held.counts) {
      const votes = right.votes?.[keyOf(one)]
      if (votes !== undefined) says.push(LocaleApp.RightVotes.text({ name: stood.find(({ id }) => id === one.choice)?.name ?? one.name ?? '', votes, was: one.votes }, words))
    }
  } else {
    const here = [...namesOf(held.attendees, right.here), ...right.besides.map(({ name }) => name)]
    const gone = namesOf(held.attendees, right.gone)
    if (here.length > 0) says.push(LocaleApp.RightHere.text({ names: all(here), count: here.length }, words))
    if (gone.length > 0) says.push(LocaleApp.RightGone.text({ names: all(gone), count: gone.length }, words))
    const nameless = held.attendees.filter(({ id, name }) => name === null && (right.here.includes(id) || right.gone.includes(id))).length
    if (nameless > 0) says.push(LocaleApp.RightNameless.text({ count: nameless }, words))
  }
  // "Dan W." is a name that ends in a period of its own.
  return (await Promise.all(says)).map((one) => ended(one).replaceAll(/(?<!\.)\.\.(?!\.)/g, '.')).join(' ')
}

/** What should carry something out, beside what does: "Dues: How much are they for a year? It should be $30, and not $35." */
export const wayInWords = async (was: Does, is: Does, locale: LanguageTag): Promise<string> => {
  const words = { locale }
  const about = (what: string, value: GivenAs | undefined, before: string | undefined): Promise<string> => {
    const its = ended(what)
    if (!value) return LocaleApp.RightWayNone.text({ what: its, was: before ?? '' }, words)
    return before ? LocaleApp.RightWayValue.text({ what: its, value: value.says, was: before }, words) : LocaleApp.RightWayValueOnly.text({ what: its, value: value.says }, words)
  }
  const says: (string | Promise<string>)[] = []
  if (was.what === 'setting' && is.what === 'setting') {
    if (was.value.is !== is.value.is) says.push(about(`${is.setting.title}: ${is.setting.label}`, is.value, await valueOfSetting(was.value.is, is.setting, locale)))
  } else if (was.what === 'service' && is.what === 'service') {
    for (const { name, title } of is.action.asks) if (was.values[name]?.is !== is.values[name]?.is) says.push(about(`${is.action.title}: ${title}`, is.values[name], was.values[name]?.says))
  }
  const [before, now] = [was, is].map((does) => ('begins' in does ? does.begins : undefined))
  if (before !== now) says.push(now ? LocaleApp.RightWayBegins.text({ date: asDate(now) }, words) : LocaleApp.RightWayAtOnce.text({}, words))
  return (await Promise.all(says)).join(' ')
}
