import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { askedFor, regularDayFor } from '@fairgarden/meetings/lib/booking'
import { inSentence } from '@fairgarden/meetings/lib/in-words'
import { isToCome } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { lettersHere } from '@fairgarden/meetings/lib/notice-here'
import { isToGoAgain } from '@fairgarden/meetings/lib/notices'
import { namesOf } from '@fairgarden/meetings/lib/people'
import { MOST } from '@fairgarden/meetings/lib/place-forms'
import { keptAtPlace, placesFor } from '@fairgarden/meetings/lib/places'
import { hadFor, inTurn, isAboutNow, isBooked, isPlaceOpen, toTell, type Booking, type KnownPlace } from '@fairgarden/meetings/lib/placing'
import { noticeDueIs, noticeDueOn, type DueIs } from '@fairgarden/meetings/lib/planned-ahead'
import { bookersOf, keeps } from '@fairgarden/meetings/lib/rights'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { ChecksField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { isFor, usable, type Invited, type Usable } from '@fairgarden/meetings/lib/usable'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import { Locale } from '../../../_locales'
import { RestroomFields, WheelchairField } from '../../places/_ui/questions'
import { whenUsed, type WhenUsed } from '../../places/_ui/when'
import { Locale as LocaleMeeting } from '../_locales'
import { Bookers } from '../_ui/Bookers'
import { LettersLost } from '../_ui/NoticeStands'
import { Told } from '../_ui/Told'
import { LocalePlace } from './_locales'
import { another, answer, note } from './actions'
import { toAsk, toCall, toCancel, toWrite, type Asks } from './letters'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, ({ whole }) => (isPlaceOpen(whole.meeting) ? LocalePlace.Title : LocalePlace.TitleBooked).text(), { toBook: true })

interface AtHand {
  here: MeetingHere
  known: readonly KnownPlace[]
  those: readonly Booking[]
  asks: Asks
  /** How many are invited. Of those, `asks.count` may come. */
  invited: number
  /** What to call whoever asked, or wrote something down. */
  called: (account: string | null) => string
  /** Whether the meeting can be at one of these, by who is invited. */
  is: (one: KnownPlace) => Usable
  who: Invited
  when: WhenUsed
  says: Readonly<Record<string, string>>
  saved: string
}

/** A button of a form that has several, each for another answer. */
const Press = ({ what, children }: { what: string; children: ReactNode }) => (
  <Button type="submit" variant="outline" name="do" value={what}>
    {children}
  </Button>
)

/** What the place will want to know, to read out on the phone. */
function WillAsk({ asks: { from, to, count, timeZone }, invited }: Pick<AtHand, 'asks' | 'invited'>) {
  const [start, end] = [{ value: from, timeZone }, { value: to, timeZone }]
  return (
    <Section title={<LocalePlace.WillAsk />}>
      <Facts>
        <Fact label={<LocalePlace.Day />}>
          <LocalePlace.OnDay from={start} />
        </Fact>
        <Fact label={<LocalePlace.Time />}>
          <LocalePlace.FromTo from={start} to={end} />
        </Fact>
        <Fact label={<LocalePlace.People />}>
          <LocalePlace.AboutPeople count={count} />
        </Fact>
      </Facts>
      {count < invited ? (
        <Note>
          <LocalePlace.OfInvited invited={invited} cannot={invited - count} />
        </Note>
      ) : null}
    </Section>
  )
}

const GETS_IN = { yes: <LocalePlace.Yes />, no: <LocalePlace.No />, unknown: <LocalePlace.NotKnown /> }
const HAS = { ...GETS_IN, accessible: <LocalePlace.RestroomAccessible /> }

