import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { href } from '@fairgarden/meetings/lib/href'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { undeclared } from '@fairgarden/meetings/lib/live/electing'
import { isThere, pileOf } from '@fairgarden/meetings/lib/live/held'
import { sectionOf } from '@fairgarden/meetings/lib/live/steps'
import { madeOf } from '@fairgarden/meetings/lib/live/moving'
import { titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { Note, Stack } from '@fairgarden/meetings/lib/ui/Page'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { AnewWithoutScript } from '../../../_live/Anew'
import { StandsThere } from '../../../../_told/StandsThere'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { press } from '../actions'
import { Agenda, SectionStep } from '../_ui/Agenda'
import { BallotNow, OpenBallot } from '../_ui/Ballot'
import { Break, Came } from '../_ui/Came'
import { SayChanges } from '../_ui/Changes'
import { PickWrong, SayWhatIsRight } from '../_ui/Correct'
import { Foot } from '../_ui/Foot'
import { KeepFrame } from '../_ui/Frame'
import { Head } from '../_ui/Head'
import { ItemNotes, ItemStep, WasMade } from '../_ui/Items'
import { Keeping, Press } from '../../../_live/Keeping'
import { itemAt, keptAt, pageOf, stepIn, type Kept } from '../_ui/kept'
import { MakeMotion, PickMotion } from '../_ui/Make'
import { MotionNow } from '../_ui/Motion'
import { PeoplePage, PersonPage, Roll, TooFew } from '../_ui/People'
import { Telling } from '../_ui/Telling'
import { Undecided, Unopened } from '../_ui/Undecided'
import { Queue } from '../_ui/Queue'
import { listOfSteps, namesOfSteps, saysHere } from '../_ui/words'

type Props = PageProps<{ code: string; part?: string[] }>

export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Keep.text())

/** What there is to do at a step. */
function AtStep({ kept }: { kept: Kept }): ReactNode {
  const { held, looking, at } = kept
  const { meeting } = held
  const isNow = looking === at && !isToCome(meeting.state) && meeting.state !== 'adjourned'
  const { code } = meeting
  if (isToCome(meeting.state) && looking === at)
    return (
      <>
        <Head title={<LocaleLive.Welcome />}>
          <Locale.NotOpen />
        </Head>
        <Press does="open" variant="solid" size="lg">
          <Locale.OpenMeeting />
        </Press>
        <Note>
          <Locale.OpenScreenNote />
        </Note>
      </>
    )
  if (isNow && undeclared(held)) return <BallotNow kept={kept} />
  if (isNow && pileOf(held.motions).length > 0) return <MotionNow kept={kept} />
  const item = itemAt(kept, looking)
  if (item) return <ItemStep key={item.id} kept={kept} item={item} isNow={isNow} />
  return (
    <>
      <StepAlone kept={kept} isNow={isNow} />
      {isNow && meeting.state === 'inSession' && looking !== 'closed' ? <WasMade code={code} /> : null}
    </>
  )
}

/** One that is about nothing on the agenda. */
function StepAlone({ kept, isNow }: { kept: Kept; isNow: boolean }): ReactNode {
  const { held, looking } = kept
  const { meeting } = held
  const { code } = meeting
  switch (looking) {
    case 'welcome':
      return (
        <Head title={<LocaleLive.Welcome />}>
          <Locale.OpenedNote />
        </Head>
      )
    case 'order':
      return (
        <Head title={<LocaleLive.CallToOrder />}>
          <Locale.SayOrder />
        </Head>
      )
    case 'agenda':
      return <Agenda kept={kept} isNow={isNow} />
    case 'roll':
      return <Roll kept={kept} isNow={isNow} />
    case 'next':
      return (
        <>
          <Head title={<LocaleLive.NextMeeting />}>
            <Locale.NextNote />
          </Head>
          <Stack row>
            <Button nativeButton={false} render={<Link href="/new" />}>
              <Locale.ScheduleNext />
            </Button>
          </Stack>
        </>
      )
    case 'closed':
      return (
        <>
          <Head title={<Locale.Over />}>
            <Locale.OverNote />
          </Head>
          <Stack row>
            {meeting.state === 'adjourned' ? (
              <Button nativeButton={false} render={<Link href={`/${code}/minutes`} />}>
                <LocaleLive.ToMinutes />
              </Button>
            ) : null}
            <Button nativeButton={false} render={<Link href={`/${code}`} />}>
              <Locale.ToMeeting />
            </Button>
          </Stack>
          {meeting.state === 'adjourned' ? <Telling kept={kept} /> : null}
        </>
      )
    case 'adjourn':
      return (
        <>
          <Head title={<Locale.Adjourning />}>
            <Locale.EndNote />
          </Head>
          <Unopened kept={kept} />
          <Undecided kept={kept} isNow={isNow} />
        </>
      )
    default:
      return <SectionStep kept={kept} section={held.sections.find(({ id }) => id === sectionOf(looking))} />
  }
}

