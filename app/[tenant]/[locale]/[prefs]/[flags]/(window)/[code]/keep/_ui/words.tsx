import type { SidebarNavItem } from '@fairgarden/design/navigation/sidebar-nav'
import type { Outcome } from '@fairgarden/meetings/lib/kinds'
import { sectionOf } from '@fairgarden/meetings/lib/live/steps'
import type { Step } from '@fairgarden/meetings/lib/live/kinds'
import type { TakenBack } from '@fairgarden/meetings/lib/live/deeds'
import { wordsOfSaying } from '../../../../_referral/Says'
import { WHY_TEXT } from '../../../_live/why'
import { wordsOfApproving } from '../../../../_record/Record'
import { Locale as LocalePages } from '../../../../_locales'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { pageOf, type Kept } from './kept'

/** What each step is called: something on the agenda by its own title. */
export const namesOfSteps = async ({ steps, at, held, screen }: Kept): Promise<ReadonlyMap<string, string>> => {
  const own: Partial<Record<string, string>> = {
    welcome: await LocaleLive.Welcome.text(),
    order: await LocaleLive.CallToOrder.text(),
    agenda: await LocaleLive.Agenda.text(),
    roll: await LocaleLive.RollCall.text(),
    next: await LocaleLive.NextMeeting.text(),
    adjourn: await Locale.Adjourning.text(),
    closed: await LocaleLive.Adjourned.text(),
  }
  const nameOf = (step: Step) => own[step] ?? held.sections.find(({ id }) => id === sectionOf(step))?.name ?? screen.items.find(({ id }) => step === `item:${id}`)?.title ?? ''
  return new Map([...steps, at].map((step) => [step, nameOf(step)]))
}

/** The steps as the list of pages beside the one that is open: those of one section together, and each marked that is done with, or that nothing was decided about. */
export const listOfSteps = async ({ steps, at, held, screen }: Kept, names: ReadonlyMap<string, string>): Promise<SidebarNavItem[]> => {
  const { code } = held.meeting
  const [done, heard, unreached, passed, gone] = await Promise.all([LocalePages.ResultDone.text(), LocalePages.ResultHeard.text(), LocalePages.ResultUnreached.text(), LocalePages.ResultPassed.text(), LocalePages.ResultLetGo.text()])
  const UNDECIDED: Partial<Record<Outcome, string>> = { unreached, passed, 'let-go': gone }
  const line = (step: Step): SidebarNavItem => {
    const item = screen.items.find(({ id }) => step === `item:${id}`)
    const outcome = item?.isPassed ? 'passed' : (item?.outcome ?? undefined)
    const undecided = outcome && UNDECIDED[outcome]
    return {
      title: names.get(step) ?? '',
      href: step === at ? `/${code}/keep` : pageOf(code, step),
      ...(undecided || item?.isLeft ? { status: 'info' as const, statusLabel: undecided ?? heard } : outcome ? { status: 'success' as const, statusLabel: done } : {}),
    }
  }
  const groups: SidebarNavItem[] = []
  let into: SidebarNavItem[] = []
  const begin = (title: string, href?: string) => {
    into = []
    groups.push({ title, ...(href ? { href } : {}), items: into })
  }
  begin(await Locale.Opening.text())
  for (const step of steps) {
    if (step.startsWith('section:')) begin(names.get(step) ?? '', line(step).href)
    else {
      if (step.startsWith('item:') && groups.length === 1) begin(await Locale.AgendaGroup.text())
      if (step === 'next' || (step === 'adjourn' && !steps.includes('next'))) begin(await Locale.Closing.text())
      into.push(line(step))
    }
  }
  return groups
}

/** What was done last, after "Undo:". */
export const LAST: Record<TakenBack, { text: () => Promise<string> }> = {
  opened: Locale.UndoOpened,
  'called-to-order': Locale.UndoCalledToOrder,
  step: Locale.UndoStep,
  agenda: Locale.UndoAgenda,
  minutes: Locale.UndoMinutes,
  motion: Locale.UndoMotion,
  report: Locale.UndoReport,
  tasks: Locale.UndoTasks,
  second: Locale.UndoSecond,
  unseconded: Locale.UndoUnseconded,
  withdrawn: Locale.UndoWithdrawn,
  words: Locale.UndoWords,
  changes: Locale.UndoChanges,
  bylaws: Locale.UndoBylaws,
  ruling: Locale.UndoRuling,
  purpose: Locale.UndoPurpose,
  blank: Locale.UndoBlank,
  vote: Locale.UndoVote,
  decision: Locale.UndoDecision,
  nominations: Locale.UndoNominations,
  elected: Locale.UndoElected,
  break: Locale.UndoBreak,
  adjourned: Locale.UndoAdjourned,
}