/** What there is to know of a place before it is asked: whether it does for everybody, whom to ask there, and the ways to. For whoever may book, and nobody else. */
async function Contact({
  one,
  opens,
  count,
  letter,
  isBegun = false,
}: {
  one: KnownPlace
  /** Who can open it, where not everybody can. */
  opens: string
  /** How many it has to hold, where that is still a question. */
  count?: number
  /** The email to them, as a link. */
  letter: string | undefined
  /** It only begins there, and is for somebody to write. */
  isBegun?: boolean
}) {
  const { address, contactName, contactPhone, contactEmail, holds, wheelchair, restroom, restroomNote, note: about } = one
  const call = toCall(contactPhone)
  const facts: [label: ReactNode, value: ReactNode][] = [
    ...(address ? [[<LocalePlace.Address key="address" />, address] satisfies [ReactNode, ReactNode]] : []),
    [<LocalePlace.Wheelchair key="wheelchair" />, GETS_IN[wheelchair]],
    [<LocalePlace.Restroom key="restroom" />, HAS[restroom]],
    ...(opens ? [[<LocalePlace.WhoOpens key="opens" />, opens] satisfies [ReactNode, ReactNode]] : []),
    ...(contactName ? [[<LocalePlace.Whom key="whom" />, contactName] satisfies [ReactNode, ReactNode]] : []),
    // On the button too, where it can be called.
    ...(contactPhone && !call ? [[<LocalePlace.Phone key="phone" />, contactPhone] satisfies [ReactNode, ReactNode]] : []),
    ...(contactEmail ? [[<LocalePlace.Email key="email" />, contactEmail] satisfies [ReactNode, ReactNode]] : []),
    ...(holds !== null && count !== undefined ? [[<LocalePlace.Holds key="holds" />, holds < count ? <LocalePlace.HoldsTooFew count={holds} /> : <LocalePlace.HoldsPeople count={holds} />] satisfies [ReactNode, ReactNode]] : []),
  ]
  const isNobody = !contactName && !contactPhone && !contactEmail && !one.ours
  return (
    <>
      <Facts>
        {facts.map(([label, value], nth) => (
          <Fact key={nth} label={label}>
            {value}
          </Fact>
        ))}
      </Facts>
      {restroomNote ? <Told label={await LocaleApp.LabelRestroomNote.text()} what={restroomNote} /> : null}
      {about ? <p>{about}</p> : null}
      {call || letter ? (
        <Stack tight>
          <Stack row>
            {call ? (
              <Button variant="outline" icon="mobile" render={<a href={call} />} nativeButton={false}>
                <LocalePlace.Call phone={contactPhone!} />
              </Button>
            ) : null}
            {letter ? (
              <Button variant="outline" icon="mail" render={<a href={letter} />} nativeButton={false}>
                <LocalePlace.Write />
              </Button>
            ) : null}
          </Stack>
          {letter && !isBegun ? (
            <Note>
              <LocalePlace.WriteNote />
            </Note>
          ) : null}
        </Stack>
      ) : null}
      {isNobody && one.listed ? (
        <Stack row>
          <Note>
            <LocalePlace.NobodyToAsk />
          </Note>
          <Button size="sm" render={<Link href={`/places/${one.id}`} />} nativeButton={false}>
            <LocalePlace.AddContact />
          </Button>
        </Stack>
      ) : null}
    </>
  )
}

/** What is not known of it yet, to be asked on the way. */
const Questions = ({ one: { wheelchair, restroom, restroomNote } }: { one: KnownPlace }) => (
  <>
    {wheelchair === 'unknown' ? <WheelchairField /> : null}
    {restroom === 'unknown' ? <RestroomFields note={restroomNote} /> : null}
  </>
)

