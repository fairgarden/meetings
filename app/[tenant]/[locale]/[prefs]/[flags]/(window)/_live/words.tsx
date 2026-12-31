import type { ReactNode } from 'react'
import type { MotionKind, Takes } from '@fairgarden/meetings/lib/order/motions'
import type { Method } from '@fairgarden/meetings/lib/order/votes'
import type { Needs } from '@fairgarden/meetings/lib/live/kinds'
import type { Screen, ShownMotion } from '@fairgarden/meetings/lib/live/screen-shape'
import { Locale as LocalePages } from '../../_locales'
import { OUTCOME } from '../../_outcome/outcomes'
import { Locale } from '../_locales'

/** What each thing at a meeting is called, by the word it is kept by. */

/** A motion in plain words. */
export const KIND: Record<MotionKind, ReactNode> = {
  main: <Locale.KindMain />,
  amend: <Locale.KindAmend />,
  refer: <Locale.KindRefer />,
  postpone: <Locale.KindPostpone />,
  'postpone-indefinitely': <Locale.KindPostponeIndefinitely />,
  'limit-debate': <Locale.KindLimitDebate />,
  'close-debate': <Locale.KindCloseDebate />,
  table: <Locale.KindTable />,
  'orders-of-the-day': <Locale.KindOrdersOfTheDay />,
  privilege: <Locale.KindPrivilege />,
  recess: <Locale.KindRecess />,
  adjourn: <Locale.KindAdjourn />,
  'fix-time': <Locale.KindFixTime />,
  'point-of-order': <Locale.KindPointOfOrder />,
  appeal: <Locale.KindAppeal />,
  'suspend-rules': <Locale.KindSuspendRules />,
  'object-to-considering': <Locale.KindObjectToConsidering />,
  'divide-question': <Locale.KindDivideQuestion />,
  'by-paragraph': <Locale.KindByParagraph />,
  'divide-assembly': <Locale.KindDivideAssembly />,
  'how-to-vote': <Locale.KindHowToVote />,
  'close-nominations': <Locale.KindCloseNominations />,
  withdraw: <Locale.KindWithdraw />,
  inquiry: <Locale.KindInquiry />,
  'take-from-table': <Locale.KindTakeFromTable />,
  rescind: <Locale.KindRescind />,
  'change-adopted': <Locale.KindChangeAdopted />,
  'discharge-committee': <Locale.KindDischargeCommittee />,
  reconsider: <Locale.KindReconsider />,
}

/** The same as Robert’s Rules has it. */
const BOOK: Record<MotionKind, { text: () => Promise<string> }> = {
  main: Locale.BookMain,
  amend: Locale.BookAmend,
  refer: Locale.BookRefer,
  postpone: Locale.BookPostpone,
  'postpone-indefinitely': Locale.BookPostponeIndefinitely,
  'limit-debate': Locale.BookLimitDebate,
  'close-debate': Locale.BookCloseDebate,
  table: Locale.BookTable,
  'orders-of-the-day': Locale.BookOrdersOfTheDay,
  privilege: Locale.BookPrivilege,
  recess: Locale.BookRecess,
  adjourn: Locale.BookAdjourn,
  'fix-time': Locale.BookFixTime,
  'point-of-order': Locale.BookPointOfOrder,
  appeal: Locale.BookAppeal,
  'suspend-rules': Locale.BookSuspendRules,
  'object-to-considering': Locale.BookObjectToConsidering,
  'divide-question': Locale.BookDivideQuestion,
  'by-paragraph': Locale.BookByParagraph,
  'divide-assembly': Locale.BookDivideAssembly,
  'how-to-vote': Locale.BookHowToVote,
  'close-nominations': Locale.BookCloseNominations,
  withdraw: Locale.BookWithdraw,
  inquiry: Locale.BookInquiry,
  'take-from-table': Locale.BookTakeFromTable,
  rescind: Locale.BookRescind,
  'change-adopted': Locale.BookChangeAdopted,
  'discharge-committee': Locale.BookDischargeCommittee,
  reconsider: Locale.BookReconsider,
}
export const bookName = (kind: MotionKind): Promise<string> => BOOK[kind].text()

