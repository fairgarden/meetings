import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { wayFor } from '@fairgarden/meetings/lib/ballots/serving'
import { Link } from '@fairgarden/meetings/lib/link'
import { candidatesOf, elected, seatsLeft, standing, stillIn, wantsSecond } from '@fairgarden/meetings/lib/live/electing'
import type { Candidate, Election } from '@fairgarden/meetings/lib/live/held'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { canDeclare } from '@fairgarden/meetings/lib/order/elections'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import { AreElected } from '../../../_live/Elected'
import { Do, Press } from '../../../_live/Keeping'
import { LocaleKeep as Locale } from '../_locales'
import { CountOfElection } from './Ballot'
import type { Kept } from './kept'
import { NameHere } from './Motion'
import styles from './keep.module.css'

const Joined = ({ parts }: { parts: readonly ReactNode[] }) =>
  parts
    .filter((one) => one != null)
    .map((one, nth) => (
      <span key={nth}>
        {nth > 0 ? ' · ' : null}
        {one}
      </span>
    ))

/** Somebody who was nominated: whom from, whether they would, and what can be written down of them. */
function Nominee({ kept: { here, held }, election, one, canChange }: { kept: Kept; election: Election; one: Candidate; canChange: boolean }) {
  const { id, name, by, byName, fromCommittee, account, accepts, withdrawn, isOff, mayServe, whyNot, words } = one
  const from = fromCommittee ?? byName ?? (by === null ? null : by === account ? undefined : (here.around.names.get(by) ?? null))
  const isIn = stillIn(held, election.id).some((other) => other.id === id)
  const about = { candidate: id }
  const waits = isIn && wantsSecond(one, election)
  return (
    <IndexRow>
      <IndexRowTitle render={<h3 />}>{name}</IndexRowTitle>
      <IndexRowMeta>
        <Joined
          parts={[
            from === undefined ? <Locale.FromThemselves key="t" /> : from === null ? null : <Locale.FromSomebody key="f" name={from} />,
            withdrawn ? <Locale.StoodDown key="w" /> : accepts === 'no' ? <Locale.SaysNo key="n" /> : accepts === 'yes' ? (from === undefined ? null : <Locale.SaysYes key="y" />) : <Locale.NotAsked key="a" />,
            waits ? <Locale.WaitsSecond key="s" /> : null,
            isOff ? <Locale.IsOff key="o" /> : null,
          ]}
        />
      </IndexRowMeta>
      {words ? <Words>{words}</Words> : null}
      {mayServe === false ? (
        <div>
          <WithGlyph status="warning">
            <Locale.MayNotServe /> {whyNot}
          </WithGlyph>
          <Note>
            <Locale.MayNotSeen />
          </Note>
        </div>
      ) : mayServe === null && isIn ? (
        <WithGlyph status="info">
          {whyNot ? <Locale.MayServeAsks /> : <Locale.MayServeAsk />} {whyNot}
        </WithGlyph>
      ) : null}
      {canChange ? (
        <div className={styles['small-row']}>
          {waits ? (
            <Press does="second-name" about={about} variant="solid">
              <Locale.NameSeconded />
            </Press>
          ) : null}
          {mayServe !== true && (isIn || mayServe === false) ? (
            <Press does="may-serve" about={{ ...about, is: 'yes' }}>
              <Locale.TheyMay />
            </Press>
          ) : null}
          {mayServe === null && isIn ? (
            <Press does="may-serve" about={{ ...about, is: 'no' }}>
              <Locale.TheyMayNot />
            </Press>
          ) : null}
          {isIn && accepts === null ? (
            <Press does="stands" about={about}>
              <Locale.TheyWill />
            </Press>
          ) : null}
          {isIn ? (
            <Press does="stand-down" about={about}>
              <Locale.StandDown />
            </Press>
          ) : withdrawn || accepts === 'no' ? (
            <Press does="stands" about={about}>
              <Locale.StandAgain />
            </Press>
          ) : null}
        </div>
      ) : null}
    </IndexRow>
  )
}

/** Somebody who was elected and was not there: what they say to it, as the secretary hears it. */
export const AskElected = ({ one: { id: candidate, name } }: { one: Pick<Candidate, 'id' | 'name'> }) => (
  <Stack tight>
    <p>
      <Locale.AskElected name={name} />
    </p>
    <Stack row>
      <Press does="takes-it" about={{ candidate, takes: 'yes' }} variant="solid">
        <Locale.TakesIt />
      </Press>
      <Press does="takes-it" about={{ candidate, takes: 'no' }}>
        <Locale.TakesItNot />
      </Press>
    </Stack>
  </Stack>
)