/** One place that can be asked, with what to say there and what they said. */
async function ToAsk({ booking: { here, those, asks, called, is, when, says, saved }, one }: { booking: AtHand; one: KnownPlace }) {
  const { place, whole, on } = here
  const { meeting } = whole
  const was = those.find((each) => each.place === one.id)
  const isAsked = was?.state === 'asked' && was.toldAt === null && isAboutNow(was, meeting)
  const had = was ? hadFor(was, meeting) : null
  const action = answer.bind(null, place, meeting.code, one.id)
  const same = { action, on, says, saved, inline: true }
  const notChecked = is(one) === 'not-checked' ? (
    <Alert status="info" statusLabel={<Locale.StatusInformation />} role="note">
      <LocalePlace.NotChecked names={when.who(one.openers)} />
    </Alert>
  ) : null
  if (one.ours || (was && isBooked(was, meeting))) {
    return (
      <SendForm {...same} submit={<LocalePlace.MeetThere />} button={{ variant: 'solid', name: 'do', value: 'there' }}>
        <p>
          <LocalePlace.NoNeed /> {one.openers.length > 0 ? <LocalePlace.OnlyOpens names={when.who(one.openers)} /> : null}
        </p>
        {notChecked}
      </SendForm>
    )
  }
  return (
    <Stack>
      {isAsked ? (
        <Stack row>
          <Badge status="info">
            <LocalePlace.Waiting />
          </Badge>
          {was.askedAt ? (
            <Note>
              <LocalePlace.AskedBy name={called(was.askedBy)} since={{ value: was.askedAt, timeZone: asks.timeZone }} />
            </Note>
          ) : null}
        </Stack>
      ) : null}
      {had ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} role="note">
          <LocalePlace.HadIt at={{ value: had, timeZone: asks.timeZone }} />
        </Alert>
      ) : null}
      {notChecked}
      <Contact one={one} opens={when.who(one.openers)} count={asks.count} letter={await toAsk(one, asks, had)} />
      <SendForm
        {...same}
        submit={<LocalePlace.SaidYes />}
        button={{ variant: 'solid', name: 'do', value: 'yes' }}
        besides={
          <>
            {isAsked ? null : (
              <Press what="asked">
                <LocalePlace.IAsked />
              </Press>
            )}
            <Press what="no">
              <LocalePlace.SaidNo />
            </Press>
          </>
        }
      >
        <Questions one={one} />
      </SendForm>
    </Stack>
  )
}

/** Those who said no, crossed out: each can still think better of it. */
function Refused({ booking: { here, those, asks, says, saved }, refused }: { booking: AtHand; refused: readonly KnownPlace[] }) {
  if (refused.length === 0) return null
  const { place, whole, on } = here
  return (
    <Section title={<LocalePlace.Refused />}>
      {refused.map((one) => {
        const was = those.find((each) => each.place === one.id)
        const at = was?.answeredAt && { value: was.answeredAt, timeZone: asks.timeZone }
        return (
          <SendForm key={one.id} action={answer.bind(null, place, whole.meeting.code, one.id)} on={on} says={says} saved={saved} inline submit={one.ours ? <LocalePlace.ThereAfterAll /> : <LocalePlace.YesAfterAll />} button={{ variant: 'text', name: 'do', value: one.ours ? 'there' : 'yes' }}>
            <Stack tight>
              <h3 className={type.typeFieldLabel}>
                <s>{one.name}</s>
              </h3>
              {at ? <Note>{one.ours ? <LocalePlace.NotThereOn on={at} /> : was.state === 'lost' ? <LocalePlace.LostOn on={at} /> : <LocalePlace.RefusedOn on={at} />}</Note> : null}
            </Stack>
          </SendForm>
        )
      })}
    </Section>
  )
}

/** One that is on no list: for this meeting, or to be kept there. */
async function Another({ booking: { here, says, saved }, isOpen }: { booking: AtHand; isOpen: boolean }) {
  const { place, whole, on } = here
  return (
    <Folded name={<LocalePlace.TryAnother />} isOpen={isOpen}>
      <SendForm action={another.bind(null, place, whole.meeting.code)} on={on} says={says} saved={saved} submit={<LocalePlace.TryIt />} button={{ variant: 'outline' }} inline>
        <TextField name="place-name" label={<Locale.PlaceName />} note={<Locale.PlaceNameNote />} most={MOST.name} />
        <TextField name="place-address" label={<Locale.PlaceAddress />} optional most={MOST.address} />
        <ChecksField
          name="place-is"
          label={<Locale.PlaceMore />}
          defaultValue={['listed']}
          items={[
            { value: 'ours', label: <Locale.PlaceOurs /> },
            { value: 'listed', label: <Locale.PlaceKeep /> },
          ]}
        />
      </SendForm>
    </Folded>
  )
}