/** What vote it takes, in a sentence: what the documents ask for in theirs. A question takes none, and goes to whoever is speaking. */
export const TAKES: Record<Takes, ReactNode> = {
  majority: <Locale.TakesMajority />,
  'two-thirds': <Locale.TakesTwoThirds />,
  'more-if-untold': <Locale.TakesMoreIfUntold />,
  'ruling-stands': <Locale.TakesRulingStands />,
  considered: <Locale.TakesConsidered />,
  'unless-set-aside': <Locale.TakesUnlessSetAside />,
  demand: <Locale.TakesDemand />,
  chair: <Locale.TakesChair />,
}
/** What it takes and how many votes that is, in one sentence: where they go by how many there are, and not by how many vote. */
const shareInWords = (needs: Partial<Pick<Needs, 'votes' | 'by'>> | null | undefined): ReactNode => {
  if (!needs?.by || needs.votes == null) return null
  const { votes, by: { whose, share, all } } = needs
  const its = { share, all, votes }
  return { members: <Locale.NeedsOfMembers {...its} />, voters: <Locale.NeedsOfVoters {...its} />, seats: <Locale.NeedsOfSeats {...its} />, here: <Locale.NeedsOfHere {...its} /> }[whose]
}
/** How many votes that is with those who are there, while they vote: nothing where what it takes has said it. */
export const needsInWords = ({ needs }: Pick<ShownMotion, 'needs'>): ReactNode => (!needs || shareInWords(needs) ? null : needs.votes === null ? <Locale.NeedsMoreOfUs of={needs.of} /> : needs.always ? <Locale.NeedsAlways votes={needs.votes} /> : <Locale.NeedsVotes votes={needs.votes} of={needs.of} />)
/** The same in one sentence, where there is no room to say first what it takes. Where nobody knows how many are there, it is that. */
export const needsAlone = (motion: Pick<ShownMotion, 'kind' | 'takes' | 'asks' | 'told' | 'needs'>): ReactNode => {
  const { needs } = motion
  if (!needs || shareInWords(needs)) return takesInWords(motion)
  return needs.votes === null || needs.always ? needsInWords(motion) : <Locale.NeedsAlone votes={needs.votes} of={needs.of} />
}
export const takesInWords = ({ kind, takes, asks, told, needs }: Pick<ShownMotion, 'kind' | 'takes' | 'asks' | 'told'> & { needs?: Partial<Pick<Needs, 'votes' | 'by'>> | null }): ReactNode => shareInWords(needs) ?? (kind === 'inquiry' ? <Locale.TakesQuestion /> : asks ? <Locale.TakesRules rule={asks} /> : takes === 'more-if-untold' && told ? TAKES.majority : TAKES[takes])

/** What everybody does to vote. */
export const HOW: Record<Method, ReactNode> = {
  consent: <Locale.VoteConsent />,
  voice: <Locale.VoteVoice />,
  hands: <Locale.VoteHands />,
  standing: <Locale.VoteStanding />,
  counted: <Locale.VoteCounted />,
  'roll-call': <Locale.VoteRollCall />,
  ballot: <Locale.VoteBallot />,
}
export const METHOD: Record<Method, ReactNode> = {
  consent: <Locale.MethodConsent />,
  voice: <Locale.MethodVoice />,
  hands: <Locale.MethodHands />,
  standing: <Locale.MethodStanding />,
  counted: <Locale.MethodCounted />,
  'roll-call': <Locale.MethodRollCall />,
  ballot: <Locale.MethodBallot />,
}

export const ROLL: Record<Screen['roll'][number]['status'], ReactNode> = {
  waiting: <Locale.NotCalled />,
  expected: <Locale.NotCalled />,
  here: <Locale.Present />,
  online: <Locale.Online />,
  excused: <Locale.Excused />,
  absent: <Locale.Absent />,
  left: <Locale.Left />,
}

export const ANSWER = { yes: <Locale.AnswerYes />, no: <Locale.AnswerNo />, abstain: <Locale.AnswerAbstain /> }

/** What the chair says came of a vote on one. */
export const resultOf = ({ kind, takes, outcome, why }: Pick<ShownMotion, 'kind' | 'takes' | 'outcome' | 'why'>): ReactNode => {
  if (outcome === 'withdrawn') return why === 'no-second' ? <Locale.ResultNoSecond /> : OUTCOME.withdrawn
  if (takes === 'chair') return kind === 'inquiry' ? <Locale.ResultAnswered /> : <Locale.ResultRuled />
  if (takes === 'ruling-stands') return outcome === 'adopted' ? <Locale.ResultStands /> : <Locale.ResultOverturned />
  if (takes === 'considered') return outcome === 'adopted' ? <Locale.ResultConsidered /> : <Locale.ResultNotConsidered />
  return outcome ? OUTCOME[outcome] : null
}

/** What that means for what is before the meeting. */
export const meansOf = ({ kind, outcome, committee }: Pick<ShownMotion, 'kind' | 'outcome' | 'committee'>): ReactNode => {
  if (outcome === 'not-yet') return <Locale.MeansNotYet />
  const adopted = outcome === 'adopted'
  switch (kind) {
    case 'amend':
      return adopted ? <Locale.MeansAmended /> : <Locale.MeansNotAmended />
    case 'refer':
      return adopted ? committee ? <LocalePages.ResultReferredTo committee={committee} /> : <LocalePages.ResultReferred /> : <Locale.MeansGoesOn />
    case 'postpone':
      return adopted ? <Locale.MeansPostponed /> : <Locale.MeansGoesOn />
    case 'postpone-indefinitely':
      return adopted ? <LocalePages.ResultDropped /> : <Locale.MeansGoesOn />
    case 'table':
      return adopted ? <LocalePages.ResultTabled /> : <Locale.MeansGoesOn />
    case 'close-debate':
      return adopted ? <Locale.MeansVotesNext /> : <Locale.MeansGoesOn />
    default:
      return outcome === 'postponed' ? <Locale.MeansPostponed /> : null
  }
}
