import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from '../languages.ts'
import { wereElected } from '../live/electing.ts'
import { allOf, answersTo, type Held } from '../live/held.ts'
import type { InRecord } from '../live/kinds.ts'
import { isSame } from '../same.ts'
import { onRollOf, type Answers } from './correcting.ts'
import type { SaidRight, WorkedOut } from './in-record.ts'
import { electedInWords, outcomeInWords, unreadInWords } from './right-words.ts'

/**
 * What comes of what somebody puts right, where they didn't say it themselves:
 * whose answers to a roll call are others then, the numbers they come to, what
 * came of a motion by its votes, who was elected, and that nobody could read
 * what the documents ask. They read it and tick it before it is saved, whoever
 * they are and wherever they say it; and so does the meeting that approves the
 * minutes, of all of it together. Empty where there is nothing of that.
 */

const inOne = async (those: readonly (string | false | undefined | Promise<string>)[]): Promise<string> => (await Promise.all(those)).filter(Boolean).join(' ')

/** What came of one thing, and the same with what that is about. */
export interface Comes {
  about: string
  says: string
  named: string
}
/** A title for each thing that something can come of. */
type Titles = () => Promise<Iterable<readonly [string, string]>>

/** All that came of `worked`, one by one: what is other in the record as it `is` than it `was`. */
export const whatComes = async (was: Held, is: Held, { things }: Pick<WorkedOut, 'things'>, { locale, titles }: { locale: LanguageTag; titles: Titles }): Promise<Comes[]> => {
  const [unread, said] = [new Set(things.filter(({ right }) => right.unread).map(({ about }) => about)), new Set(things.filter(({ isSaid }) => isSaid).map(({ about }) => about))]
  const all: { about: string; says: string }[] = []
  for (const { id, method, for: yes, against: no, outcome, unmet } of is.motions) {
    const before = was.motions.find((one) => one.id === id)
    if (!before || outcome === null) continue
    const isOther = !said.has(id) && !isSame([outcome, unmet], [before.outcome, before.unmet])
    const says = await inOne([method === 'roll-call' && !isSame([yes, no], [before.for, before.against]) && Locale.RightByAnswers.text({ yes: yes ?? 0, no: no ?? 0 }, { locale }), isOther && outcomeInWords({ is: outcome, was: before.outcome, unmet }, locale), unread.has(id) && unreadInWords(locale)])
    if (says) all.push({ about: id, says })
  }
  for (const { id } of is.elections) {
    const [now, before] = [is, was].map((held) => wereElected(held, id))
    const [names, gone] = [now.filter((one) => one.takes !== 'no' || !before.some((other) => other.id === one.id)), before.filter((one) => !now.some((other) => other.id === one.id))].map((those) => those.map(({ name }) => name))
    const isOther = !said.has(id) && !isSame(now.map((one) => one.id).sort(), before.map((one) => one.id).sort())
    const says = await inOne([isOther && electedInWords(names, gone, locale), unread.has(id) && unreadInWords(locale)])
    if (says) all.push({ about: id, says })
  }
  if (all.length === 0) return []
  const called = new Map(await titles())
  return Promise.all(all.map(async ({ about, says }) => ({ about, says, named: called.has(about) ? await Locale.MinutesCorrectionAbout.text({ about: called.get(about)!, words: says }, { locale }) : says })))
}

/** So many are said by name: with more, whoever reads it would have a list to go through, and not a sentence. */
const MOST_NAMES = 5
/** Whose answer is another than was written down. A box that was picked by mistake is one among sixty: here it is the first thing they read. */
const othersInWords = async (record: Held, motion: string, others: Answers, locale: LanguageTag): Promise<string> => {
  const count = Object.keys(others).length
  if (count > MOST_NAMES) return Locale.RightAnswersMany.text({ count }, { locale })
  const [was, someone] = [answersTo(record, motion), await Locale.AMember.text({}, { locale })]
  return inOne(onRollOf(record, motion).flatMap(({ id, name }) => (others[id] === undefined ? [] : Locale.RightAnswerOther.text({ name: name ?? someone, is: others[id] ?? 'none', was: was.get(id) ?? 'none' }, { locale }))))
}

/** That somebody wrote down that more are suspended than there are other members, which is a slip of the finger most of the time. Empty where it isn't so. */
export const manySuspended = async (held: Pick<Held, 'meeting' | 'attendees'>, suspended: number, locale: LanguageTag): Promise<string> => {
  const count = allOf(held) - (held.meeting.suspended ?? 0)
  return suspended > count && suspended !== held.meeting.suspended ? Locale.SuspendedMany.text({ suspended, count }, { locale }) : ''
}

/** What whoever says `right` about one thing ticks: what is other about it, and what comes of that, also of anything else. */
export const toBeSure = async (record: Held, { about, right }: SaidRight, comes: readonly Comes[], locale: LanguageTag): Promise<string> => {
  const { answers, suspended }: Partial<Extract<InRecord, { of: 'motion' }>> = right.of === 'motion' ? right : {}
  return inOne([about !== null && answers && othersInWords(record, about, answers, locale), suspended !== undefined && manySuspended(record, suspended, locale), ...comes.map((one) => (one.about === about ? one.says : one.named))])
}
