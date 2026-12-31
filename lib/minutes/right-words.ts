import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import type { Does, GivenAs } from '../decisions/kinds.ts'
import { valueOfSetting } from '../decisions/words.ts'
import type { Outcome } from '../kinds.ts'
import type { LanguageTag } from '../languages.ts'
import { candidatesOf } from '../live/electing.ts'
import { answersTo, type Held } from '../live/held.ts'
import type { InRecord, Unlisted } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { asksIn } from '../motion-sentences.ts'
import { ended } from '../motion-words.ts'
import { asDate } from '../times.ts'
import { NotDone } from '../not-done.ts'
import { ballotsOf, keyOf, onBallot, rowOf, votesOn, type Answers } from './correcting.ts'
import { moverOf, namesOf } from './in-record.ts'
import { writtenIn } from './who-was-elected.ts'

/** With both of them in it, the sentence would be too long to follow: what it was is in the draft that everybody has. */
const LONG = 240
const bare = (words: string) => words.replace(/\.$/, '')

/** Who answered something else as the roll was called, those with the same together. */
const answersInWords = async (held: Held, motion: string, answers: Answers, locale: LanguageTag): Promise<string[]> => {
  const was = answersTo(held, motion)
  const alike = Map.groupBy(Object.entries(answers), ([person, answer]) => `${answer ?? 'none'} ${was.get(person) ?? 'none'}`)
  const someone = await LocaleApp.AMember.text({}, { locale })
  return Promise.all(
    [...alike].map(([both, those]) => {
      const [is, before] = both.split(' ')
      const names = those.map(([person]) => held.attendees.find(({ id }) => id === person)?.name ?? someone)
      return LocaleApp.RightAnswers.text({ names: new Intl.ListFormat(locale, { type: 'conjunction' }).format(names), is, was: before }, { locale })
    })
  )
}

/** "Dan W." is a name that ends in a period of its own. */
const inOne = (says: readonly string[]): string => says.map((one) => ended(one).replaceAll(/(?<!\.)\.\.(?!\.)/g, '.')).join(' ')
const all = (names: readonly string[], locale: LanguageTag): string => new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)

/** What came of a motion, and what they had in its place. */
export const outcomeInWords = async ({ is, was, unmet }: { is: Outcome; was: Outcome | null; unmet?: readonly string[] | null }, locale: LanguageTag): Promise<string> =>
  inOne([await LocaleApp.RightOutcome.text({ is, was: is === 'not-yet' ? 'none' : (was ?? 'none') }, { locale }), ...(unmet ?? [])])
/** Who was elected, and who wasn't, whom they had. */
export const electedInWords = async (now: readonly string[], gone: readonly string[], locale: LanguageTag): Promise<string> =>
  inOne([
    now.length === 0
      ? await LocaleApp.RightNotElected.text({ names: all(gone, locale), count: gone.length }, { locale })
      : gone.length > 0
        ? await LocaleApp.RightElected.text({ names: all(now, locale), count: now.length, was: all(gone, locale) }, { locale })
        : await LocaleApp.RightElectedOnly.text({ names: all(now, locale), count: now.length }, { locale }),
  ])

/**
 * What a correction of the record says, as a sentence or two that stand beside
 * the minutes for good: what happened, and what they had in its place. `held`
 * is how it was written down. What comes of it is no part of that: it is said
 * where it is known, by `to-be-sure.ts`.
 */
export const rightInWords = async (held: Held, about: string | null, right: InRecord, locale: LanguageTag): Promise<string> => {
  const words = { locale }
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
    if (right.outcome && right.outcome !== was.outcome) says.push(outcomeInWords({ is: right.outcome, was: was.outcome }, locale))
    if (right.method) says.push(LocaleApp.RightMethod.text({ method: right.method }, words))
    if (right.answers) says.push(...(await answersInWords(held, was.id, right.answers, locale)))
    const [{ for: inFavor, against } = {}, { suspended }] = [right.count, right]
    // Of two numbers only what is other is said: the rest is for whoever says that.
    if (inFavor !== undefined && against !== undefined) says.push(was.for === null || was.against === null ? LocaleApp.RightCountOnly.text({ yes: inFavor, no: against }, words) : LocaleApp.RightCount.text({ yes: inFavor, no: against, wasYes: was.for, wasNo: was.against }, words))
    else if (inFavor !== undefined) says.push(LocaleApp.RightCountFor.text({ yes: inFavor, was: was.for ?? 0 }, words))
    else if (against !== undefined) says.push(LocaleApp.RightCountAgainst.text({ no: against, was: was.against ?? 0 }, words))
    if (suspended !== undefined) says.push(held.meeting.suspended === null ? LocaleApp.RightSuspendedOnly.text({ suspended }, words) : LocaleApp.RightSuspended.text({ suspended, was: held.meeting.suspended }, words))
  } else if (right.of === 'election') {
    const stood = candidatesOf(held, about!)
    const [now, gone] = [true, false].map((was) => stood.filter(({ id }) => right.elected?.[id] === was).map(({ name }) => name))
    if (now.length + gone.length > 0) says.push(electedInWords(now, gone, locale))
    for (const ballot of ballotsOf(held, about!)) {
      for (const one of votesOn(held, ballot)) {
        const votes = right.votes?.[keyOf(one)]
        if (votes !== undefined && votes !== one.votes) says.push(LocaleApp.RightVotes.text({ name: onBallot(held, ballot, one.choice)?.name ?? '', votes, was: one.votes }, words))
      }
    }
    for (const { choice, name } of writtenIn(held, about!)) if (right.may?.[choice] !== undefined) says.push(LocaleApp.RightMay.text({ name, is: right.may[choice] ? 'yes' : 'no' }, words))
  } else {
    // Somebody who is added has a vote or none: two who say otherwise of them don't say the same.
    const isNew = (one: Unlisted) => !held.attendees.some(({ id }) => id === rowOf(held, one))
    const here = [...namesOf(held.attendees, right.here), ...right.besides.filter((one) => !isNew(one)).map(({ name }) => name)]
    const gone = namesOf(held.attendees, right.gone)
    if (here.length > 0) says.push(LocaleApp.RightHere.text({ names: all(here, locale), count: here.length }, words))
    for (const votes of [true, false]) {
      const added = right.besides.filter((one) => isNew(one) && one.votes === votes).map(({ name }) => name)
      if (added.length > 0) says.push(LocaleApp.RightAdded.text({ names: all(added, locale), count: added.length, votes: votes ? 'yes' : 'no' }, words))
    }
    if (gone.length > 0) says.push(LocaleApp.RightGone.text({ names: all(gone, locale), count: gone.length }, words))
    const nameless = held.attendees.filter(({ id, name }) => name === null && (right.here.includes(id) || right.gone.includes(id))).length
    if (nameless > 0) says.push(LocaleApp.RightNameless.text({ count: nameless }, words))
  }
  return inOne(await Promise.all(says))
}

/** That it goes by the book, as nobody could read what the documents ask. */
export const unreadInWords = async (locale: LanguageTag): Promise<string> => LocaleApp.RightUnread.text({}, { locale })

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
