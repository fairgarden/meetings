import type { ReactNode } from 'react'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import type from '@fairgarden/design/utils/type.module.css'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { BallotForm } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_ballot/BallotForm'
import { wordsOfPicking } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_ballot/words'
import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { isCast } from '@fairgarden/meetings/lib/ballots/kinds'
import { href } from '@fairgarden/meetings/lib/href'
import { WHOSE } from '@fairgarden/meetings/lib/kept-form'
import { Link } from '@fairgarden/meetings/lib/link'
import { declaredLast, votersOn, votesOn } from '@fairgarden/meetings/lib/live/balloting'
import { candidatesOf, electionUp, undeclared } from '@fairgarden/meetings/lib/live/electing'
import type { Ballot, Held } from '@fairgarden/meetings/lib/live/held'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import type { MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Answers, Do, Press } from '../../../_live/Keeping'
import { ChangedWords, NotYet } from '../../../_live/Shown'
import { needsInWords, takesInWords } from '../../../_live/words'
import { LocaleLive as Locale } from '../_locales'
import { nominate, vote } from '../actions'
import styles from './live.module.css'

export interface AtMeeting {
  here: MeetingHere
  held: Held
  screen: Screen
}

/** Whether somebody has voted on it: only ever asked for whoever is looking. */
const hasVoted = ({ turns }: Held, { id }: Ballot, person: string) => turns.some((one) => one.ballot === id && one.person === person)

/** Whether they have yet to vote on the device that goes round. */
export const isToBePassed = ({ here: { mine }, held }: AtMeeting): boolean => {
  const ballot = undeclared(held)
  return ballot?.state === 'open' && mine !== undefined && votesOn(ballot, mine) === 'passed' && !hasVoted(held, ballot, mine.id)
}

/**
 * A ballot for somebody who may vote: the way to it, or why there is none here.
 * Once it is closed, whether their vote is in it, until the chair has said what
 * came of it. From then on nobody knows any more who voted, and until the next item
 * everybody reads what whoever was too late can do.
 */
export function BallotHere({ here, held }: AtMeeting) {
  const ballot = undeclared(held)
  const { mine } = here
  if (!mine?.votes) return null
  if (!ballot) {
    const last = declaredLast(held)
    return last && votesOn(last, mine) ? (
      <Note>
        <Locale.ClosedLast />
      </Note>
    ) : null
  }
  const { code } = here.whole.meeting
  const { method } = ballot
  if (isCast(method) && hasVoted(held, ballot, mine.id))
    return (
      <WithGlyph status="success">
        <Locale.Voted /> <Locale.VotedNote />
      </WithGlyph>
    )
  const where = votesOn(ballot, mine)
  if (ballot.state === 'closed')
    return where ? (
      <WithGlyph status="info">
        <Locale.ClosedBefore /> <Locale.ClosedBeforeNote />
      </WithGlyph>
    ) : null
  if (where === 'own')
    return (
      <Stack row>
        <Button variant="solid" size="lg" nativeButton={false} render={<Link href={`/${code}/live/ballot`} />}>
          <Locale.VoteNow />
        </Button>
      </Stack>
    )
  const why: ReactNode =
    where === 'passed' ? <Locale.VotePassed /> : method === 'paper' ? mine.status === 'online' ? <Locale.VotePaperOnline /> : <Locale.VotePaper /> : method === 'hands' ? <Locale.VoteHands /> : <Locale.VoteNotMarked />
  return <WithGlyph status="info">{why}</WithGlyph>
}

