import { lineIn, oneOf, wordsIn } from '../form-fields.ts'
import { MOST, type Wrong } from '../item-forms.ts'
import { RECOMMENDATIONS, type Recommends, type Reported, type Task } from '../kinds.ts'
import type { LanguageTag } from '../languages.ts'
import { motionIn } from '../motion-sentences.ts'
import { ended } from '../motion-words.ts'
import { isDay } from '../times.ts'

/**
 * What a committee says of what it was sent, as a form posts it: at its own
 * meeting, on the page of its head, and at the meeting that has it back. What
 * is wrong is a word for each box, which the page has a sentence for.
 */

/** What there is to choose from: `only` is for what they found out, and recommend nothing by. */
export const SAYS = [...RECOMMENDATIONS, 'only'] as const
export type SaysWhat = (typeof SAYS)[number]

/** What they can say of one like this: there is nothing to adopt where nobody has moved anything, and other words of a draft are written there. */
export const saysFor = ({ hasMotion, isOwnMeeting = false }: { hasMotion: boolean; /** They decide it at a meeting of their own. */ isOwnMeeting?: boolean }): SaysWhat[] => SAYS.filter((what) => (hasMotion ? !(isOwnMeeting && what === 'only') : what === 'only' || what === 'more-time'))

export interface About {
  /** How it reads now, after "that": null where it has no words of its own. */
  reads: string | null
  /** It is a draft of the documents: how that would read otherwise is written there. */
  isDraft?: boolean
  /** Nothing has to be said: whoever writes it can take it back by that. */
  canBeNothing?: boolean
  locale: LanguageTag
}

export const recommendedIn = async (form: FormData, those: readonly SaysWhat[], { reads, isDraft = false, canBeNothing = false, locale }: About): Promise<{ says: Pick<Reported, 'recommends' | 'report'> } | { wrong: Wrong }> => {
  const report = wordsIn(form, 'report', MOST.report)
  // Where there is one thing to say alone, nobody is asked which.
  const what = those.length === 1 ? those[0] : oneOf(form, 'recommends', those)
  if (!what) return canBeNothing ? { says: { recommends: null, report } } : { wrong: { recommends: 'needs-recommends' } }
  if (what === 'only') return report || canBeNothing ? { says: { recommends: null, report } } : { wrong: { report: 'needs-report' } }
  if (what !== 'other-words' || isDraft) return { says: { recommends: { what }, report } }
  const typed = await motionIn(wordsIn(form, 'instead', MOST.motion), locale)
  if (!typed) return { wrong: { instead: 'needs-new-words' } }
  const words = ended(typed)
  return reads !== null && ended(reads.trim()) === words ? { wrong: { instead: 'same-words' } } : { says: { recommends: { what, words } satisfies Recommends, report } }
}

/** How each thing they are to do stands: the day it was done on, or what is in the way. */
export const tasksIn = (form: FormData, tasks: readonly Task[], today: string): { tasks: Task[] } | { wrong: Wrong } => {
  const wrong: Wrong = {}
  const now = tasks.map((task): Task => {
    const [done, says] = [`done:${task.id}`, `says:${task.id}`]
    // A box that is not on the form leaves it as it was.
    if (!form.has(done) && !form.has(says)) return task
    const day = lineIn(form, done, 20)
    if (day !== null && !isDay(day)) wrong[done] = 'not-a-day'
    else if (day !== null && day > today) wrong[done] = 'not-yet'
    return { ...task, done: day, says: lineIn(form, says, MOST.note) }
  })
  return Object.keys(wrong).length > 0 ? { wrong } : { tasks: now }
}
