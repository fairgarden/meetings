import type { ReactNode } from 'react'
import type { Decision } from '@fairgarden/meetings/lib/decisions/reading'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Locale } from '../../_locales'

/** When and why one is archived: "Archived on March 7, 2027: its day is past." Of one that is in force but for a part, how it stands is said beside this. */
export const whyArchived = ({ archived, archivedBy, heldOn, ways, changed, nature }: Decision): ReactNode => {
  if (!archived) return null
  const date = asDate(archived.on ?? heldOn)
  if (archived.because === 'by-hand') return archivedBy?.why ? <Locale.DecisionArchivedByHandWhy date={date} why={ended(archivedBy.why)} /> : <Locale.DecisionArchivedByHand date={date} />
  if (changed) return <Locale.DecisionArchivedByHand date={date} />
  if (nature === 'minutes') return <Locale.DecisionArchivedApproved date={date} />
  const why = archived.because === 'wont' ? ways.find(({ ended: over }) => over?.why)?.ended?.why : null
  if (why) return <Locale.DecisionArchivedWontWhy date={date} why={ended(why)} />
  return { 'day-past': <Locale.DecisionArchivedDayPast date={date} />, done: <Locale.DecisionArchivedDone date={date} />, wont: <Locale.DecisionArchivedWont date={date} />, replaced: <Locale.DecisionArchivedReplaced date={date} />, 'in-force': <Locale.DecisionArchivedInForce date={date} /> }[archived.because]
}