/** Nominations: the way to nominate somebody, and whether they stand themselves. */
export function NominationsHere({ here, held }: AtMeeting) {
  const election = electionUp(held)
  const { mine, who } = here
  if (!election || !mine?.votes || undeclared(held) || isFilledAlready(election, here.whole.filled)) return null
  const { id: item, title, state } = election
  const own = candidatesOf(held, item).find(({ account, round }) => account === who.sub && round === null)
  const isOpen = state === 'nominating' || state === 'planned'
  if (state === 'decided' || (!isOpen && !own)) return null
  const stands = own !== undefined && !own.withdrawn && own.accepts === 'yes'
  const isAsked = own !== undefined && !own.withdrawn && own.accepts === null
  return (
    <Stack tight>
      {isAsked ? (
        <WithGlyph status="info">
          <Locale.YouAreNominated position={title} />
        </WithGlyph>
      ) : stands ? (
        <WithGlyph status="success">
          <Locale.YouStand position={title} />
        </WithGlyph>
      ) : null}
      {isAsked ? (
        <Do does="answer-nomination" about={{ candidate: own.id }}>
          <Stack row>
            <Answers name="says" value="yes" solid size="lg">
              <Locale.IllStand />
            </Answers>
            <Answers name="says" value="no" size="lg">
              <Locale.NoThankYou />
            </Answers>
          </Stack>
        </Do>
      ) : null}
      <Stack row>
        {isOpen ? (
          <Button size="lg" nativeButton={false} render={<Link href={`/${here.whole.meeting.code}/live/nominate`} />}>
            <Locale.NominateSomebody />
          </Button>
        ) : null}
        {stands ? (
          <Press does="answer-nomination" about={{ candidate: own.id, says: 'no' }} size="lg">
            <Locale.StandDown />
          </Press>
        ) : isAsked || !isOpen ? null : (
          <Press does="stand" about={{ item }} size="lg">
            <Locale.IllStand />
          </Press>
        )}
      </Stack>
    </Stack>
  )
}

const Back = ({ code }: { code: string }) => (
  <Stack row>
    <Button nativeButton={false} render={<Link href={`/${code}/live`} />}>
      <Locale.Back />
    </Button>
  </Stack>
)

/** The ballot itself. Whoever has no part in it, or no more, is taken back to the page that says why. */
export async function VoteHere({ here, held, screen }: AtMeeting) {
  const ballot = undeclared(held)
  const { mine, place, who, on } = here
  const { code } = here.whole.meeting
  if (!ballot || ballot.state !== 'open' || !mine || votesOn(ballot, mine) !== 'own' || hasVoted(held, ballot, mine.id)) redirect(href(`/${code}/live`, place))
  const shown = screen.pile.at(-1)
  const isElection = ballot.motion === null
  return (
    <>
      <BallotForm
        key={ballot.id}
        cast={vote.bind(null, place, code, ballot.id, ballot.seats)}
        about={{ [WHOSE]: who.sub }}
        what={isElection || !shown ? ballot.words : <MotionWords pieces={shown.reads} />}
        isElection={isElection}
        seats={ballot.seats}
        choices={ballot.choices}
        names={held.attendees.flatMap(({ name }) => (name ? [name] : []))}
        words={await wordsOfPicking()}
        page={on.page}
        voters={votersOn(held, ballot).length}
      >
        {isElection || !shown ? null : (
          <>
            <Note>
              {takesInWords(shown)} {needsInWords(shown)}
            </Note>
            <NotYet unmet={shown.unmet} />
            {shown.isChange && screen.up ? <ChangedWords screen={screen} up={screen.up} /> : null}
          </>
        )}
      </BallotForm>
      <Back code={code} />
    </>
  )
}

/** Nominate somebody, by their name. */
export async function NominateHere({ here, held }: AtMeeting) {
  const election = electionUp(held)
  const { place, on, mine } = here
  const { code } = here.whole.meeting
  if (!mine?.votes) notFound()
  if (!election || (election.state !== 'nominating' && election.state !== 'planned') || isFilledAlready(election, here.whole.filled)) redirect(href(`/${code}/live`, place))
  const says = { 'needs-name': await Locale.NeedsName.text(), 'nominations-closed': await Locale.NominationsClosed.text(), 'no-vote': await Locale.NoVoteNoName.text(), 'ballot-open': await Locale.NominationsClosed.text() }
  return (
    <>
      <header className={styles.head}>
        <p className={`${type.typeEyebrow} ${styles.muted}`}>{election.title}</p>
        <h1 className={type.typeH2}>
          <Locale.NominateSomebody />
        </h1>
        <p>
          <Locale.NominateLede />
        </p>
      </header>
      <SendForm action={nominate.bind(null, place, code, election.id)} on={on} says={says} submit={<Locale.Nominate />}>
        <NameField name="candidate" label={<Locale.WhoToNominate />} names={held.attendees.flatMap(({ name }) => (name ? [name] : []))} words={await wordsOfPicking()} />
      </SendForm>
      <Back code={code} />
    </>
  )
}
