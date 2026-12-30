import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { cookies } from 'next/headers'
import type from '@fairgarden/design/utils/type.module.css'
import { MotionWords } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/MotionWords'
import { BallotForm } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_ballot/BallotForm'
import { wordsOfPicking } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_ballot/words'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { deviceAt, passedBallot } from '@fairgarden/meetings/lib/ballots/devices'
import { whoCanTell } from '@fairgarden/meetings/lib/ballots/kinds'
import { isCode } from '@fairgarden/meetings/lib/code'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { votersOn } from '@fairgarden/meetings/lib/live/balloting'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { siteOf } from '@fairgarden/meetings/lib/site-request'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { AnewWithoutScript } from '../../_live/Anew'
import { ChangedWords, NotYet } from '../../_live/Shown'
import { needsInWords, takesInWords } from '../../_live/words'
import { LocalePass as Locale } from './_locales'
import { say, use, vote } from './actions'
import { DEVICE_COOKIE, whyNotThisOne } from './device'
import { PassFrame } from './PassFrame'
import { Tells } from './Tells'
import styles from './pass.module.css'

export const generateMetadata = async (): Promise<Metadata> => ({ title: await Locale.Device.text(), robots: { index: false } })

/** One thing that it says, and what there is to press. */
const Says = ({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) => (
  <>
    <AnewWithoutScript />
    <div className={styles.one} role="status">
      <h1 className={type.typeDisplay}>{title}</h1>
      {note ? <p className={type.typeLead}>{note}</p> : null}
    </div>
    {children}
  </>
)

/**
 * A device that goes round the room for one ballot, from hand to hand. What is
 * here is for whoever has it, and nothing of anybody before them: the address
 * is the same for everybody, and nothing is kept of what was picked.
 */
export default async function PassPage({ params }: PageProps<{ code: string }>) {
  const { tenant: segment, locale, code } = await params
  const place: Place = { tenant: segment, locale }
  return <PassFrame>{await passed(place, code)}</PassFrame>
}

const passed = async (place: Place, code: string): Promise<ReactNode> => {
  const site = await siteOf(place.tenant)
  const { tenant } = site
  const ballot = isCode(code) ? await passedBallot(tenant, code) : undefined
  // The same for a meeting that is not there: nobody has to be signed in to ask.
  if (!ballot) return <Says title={<Locale.NothingNow />} note={<Locale.NothingNowNote />} />
  const why = await whyNotThisOne(site, code)
  if (why === 'keeps') return <Says title={<Locale.KeepsMeeting />} note={<Locale.KeepsMeetingNote />} />
  if (why === 'screen') return <Says title={<Locale.ShowsScreen />} note={<Locale.ShowsScreenNote />} />
  const device = await deviceAt(tenant, (await cookies()).get(DEVICE_COOKIE)?.value)
  if (device?.ballot !== ballot.id)
    return (
      <>
        <div className={styles.one}>
          <h1 className={type.typeDisplay}>
            <Locale.Device />
          </h1>
          <p className={type.typeLead}>
            <Locale.UseLede />
          </p>
        </div>
        <form action={use.bind(null, place, code)}>
          <Tells page={`/${code}/pass`} buttons={[{ solid: true, label: <Locale.UseThisDevice /> }]} />
        </form>
      </>
    )
  if (!device.isIn)
    return (
      <Says title={<Locale.TellSecretary />}>
        <p className={`${type.typeDisplayXl} ${styles.digits}`}>
          {device.digits.slice(0, 3)} {device.digits.slice(3)}
        </p>
        <Note>
          <Locale.TellSecretaryNote />
        </Note>
      </Says>
    )
  if (device.person === null) return device.isUsed ? <Says title={<Locale.ThankYou />} note={<Locale.HandBack />} /> : device.isNotThem ? <Says title={<Locale.NotThem />} note={<Locale.NotThemNote />} /> : device.isTakenBack ? <Says title={<Locale.NotThem />} note={<Locale.TurnBack />} /> : <Says title={<Locale.Ready />} note={<Locale.ReadyNote />} />

  const { person } = device
  const held = await heldAt(tenant, code)
  if (!held) return null
  const voters = votersOn(held, ballot).length
  if (!device.isThem)
    return (
      <>
        <AnewWithoutScript />
        <div className={styles.one} role="status">
          <h1 className={type.typeDisplay}>
            <Locale.YourTurn name={held.attendees.find(({ id }) => id === person)?.name ?? (await LocaleApp.AMember.text())} />
          </h1>
          <p className={type.typeLead}>
            {whoCanTell({ voters }) === 'count' ? <LocalePages.BallotSecretFew count={voters} /> : <LocalePages.BallotSecret />} <Locale.YourTurnNote />
          </p>
        </div>
        <form action={say.bind(null, place, code, person)}>
          <Tells
            page={`/${code}/pass`}
            buttons={[
              { is: 'yes', solid: true, label: <Locale.ThatsMe /> },
              { is: 'no', label: <Locale.ThatsNotMe /> },
            ]}
          />
        </form>
      </>
    )
  const isElection = ballot.motion === null
  const screen = isElection ? undefined : await screenAt(site, code, held.meeting.revision, languageOf(place))
  const shown = screen?.pile.at(-1)
  return (
    <BallotForm
      key={person}
      cast={vote.bind(null, place, code, ballot.id, ballot.seats, person)}
      what={shown ? <MotionWords pieces={shown.reads} /> : ballot.words}
      isElection={isElection}
      seats={ballot.seats}
      choices={ballot.choices}
      names={held.attendees.flatMap(({ name }) => (name ? [name] : []))}
      words={await wordsOfPicking()}
      page={`/${code}/pass`}
      voters={voters}
    >
      {shown ? (
        <>
          <Note>
            {takesInWords(shown)} {needsInWords(shown)}
          </Note>
          <NotYet unmet={shown.unmet} />
          {shown.isChange && screen?.up ? <ChangedWords screen={screen} up={screen.up} /> : null}
        </>
      ) : null}
    </BallotForm>
  )
}
