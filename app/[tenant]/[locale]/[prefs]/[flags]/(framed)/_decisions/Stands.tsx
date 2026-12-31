import type { ReactNode } from 'react'
import type { Status } from '@fairgarden/design/utils/StatusGlyph'
import { LATER_FIRST, type Doer, type Doing } from '@fairgarden/meetings/lib/decisions/kinds'
import type { Changed, Decision, StandingWay as Way } from '@fairgarden/meetings/lib/decisions/reading'
import type { Stands } from '@fairgarden/meetings/lib/decisions/standing'
import { positionInSentence } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Locale } from '../../_locales'

/** Where a decision stands, in words with a glyph: the same wherever one is listed, and on its own page. */

const GLYPH: Record<Stands, Status> = {
  needs: 'warning',
  unsaid: 'warning',
  refused: 'danger',
  against: 'warning',
  untold: 'warning',
  agree: 'warning',
  'given-up': 'warning',
  'on-its-way': 'info',
  next: 'info',
  waiting: 'info',
  officer: 'info',
  'with-them': 'info',
  handed: 'info',
  recorded: 'info',
  past: 'info',
  kept: 'info',
  otherwise: 'info',
  replaced: 'info',
  wont: 'info',
  'in-force': 'success',
  done: 'success',
}

const REFUSED: Record<Doing, ReactNode> = { members: <Locale.DecisionStandsRefusedMembers /> }
const ON: Record<Doing, (day: string) => ReactNode> = { members: (day) => <Locale.DecisionStandsMembersOn date={asDate(day)} /> }

/** Whose it is to do, as long as nobody has said that it is done. */
const recordedFor = (doer: Doer, locale: LanguageTag): ReactNode => {
  if ('person' in doer) return <Locale.DecisionStandsRecordedPerson name={doer.name} />
  return 'position' in doer ? <Locale.DecisionStandsRecordedPosition position={positionInSentence(doer.position, { locale })} /> : <Locale.DecisionStandsRecordedCommittee committee={doer.committee.title} />
}

interface HowProps {
  stands: Stands
  way?: Way
  /** The decision, where it is of all of it. */
  whole?: Pick<Decision, 'nature' | 'handed' | 'approvedOn'>
  /** What is in a part of it since. */
  changed?: Changed | null
  locale: LanguageTag
}

/** One of what carries it out, or the whole decision where nothing does by itself. */
const saysOf = (stands: Stands, { way, changed, whole, locale }: Pick<HowProps, 'way' | 'changed' | 'whole' | 'locale'>): ReactNode => {
  const { does, says, ended: over } = way ?? {}
  switch (stands) {
    case 'needs':
      return does?.what === 'hand' ? <Locale.DecisionStandsNeedsDoer /> : says?.state === 'to-write' ? <Locale.DecisionStandsToWrite /> : <Locale.DecisionStandsNeeds />
    case 'unsaid':
      return <Locale.DecisionStandsUnsaid />
    case 'refused':
      if (says?.reason === LATER_FIRST) return <Locale.DecisionStandsLaterFirst />
      return does?.what === 'service' ? REFUSED[does.action.service] : <Locale.DecisionStandsRefusedProcedure />
    case 'against':
      return <Locale.DecisionStandsAgainst what={(says?.against ?? []).map(({ title }) => title).join('; ')} />
    case 'untold':
      return <Locale.DecisionStandsUntold />
    case 'agree':
      return <Locale.DecisionStandsAgree />
    case 'given-up':
      return way?.further ? <Locale.DecisionStandsGivenUpLater /> : <Locale.DecisionStandsGivenUp />
    case 'on-its-way':
      return <Locale.DecisionStandsOnItsWay />
    case 'next':
      return <Locale.DecisionStandsNext />
    case 'waiting':
      if (does?.what !== 'service') return <Locale.DecisionStandsWaiting />
      return does.begins && !says ? ON[does.action.service](does.begins) : <Locale.DecisionStandsWaitingService />
    case 'officer':
      return <Locale.DecisionStandsOfficer />
    case 'with-them':
      return <Locale.DecisionStandsWithThem />
    case 'handed':
      if (!whole?.handed) return null
      return whole.handed.on ? <Locale.DecisionStandsHandedOn who={whole.handed.to} date={asDate(whole.handed.on)} /> : <Locale.DecisionStandsHanded who={whole.handed.to} />
    case 'recorded':
      return does?.what === 'hand' && does.doer ? recordedFor(does.doer, locale) : <Locale.DecisionStandsRecorded />
    case 'past':
      return <Locale.DecisionStandsPast />
    case 'kept':
      return does ? <Locale.DecisionStandsKept /> : <Locale.DecisionStandsAdvice />
    case 'otherwise':
      return <Locale.DecisionStandsOtherwise />
    case 'replaced':
      return way?.until ? <Locale.DecisionStandsUntil date={asDate(way.until)} /> : <Locale.DecisionStandsReplaced />
    case 'wont':
      return over?.why ? <Locale.DecisionStandsWontWhy why={ended(over.why)} /> : <Locale.DecisionStandsWont />
    case 'in-force':
      if (!changed) return <Locale.DecisionStandsInForce />
      return changed.title ? <Locale.DecisionStandsInPartBy date={asDate(changed.on)} title={changed.title} /> : <Locale.DecisionStandsInPart date={asDate(changed.on)} />
    case 'done':
      if (changed) return changed.title ? <Locale.DecisionStandsDoneInPartBy date={asDate(changed.on)} title={changed.title} /> : <Locale.DecisionStandsDoneInPart date={asDate(changed.on)} />
      if (whole?.nature === 'minutes' && whole.approvedOn) return <Locale.DecisionStandsApproved date={asDate(whole.approvedOn)} />
      return over ? <Locale.DecisionStandsDoneOn date={asDate(over.on)} /> : <Locale.DecisionStandsDone />
  }
}

export const HowItStands = ({ stands, way, whole, changed = way?.changed, locale }: HowProps) => <WithGlyph status={GLYPH[stands]}>{saysOf(stands, { way, whole, changed, locale })}</WithGlyph>

/** Of a decision in a list: of all that carries it out, what there is most to do about. */
export function WhereItStands({ decision, locale, isKept = false }: { decision: Decision; locale: LanguageTag; /** Whoever kept the meeting looks at it. */ isKept?: boolean }) {
  const { stands, ways, each, changed } = decision
  const way = ways[each.indexOf(stands)] as Way | undefined
  // What it waits for, what was decided since about the same thing, or why it was refused or given up.
  const about = stands === 'waiting' || stands === 'officer' || stands === 'refused' || stands === 'given-up' || (isKept && way?.says?.reason === 'NobodyLeft') ? way?.says?.missing?.join(' ') : undefined
  return (
    <>
      <HowItStands stands={stands} way={way} whole={decision} changed={changed} locale={locale} />
      {about ? <Note>{about}</Note> : null}
    </>
  )
}

/** What it is, in a word or two over it. */
export const kindOf = ({ kind, nature }: Pick<Decision, 'kind' | 'nature'>): ReactNode => {
  if (nature === 'documents' || nature === 'advice') return <Locale.DecisionKindDocuments />
  if (nature === 'people') return <Locale.DecisionKindPeople />
  return { purchase: <Locale.DecisionKindPurchase />, project: <Locale.DecisionKindProject />, event: <Locale.DecisionKindEvent />, other: <Locale.DecisionKindOther /> }[kind]
}
