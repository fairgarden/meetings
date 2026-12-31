import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { MotionTally, MotionTallyRow } from '@fairgarden/design/content/motion'
import type from '@fairgarden/design/utils/type.module.css'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { isHomeGone, sentFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import { devicesOf, type Device } from '@fairgarden/meetings/lib/ballots/devices'
import { BLANK, isCast, NOT_COUNTED, PERSON, whoCanTell, WRITTEN, type BallotMethod } from '@fairgarden/meetings/lib/ballots/kinds'
import { comesOfElection, wayFor } from '@fairgarden/meetings/lib/ballots/serving'
import { href } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { Link } from '@fairgarden/meetings/lib/link'
import { countOfMotion, howMany, seenOf, votesOn, waitingFor, whyNotBy } from '@fairgarden/meetings/lib/live/balloting'
import { countedAt } from '@fairgarden/meetings/lib/live/comes'
import { lacksOf } from '@fairgarden/meetings/lib/live/doing'
import { countOfElection, electionUp, undeclared } from '@fairgarden/meetings/lib/live/electing'
import { isMain, isSmall, topOf, votersOf, wantsSecond, type Ballot, type Held } from '@fairgarden/meetings/lib/live/held'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { AreElected } from '../../../_live/Elected'
import { Answers, Do, Press } from '../../../_live/Keeping'
import { takesInWords } from '../../../_live/words'
import { LocaleKeep as Locale } from '../_locales'
import { Head } from './Head'
import type { Kept } from './kept'
import { Advised, NameHere } from './Motion'
import { AllMembers } from './AllMembers'
import { Comes } from './Vote'
import styles from './keep.module.css'

const HERE: Record<NonNullable<ReturnType<typeof whyNotBy>>, ReactNode> = { 'nobody-here': <Locale.WayNotHere />, 'somebody-online': <Locale.WayNotOnline /> }
const WAYS: Record<BallotMethod, { label: ReactNode; note: ReactNode }> = {
  'own-devices': { label: <Locale.WayOwn />, note: <Locale.WayOwnNote /> },
  passed: { label: <Locale.WayPassed />, note: <Locale.WayPassedNote /> },
  paper: { label: <Locale.WayPaper />, note: <Locale.WayPaperNote /> },
  hands: { label: <Locale.WayHands />, note: <Locale.WayHandsNote /> },
}

/** How a ballot is held, before it is opened: on the motion that is before the meeting, or for the election it is at. */
export async function OpenBallot({ kept }: { kept: Kept }) {
  const { here, held, screen } = kept
  const { site, place } = here
  const back = href(`/${held.meeting.code}/keep`, place)
  const motion = topOf(held.motions)
  const election = motion ? undefined : electionUp(held)
  const shown = screen.pile.at(-1)
  const isReady = motion ? motion.state === 'pending' && !wantsSecond(motion, isSmall(held)) && !lacksOf(motion, held) && !shown?.notSent : election?.state === 'closed'
  if (undeclared(held) || !isReady) redirect(back)
  const way = election && (await wayFor(site, election.position))
  const voters = votersOf(held)
  const online = voters.filter(({ status }) => status === 'online').length
  const item = election?.id ?? (motion?.isItems && isMain(motion.kind) ? motion.item : null)
  const sent = item ? await sentFromHome(site.tenant, item) : []
  // What somebody sent who is here is thrown away, and they vote here.
  const fromHome = sent.filter((id) => !voters.some((one) => one.id === id)).length
  const inAll = voters.length + fromHome
  const asksBallot = way?.inDocuments.has('method') === true && way.method === 'ballot'
  const methods: BallotMethod[] = election ? ['own-devices', 'passed', 'paper', 'hands'] : ['own-devices', 'passed', 'paper']
  const items = methods.map((value) => {
    const why = whyNotBy(held, value)
    const not = why ? HERE[why] : value !== 'hands' ? undefined : asksBallot ? <Locale.WayNoHands /> : fromHome > 0 ? <Locale.WayNotHome /> : undefined
    return { value, label: WAYS[value].label, note: not ?? (value === 'paper' && fromHome > 0 ? <Locale.WayPaperHome /> : WAYS[value].note), disabled: not !== undefined }
  })
  return (
    <>
      <Head over={<Locale.VoteByBallot />} title={election ? election.title : shown ? <MotionWords pieces={shown.reads} /> : null}>
        {whoCanTell({ voters: inAll }) === 'count' ? <Locale.BallotLedeFew count={inAll} /> : <Locale.BallotLede />}
      </Head>
      {motion ? <Advised shown={shown} /> : null}
      <Note>
        <Locale.WhoMay here={voters.length - online} online={online} /> <Locale.WordsAreSet />
      </Note>
      {sent.length > 0 ? (
        <WithGlyph status="info">
          <Locale.FromHome />
        </WithGlyph>
      ) : null}
      <Do does="open-ballot">
        <div className={styles.way}>
          <RadioField name="method" label={<Locale.BallotWay />} pills canBeRefused defaultValue={way?.method === 'hands' && fromHome === 0 ? 'hands' : 'own-devices'} items={items} />
          <div className={styles.tellers}>
            <p className={type.typeFieldLabel}>
              <Locale.Tellers />
            </p>
            <Note>
              <Locale.TellersNote />
            </Note>
            <NameHere kept={kept} name="teller-1" label={<Locale.TellerFirst />} isAnybody />
            <NameHere kept={kept} name="teller-2" label={<Locale.TellerSecond />} isAnybody />
          </div>
        </div>
        <Stack row>
          <Answers solid size="lg">
            <Locale.OpenBallot />
          </Answers>
        </Stack>
      </Do>
    </>
  )
}

/** A ballot that is open, or that nobody has said yet what came of: the meeting waits for it. */
export async function BallotNow({ kept }: { kept: Kept }) {
  const { held, screen } = kept
  const ballot = undeclared(held)!
  const { id, method, state, round, election, absentee } = ballot
  const shown = screen.pile.at(-1)
  const words = election ? held.elections.find((one) => one.id === election)?.title : shown ? <MotionWords pieces={shown.reads} /> : ballot.words
  return (
    <>
      <Head
        over={
          round > 1 ? (
            <Locale.BallotRound round={round} />
          ) : method === 'hands' ? (
            <Locale.WayHands />
          ) : (
            <Locale.VoteByBallot />
          )
        }
        title={words}
      />
      {election || state === 'closed' ? null : <Advised shown={shown} />}
      {absentee ? (
        <Note>
          {!absentee.counted ? null : state === 'open' && !isCast(method) ? <Locale.CameSlips /> : <Locale.CameCounted />} {absentee.there ? <Locale.CameThere /> : null} {absentee.changed ? <Locale.CameChanged /> : null}
        </Note>
      ) : null}
      {state === 'closed' ? <Closed kept={kept} ballot={ballot} /> : isCast(method) ? <Open kept={kept} ballot={ballot} /> : <Tellers kept={kept} ballot={ballot} />}
      <Folded name={<Locale.DropBallot />}>
        <Do does="drop-ballot" about={{ ballot: id }} submit={<Locale.DropItNow />}>
          <TextField name="why" label={<Locale.DropWhy />} note={<Locale.DropNote />} lines={2} most={MOST.note} />
        </Do>
      </Folded>
    </>
  )
}

/** While people vote: how many have, who hasn't, and the device that goes round. */
async function Open({ kept, ballot }: { kept: Kept; ballot: Ballot }) {
  const { held } = kept
  const { id, method } = ballot
  const waiting = waitingFor(held, ballot)
  const nameless = await LocaleApp.AMember.text()
  return (
    <>
      <p className={type.typeSubhead} role="status">
        <Locale.HaveVoted {...howMany(held, ballot)} />
      </p>
      {method === 'passed' ? <Devices kept={kept} ballot={ballot} nameless={nameless} /> : null}
      <Do does="close-ballot" about={{ ballot: id }}>
        <Note>{waiting.length > 0 ? <Locale.CloseBallotNote count={waiting.length} /> : <Locale.EverybodyVoted />}</Note>
        <Stack row>
          <Answers solid={waiting.length === 0} size="lg">
            <Locale.CloseBallot />
          </Answers>
        </Stack>
      </Do>
      {waiting.length > 0 ? (
        <Folded name={<Locale.HaveNotVoted />}>
          <Note>
            <Locale.OnlyYouSee />
          </Note>
          <ul>
            {waiting.map(({ id, name }) => (
              <li key={id}>{name ?? nameless}</li>
            ))}
          </ul>
        </Folded>
      ) : null}
    </>
  )
}

const LetIn = ({ ballot, address }: { ballot: string; address: string }) => (
  <Do does="let-in" about={{ ballot }} submit={<Locale.DeviceLetIn />}>
    <p>
      <Locale.DeviceOpen address={address} />
    </p>
    <TextField name="digits" label={<Locale.DeviceDigits />} numeric chars={8} most={7} />
  </Do>
)

/** The device that goes from one to the next: whose turn it is, and whom it is handed to then. */
async function Devices({ kept: { held, here, screen }, ballot, nameless }: { kept: Kept; ballot: Ballot; nameless: string }) {
  const devices = (await devicesOf(here.site.tenant, ballot.id)).filter(({ isIn }) => isIn)
  const has = new Set(devices.map(({ person }) => person))
  const inRoom = waitingFor(held, ballot).filter((one) => votesOn(ballot, one) === 'passed' && !has.has(one.id))
  const letIn = <LetIn ballot={ballot.id} address={`${screen.address}/pass`} />
  return (
    <Section title={<Locale.Device />}>
      {devices.map((device, nth) => (
        <OneDevice key={device.id} nth={devices.length > 1 ? nth + 1 : undefined} ballot={ballot.id} device={device} inRoom={inRoom.map(({ id, name }) => ({ id, name: name ?? nameless }))} whose={held.attendees.find(({ id }) => id === device.person)?.name ?? nameless} />
      ))}
      {devices.length === 0 ? letIn : <Folded name={<Locale.DeviceAnother />}>{letIn}</Folded>}
      {votersOf(held).some(({ status }) => status === 'online') ? (
        <Note>
          <Locale.OnlineOnOwn />
        </Note>
      ) : null}
    </Section>
  )
}
function OneDevice({ ballot, nth, device: { id, person, isThem, isNotThem, isUsed }, inRoom, whose }: { ballot: string; /** Which one it is, where there are several. */ nth?: number; device: Device; inRoom: readonly { id: string; name: string }[]; whose: string }) {
  const about = { ballot, device: id }
  return (
    <Stack>
      {nth ? (
        <h3 className={type.typeFieldLabel}>
          <Locale.DeviceNth nth={nth} />
        </h3>
      ) : null}
      {person ? (
        <>
          <p className={type.typeSubhead} role="status">
            {isThem ? <Locale.DeviceHas name={whose} /> : <Locale.DeviceTurn name={whose} />}
          </p>
          <Press does="give-turn" about={about}>
            <Locale.DeviceBack />
          </Press>
        </>
      ) : (
        <>
          {isUsed || isNotThem ? (
            <p className={type.typeSubhead} role="status">
              {isUsed ? <Locale.DeviceUsed /> : <Locale.DeviceNotThem />}
            </p>
          ) : null}
          {inRoom.length > 0 ? (
            <Do does="give-turn" about={about}>
              <p>
                <Locale.DeviceHand />
              </p>
              <div className={styles.answers}>
                {inRoom.map((one) => (
                  <Answers key={one.id} name="person" value={one.id}>
                    {one.name}
                  </Answers>
                ))}
              </div>
            </Do>
          ) : (
            <p>
              <Locale.DeviceNobody />
            </p>
          )}
        </>
      )}
      <Press does="take-away" about={about} variant="text" size="sm">
        <Locale.DeviceAway />
      </Press>
    </Stack>
  )
}

const nameOfChoice = ({ motion }: Pick<Ballot, 'motion'>, { id, name }: { id: string; name: string }): ReactNode => (motion === null ? name : id === 'yes' ? <Locale.AnswerYes /> : <Locale.AnswerNo />)
const votesFor = ({ counts }: Pick<Held, 'counts'>, ballot: string, choice: string) => counts.find((one) => one.ballot === ballot && one.choice === choice)?.votes

/** What two tellers found on the slips, or somebody counted of the hands. Once it is in it can be put right. */
async function Tellers({ kept: { held, here }, ballot }: { kept: Kept; ballot: Ballot }) {
  const { id, method, choices, motion, tellers, whyNotCounted, state, absentee } = ballot
  const isPaper = method === 'paper'
  // What there is is the whole count. With something from home in it, it is not what they wrote down, and the difference would tell.
  const isIn = state === 'closed' && !absentee?.counted
  const was = (choice: string) => (isIn ? (votesFor(held, id, choice) ?? 0) : undefined)
  const written = isIn ? held.counts.filter((one) => one.ballot === id && (one.choice.startsWith(PERSON) || one.choice.startsWith(WRITTEN))) : []
  const slips = isIn ? (ballot.cast ?? 0) + (ballot.blank ?? 0) : undefined
  return (
    <>
      {isPaper && state === 'open' ? (
        <>
          <Stack row>
            <Button nativeButton={false} variant="solid" size="lg" render={<a href={href(`/print/${held.meeting.code}/ballots/${id}/ballots.pdf`, here.place)} target="_blank" rel="noreferrer" />}>
              <Locale.PrintBallots />
            </Button>
          </Stack>
          <Note>
            <Locale.PaperNote names={new Intl.ListFormat(here.place.locale, { type: 'conjunction' }).format(tellers)} />
          </Note>
        </>
      ) : null}
      <Section title={isPaper ? <Locale.PaperCount /> : <Locale.HandsCount />}>
        <Do does="count-ballot" about={{ ballot: id }} submit={<Locale.SaveCount />}>
          {state === 'closed' && absentee?.counted ? (
            <Note>
              <Locale.CameSlips />
            </Note>
          ) : null}
          <div className={styles.numbers}>
            {isPaper ? <TextField name="ballots" label={<Locale.CountAll />} numeric chars={6} most={4} defaultValue={slips} /> : null}
            {choices.map((one) => (
              <TextField key={one.id} name={`votes-${one.id}`} label={nameOfChoice(ballot, one)} numeric chars={6} most={4} defaultValue={was(one.id)} />
            ))}
          </div>
          {isPaper && motion === null
            ? [1, 2, 3].map((nth) => (
                <div key={nth} className={styles.written}>
                  <TextField name={`written-${nth}`} label={nth === 1 ? <Locale.WriteInFirst /> : <Locale.WriteInMore />} optional most={MOST.name} defaultValue={written[nth - 1]?.name} />
                  <TextField name={`written-votes-${nth}`} label={<Locale.WriteInVotes />} optional numeric chars={6} most={4} defaultValue={written[nth - 1]?.votes} />
                </div>
              ))
            : null}
          {isPaper ? (
            <>
              <div className={styles.numbers}>
                <TextField name="blank" label={<Locale.CountBlank />} optional numeric chars={6} most={4} defaultValue={was(BLANK)} />
                <TextField name="not-counted" label={<Locale.CountNot />} optional numeric chars={6} most={4} defaultValue={was(NOT_COUNTED)} />
              </div>
              <TextField name="why-not-counted" label={<Locale.CountWhyNot />} optional most={MOST.note} defaultValue={whyNotCounted} />
            </>
          ) : null}
        </Do>
      </Section>
    </>
  )
}

/** The count is there, for whoever keeps the meeting alone: the room has it once the chair has said what came of it. */
async function Closed({ kept, ballot }: { kept: Kept; ballot: Ballot }) {
  const isGone = await isHomeGone(kept.held, ballot)
  return (
    <>
      {ballot.motion === null ? <ClosedElection kept={kept} ballot={ballot} /> : <ClosedMotion kept={kept} ballot={ballot} />}
      <Note>
        <Locale.DeclareNote />
      </Note>
      {isCast(ballot.method) || isGone ? null : (
        <Folded name={<Locale.CountAgain />}>
          <Tellers kept={kept} ballot={ballot} />
        </Folded>
      )}
    </>
  )
}

async function ClosedMotion({ kept: { here, held, screen }, ballot }: { kept: Kept; ballot: Ballot }) {
  const motion = held.motions.find(({ id }) => id === ballot.motion)
  const shown = screen.pile.at(-1)
  if (!motion || !shown) return null
  const count = countOfMotion(ballot, held.counts)
  const comes = await countedAt({ site: here.site }, held, motion, count)
  return (
    <>
      <AllMembers kept={{ held, here }} motion={motion} />
      {comes ? <Comes count={count} comes={{ ...comes, chair: false }} /> : null}
      <Note>
        {takesInWords(shown)} {count.abstained > 0 ? <Locale.CountBlank /> : null}
        {count.abstained > 0 ? `: ${count.abstained}` : null}
      </Note>
      <Do does="declare-ballot" about={{ ballot: ballot.id, seen: seenOf(held, ballot.id) }}>
        <div className={styles.answers}>
          <Answers name="adopted" value="yes" size="lg" solid={comes?.adopted !== false} disabled={comes?.adopted === false}>
            {comes?.adopted && comes.unmet ? <Locale.HasTheVotes /> : <Locale.Adopted />}
          </Answers>
          <Answers name="adopted" value="no" size="lg" solid={comes?.adopted === false} disabled={comes?.adopted === true}>
            <Locale.NotAdopted />
          </Answers>
        </div>
      </Do>
    </>
  )
}

/** How many votes each has, and how many it takes. */
export function CountOfElection({ held, ballot }: { held: Held; ballot: Ballot }) {
  const { cast, blank, needed, method } = ballot
  const { tally, needed: takes } = countOfElection(held, ballot, held.counts, { runoff: 'everyone' })
  const not = votesFor(held, ballot.id, NOT_COUNTED) ?? 0
  return (
    <MotionTally
      total={cast ?? 0}
      threshold={
        method === 'hands' ? undefined : (
          <>
            <Locale.TakesMany needed={needed ?? takes} cast={cast ?? 0} />
            {blank ? (
              <>
                {' '}
                · <Locale.CountBlank />: {blank}
              </>
            ) : null}
            {not > 0 ? (
              <>
                {' '}
                · <Locale.CountNot />: {not}
              </>
            ) : null}
          </>
        )
      }
    >
      {[...tally]
        .sort((one, other) => other.votes - one.votes)
        .map(({ id, name, votes }) => (
          <MotionTallyRow key={id} label={name} count={votes} />
        ))}
    </MotionTally>
  )
}

async function ClosedElection({ kept: { here, held }, ballot }: { kept: Kept; ballot: Ballot }) {
  const election = held.elections.find(({ id }) => id === ballot.election)
  if (!election) return null
  const way = await wayFor(here.site, election.position)
  const { tally, elected, left, because, inDocuments, unread } = await comesOfElection(here.site, held, ballot, way)
  const nameOf = (id: string) => tally.find((one) => one.id === id)?.name ?? ''
  const most = Math.max(0, ...tally.map(({ votes }) => votes))
  const isTied = elected.length === 0 && most > 0 && tally.filter(({ votes }) => votes === most).length > 1
  // Whom somebody wrote in, and who would have it by the count: nothing here says whether they may serve.
  const unknown = tally.filter((one) => elected.includes(one.id) && !one.candidate)
  return (
    <>
      <CountOfElection held={held} ballot={ballot} />
      <p className={type.typeSubhead}>
        {elected.length > 0 ? (
          <>
            <AreElected names={elected.map(nameOf)} />.
          </>
        ) : isTied ? (
          <Locale.TiedIs />
        ) : (
          <Locale.NobodyIs />
        )}{' '}
        {left > 0 ? <Locale.StillLeft left={left} /> : null}
      </p>
      <Note>
        {unread ? <Locale.VotesUnread /> : inDocuments ? <Locale.ComesDocuments /> : <Locale.ComesBook />} {because.join(' ')}
      </Note>
      <Do does="declare-ballot" about={{ ballot: ballot.id, seen: seenOf(held, ballot.id) }}>
        {unknown.map(({ id, name }) => (
          <RadioField
            key={id}
            name={`may:${id}`}
            label={<Locale.WriteInMay name={name} />}
            beside
            items={[
              { value: 'yes', label: <Locale.TheyMay /> },
              { value: 'no', label: <Locale.TheyMayNot /> },
            ]}
          />
        ))}
        <Stack row>
          <Answers solid size="lg">
            {elected.length > 0 ? <Locale.DeclareElected /> : <Locale.DeclareAgain />}
          </Answers>
        </Stack>
      </Do>
    </>
  )
}
