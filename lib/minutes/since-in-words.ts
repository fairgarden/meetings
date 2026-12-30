import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from '../languages.ts'
import type { Held } from '../live/held.ts'
import { elected } from '../live/electing.ts'
import { takenBack } from '../live/holding.ts'
import type { Correction, InRecord, RecordBefore } from '../live/kinds.ts'
import { asText } from '../live/rewording.ts'
import { wasThere } from './drafting.ts'
import { otherOfElection, otherOfMotion, otherOfPeople } from './in-record.ts'
import type { SinceSent } from './kinds.ts'
import { rightInWords } from './right-words.ts'
import { aboutOf } from './since-sent.ts'
import { keyOf } from './correcting.ts'

/** What the draft that everybody has says, and what the record says by now: each as a sentence, as any other correction is. */

/** What is other about one of them in the record as it is than it was, as a correction would say it. */
const otherThan = (was: Held, is: Held, of: string, locale: string): InRecord | null => {
  const about = aboutOf(of)
  if (about === null) return otherOfPeople(was, { there: is.attendees.filter(wasThere).map(({ id }) => id), besides: is.attendees.filter((one) => wasThere(one) && !was.attendees.some(({ id }) => id === one.id)).map(({ name, votes }) => ({ name: name ?? '', votes })) })
  if (of.startsWith('election:')) return otherOfElection(was, about, { who: elected(is, about).map(({ id }) => id), votes: Object.fromEntries(is.counts.map((one) => [keyOf(one), one.votes])) })
  const motion = is.motions.find(({ id }) => id === about)
  if (!motion || motion.outcome === null) return null
  return otherOfMotion(was, about, {
    mover: { mover: motion.mover, moverName: motion.moverName },
    text: asText(motion, locale) || null,
    outcome: motion.outcome,
    count: motion.for === null || motion.against === null ? null : { for: motion.for, against: motion.against },
    ...(motion.method === null ? {} : { method: motion.method }),
  }, locale)
}

/** Whether there is anything other by now than the draft has: somebody can have put it back. */
export const isOtherSince = (is: Held, of: string, before: RecordBefore, locale: string): boolean => otherThan(takenBack(is, before), is, of, locale) !== null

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
        return other ? rightInWords(was, about, other, locale) : Locale.RightAsBefore.text({}, words)
      }
      return { at, one: { id: `since:${of}`, about, words: await says(), by: [{ account: by, name: is.attendees.find(({ account }) => account === by)?.name ?? null }], ...(why ? { why } : {}), since: of } }
    })
  )
  return all.sort((one, other) => (one.at < other.at ? -1 : 1)).map(({ one }) => one)
}
