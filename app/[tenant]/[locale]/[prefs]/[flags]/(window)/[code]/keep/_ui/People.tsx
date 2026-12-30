import type { ReactElement, ReactNode } from 'react'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Checkbox } from '@fairgarden/design/forms/checkbox'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { calledOf, isThere, isOfficer, quorumOf, type Held } from '@fairgarden/meetings/lib/live/held'
import type { Said } from '@fairgarden/meetings/lib/kinds'
import type { Attendee } from '@fairgarden/meetings/lib/meetings'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Sure, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { ROLL } from '../../../_live/words'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { Head } from './Head'
import { Answers, Do } from '../../../_live/Keeping'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import type { Kept } from './kept'
import styles from './keep.module.css'

type Status = Attendee['status']
const STATUS: Record<Status, ReactNode> = { ...ROLL }

/** What they said themselves before anybody called them. */
const SAID: Partial<Record<Said, ReactNode>> = { here: <Locale.SaidHere />, online: <Locale.SaidOnline />, cannot: <Locale.SaidExcused /> }
const saidBy = ({ markedAt, said, status }: Attendee): ReactNode => (markedAt !== null ? undefined : said ? SAID[said] : status === 'excused' ? SAID.cannot : undefined)

/** Whether enough are there, and what can be done without. */
export function Quorum({ held }: { held: Held }) {
  const quorum = quorumOf(held, isOfficer)
  if (!quorum) return null
  const { quorumSeen } = held.meeting
  const { present, needed, enough } = quorum
  return (
    <Alert status={enough ? 'success' : enough === null ? 'info' : 'warning'} statusLabel={enough ? <LocalePages.StatusSuccess /> : enough === null ? <LocalePages.StatusInformation /> : <LocalePages.StatusWarning />} title={<Locale.QuorumIs present={present} needed={needed} />} role="note">
      {quorumSeen?.officers ? <LocaleLive.QuorumOfficers count={quorumSeen.officers} /> : null} {enough === false ? <Locale.NoQuorumNote /> : null}{' '}
      {quorumSeen?.unread ? <Locale.QuorumUnread /> : quorumSeen?.inDocuments ? <Locale.QuorumInDocuments /> : <Locale.QuorumByBook />}
    </Alert>
  )
}

/** Too few are there: on every page that a meeting is held from, but for one that says how many there are by itself. */
export const TooFew = ({ held }: { held: Held }) => (quorumOf(held, isOfficer)?.enough === false ? <Quorum held={held} /> : null)