/** Where a meeting is held from: one step at a time, each with what there is to do and to say at it. */
export default async function KeepPage(props: Props) {
  const { code, part = [] } = await props.params
  const [first, ...rest] = part.map(decodeURIComponent)
  const below = `/keep${part.map((one) => `/${encodeURIComponent(decodeURIComponent(one))}`).join('')}`
  const isKnown = first === undefined || (first === 'at' && rest.length > 0 && rest.length <= 2) || ((first === 'people' || first === 'motion') && rest.length <= 1) || (first === 'ballot' && rest.length === 0) || (first === 'correct' && rest.length > 0 && rest.length <= 3) || (first === 'changes' && rest.length > 0)
  if (!isKnown) notFound()
  const kept = await keptAt(props, below, first === 'at' ? stepIn(rest) : undefined)
  const { here, held, screen, looking, at } = kept
  const { site, place, around, on } = here
  const names = await namesOfSteps(kept)

  const body = async (): Promise<ReactNode> => {
    if (first === 'people') {
      if (rest.length === 0) return <PeoplePage kept={kept} />
      const one = held.attendees.find(({ id }) => id === rest[0])
      return one ? <PersonPage kept={kept} one={one} /> : notFound()
    }
    if (first === 'motion') {
      if (held.meeting.state !== 'inSession') notFound()
      if (rest.length === 0) return <PickMotion kept={kept} />
      const made = await madeOf(site, held.meeting.body, rest[0], around.locale)
      return made ? <MakeMotion key={rest[0]} kept={kept} made={made} /> : notFound()
    }
    if (first === 'correct') {
      const [of, about, which] = rest
      const item = held.items.find(({ id, kind }) => id === of && kind === 'minutes')
      if (held.meeting.state !== 'inSession' || !item || item.outcome !== null) notFound()
      // Of a meeting that was never here there is nothing to choose from.
      if (about === undefined && item.minutesOf) return <PickWrong kept={kept} item={item} of={item.minutesOf} />
      const one = item.corrections.find(({ id }) => id === which)
      return which !== undefined && !one ? notFound() : <SayWhatIsRight key={below} kept={kept} item={item} of={about ?? 'else'} one={one} />
    }
    if (first === 'changes') {
      const [of, ...path] = rest
      const item = held.items.find(({ id }) => id === of)
      return item && !undeclared(held) && held.meeting.state !== 'adjourned' ? <SayChanges key={below} kept={kept} item={item} path={path} /> : notFound()
    }
    if (first === 'ballot') {
      if (held.meeting.state !== 'inSession') notFound()
      return <OpenBallot kept={kept} />
    }
    if (looking === at && held.meeting.over?.what === 'recess') return <Break kept={kept} />
    return (
      <>
        {looking === at ? <Came kept={kept} /> : null}
        <StandsThere site={site} code={code} items={held.items} around={around} />
        <AtStep kept={kept} />
      </>
    )
  }
  // What is written there stays, whatever is moved in the meantime: people talk the most while something is before the meeting.
  const isAtStep = first === undefined || first === 'at'
  const noted = isAtStep ? (itemAt(kept, looking) ?? (looking === at ? held.items.find(({ id }) => id === pileOf(held.motions).find(({ isItems }) => isItems)?.item) : undefined)) : undefined
  const isHeld = !isToCome(held.meeting.state) && held.meeting.state !== 'adjourned'
  const there = held.attendees.filter((one) => isThere(one) && one.markedAt !== null).length
  // Somebody may be writing at any other.
  const hasNoBox = first === undefined && !itemAt(kept, at) && at !== 'agenda' && at !== 'roll' && !undeclared(held) && !held.motions.some(({ state }) => state === 'written' || state === 'pending' || state === 'voting')
  const isElsewhere = first !== undefined && first !== 'at'
  const hasQueue = isHeld && (first === 'people' || !isElsewhere)
  const saysHowMany = (first === 'people' && rest.length === 0) || (!isElsewhere && looking === 'roll')
  const page = below === '/keep' || (first === 'at' && looking === at) ? `/${code}/keep` : first === 'at' ? pageOf(code, looking) : ''
  return (
    <KeepFrame
      brand={await brandOf(site, place)}
      first={screen}
      path={href(`/api/v1alpha1/meetings/${code}/screen`, place)}
      steps={await listOfSteps(kept, names)}
      page={page}
      returnTo={on.page}
      beside={
        isHeld && first !== 'people' && looking !== 'roll' ? (
          <Button size="sm" nativeButton={false} render={<Link href={`/${code}/keep/people`} />}>
            {there > 0 ? <Locale.PeopleCount count={there} /> : <Locale.People />}
          </Button>
        ) : null
      }
      foot={
        <Keeping press={press.bind(null, place, code, below)} on={on} says={await saysHere()}>
          <Foot kept={kept} names={names} isElsewhere={isElsewhere} handsAt={hasQueue ? `/${code}${below}` : `/${code}/keep`} />
        </Keeping>
      }
    >
      <Keeping press={press.bind(null, place, code, below)} on={on} says={await saysHere()}>
        {hasNoBox ? <AnewWithoutScript /> : null}
        {isHeld && !saysHowMany ? <TooFew kept={kept} /> : null}
        {await body()}
        {noted ? <ItemNotes kept={kept} item={noted} /> : null}
        {hasQueue ? <Queue kept={kept} /> : null}
      </Keeping>
    </KeepFrame>
  )
}