/** Those on the list that it can't be at, with why, and the way to where that is written down. */
const Cannot = ({ booking: { is, when, who }, cannot, isOpen }: { booking: AtHand; cannot: readonly KnownPlace[]; isOpen: boolean }) =>
  cannot.length === 0 ? null : (
    <Folded name={<Locale.CannotUse count={cannot.length} />} isOpen={isOpen}>
      <Stack tight>
        {cannot.map((one) => (
          <p key={one.id}>
            {when.whyNot(one, is(one), who)}{' '}
            {one.listed ? (
              <TextLink render={<Link href={`/places/${one.id}`} />}>
                <LocalePlace.ChangeThat place={inSentence(one.name, when)} />
              </TextLink>
            ) : null}
          </p>
        ))}
      </Stack>
    </Folded>
  )

/** What there is to say where no place is left to ask, and why that is. */
const NoneLeft = ({ refused, cannot }: { refused: number; cannot: number }) => {
  if (cannot === 0) return <Empty title={refused > 0 ? <LocalePlace.NobodyLeft /> : <LocalePlace.Nowhere />}>{refused > 0 ? <LocalePlace.NobodyLeftNote /> : <LocalePlace.NowhereNote />}</Empty>
  return (
    <Empty title={refused > 0 ? <LocalePlace.NoneLeft /> : <LocalePlace.NoneUsable />}>
      <LocalePlace.NoneUsableNote />
    </Empty>
  )
}

/** Before anybody has said yes: the places in order, the one to ask first on top. */
async function Asking(booking: AtHand) {
  const { here, known, those } = booking
  const { open, refused, cannot } = inTurn(known, those, here.whole.meeting, booking.is)
  const [first, ...rest] = open
  return (
    <>
      <WillAsk {...booking} />
      {first ? (
        <Section title={<LocalePlace.NthPlace nth={1} place={first.name} />}>
          <ToAsk booking={booking} one={first} />
        </Section>
      ) : (
        <Section>
          <NoneLeft refused={refused.length} cannot={cannot.length} />
        </Section>
      )}
      <Section title={rest.length > 0 ? <LocalePlace.Then /> : undefined} plain={rest.length === 0}>
        {rest.length > 0 ? (
          <Note>
            <LocalePlace.ThenNote />
          </Note>
        ) : null}
        <div>
          {rest.map((one, nth) => (
            <Folded key={one.id} name={<LocalePlace.NthPlace nth={nth + 2} place={one.name} />}>
              <ToAsk booking={booking} one={one} />
            </Folded>
          ))}
          <Another booking={booking} isOpen={open.length === 0} />
          <Cannot booking={booking} cannot={cannot} isOpen={open.length === 0} />
        </div>
      </Section>
      <Refused booking={booking} refused={refused} />
    </>
  )
}

type By = ReturnType<typeof asDate>
const WAITS: Record<DueIs, (by: By) => ReactNode> = { ahead: (by) => <LocalePlace.NobodyOpensWaits by={by} />, late: (by) => <LocalePlace.NobodyOpensWaitsLate by={by} />, 'past-usual': () => <LocalePlace.NobodyOpensWaitsAny /> }
const BACK: Record<DueIs, (by: By) => ReactNode> = { ahead: (by) => <LocalePlace.NobodyOpensBack by={by} />, late: (by) => <LocalePlace.NobodyOpensBackLate by={by} />, 'past-usual': () => <LocalePlace.NobodyOpensBackAny /> }

