import type { ReactNode } from 'react'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type { Does } from '@fairgarden/meetings/lib/decisions/kinds'
import type { Way } from '@fairgarden/meetings/lib/decisions/reading'
import { changeableAt, MOST } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { Election, Held, HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import type { Correction } from '@fairgarden/meetings/lib/live/kinds'
import { asSaid } from '@fairgarden/meetings/lib/minutes/in-record'
import { canBeCorrected, ELSE, hasValue, PEOPLE, wayAt, wayOf } from '@fairgarden/meetings/lib/minutes/saying'
import { toCorrect, type AllToCorrect, type ToCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import type { Site } from '@fairgarden/meetings/lib/site'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { Locale as LocaleAll } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { RecordOfWay } from './OfWay'
import { RecordOfElection, RecordOfMotion, RecordOfPeople } from './Record'

/**
 * Saying that something in the minutes of a meeting is not right: what of them,
 * and what it should say. The same before the meeting that approves them, and
 * at it. What is said is read by `correctionIn`.
 */

/** Everything in them that somebody can say something of, each a link to the boxes for it. */
export function RowsToCorrect({ those: { all, people }, to }: { those: Pick<AllToCorrect, 'all'> & { /** Null where it is only about one thing. */ people: string | null }; to: (of: string) => string }) {
  const rows: { of: string; title: ReactNode; says: ReactNode }[] = [
    ...all.map(({ of, title, says, way }) => ({ of, title: way ? <LocaleAll.CorrectWay title={title} /> : title, says })),
    ...(people === null
      ? []
      : [
          { of: PEOPLE, title: <LocaleAll.CorrectPeople />, says: people },
          { of: ELSE, title: <LocaleAll.CorrectElse />, says: <LocaleAll.CorrectElseNote /> },
        ]),
  ]
  return (
    <IndexRows kind="article">
      <RowsList>
        {rows.map(({ of, title, says }) => (
          <IndexRow key={of}>
            <IndexRowTitle render={<h2 />}>
              <RowLink href={to(of)}>{title}</RowLink>
            </IndexRowTitle>
            <IndexRowDek>{says}</IndexRowDek>
          </IndexRow>
        ))}
      </RowsList>
    </IndexRows>
  )
}

/** The record with one that was said already, so that the boxes have what that says. */
const withOne = (held: Held, one: Pick<Correction, 'about' | 'right'> | undefined, locale: string): Held => {
  if (!one?.right || one.right.of === 'way') return held
  try {
    return asSaid(held, { about: one.about, right: one.right }, { by: '', now: new Date(), locale })
  } catch (error) {
    // The record is another since, and it can't be put into that any more.
    if (error instanceof NotDone) return held
    throw error
  }
}

/** One thing in them, as somebody is about to say what it should be. */
export interface OneToCorrect {
  title: ReactNode
  /** What the minutes have of it. */
  its: ToCorrect | undefined
  /** The meeting they are of, with what was said already in it. */
  record: Held | undefined
  motion?: HeldMotion
  election?: Election
  way?: Way
  /** What that should be, where somebody said so already. */
  does?: Does
  /** There is no box for it: somebody writes it. */
  isInWords: boolean
}

type Said = Pick<Correction, 'about' | 'words' | 'right' | 'besides'>

/** `code` is the meeting whose minutes they are, `one` what was said already, and `so` their record as a meeting that settles them has it so far. Undefined where there is no such thing in them. */
export const oneToCorrect = async (site: Site, code: string | null, of: string, locale: LanguageTag, one?: Said, so?: Held): Promise<OneToCorrect | undefined> => {
  const theirs = so ?? (code === null ? undefined : await heldAt(site.tenant, code))
  if (of === ELSE) return { title: <LocaleAll.CorrectElse />, its: undefined, record: theirs, isInWords: true }
  const record = theirs && withOne(theirs, one, locale)
  if (!record) return undefined
  if (of === PEOPLE) return { title: <LocaleAll.CorrectPeople />, its: undefined, record, isInWords: false }
  const its = (await toCorrect(site, record.meeting.code, locale))?.all.find((other) => other.of === of)
  const id = wayOf(of)
  if (id !== undefined) {
    const way = await wayAt(site, record.meeting.code, id)
    if (!way || !canBeCorrected(way)) return undefined
    return { title: its ? <LocaleAll.CorrectWay title={its.title} /> : <LocaleAll.CorrectAsItWas />, its, record, way, ...(one?.right?.of === 'way' && one.right.does ? { does: one.right.does } : {}), isInWords: !hasValue(way.does) }
  }
  const motion = record.motions.find((other) => other.id === of && other.outcome !== null)
  if (motion) return { title: its?.title ?? motion.title ?? <LocaleAll.CorrectAsItWas />, its, record, motion, isInWords: false }
  const election = record.elections.find((other) => other.id === of)
  return election && { title: its?.title ?? election.title, its, record, election, isInWords: false }
}

/** The boxes for it, and one for anything else about it. */
export async function BoxesToCorrect({ site, what: { record, motion, election, way, does, isInWords }, of, locale, one, isShown }: { site: Site; what: OneToCorrect; of: string; locale: LanguageTag; one?: Said; /** What the minutes have of it now is on the page already. */ isShown?: boolean }) {
  return (
    <>
      {!record || of === ELSE ? null : way ? (
        <RecordOfWay way={{ does: does ?? way.does, says: way.says }} held={record} changeable={await changeableAt(site)} locale={locale} isShown={isShown} />
      ) : motion ? (
        <RecordOfMotion site={site} held={record} motion={motion} locale={locale} />
      ) : election ? (
        <RecordOfElection held={record} election={election} />
      ) : (
        <RecordOfPeople held={record} />
      )}
      <TextField name="correction" label={isInWords ? <LocaleAll.CorrectWords /> : <LocaleAll.CorrectBesides />} optional={!isInWords} lines={2} most={MOST.note} defaultValue={one?.besides ?? (one && (!one.right || (way && !does)) ? one.words : undefined)} />
    </>
  )
}
