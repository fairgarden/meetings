'use client'

import type { ReactNode } from 'react'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import { Meter } from '@fairgarden/design/feedback/meter'
import type from '@fairgarden/design/utils/type.module.css'
import { StatusGlyph } from '@fairgarden/design/utils/StatusGlyph'
import { useText } from '@fairgarden/localization/locale'
import type { BallotMethod } from '@fairgarden/meetings/lib/ballots/kinds'
import { useLocale } from '@fairgarden/meetings/lib/link'
import { crowdOf, largeFor } from '@fairgarden/meetings/lib/live/screen-pages'
import type { Screen, ShownBallot, ShownElection, ShownResult } from '@fairgarden/meetings/lib/live/screen-shape'
import { Locale } from '../_locales'
import { Lead, Over, Say } from './saying'
import styles from './shown.module.css'

/** An election on the screen: who stands, how many have voted, and what came of it once the chair has said it. */

/** What everybody does to vote. On somebody's own page the ballot itself is over it. */
export const HOW_BALLOT = ({ method, address }: { method: BallotMethod; address: string }): ReactNode =>
  ({ 'own-devices': <Locale.BallotOwn address={`${address}/live`} />, passed: <Locale.BallotPassed />, paper: <Locale.BallotPaper />, hands: <Locale.BallotHands /> })[method]

/** How many have, of how many: never who. */
function Voted({ voted, of }: Pick<ShownBallot, 'voted' | 'of'>) {
  const said = useText(Locale.HaveVoted, { voted, of })
  const label = useText(Locale.Voted)
  return (
    <div className={styles.quorum}>
      <Meter value={voted} max={Math.max(of, 1)} label={label} aria-label={label} formatValue={() => said} />
    </div>
  )
}

/** A ballot that is open, or whose votes are being counted. */
export function ByBallot({ ballot, address, children }: { ballot: ShownBallot; address: string; /** What it takes. */ children?: ReactNode }) {
  const { method, isOpen, seats } = ballot
  const isCast = method === 'own-devices' || method === 'passed'
  return (
    <div className={styles.vote}>
      <p className={`${type.typeKicker} ${styles.with}`}>
        <StatusGlyph status="info" /> {isOpen ? <Locale.VoteNow /> : <Locale.BallotClosed />}
      </p>
      {isOpen ? (
        <Lead>
          {HOW_BALLOT({ method, address })} {seats > 1 ? <Locale.VoteForUpTo seats={seats} /> : null}
        </Lead>
      ) : (
        <Lead>
          <Locale.BallotCounted />
        </Lead>
      )}
      {children}
      {isCast ? <Voted {...ballot} /> : null}
    </div>
  )
}

/** Names as a sentence has them: "Ana R., Dan W., and Eva S." */
const useNames = (names: readonly string[]): string => new Intl.ListFormat(useLocale(), { type: 'conjunction' }).format(names)

