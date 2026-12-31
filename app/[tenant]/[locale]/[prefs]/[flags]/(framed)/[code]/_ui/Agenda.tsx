import type { ReactNode } from 'react'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowsHeader, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type from '@fairgarden/design/utils/type.module.css'
import { inSections } from '@fairgarden/meetings/lib/agenda-order'
import { attachedTo, isEmptyReport, type Attached } from '@fairgarden/meetings/lib/attached'
import type { Place } from '@fairgarden/meetings/lib/href'
import { daysOf } from '@fairgarden/meetings/lib/decisions/ahead'
import { leftInWords } from '@fairgarden/meetings/lib/decisions/left'
import { itemInWords, type ItemInWords } from '@fairgarden/meetings/lib/in-words'
import { becameOf, isTalk } from '@fairgarden/meetings/lib/kinds'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { suggestedOn } from '@fairgarden/meetings/lib/minutes/suggesting'
import { hasToDoWith, keeps } from '@fairgarden/meetings/lib/rights'
import { unfinishedOf } from '@fairgarden/meetings/lib/section-names'
import { procedureUrl } from '@fairgarden/meetings/lib/site'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { countsOn, isInTime, unreachedOn, type Counts as WhenItCounts } from '@fairgarden/meetings/lib/when-it-counts'
import { isWordless } from '@fairgarden/meetings/lib/year/asking'
import { minutesOfDone } from '@fairgarden/meetings/lib/year/reading'
import { Locale } from '../../../_locales'
import { glyphOf, outcomeOf } from '../../../_outcome/outcomes'
import { MotionWords } from '../../_motion/MotionWords'
import { Locale as LocaleMeeting } from '../_locales'
import { AttachedCount, AttachedList } from './Attached'
import { Counts } from './Counts'
import { FromPolicies, NamedPart, PartLines } from './Year'

const KINDS: Record<Item['kind'], ReactNode> = {
  minutes: <LocaleMeeting.KindMinutes />,
  report: <LocaleMeeting.KindReport />,
  motion: <LocaleMeeting.KindMotion />,
  amendment: <LocaleMeeting.KindAmendment />,
  election: <LocaleMeeting.KindElection />,
}
/** What one is, in a word. What the year has a group only talk about is no report. */
export const kindOf = (item: Pick<Item, 'kind' | 'year'>): ReactNode => {
  if (!isTalk(item)) return KINDS[item.kind]
  return item.year?.as === 'nominations' ? <LocaleMeeting.KindNominations /> : item.year?.as === 'task' ? <LocaleMeeting.KindTask /> : <LocaleMeeting.KindDiscussion />
}
/** The same where it stands beside its title: nothing where that says it already. */
const kindBeside = (item: Pick<Item, 'kind' | 'year' | 'work'>): ReactNode => (item.kind === 'minutes' || item.kind === 'election' || item.work || item.year?.as === 'nominations' || (item.kind === 'report' && !isTalk(item)) ? null : kindOf(item))

interface Said {
  item: Item
  words: ItemInWords
  attached?: Attached
}
interface RowProps extends Said {
  rank?: number
  place: Place
  code: string
  /** With nothing to press. */
  onPaper: boolean
  /** Only how many documents there are, and not which. */
  counted?: boolean
  /** Nothing is written in it yet, and whoever looks at this has to do with that. */
  isEmpty?: boolean
  /** Everybody has a notice that did not have it. */
  isSince?: boolean
  /** Where the documents are read that have it every year. */
  documents?: string
  /** The minutes of what was done in the meantime, for whoever may read them. */
  minutes?: ReadonlyMap<string, string>
  /** A vote on it doesn't count whenever that is. */
  counts?: WhenItCounts
  /** How many members its notice didn't get to, for whoever keeps the meeting. */
  unreached?: number
}
/** Whether something to vote on came after the notice: of what is not voted on nobody has to have read beforehand. */
const cameSince = ({ kind, sent }: Item, { noticedAt }: Pick<MeetingHere['whole']['meeting'], 'noticedAt'>): boolean => noticedAt !== null && sent === null && (kind === 'motion' || kind === 'amendment')