/** A sentence for everything that can be wrong with what somebody pressed or wrote here. */
export const saysHere = async (): Promise<Record<string, string>> => ({
  ...Object.fromEntries(await Promise.all(Object.entries(WHY_TEXT).map(async ([why, its]) => [`not-now:${why}`, await its.text()] as const))),
  'needs-name': await Locale.NeedsName.text(),
  'needs-title': await Locale.NeedsTitle.text(),
  'same-name': await LocalePages.SameName.text(),
  'needs-correction': await LocalePages.NeedsCorrection.text(),
  ...(await wordsOfSaying()),
  'needs-words': await Locale.NeedsWords.text(),
  'needs-ruling': await Locale.NeedsRuling.text(),
  'too-few-for-it': await Locale.CorrectionTooFew.text(),
  'way-not-yet': await Locale.CorrectionNotYet.text(),
  'nothing-other': await LocalePages.RecordNothingOther.text(),
  'not-sent': await LocaleLive.NotToday.text(),
  'next-too-far': await LocaleLive.NextTooFar.text(),
  'moved-on': await Locale.ToTellMoved.text(),
  'corrections-open': await Locale.CorrectionsOpen.text(),
  'corrections-changed': await Locale.CorrectionsChanged.text(),
  ...(await wordsOfApproving()),
  'needs-motion': await LocaleLive.NeedsMotion.text(),
  'needs-new-words': await LocaleLive.NeedsNewWords.text(),
  'same-words': await Locale.SameWords.text(),
  'needs-committee': await Locale.NeedsCommittee.text(),
  'not-minutes': await LocaleLive.NotMinutes.text(),
  'needs-which': await LocaleLive.NeedsWhich.text(),
  'needs-objected': await Locale.NeedsObjected.text(),
  'needs-count': await Locale.NeedsCount.text(),
  'needs-how': await LocalePages.RecordNeedsMethod.text(),
  'too-many-votes': await Locale.TooManyVotes.text(),
  'differs-adopted': await Locale.DiffersAdopted.text(),
  'differs-lost': await Locale.DiffersLost.text(),
  'differs-not-yet': await Locale.DiffersNotYet.text(),
  'not-enough-here': await Locale.NotEnoughHere.text(),
  'few-for-all': await Locale.FewForAll.text(),
  'must-count': await Locale.MustCount.text(),
  'still-pending': await Locale.StillPending.text(),
  'not-pending': await Locale.NotPending.text(),
  'open-blanks': await Locale.OpenBlanks.text(),
  'needs-document': await Locale.NeedsDocument.text(),
  'nothing-done': await Locale.NothingDone.text(),
  'too-early': await LocaleLive.TooEarly.text(),
  'no-vote': await Locale.NoVote.text(),
  'too-far': await Locale.TooFar.text(),
  'ballot-open': await Locale.BallotOpen.text(),
  'vote-on': await Locale.VoteOn.text(),
  'no-vote-on': await Locale.NoVoteOn.text(),
  'counts-changed': await Locale.CountsChanged.text(),
  'ballot-closed': await Locale.BallotClosed.text(),
  'nobody-votes': await Locale.NobodyVotes.text(),
  'nobody-here': await Locale.WayNotHere.text(),
  'somebody-online': await Locale.WayNotOnline.text(),
  'sent-from-home': await Locale.WayNotHome.text(),
  'home-gone': await Locale.HomeGone.text(),
  'needs-purpose': await Locale.NeedsPurpose.text(),
  'is-tied': await Locale.IsTied.text(),
  'not-theirs': await LocalePages.ChooseNotTheirs.text(),
  'not-asked': await LocalePages.ChooseNoDocuments.text(),
  'home-unopened': await Locale.HomeUnopenedLook.text(),
  'no-quorum': await Locale.QuorumShort.text(),
  'never-enough': await WHY_TEXT['never-enough'].text(),
  'nobody-stands': await Locale.NobodyStands.text(),
  'nominations-closed': await Locale.NominationsClosed.text(),
  'nominations-open': await Locale.NominationsOpen.text(),
  'needs-ballot': await Locale.NeedsBallot.text(),
  'already-voted': await Locale.AlreadyVoted.text(),
  'needs-method': await Locale.NeedsMethod.text(),
  'needs-tellers': await Locale.NeedsTellers.text(),
  'teller-stands': await Locale.TellerStands.text(),
  'needs-digits': await Locale.NeedsDigits.text(),
  'wrong-digits': await Locale.WrongDigits.text(),
  'minutes-approved': await Locale.MinutesApprovedBefore.text(),
  'theirs-not-over': await Locale.MinutesNotOver.text(),
  'needs-why': await Locale.NeedsWhy.text(),
  'needs-may': await Locale.NeedsMay.text(),
  'more-than-voters': await Locale.MoreThanVoters.text(),
  'too-many': await Locale.MoreVotes.text(),
  'too-few': await Locale.FewerVotes.text(),
})