/** It is there, and nobody who can open it is coming: what that means, and the first of the two ways on. The second is `FallsThrough`. */
async function NobodyOpens({ here: { whole, around }, place, books }: { here: MeetingHere; place: Pick<KnownPlace, 'id' | 'name'> & Partial<Pick<KnownPlace, 'listed'>>; books: boolean }) {
  const { meeting, timeZone } = whole
  const by = asDate(noticeDueOn(meeting, timeZone))
  return (
    <Alert
      status="warning"
      statusLabel={<Locale.StatusWarning />}
      title={<LocalePlace.NobodyOpens place={inSentence(place.name, around)} on={{ value: meeting.startsAt, timeZone }} />}
      role="note"
      action={
        books && place.listed ? (
          <Button size="sm" render={<Link href={`/places/${place.id}`} />} nativeButton={false}>
            <LocalePlace.SayWhoElse />
          </Button>
        ) : undefined
      }
    >
      {books ? <LocalePlace.NobodyOpensNote /> : null}{' '}
      {meeting.state === 'noticed' ? <LocalePlace.NobodyOpensTold /> : (isToGoAgain(whole) ? BACK : WAITS)[noticeDueIs(meeting, timeZone)](by)}
    </Alert>
  )
}

/** They had said yes, or nobody had to be asked, and it can't be there after all. */
async function FallsThrough({ booking: { here, says, saved }, one }: { booking: AtHand; one: KnownPlace }) {
  const { place, whole, on } = here
  const { meeting } = whole
  // A notice that waits says that it is there.
  const letters = isWaiting(meeting) ? await lettersHere(here) : undefined
  const [note, scheduled, button] = one.ours ? [<LocalePlace.NotThereNote key="note" />, <LocalePlace.NotThereScheduled key="scheduled" />, <LocalePlace.NotThere key="button" />] : [<LocalePlace.FellThroughNote key="note" />, <LocalePlace.FellThroughScheduled key="scheduled" />, <LocalePlace.FellThrough key="button" />]
  const falls = isWaiting(meeting) ? (
    <LettersLost letters={letters?.letters}>{scheduled}</LettersLost>
  ) : (
    <>
      {note} {meeting.state === 'noticed' ? one.ours ? <LocalePlace.NotThereTold /> : <LocalePlace.FellThroughTold /> : null}
    </>
  )
  return (
    <Section plain>
      <Folded name={<LocalePlace.FellThroughTitle />} isOpen={meeting.nobodyOpens !== null}>
        <SendForm
          action={answer.bind(null, place, meeting.code, one.id)}
          on={on}
          says={says}
          saved={saved}
          inline
          submit={button}
          button={{ variant: 'outline', destructive: true, name: 'do', value: 'lost' }}
          ask={{ title: <LocalePlace.FellThroughSure />, description: falls, keep: <LocalePlace.Keep /> }}
        >
          <p>{falls}</p>
        </SendForm>
      </Folded>
    </Section>
  )
}