function Row({ item, words, attached, rank, place, code, onPaper, counted = false, isEmpty = false, isSince = false, documents, minutes, counts, unreached }: RowProps) {
  const says = kindBeside(item)
  const meta = [says, words.isNamed ? null : words.from, words.since, words.policies.length > 0 && <FromPolicies key="from" policies={words.policies} documents={onPaper ? undefined : documents} />, isSince && <LocaleMeeting.AddedSince key="since" />, item.minutes && <LocaleMeeting.Takes key="takes" minutes={item.minutes} />, counted && attached && <AttachedCount key="attached" attached={attached} />].filter(Boolean)
  // What was suggested about minutes is a line for each.
  const isMinutes = item.kind === 'minutes'
  const blanks = [words.atMeeting, ...words.notes, ...(isMinutes ? [] : words.changes)].filter((one) => one !== null)
  return (
    <IndexRow rank={rank}>
      <IndexRowTitle render={<h3 />}>{onPaper ? words.title : <RowLink href={`/${code}/items/${item.id}`}>{words.title}</RowLink>}</IndexRowTitle>
      {meta.length > 0 ? (
        <IndexRowMeta>
          <Dotted parts={meta} />
        </IndexRowMeta>
      ) : null}
      {/* What goes to committees is read by whose it is, and not as one long sentence. */}
      {words.pieces && words.parts.length === 0 ? (
        <IndexRowDek>
          <MotionWords pieces={words.pieces} />
        </IndexRowDek>
      ) : null}
      {/* On paper it is what is planned. */}
      {item.outcome && !onPaper ? (
        <IndexRowDek>
          <WithGlyph status={glyphOf(becameOf(item))} as="span">
            {outcomeOf(becameOf(item))}
          </WithGlyph>
        </IndexRowDek>
      ) : null}
      {blanks.length > 0 ? <IndexRowDek>{blanks.join(' ')}</IndexRowDek> : null}
      {counts ? (
        <IndexRowDek>
          <WithGlyph status={isInTime(counts) ? 'info' : 'warning'} as="span">
            <Counts {...counts} />
          </WithGlyph>
        </IndexRowDek>
      ) : null}
      {unreached ? (
        <IndexRowDek>
          <WithGlyph status="info" as="span">
            <Locale.Unreached count={unreached} />
          </WithGlyph>
        </IndexRowDek>
      ) : null}
      {isMinutes ? words.changes.map((one) => <IndexRowDek key={one}>{one}</IndexRowDek>) : null}
      {words.parts.map((part) => (
        <IndexRowDek key={part.id} render={<div />}>
          <NamedPart part={part} minutes={onPaper ? undefined : minutes} />
        </IndexRowDek>
      ))}
      {words.tasks.length > 0 ? (
        <IndexRowDek render={<div />}>
          <PartLines lines={words.tasks.map((says, nth) => ({ id: String(nth), says }))} />
        </IndexRowDek>
      ) : null}
      {attached && !counted ? (
        <IndexRowDek>
          <AttachedList attached={attached} place={place} onPaper={onPaper} />
        </IndexRowDek>
      ) : null}
      {isEmpty ? (
        <IndexRowDek>
          <LocaleMeeting.ReportMissing />
        </IndexRowDek>
      ) : null}
    </IndexRow>
  )
}

/** What the last ones decided that nothing carries out yet: nothing is voted on about it, so it has no number. */
const Left = ({ lines }: { lines: readonly string[] }) => (lines.length === 0 ? null : <Stack tight>{lines.map((line) => <Note key={line}>{line}</Note>)}</Stack>)
/** The same, where there is no agenda yet. */
export const LeftBefore = async ({ here: { site, whole, around } }: { here: MeetingHere }) => <Left lines={await leftInWords(site, whole.meeting, around)} />

