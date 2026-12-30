import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from '../languages.ts'
import { answersTo, type Held } from '../live/held.ts'
import { wereElected } from '../live/electing.ts'
import { takenBack } from '../live/holding.ts'
import type { Correction, InRecord, RecordBefore } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { wasThere } from './drafting.ts'
import { factsOnly, otherOfElection, otherOfMotion } from './in-record.ts'
import type { SinceSent } from './kinds.ts'
import { rightInWords } from './right-words.ts'
import { aboutOf } from './since-sent.ts'
import { whatComes } from './to-be-sure.ts'
import { isSame } from '../same.ts'
import { ballotsOf, keyOf, onRollOf } from './correcting.ts'

/** What the draft that everybody has says, and what the record says by now: each as a sentence, as any other correction is. */

/** What is other about one of them in the record as it is than it was, as a correction would say it: what somebody saw, and not what comes of that. */
export const otherThan = (was: Held, is: Held, of: string, locale: string): InRecord | null => {
  if (of.startsWith('summary:') || of.startsWith('in:')) return null
  const about = aboutOf(of)
  if (about === null) {
    const others = is.attendees.filter((one) => wasThere(one) && !was.attendees.some((other) => other.id === one.id && wasThere(other)))
    const gone = was.attendees.filter((one) => wasThere(one) && !is.attendees.some((other) => other.id === one.id && wasThere(other)))
    if (others.length + gone.length === 0) return null
    const [here, besides] = [true, false].map((isOnList) => others.filter(({ id }) => was.attendees.some((one) => one.id === id) === isOnList))
    return { of: 'people', here: here.map(({ id }) => id), gone: gone.map(({ id }) => id), besides: besides.map(({ id, name, votes }) => ({ id, name: name ?? '', votes })) }
  }
  if (of.startsWith('election:')) {
    const votes = Object.fromEntries(is.counts.map((one) => [keyOf(one), one.votes]))
    const none = Object.fromEntries(ballotsOf(was, about).flatMap(({ id }) => was.counts.filter(({ ballot }) => ballot === id).map((one) => [keyOf(one), 0])))
    return otherOfElection(was, about, { ...(ballotsOf(was, about).length === 0 ? { who: wereElected(is, about).map(({ id }) => id) } : {}), votes: { ...none, ...votes } })
  }
  const motion = is.motions.find(({ id }) => id === about)
  if (!motion || motion.outcome === null) return null
  const isRollCall = motion.method === 'roll-call'
  const answers = answersTo(is, about)
  const other = otherOfMotion(was, about, {
    mover: { mover: motion.mover, moverName: motion.moverName },
    text: asText(motion, locale) || null,
    ...(isRollCall || motion.for !== null ? {} : { outcome: motion.outcome }),
    count: isRollCall || motion.for === null || motion.against === null ? null : { for: motion.for, against: motion.against },
    ...(isRollCall ? { answers: Object.fromEntries([...onRollOf(is, about), ...onRollOf(was, about)].map(({ id }) => [id, answers.get(id) ?? null])) } : {}),
    ...(motion.method === null ? {} : { method: motion.method }),
    ...(is.meeting.suspended === null ? {} : { suspended: is.meeting.suspended }),
  }, locale)
  return other && factsOnly(was, about, other)
}

/** What came of all that is in the rows: with nothing other to see, something else can have come of it all the same. */
const cameOf = ({ motions, candidates }: Pick<Held, 'motions' | 'candidates'>) => [motions.map(({ id, outcome, unmet }) => [id, outcome, unmet]), candidates.flatMap(({ id, round }) => (round === null ? [] : [id])).sort()]
/** Whether there is anything other by now than the draft has: somebody can have put it back. */
export const isOtherSince = (is: Held, of: string, before: RecordBefore, locale: string): boolean => {
  const was = takenBack(is, before)
  return otherThan(was, is, of, locale) !== null || !isSame(cameOf(was), cameOf(is))
}

/** Everything that was put right since the draft, for the meeting to settle one by one. Whose word it was and why is with it. */
export const correctionsSince = async (is: Held, sinceSent: SinceSent | null | undefined, locale: LanguageTag): Promise<(Correction & { since: string })[]> => {
  const words = { locale }
  const all = await Promise.all(
    Object.entries(sinceSent ?? {}).map(async ([of, { before, by, why, at }]) => {
      const was = takenBack(is, before)
      const about = aboutOf(of)
      const says = async (): Promise<string> => {
        if (of.startsWith('summary:')) {
          const [now, then] = [is, was].map(({ items }) => items.find(({ id }) => id === about)?.summary?.trim() || null)
          return now === null ? Locale.RightSummaryNone.text({ was: then ?? '' }, words) : then === null ? Locale.RightSummaryNew.text({ words: now }, words) : Locale.RightSummary.text({ words: now, was: then }, words)
        }
        if (of.startsWith('in:')) return is.motions.find(({ id }) => id === about)?.inMinutes === false ? Locale.RightLeftOut.text({}, words) : Locale.RightPutIn.text({}, words)
        const other = otherThan(was, is, of, locale)
        if (other) return rightInWords(was, about, other, locale)
        const comes = await whatComes(was, is, { things: [] }, { locale, titles: async () => [] })
        return comes.map((one) => one.says).join(' ') || Locale.RightAsBefore.text({}, words)
      }
      return { at, one: { id: `since:${of}`, about, words: await says(), by: [{ account: by, name: is.attendees.find(({ account }) => account === by)?.name ?? null }], ...(why ? { why } : {}), since: of } }
    })
  )
  return all.sort((one, other) => (one.at < other.at ? -1 : 1)).map(({ one }) => one)
}
