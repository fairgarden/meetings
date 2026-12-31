import type { ReactNode } from 'react'
import type { Because, NotSent } from '@fairgarden/meetings/lib/live/kinds'
import type { WhyNotNow } from '@fairgarden/meetings/lib/live/held'
import { Locale } from '../_locales'

/** Why something can't be moved now. */
export const WHY: Record<WhyNotNow, ReactNode> = {
  'words-stand': <Locale.WhyWordsStand />,
  'no-quorum': <Locale.WhyNoQuorum />,
  'never-enough': <Locale.WhyNeverEnough />,
  'something-pending': <Locale.WhySomethingPending />,
  'nothing-pending': <Locale.WhyNothingPending />,
  outranked: <Locale.WhyOutranked />,
  'not-amendable': <Locale.WhyNotAmendable />,
  'main-only': <Locale.WhyMainOnly />,
  'debate-closed': <Locale.WhyDebateClosed />,
  'too-late': <Locale.WhyTooLate />,
  'no-ruling': <Locale.WhyNoRuling />,
  'no-vote': <Locale.WhyNoVote />,
  'nothing-tabled': <Locale.WhyNothingTabled />,
  'nothing-decided': <Locale.WhyNothingDecided />,
  'taken-up-later': <Locale.WhyTakenUpLater />,
  'no-nominations': <Locale.WhyNoNominations />,
  'was-asked': <Locale.WhyWasAsked />,
  'is-work': <Locale.WhyIsWork />,
}
/** The same as text, for what is said by a form. */
export const WHY_TEXT: Record<WhyNotNow, { text: () => Promise<string> }> = {
  'words-stand': Locale.WhyWordsStand,
  'no-quorum': Locale.WhyNoQuorum,
  'never-enough': Locale.WhyNeverEnough,
  'something-pending': Locale.WhySomethingPending,
  'nothing-pending': Locale.WhyNothingPending,
  outranked: Locale.WhyOutranked,
  'not-amendable': Locale.WhyNotAmendable,
  'main-only': Locale.WhyMainOnly,
  'debate-closed': Locale.WhyDebateClosed,
  'too-late': Locale.WhyTooLate,
  'no-ruling': Locale.WhyNoRuling,
  'no-vote': Locale.WhyNoVote,
  'nothing-tabled': Locale.WhyNothingTabled,
  'nothing-decided': Locale.WhyNothingDecided,
  'taken-up-later': Locale.WhyTakenUpLater,
  'no-nominations': Locale.WhyNoNominations,
  'was-asked': Locale.WhyWasAsked,
  'is-work': Locale.WhyIsWork,
}

/** Why something came to nothing at a meeting, where nobody said that in words. */
export const BECAUSE: Record<Because, ReactNode> = {
  bylaws: <Locale.NotSentBylaws />,
  changed: <Locale.NotSentChanged />,
  unsent: <Locale.NotSentUnsent />,
  purpose: <Locale.BecausePurpose />,
  'no-second': <Locale.BecauseNoSecond />,
}
/** Why something can't be voted on today. */
export const NOT_SENT: Record<NotSent, ReactNode> = {
  bylaws: <Locale.NotSentBylaws />,
  changed: <Locale.NotSentChanged />,
  unsent: <Locale.NotSentUnsent />,
}