/** Once they have said yes: who wrote that down, whom to call about it, and what else to know. */
async function Booked({ booking, one }: { booking: AtHand; one: KnownPlace }) {
  const { here, those, asks, called, when, says, saved } = booking
  const { site, place, whole, on } = here
  const { meeting } = whole
  const { timeZone } = asks
  const was = those.find((each) => each.place === one.id)
  if (!was) return <p><LocalePlace.IsBooked place={one.name} /></p>
  const [regular, kept] = await Promise.all([isFor(one, meeting) ? regularDayFor(site, meeting, timeZone) : undefined, keptAtPlace(site.tenant, one.id)])
  return (
    <>
      <Stack>
        {meeting.nobodyOpens ? <NobodyOpens here={here} place={one} books /> : null}
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocalePlace.IsBooked place={one.name} />} role="note">
          {was.isKept ? <LocalePlace.IsKept /> : was.answeredAt ? <LocalePlace.BookedBy name={called(was.answeredBy)} on={{ value: was.answeredAt, timeZone }} /> : null} {meeting.state === 'planned' && !isWaiting(meeting) && !meeting.nobodyOpens ? <LocalePlace.NoticeCanGo /> : null}
        </Alert>
      </Stack>
      <Contact one={one} opens={when.who(one.openers)} letter={await toWrite(one, asks)} isBegun />
      <Section title={<LocalePlace.Details />}>
        <SendForm action={note.bind(null, place, meeting.code, one.id)} on={on} says={says} saved={saved} submit={<LocalePlace.Save />} button={{ variant: 'outline' }} inline>
          <TextField name="said-by" label={<LocalePlace.SaidBy />} note={<LocalePlace.SaidByNote />} optional most={MOST.contact} defaultValue={was.saidBy} />
          <TextField name="to-know" label={<LocalePlace.ToKnow />} note={<LocalePlace.ToKnowNote />} optional lines={2} most={MOST.toKnow} defaultValue={was.toKnow} />
          {regular ? <TextField name="until" type="date" label={<LocalePlace.Until />} note={<LocalePlace.UntilNote />} optional defaultValue={kept.find(({ body }) => body === meeting.body)?.until} /> : null}
          <Questions one={one} />
        </SendForm>
      </Section>
      <FallsThrough booking={booking} one={one} />
    </>
  )
}

/** One that needs nobody's yes. */
const Ours = ({ booking, one }: { booking: AtHand; one: KnownPlace }) => (
  <>
    <Stack>
      {booking.here.whole.meeting.nobodyOpens ? <NobodyOpens here={booking.here} place={one} books /> : null}
      <p>
        <LocalePlace.IsOurs place={one.name} /> {one.openers.length > 0 ? <LocalePlace.OnlyOpens names={booking.when.who(one.openers)} /> : null}
      </p>
    </Stack>
    <FallsThrough booking={booking} one={one} />
  </>
)

/** Whoever still keeps a room free for it. */
async function ToTell({ booking: { here, known, those, asks, when, says } }: { booking: AtHand }) {
  const { place, whole, on } = here
  const { meeting } = whole
  const waiting = toTell(meeting, those).flatMap((was) => known.filter(({ id }) => id === was.place).map((one) => ({ was, one })))
  if (waiting.length === 0) return null
  const ticked = await LocalePlace.Told.text()
  const each = await Promise.all(
    waiting.map(async ({ was, one }) => {
      const at = was.had ?? was.startsAt
      return { one, at, letter: await toCancel(one, at, asks) }
    })
  )
  return (
    <Section title={<LocalePlace.ToTell />}>
      <p>{meeting.state === 'cancelled' ? <LocalePlace.ToTellCancelled /> : <LocalePlace.ToTellElsewhere />}</p>
      {each.map(({ one, at, letter }) => (
        <Stack key={one.id}>
          <Stack tight>
            <h3 className={type.typeFieldLabel}>{one.name}</h3>
            <Note>
              <LocalePlace.DownFor at={{ value: at, timeZone: asks.timeZone }} />
            </Note>
          </Stack>
          <Contact one={one} opens={when.who(one.openers)} letter={letter} />
          <SendForm action={answer.bind(null, place, meeting.code, one.id)} on={on} says={says} saved={ticked} inline submit={<LocalePlace.ITold />} button={{ variant: 'outline', name: 'do', value: 'told' }} />
        </Stack>
      ))}
    </Section>
  )
}

