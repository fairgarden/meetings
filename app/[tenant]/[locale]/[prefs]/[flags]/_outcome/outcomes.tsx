import type { ReactNode } from 'react'
import { type Became, type Outcome } from '@fairgarden/meetings/lib/kinds'
import { Locale } from '../_locales'

/** What became of something on the agenda, in words. */
export const OUTCOME: Record<Outcome, ReactNode> = {
  adopted: <Locale.ResultAdopted />,
  lost: <Locale.ResultLost />,
  'not-yet': <Locale.ResultNotYet />,
  withdrawn: <Locale.ResultWithdrawn />,
  unseconded: <Locale.ResultUnseconded />,
  postponed: <Locale.ResultPostponed />,
  dropped: <Locale.ResultDropped />,
  referred: <Locale.ResultReferred />,
  tabled: <Locale.ResultTabled />,
  unreached: <Locale.ResultUnreached />,
  passed: <Locale.ResultPassed />,
  'let-go': <Locale.ResultLetGo />,
  done: <Locale.ResultDone />,
}

/** The same for one of them, or null: minutes aren’t adopted, but approved, and what a committee is still at was only heard. While a meeting is held, it can be past something that nothing became of. */
export const outcomeOf = ({ kind, outcome, isLeft, sentTo, isPassed = false }: Became & { isPassed?: boolean }): ReactNode => {
  if (outcome === null) return isPassed ? OUTCOME.passed : null
  if (kind === 'minutes' && outcome === 'adopted') return <Locale.ResultApproved />
  if (kind === 'election' && outcome === 'done') return <Locale.ResultElected />
  if (isLeft) return <Locale.ResultHeard />
  return outcome === 'referred' && sentTo ? <Locale.ResultReferredTo committee={sentTo} /> : OUTCOME[outcome]
}

/** Whether it went through. */
export const wentThrough = (outcome: Outcome | null): boolean => outcome === 'adopted' || outcome === 'done'
/** The glyph beside what became of it. */
export const glyphOf = ({ outcome, isLeft }: Became): 'success' | 'info' => (wentThrough(outcome) && !isLeft ? 'success' : 'info')