/** What is on the agenda, section by section, and counted through as it is at the meeting. */
export async function Agenda({ here: { site, whole, place, who, ...here }, onPaper = false }: { here: MeetingHere; /** With nothing to press, and with what was written for it further down. */ onPaper?: boolean }) {
  const { meeting, sections, items, files } = whole
  // On paper it is what is planned, and nothing can be done about it there.
  const [days, suggested, minutes, counts, unreached] = await Promise.all([daysOf(site, items), suggestedOn(site, items, here.around.locale), minutesOfDone(site.tenant, who, items), onPaper ? undefined : countsOn(site, whole), onPaper || !keeps(who, meeting) ? undefined : unreachedOn(site, whole)])
  const documents = procedureUrl(site)
  const around = { ...here.around, days, suggested }
  const parts = inSections(sections, items.filter(({ state }) => state === 'on'))
  const saying = async (item: Item): Promise<Said> => ({ item, words: await itemInWords(onPaper && isWordless(item) ? { ...item, kind: 'report' } : item, around), attached: await attachedTo(item, files, { locale: around.locale, onPaper, isBelow: onPaper }) })
  const said = await Promise.all(parts.map(({ items: own }) => Promise.all(own.map(saying))))
  const left = await leftInWords(site, meeting, around)
  const unfinished = unfinishedOf(sections)
  const before = parts.map((_, at) => parts.slice(0, at).reduce((many, { items: own }) => many + own.length, 0))
  return (
    <Stack>
      {unfinished ? null : <Left lines={left} />}
      {parts.map(({ section }, at) => {
        const isUnfinished = section !== undefined && section === unfinished && left.length > 0
        return said[at].length === 0 && !isUnfinished ? null : (
          <IndexRows key={section?.id ?? ''} kind="ranked" aria-label={section?.name}>
            {section ? (
              <IndexRowsHeader>
                <p className={type.typeFieldLabel}>{section.name}</p>
              </IndexRowsHeader>
            ) : null}
            {isUnfinished ? <Left lines={left} /> : null}
            {said[at].length > 0 ? (
              <RowsList>
                {said[at].map((one, nth) => (
                  <Row key={one.item.id} {...one} rank={before[at] + nth + 1} place={place} code={meeting.code} onPaper={onPaper} documents={documents} minutes={minutes} counts={counts?.get(one.item.id)} unreached={unreached?.get(one.item.id)} isSince={cameSince(one.item, meeting)} isEmpty={!onPaper && isEmptyReport(one.item, files) && hasToDoWith(who, meeting, one.item)} />
                ))}
              </RowsList>
            ) : null}
          </IndexRows>
        )
      })}
    </Stack>
  )
}

interface NotOnIt {
  here: MeetingHere
  onPaper?: boolean
}
/** What came after the agenda closed, which the meeting is asked about; and what its committee approves first, which is nothing to read on paper. */
export const Waiting = ({ here, onPaper = false }: NotOnIt) => (
  <>
    <NotOn here={here} onPaper={onPaper} state="asked" />
    {onPaper ? null : <NotOn here={here} state="waits" />}
  </>
)
async function NotOn({ here: { whole, around, place }, state: which, onPaper = false }: NotOnIt & { state: 'asked' | 'waits' }) {
  const { meeting, items, files } = whole
  const those = items.filter(({ state }) => state === which)
  if (those.length === 0) return null
  const said = await Promise.all(those.map(async (item) => ({ item, words: await itemInWords(item, around), attached: await attachedTo(item, files, { locale: around.locale, onPaper }) })))
  return (
    <IndexRows kind="article">
      <IndexRowsHeader>
        <p className={type.typeFieldLabel}>{which === 'asked' ? <LocaleMeeting.Waiting /> : <LocaleMeeting.WaitsForThem />}</p>
      </IndexRowsHeader>
      <RowsList>
        {said.map((one) => (
          <Row key={one.item.id} {...one} place={place} code={meeting.code} onPaper={onPaper} counted={!onPaper} />
        ))}
      </RowsList>
    </IndexRows>
  )
}