/** An election, from the names on: nothing of a ballot that is open, which is over everything else. */
export async function ElectionStep({ kept, item, isNow }: { kept: Kept; item: Item; isNow: boolean }) {
  const { here, held } = kept
  const { code } = held.meeting
  const its = held.elections.find(({ id }) => id === item.id)
  if (!its) return null
  const { id, seats, state } = its
  const way = await wayFor(here.site, its.position)
  const all = candidatesOf(held, id)
  const own = elected(held, id)
  const others = all.filter(({ round }) => round === null)
  const left = seatsLeft(held, its)
  const canChange = isNow && state !== 'decided'
  const last = held.ballots.findLast(({ election, state }) => election === id && state === 'declared')
  const isAsking = state === 'planned' || state === 'nominating'
  const alone = state === 'closed' && canDeclare(standing(held, id).length, left, way)
  const whoStands =
    state === 'decided' && others.length === 0 ? null : (
      <Section title={<Locale.WhoStands />}>
        {canChange && isAsking ? (
          <Note>
            <Locale.SeatsToFill seats={seats} />
          </Note>
        ) : null}
        {others.length === 0 ? (
          <Note>
            <Locale.NobodyStandsYet />
          </Note>
        ) : (
          <IndexRows kind="article">
            <RowsList>
              {others.map((one) => (
                <Nominee key={one.id} kept={kept} election={its} one={one} canChange={canChange} />
              ))}
            </RowsList>
          </IndexRows>
        )}
        {canChange && isAsking ? (
          // Each is another, with somebody of their own.
          <Do key={all.length} does="nominate" about={{ item: id }} submit={<Locale.WriteName />}>
            <NameHere kept={kept} name="candidate" label={<Locale.Nominee />} isAnybody />
            <NameHere kept={kept} name="mover" label={<Locale.NominatedBy />} optional />
          </Do>
        ) : null}
        {isNow && state === 'nominating' ? (
          <>
            <p>
              <Locale.ChairSays /> <Locale.SayAgain />
            </p>
            <Press does="close-names" about={{ item: id }} variant={others.length > 0 ? 'solid' : 'outline'} size="lg">
              <Locale.CloseNames />
            </Press>
          </>
        ) : null}
        {isNow && state === 'closed' ? (
          <Press does="ask-names" about={{ item: id }}>
            <Locale.AskNamesAgain />
          </Press>
        ) : null}
      </Section>
    )
  // What stands out is the way on. The meeting can still elect somebody, as it can do anything else.
  if (isNow && isFilledAlready(its, here.whole.filled))
    return (
      <>
        <WithGlyph status="info">
          <Locale.SeatFilledHint />
        </WithGlyph>
        <Folded name={<Locale.ElectAllTheSame />}>
          <Stack>
            <Press does="ask-names" about={{ item: id }} size="lg">
              <Locale.AskNames />
            </Press>
            {whoStands}
          </Stack>
        </Folded>
      </>
    )
  return (
    <>
      {isNow && state === 'planned' ? (
        <>
          <p>
            <Locale.ChairSays /> <Locale.SayNominations />
          </p>
          <Press does="ask-names" about={{ item: id }} variant="solid" size="lg">
            <Locale.AskNames />
          </Press>
        </>
      ) : null}
      {own.length > 0 ? (
        <Section title={<Locale.WasElected />}>
          <WithGlyph status="success">
            <AreElected names={own.map(({ name }) => name)} />.
          </WithGlyph>
          {own
            .filter(({ takes }) => takes === null)
            .map((one) => (
              <AskElected key={one.id} one={one} />
            ))}
        </Section>
      ) : null}
      {last ? <CountOfElection held={held} ballot={last} /> : null}
      {state === 'closed' && left > 0 && last ? (
        <p>
          <Locale.VoteAgainLeft left={left} />
        </p>
      ) : null}
      {isNow && state === 'closed' ? (
        <>
          {alone ? (
            <Note>
              <Locale.DeclareAloneNote />
            </Note>
          ) : last ? null : (
            <Note>
              {standing(held, id).length > 0 && standing(held, id).length <= left && way.inDocuments.has('method') ? <Locale.DeclareDocumentsBallot /> : <Locale.HearThem />}
            </Note>
          )}
          <Stack row>
            {alone ? (
              <Press does="declare-alone" about={{ item: id }} variant="solid" size="lg">
                <Locale.DeclareAlone />
              </Press>
            ) : null}
            <Button variant={alone ? 'outline' : 'solid'} size="lg" nativeButton={false} render={<Link href={`/${code}/keep/ballot`} />}>
              {alone ? <Locale.VoteAllTheSame /> : <Locale.ToVote />}
            </Button>
          </Stack>
        </>
      ) : null}
      {whoStands}
    </>
  )
}

/** Somebody gives up a position: it is read aloud, and nobody votes on it. */
export const Resigned = ({ item, isNow }: { item: Item; isNow: boolean }) => (
  <>
    <Note>
      <Locale.ResignedNote />
    </Note>
    {isNow && item.outcome === null ? (
      <Press does="heard" about={{ item: item.id }} variant="solid" size="lg">
        <Locale.WasHeard />
      </Press>
    ) : null}
  </>
)