/** Everybody on the list, each with the one thing that is most likely to be next for them. */
export function EverybodyThere({ kept: { held }, heading = <h3 /> }: { kept: Kept; heading?: ReactElement }) {
  const { meeting, attendees } = held
  return (
    <Do does="mark">
      <IndexRows kind="ranked">
        <RowsList>
          {attendees.map((one, nth) => (
            <IndexRow key={one.id} rank={nth + 1}>
              <div className={styles.entry}>
                <div>
                  <IndexRowTitle render={heading}>
                    <RowLink href={`/${meeting.code}/keep/people/${one.id}`}>{one.name ?? <LocaleApp.AMember />}</RowLink>
                  </IndexRowTitle>
                  <IndexRowMeta>
                    {saidBy(one) ?? STATUS[one.markedAt === null ? 'expected' : one.status]}
                    {one.votes ? null : (
                      <>
                        {' · '}
                        <LocaleLive.NoVoteHere />
                      </>
                    )}
                  </IndexRowMeta>
                </div>
                <Marking one={one} />
              </div>
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
    </Do>
  )
}
/** One touch for somebody who comes in late, or leaves. */
async function Marking({ one }: { one: Attendee }) {
  const name = one.name ?? (await LocaleApp.AMember.text())
  const isIn = isThere(one) && one.markedAt !== null
  const what = isIn ? Locale.MarkLeft : Locale.MarkHere
  return (
    <Answers name="mark" value={`${isIn ? 'left' : 'here'}:${one.id}`} size="sm" label={`${await what.text()}${await Locale.OfItem.text({ what: name })}`}>
      {await what.text()}
    </Answers>
  )
}

/** The roll: one name at a time, large, with what they answer under it. */
export function Roll({ kept, isNow }: { kept: Kept; /** The meeting is at it, and is not only looked at. */ isNow: boolean }) {
  const { held } = kept
  const called = isNow ? calledOf(held) : undefined
  const said = called && saidBy(called)
  return (
    <>
      <Head over={<LocaleLive.RollCall />} title={called ? (called.name ?? <LocaleApp.AMember />) : isNow ? <Locale.EverybodyCalled /> : <LocaleLive.RollCall />}>
        {!called ? <Locale.RollNote /> : said ? <WithGlyph status="info" as="span">{said}</WithGlyph> : null}
      </Head>
      {called ? (
        <Do does="mark" about={{ person: called.id }}>
          <div className={`${styles.answers} ${styles.four}`}>
            <Answers name="as" value="here" size="lg" solid={called.said !== 'online' && called.said !== 'cannot'}>
              <Locale.MarkHere />
            </Answers>
            <Answers name="as" value="online" size="lg" solid={called.said === 'online'}>
              <Locale.MarkOnline />
            </Answers>
            <Answers name="as" value="excused" size="lg">
              <Locale.MarkExcused />
            </Answers>
            <Answers name="as" value="absent" size="lg">
              <Locale.MarkAbsent />
            </Answers>
          </div>
        </Do>
      ) : null}
      <Quorum held={held} />
      <Section title={<Locale.People />}>
        <EverybodyThere kept={kept} />
        <AddPerson />
      </Section>
    </>
  )
}
/** Somebody who is on no list: a guest, or a member nobody knew of. */
function AddPerson() {
  return (
    <Folded name={<Locale.AddPerson />}>
      <Do does="person">
        <TextField name="name" label={<Locale.PersonName />} most={MOST.name} />
        <Checkbox name="votes" value="yes" description={<Locale.PersonVotesNote />}>
          <Locale.PersonVotes />
        </Checkbox>
        <Sure name="another">
          <LocalePages.SameNameAnother />
        </Sure>
        <Stack row>
          <Answers name="as" value="here">
            <Locale.MarkHere />
          </Answers>
          <Answers name="as" value="online">
            <Locale.MarkOnline />
          </Answers>
        </Stack>
      </Do>
    </Folded>
  )
}

/** Everybody, at any step. */
export function PeoplePage({ kept }: { kept: Kept }) {
  return (
    <>
      <Head title={<Locale.People />} />
      <Quorum held={kept.held} />
      <EverybodyThere kept={kept} heading={<h2 />} />
      <AddPerson />
    </>
  )
}

/** One of them: all that can be said of them. */
export function PersonPage({ kept: { held }, one }: { kept: Kept; one: Attendee }) {
  const { meeting } = held
  const [isChair, isSecretary] = [one.account !== null && one.account === meeting.chair, one.account !== null && one.account === meeting.secretary]
  return (
    <>
      <Head over={<Locale.People />} title={one.name ?? <LocaleApp.AMember />}>
        {STATUS[one.markedAt === null ? 'expected' : one.status]}
      </Head>
      <Do does="mark" about={{ person: one.id }}>
        <div className={styles.answers}>
          <Answers name="as" value="here">
            <Locale.MarkHere />
          </Answers>
          <Answers name="as" value="online">
            <Locale.MarkOnline />
          </Answers>
          <Answers name="as" value="left">
            <Locale.MarkLeft />
          </Answers>
          <Answers name="as" value="excused">
            <Locale.MarkExcused />
          </Answers>
          <Answers name="as" value="absent">
            <Locale.MarkAbsent />
          </Answers>
        </div>
      </Do>
      <Section>
        <Do does="has-vote" about={{ person: one.id }}>
          <Stack tight>
            {one.votes ? null : (
              <Note>
                <Locale.HasNoVote />
              </Note>
            )}
            <Stack row>
              <Answers name="votes" value={one.votes ? 'no' : 'yes'}>
                {one.votes ? <Locale.TakeVote /> : <Locale.GiveVote />}
              </Answers>
            </Stack>
          </Stack>
        </Do>
        {one.account === null ? null : (
          <Do does="hand-over" about={{ to: one.account }}>
            {isChair || isSecretary ? (
              <p className={type.typeBodyUi}>
                {isChair ? <Locale.IsChair /> : null} {isSecretary ? <Locale.IsSecretary /> : null}
              </p>
            ) : null}
            <Stack row>
              {isChair ? null : (
                <Answers name="part" value="chair">
                  <Locale.MakeChair />
                </Answers>
              )}
              {isSecretary ? null : (
                <Answers name="part" value="secretary">
                  <Locale.MakeSecretary />
                </Answers>
              )}
            </Stack>
          </Do>
        )}
      </Section>
    </>
  )
}