/** Who stands, each a line, as large as there is room for. */
function Names({ standing }: Pick<ShownElection, 'standing'>) {
  const crowd = crowdOf(standing.length * 1.5)
  return (
    <ul className={`${crowd === 'few' ? type.typeH2 : crowd === 'some' ? type.typeItemhead : type.typeLead} ${styles.items}`} data-crowd={crowd}>
      {standing.map(({ name, by, waits }, nth) => (
        <li key={nth} className={styles.item}>
          {name}
          {by || waits ? (
            <span className={`${type.typeBodyUi} ${styles.muted}`}>
              {' '}
              {by ? <Locale.NominatedBy name={by} /> : null}
              {by && waits ? ', ' : null}
              {waits ? <Locale.NeedsASecond /> : null}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

const Round = ({ round, title }: { round: number; title: string }) => (
  <Over>
    {title}
    {round > 1 ? (
      <>
        {' '}
        · <Locale.BallotNth round={round} />
      </>
    ) : null}
  </Over>
)

/** The election the meeting is at. */
export function Election({ election, ballot, address, section }: { election: ShownElection; ballot: ShownBallot | null; address: string; section: ReactNode }) {
  const { title, state, seats, left, round, filled, standing, elected } = election
  if (ballot?.isElection)
    return (
      <>
        {ballot.round > 1 ? <Round round={ballot.round} title={title} /> : section}
        <Say size={ballot.names.length > 8 ? 's' : 'm'}>{title}</Say>
        {ballot.names.length > 0 ? <Names standing={ballot.names.map((name) => ({ name, by: null, waits: false }))} /> : null}
        <ByBallot ballot={ballot} address={address} />
      </>
    )
  const isAsking = state === 'nominating'
  const isAgain = state === 'closed' && round > 1
  return (
    <>
      {section}
      <Say size={standing.length > 8 ? 'm' : largeFor(title.length)}>{title}</Say>
      {!filled ? null : left === 0 ? (
        <p className={`${type.typeSubhead} ${styles.with}`}>
          <StatusGlyph status="success" /> <span>{filled}</span>
        </p>
      ) : (
        <Lead>{filled}</Lead>
      )}
      {elected.length > 0 ? (
        <p className={`${type.typeSubhead} ${styles.with}`}>
          <StatusGlyph status="success" /> <AreElected names={elected.map(({ name }) => name)} />
        </p>
      ) : null}
      {left === 0 ? null : (
        <p className={type.typeKicker}>{isAsking ? <Locale.NominationsOpen /> : isAgain ? <Locale.VoteAgain left={left} /> : state === 'closed' ? <Locale.NominationsClosed /> : <Locale.WeElect seats={seats} />}</p>
      )}
      {left > 0 && standing.length > 0 ? <Names standing={standing} /> : null}
      {isAsking ? (
        <Lead muted>
          <Locale.NominationsAsk />
        </Lead>
      ) : null}
    </>
  )
}

export function AreElected({ names }: { names: readonly string[] }) {
  return <Locale.AreElected names={useNames(names)} count={names.length} />
}
function WereAsked({ names }: { names: readonly string[] }) {
  return <Locale.WereAsked names={useNames(names)} count={names.length} />
}
function VotedOnAgain({ names }: { names: readonly string[] }) {
  return <Locale.VotedOnAgain names={useNames(names)} count={names.length} />
}

/** So many names there is room for under what is said. */
const MOST_UNDER = 3
/** What the chair said came of a vote: who is elected, with the count, and what is still open. */
export function ElectedNow({ result: { title, elected, count, left, again } }: { result: ShownResult }) {
  const isNobody = elected.length === 0
  const asked = elected.filter(({ isAsked }) => isAsked).map(({ name }) => name)
  const letters = elected.reduce((sum, { name }) => sum + name.length, 0)
  const said = (
    <>
      <div className={styles.mark}>
        <StatusGlyph status={isNobody ? 'info' : 'success'} />
      </div>
      <p className={type.typeH2}>{title}</p>
      <Say size={isNobody ? 'l' : letters <= 24 ? 'xl' : letters <= 60 ? 'l' : 'm'}>{isNobody ? <Locale.NobodyElected /> : <AreElected names={elected.map(({ name }) => name)} />}</Say>
      {count ? null : (
        <Lead>
          <Locale.StoodAlone />
        </Lead>
      )}
      {asked.length > 0 ? (
        <Lead>
          <WereAsked names={asked} />
        </Lead>
      ) : null}
    </>
  )
  const tally = count ? (
    <div className={styles.tally}>
      <MotionTally
        total={count.cast}
        threshold={
          <>
            {count.byHands ? null : isNobody ? <Locale.TakesVotes needed={count.needed} cast={count.cast} /> : <Locale.TookVotes needed={count.needed} cast={count.cast} />} {count.blank > 0 ? <Locale.WereBlank count={count.blank} /> : null} {count.notCounted > 0 ? <Locale.WereNotCounted count={count.notCounted} /> : null}
          </>
        }
      >
        {count.lines.map(({ name, votes }, nth) => (
          <MotionTallyRow key={nth} label={name} count={votes} />
        ))}
      </MotionTally>
    </div>
  ) : null
  const next =
    left > 0 ? (
      <Lead>
        <Locale.VoteAgain left={left} /> {again.length > 0 ? <VotedOnAgain names={again} /> : null}
      </Lead>
    ) : null
  // A count with many names is as high as all that is said of it.
  if (count && count.lines.length > MOST_UNDER)
    return (
      <div className={styles.halves}>
        <div className={styles.middle}>
          {said}
          {next}
        </div>
        {tally}
      </div>
    )
  return (
    <div className={styles.middle}>
      {said}
      {tally}
      {next}
    </div>
  )
}

/** The same in one sentence. */
export const electionInWords = ({ over, election, ballot, address }: Screen): ReactNode | undefined => {
  if (over?.what === 'elected')
    return (
      <>
        {over.title}: {over.elected.length > 0 ? <AreElected names={over.elected.map(({ name }) => name)} /> : <Locale.NobodyElected />}
      </>
    )
  if (ballot)
    return (
      <>
        {ballot.what}. {ballot.isOpen ? <><Locale.VoteNow />. {HOW_BALLOT({ method: ballot.method, address })}</> : <Locale.BallotCounted />}
      </>
    )
  if (election?.state === 'nominating')
    return (
      <>
        {election.title}: <Locale.NominationsOpen />
      </>
    )
  return undefined
}