/** How far it is, for whoever has something to do with the meeting and is not to book for it. */
function OnlyReads({ here }: { here: MeetingHere }) {
  const { whole, around } = here
  const { meeting, at } = whole
  const isShut = isToCome(meeting.state) && meeting.nobodyOpens !== null
  return (
    <Stack>
      {isShut && at ? <NobodyOpens here={here} place={at} books={false} /> : null}
      <p>{isPlaceOpen(meeting) ? at ? <LocalePlace.NotYet place={at.name} /> : <LocaleMeeting.ThePlaceSought /> : meeting.placeIs === 'booked' ? <LocalePlace.IsBooked place={at?.name ?? ''} /> : at ? <LocalePlace.IsOurs place={at.name} /> : <LocalePlace.IsCall />}</p>
      {isPlaceOpen(meeting) || isShut ? (
        <p>
          <Bookers meeting={meeting} locale={around.locale} />
        </p>
      ) : null}
      <Note>
        <LocalePlace.OnlyReads />
      </Note>
    </Stack>
  )
}

/** Where a meeting is held, and asking for it: for whose job that is, and for whoever runs the meeting. */
export default async function PlacePage(props: Props) {
  const here = await meetingHere(props, '/place', { toBook: true })
  const { site, place, who, whole, name, can, around } = here
  const { meeting, attendees, timeZone } = whole
  const { code, state } = meeting
  const books = can('book')
  if (!(isToCome(state) || state === 'cancelled') || (!books && !keeps(who, meeting) && !bookersOf(meeting).includes(who.sub))) notFound()
  const isOpen = isToCome(state) && isPlaceOpen(meeting)
  const those = await askedFor(site.tenant, code)
  const known = await placesFor(site.tenant, meeting)
  const invitees: Invited = { people: attendees, isKnown: meeting.rosterAt !== null }
  const when = await whenUsed(site, known, around.locale)
  const [names, somebody, own, says, saved] = await Promise.all([
    namesOf(site.tenant, [who.sub, ...those.flatMap(({ askedBy, answeredBy }) => [askedBy, answeredBy]).filter((one) => one !== null)]),
    LocaleApp.AMember.text(),
    brandOf(site, place),
    Promise.all([LocalePlace.AlreadyBooked.text(), LocalePlace.NeedsName.text(), LocalePlace.UntilPast.text(), LocalePlace.IsNotForThis.text(), LocalePlace.IsNobodyToOpen.text()]),
    LocalePlace.Saved.text(),
  ])
  const invited = attendees.length + meeting.withoutAccount
  const booking: AtHand = {
    here,
    invited,
    known,
    those,
    asks: {
      from: meeting.startsAt,
      to: meeting.endsAt,
      count: invited - attendees.filter(({ said }) => said === 'cannot').length,
      timeZone,
      signed: [names.get(who.sub), own?.name].filter((one) => one !== undefined),
    },
    called: (account) => (account && names.get(account)) ?? somebody,
    is: (one) => usable(one, meeting, invitees),
    who: invitees,
    when,
    says: { booked: says[0], 'needs-name': says[1], 'until-past': says[2], 'not-for-this': says[3], 'nobody-to-open-it': says[4] },
    saved,
  }
  const current = known.find(({ id }) => id === meeting.placeId)
  const sees = can('see')
  const isDone = state === 'cancelled' && toTell(meeting, those).length === 0
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, ...(sees ? [{ label: name, href: `/${code}` }] : [])]} eyebrow={sees ? undefined : name} title={isOpen ? <LocalePlace.Title /> : <LocalePlace.TitleBooked />}>
      {!books ? (
        <OnlyReads here={here} />
      ) : (
        <>
          {isDone ? (
            <Empty title={<LocalePlace.NobodyToTell />}>
              <LocalePlace.NobodyToTellNote />
            </Empty>
          ) : null}
          {isOpen ? <Asking {...booking} /> : null}
          {isToCome(state) && meeting.placeIs === 'booked' && current ? <Booked booking={booking} one={current} /> : null}
          {isToCome(state) && meeting.placeIs === 'ours' && current ? <Ours booking={booking} one={current} /> : null}
          {isToCome(state) && meeting.placeIs === null ? (
            <p>
              <LocalePlace.IsCall />
            </p>
          ) : null}
          <ToTell booking={booking} />
        </>
      )}
    </Page>
  )
}
