import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { howManyToPrint } from '@fairgarden/meetings/lib/ballots/printed'
import { languageOf } from '@fairgarden/meetings/lib/href'
import { itemInWords, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { isMain, type Ballot, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { Note, Page } from '@fairgarden/meetings/lib/ui/Page'
import { PrintButton } from '@fairgarden/meetings/lib/ui/PrintButton'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../../_locales'
import { Locale as LocaleMeeting } from '../../_locales'
import styles from './ballots.module.css'

type Props = PageProps<{ code: string; ballot: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleMeeting.Slips.text())

const Pick = ({ children }: { children: ReactNode }) => (
  <li className={styles.pick}>
    <span className={styles.square} aria-hidden="true" />
    {children}
  </li>
)

/** One of them: what it is for, what can be marked, and room to write. */
function Slip({ ballot: { motion, round, seats, choices }, what, whose, when }: { ballot: Ballot; what: ReactNode; whose: ReactNode; when: ReactNode }) {
  const isElection = motion === null
  return (
    <section className={styles.slip}>
      <p className={type.typeCaption}>
        {whose}
        <br />
        {when}
      </p>
      <h2 className={isElection ? type.typeSubhead : type.typeBody}>{what}</h2>
      <p className={type.typeCaption}>
        {round > 1 ? (
          <>
            <LocaleMeeting.SlipRound round={round} />{' '}
          </>
        ) : null}
        {seats > 1 ? <LocaleMeeting.SlipMarkUpTo seats={seats} /> : <LocaleMeeting.SlipMarkOne />}
      </p>
      <ul className={styles.picks}>
        {isElection ? (
          <>
            {choices.map(({ id, name }) => (
              <Pick key={id}>{name}</Pick>
            ))}
            {Array.from({ length: Math.min(seats, 3) }, (_, nth) => (
              <Pick key={nth}>
                <span className={styles.line}>
                  <span className={styles.read}>
                    <LocaleMeeting.SlipOtherName />
                  </span>
                </span>
              </Pick>
            ))}
          </>
        ) : (
          <>
            <Pick>
              <Locale.BallotYes />
            </Pick>
            <Pick>
              <Locale.BallotNo />
            </Pick>
          </>
        )}
      </ul>
    </section>
  )
}

/** Words this long, or this many names, take the whole width of a sheet. */
const LONG = 220
const MANY = 12

/** What is voted on: the position, the motion as a sentence of its own, or what was moved about one as the screen has it. */
const wordsOf = async (ballot: Ballot, held: Held, { site, place, whole, around }: MeetingHere): Promise<string> => {
  const item = whole.items.find(({ id }) => id === ballot.election)
  if (item) return (await itemInWords(item, around)).title
  const motion = held.motions.find(({ id }) => id === ballot.motion)
  const words = motion && isMain(motion.kind) ? asText(motion, languageOf(place)) : ''
  if (words) return LocaleApp.ThatWords.text({ words })
  const shown = (await screenAt(site, held.meeting.code, held.meeting.revision, languageOf(place)))?.pile.at(-1)
  return shown ? shown.reads.map((piece) => (typeof piece === 'string' ? piece : piece.says)).join('') : ballot.words
}

/** The ballots of a vote on paper, several to a sheet, with lines to cut along: for whoever keeps the meeting to print. */
export default async function BallotsPage(props: Props) {
  const { ballot: id } = await props.params
  const here = await meetingHere(props, `/ballots/${encodeURIComponent(id)}`)
  const { site, place, who, whole, name, around } = here
  const { meeting } = whole
  if (!keeps(who, meeting)) notFound()
  const held = await heldAt(site.tenant, meeting.code)
  const ballot = held?.ballots.find((one) => one.id === id)
  if (!held || !ballot || ballot.method !== 'paper') notFound()
  const own = (await brandOf(site, place))?.name ?? (await nameOfWho(meeting.body, meeting.bodyName, around))
  const what = await wordsOf(ballot, held, here)
  const count = howManyToPrint(ballot)
  const isWide = what.length > LONG || ballot.choices.length > MANY
  return (
    <Page signed trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }]} here={<LocaleMeeting.Slips />}>
      <div className={styles.controls}>
        <h1 className={type.typeH2}>
          <LocaleMeeting.Slips />
        </h1>
        <span className={styles.button}>
          <PrintButton>
            <LocaleMeeting.Print />
          </PrintButton>
        </span>
        <Note>
          <LocaleMeeting.SlipsNote count={count} voters={ballot.voters} />
        </Note>
      </div>
      <div className={isWide ? styles.sheet : `${styles.sheet} ${styles.halves}`}>
        {Array.from({ length: count }, (_, nth) => (
          <Slip key={nth} ballot={ballot} what={what} whose={own} when={<LocaleMeeting.SlipWhen name={name} date={{ value: meeting.startsAt, timeZone: around.timeZone }} />} />
        ))}
      </div>
    </Page>
  )
}
