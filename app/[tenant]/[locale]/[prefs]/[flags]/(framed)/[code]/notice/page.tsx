import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { decidesAmendments } from '@fairgarden/meetings/lib/amendments'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { askedFor } from '@fairgarden/meetings/lib/booking'
import { fromElsewhere, notHad } from '@fairgarden/meetings/lib/elsewhere'
import { inSentence, itemInWords, namesAt, yetToApprove } from '@fairgarden/meetings/lib/in-words'
import { besidesOf, lateFor, notOn } from '@fairgarden/meetings/lib/joined-since'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { inOne, otherWords, whatChanged, written } from '@fairgarden/meetings/lib/mailings-written'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { changedSince, isPurposeTooLate, toldOf, type Item } from '@fairgarden/meetings/lib/meetings'
import { lettersHere, type LettersHere } from '@fairgarden/meetings/lib/notice-here'
import { otherThan, saidOf } from '@fairgarden/meetings/lib/notice-said'
import { MOST_AHEAD_DAYS, offeredFor, STOOD } from '@fairgarden/meetings/lib/notice-times'
import { canGo, holdingUp, isDelivered, isToGoAgain, missingIn, reachOf, withBlanks, withoutCommittee, withoutWords, type Missing } from '@fairgarden/meetings/lib/notices'
import { isAboutNow } from '@fairgarden/meetings/lib/placing'
import { noticeDueAt, noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { noticeAsksForWords } from '@fairgarden/meetings/lib/planning-rules'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { inOtherWordsNow } from '@fairgarden/meetings/lib/sent'
import { asDate, nameOfZone, wallAt, type Wall } from '@fairgarden/meetings/lib/times'
import { DayAndTime, RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Letter } from '@fairgarden/meetings/lib/ui/Letter'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { unsentOf } from '@fairgarden/meetings/lib/unsent'
import { isGoingBack, isWaiting, noticeOf, takenBackOf } from '@fairgarden/meetings/lib/waiting-notice'
import { countsOn, isInTime } from '@fairgarden/meetings/lib/when-it-counts'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'
import { Bookers } from '../_ui/Bookers'
import { Counts } from '../_ui/Counts'
import { NeverEnough } from '../_ui/NeverEnough'
import { Letters, TakeItBack } from '../_ui/NoticeStands'
import { UnsentAlert } from '../_ui/Unsent'
import { LocaleNotice } from './_locales'
import { correct, moveIt, send, sendNow, sendToThem, tryIt } from './actions'
import styles from './notice.module.css'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, ({ whole }) => (whole.meeting.noticedAt || isWaiting(whole.meeting) ? LocaleNotice.TitleSent : LocaleNotice.Title).text())

const MISSING: Record<Exclude<Missing, 'place' | 'opens' | 'blanks' | 'words' | 'whose'>, ReactNode> = {
  where: <LocaleNotice.MissingWhere />,
  purpose: <LocaleNotice.MissingPurpose />,
  agenda: <LocaleNotice.MissingAgenda />,
  chair: <LocaleNotice.MissingChair />,
  secretary: <LocaleNotice.MissingSecretary />,
}

/** What the notice waits for, where nobody at the place has said yes: whose job that is, and since when they were asked. */
async function NoPlace({ whole: { meeting, at, timeZone }, around: { locale } }: Pick<MeetingHere, 'whole' | 'around'>) {
  const asked = (await askedFor(meeting.tenant, meeting.code)).find((one) => one.place === at?.id && one.state === 'asked' && isAboutNow(one, meeting))
  return (
    <>
      {at ? <LocaleNotice.MissingPlace place={at.name} /> : <LocaleNotice.MissingPlaceSought />} <Bookers meeting={meeting} locale={locale} />{' '}
      {at && asked?.askedAt ? <LocaleNotice.PlaceAskedSince place={at.name} since={{ value: asked.askedAt, timeZone }} /> : <LocaleNotice.PlaceAskedNobody />}
    </>
  )
}

/** What is on the agenda with a blank in it, where the notice has to say what is to be decided. */
async function Blanks({ whole: { items }, around }: Pick<MeetingHere, 'whole' | 'around'>) {
  return <LocaleNotice.MissingBlanks {...(await quoted(await Promise.all(withBlanks(items).map(async (item) => (await itemInWords(item, around)).title)), around.locale))} />
}
const quoted = async (titles: readonly string[], locale: LanguageTag) => ({ count: titles.length, titles: new Intl.ListFormat(locale, { type: 'conjunction' }).format(await Promise.all(titles.map((title) => LocaleNotice.Quoted.text({ title })))) })
/** What the year has the meeting vote on, without words for that; and what a committee is to do, without one. */
const NoWords = async ({ whole: { items }, around }: Pick<MeetingHere, 'whole' | 'around'>) => <LocaleNotice.MissingWords {...(await quoted(withoutWords(items).map(({ title }) => title ?? ''), around.locale))} />
const NobodysWork = async ({ whole: { items }, around }: Pick<MeetingHere, 'whole' | 'around'>) => <LocaleNotice.MissingWhose {...(await quoted(withoutCommittee(items).map(({ title }) => title), around.locale))} />

/** What everybody might look for in it, and is not there: whose approval that waits for. The same in the question before it goes. */
async function NotInIt({ whole: { items }, around }: Pick<MeetingHere, 'whole' | 'around'>) {
  const those = items.filter(({ state }) => state === 'waits')
  return Promise.all(those.map(async (item) => <LocaleNotice.NotInIt key={item.id} title={(await itemInWords(item, around)).title} {...yetToApprove(item, around.locale)} />)).then((all) => all.flatMap((one, nth) => (nth > 0 ? [' ', one] : [one])))
}
const hasNotInIt = ({ whole: { items } }: Pick<MeetingHere, 'whole'>) => items.some(({ state }) => state === 'waits')
const WhatIsNotInIt = ({ here }: { here: MeetingHere }) =>
  hasNotInIt(here) ? (
    <WithGlyph status="info">
      <NotInIt {...here} />
    </WithGlyph>
  ) : null

const ELSEWHERE = { no: <LocaleNotice.ElsewhereNo />, call: <LocaleNotice.ElsewhereCall /> } as const
/** What the documents don't have of how it goes, and of how somebody can take part. It can go all the same. */
async function NotHadBy({ site, whole: { meeting } }: Pick<MeetingHere, 'site' | 'whole'>) {
  const said = await fromElsewhere(site, meeting.body)
  const besides = notHad(said, meeting)
  const about = meeting.joinUrl === null ? null : !said ? <LocaleNotice.ElsewhereUnread /> : besides ? ELSEWHERE[besides] : null
  return (
    <>
      {about ? <WithGlyph status="warning">{about}</WithGlyph> : null}
      {said?.isByPost ? (
        <WithGlyph status="warning">
          <LocaleNotice.ByPost />
        </WithGlyph>
      ) : null}
    </>
  )
}

/** What there is to put right first, and where. */
function ToPutRight({ here, missing }: { here: MeetingHere; missing: readonly Missing[] }) {
  if (missing.length === 0) return null
  const { meeting, at } = here.whole
  const { code } = meeting
  const goes = canGo(missing)
  const others = missing.filter((one) => !['place', 'opens', 'blanks', 'words', 'whose'].includes(one))
  const [wordless] = withoutWords(here.whole.items)
  const [nobodys] = withoutCommittee(here.whole.items)
  const blanks = missing.includes('blanks') ? withBlanks(here.whole.items) : []
  const isOnlyAgenda = others.every((one) => one === 'agenda')
  return (
    <Alert
      status={goes ? 'info' : 'warning'}
      statusLabel={goes ? <Locale.StatusInformation /> : <Locale.StatusWarning />}
      title={goes ? <LocaleNotice.HadBetter /> : <LocaleNotice.NotYet />}
      role="note"
      action={
        <Stack row>
          {missing.includes('place') ? (
            <Button size="sm" render={<Link href={`/${code}/place`} />} nativeButton={false}>
              {here.can('book') ? <LocaleMeeting.BookThePlace /> : <LocaleMeeting.SeeBooking />}
            </Button>
          ) : null}
          {missing.includes('opens') ? (
            <Button size="sm" render={<Link href={`/${code}/place`} />} nativeButton={false}>
              <LocaleApp.SeeThePlace />
            </Button>
          ) : null}
          {blanks.length > 0 ? (
            <Button size="sm" render={<Link href={blanks.length === 1 ? `/${code}/items/${blanks[0].id}` : `/${code}/agenda`} />} nativeButton={false}>
              <LocaleMeeting.FillInButton />
            </Button>
          ) : null}
          {wordless ? (
            <Button size="sm" render={<Link href={`/${code}/items/${wordless.id}`} />} nativeButton={false}>
              <LocaleNotice.AddWords />
            </Button>
          ) : null}
          {nobodys ? (
            <Button size="sm" render={<Link href={`/${code}/items/${nobodys.item.id}`} />} nativeButton={false}>
              <LocaleNotice.SayWhose />
            </Button>
          ) : null}
          {others.length > 0 ? (
            <Button size="sm" render={<Link href={isOnlyAgenda ? `/${code}/agenda` : `/${code}/change`} />} nativeButton={false}>
              {isOnlyAgenda ? <LocaleNotice.SeeAgenda /> : <LocaleNotice.PutRight />}
            </Button>
          ) : null}
        </Stack>
      }
    >
      {missing.map((one, nth) => (
        <span key={one}>
          {nth > 0 ? ' ' : null}
          {one === 'place' ? <NoPlace {...here} /> : one === 'opens' ? <LocaleNotice.MissingOpens place={at ? inSentence(at.name, here.around) : ''} /> : one === 'blanks' ? <Blanks {...here} /> : one === 'words' ? <NoWords {...here} /> : one === 'whose' ? <NobodysWork {...here} /> : MISSING[one]}
        </span>
      ))}
    </Alert>
  )
}

/** The last day for it, and whether that is over. */
function Due({ whole: { meeting, timeZone } }: Pick<MeetingHere, 'whole'>) {
  const { noticeDays: days, noticeHours, noticeInDocuments } = meeting
  const by = asDate(noticeDueOn(meeting, timeZone))
  const is = noticeDueIs(meeting, timeZone)
  const byHour = noticeInDocuments && noticeHours !== null && { hours: noticeHours, at: { value: noticeDueAt(meeting)!, timeZone } }
  if (is === 'late') {
    return (
      <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleNotice.LateTitle />} role="note">
        {byHour ? <LocaleNotice.LateHours {...byHour} /> : <LocaleNotice.Late days={days} by={by} />}
      </Alert>
    )
  }
  return <p>{byHour ? <LocaleNotice.DueHours {...byHour} /> : noticeInDocuments ? <LocaleNotice.DueDocuments days={days} by={by} /> : is === 'ahead' ? <LocaleNotice.DueUsual days={days} by={by} /> : <LocaleNotice.DuePastUsual days={days} />}</p>
}

/** What takes longer than that for a vote on it to count, each by its title. */
async function LongerFor({ here: { site, whole, around } }: { here: MeetingHere }) {
  const counts = await countsOn(site, whole)
  if (counts.size === 0) return null
  const those = whole.items.filter(({ id }) => counts.has(id))
  const isAhead = those.every(({ id }) => isInTime(counts.get(id)!))
  return (
    <Alert status={isAhead ? 'info' : 'warning'} statusLabel={isAhead ? <Locale.StatusInformation /> : <Locale.StatusWarning />} title={<LocaleNotice.LongerFor count={those.length} />} role="note">
      <Facts>
        {await Promise.all(
          those.map(async (item) => (
            <Fact key={item.id} label={(await itemInWords(item, around)).title}>
              <Counts {...counts.get(item.id)!} />
            </Fact>
          ))
        )}
      </Facts>
    </Alert>
  )
}

/** Who it goes to: how many, and by name only whoever has to be given it by hand. */
function Reach({ whole, around, isDelivered: byEmail }: Pick<MeetingHere, 'whole' | 'around'> & { isDelivered: boolean }) {
  const { to, without, names } = reachOf(whole)
  const others = without - names.length
  return (
    <Stack>
      <Facts>
        <Fact label={<LocaleNotice.To />}>
          <LocaleNotice.ToCount count={byEmail ? to : to + without} />
        </Fact>
      </Facts>
      {byEmail && without > 0 ? (
        <p>
          {names.length > 0 ? <LocaleNotice.Without names={new Intl.ListFormat(around.locale).format(names)} /> : null} {others > 0 ? <LocaleNotice.WithoutOthers count={others} /> : null} <LocaleNotice.WithoutNote />
        </p>
      ) : null}
    </Stack>
  )
}

const Print = ({ code }: { code: string }) => (
  <Button render={<Link href={`/${code}/print`} />} nativeButton={false}>
    <LocaleNotice.Print />
  </Button>
)

/** An email as everybody will have it. */
async function Email({ here: { site, whole }, what, title, drafts = [] }: { here: MeetingHere; what: 'notice' | 'correction'; title: ReactNode; drafts?: readonly Item[] }) {
  const { told } = whole.meeting
  const { subject, html } = await written(site, whole, what, { before: told && { ...told, drafts: drafts.map(({ id }) => id) }, hasPrinted: true })
  return (
    <Section title={title}>
      <Stack tight>
        <p className={type.typeFieldLabel}>
          <LocaleNotice.Subject />
        </p>
        <p>{subject}</p>
      </Stack>
      <Letter title={subject} html={html} />
    </Section>
  )
}

/** Why *Now* is chosen, where it is. */
const NOW = {
  'last-day': { documents: <LocaleNotice.NowLastDay />, usual: <LocaleNotice.NowLastDayUsual /> },
  late: { documents: <LocaleNotice.NowLate />, usual: <LocaleNotice.NowLateUsual /> },
}

/** The day and the time it goes at, as the clock has it where the organization is. Which days there are is for the server to say: a browser would only name the last one, and not why it is that. */
function AtFields({ here: { whole, around }, at }: { here: MeetingHere; at: Wall }) {
  const { timeZone } = whole
  return (
    <DayAndTime>
      <TextField name="day" label={<LocaleNotice.Day />} type="date" defaultValue={at.day} />
      <TextField name="time" label={<LocaleNotice.Time />} note={<LocaleNotice.TimeNote zone={nameOfZone(timeZone, around.locale)} />} type="time" defaultValue={at.time} />
    </DayAndTime>
  )
}
/** A sentence for each thing that can be wrong with that. */
const aboutTimes = async ({ meeting, timeZone }: MeetingHere['whole']) => ({
  'needs-day': await LocaleNotice.NeedsDay.text(),
  'needs-time': await LocaleNotice.NeedsTime.text(),
  'is-past': await LocaleNotice.IsPast.text(),
  'after-it': await LocaleNotice.AfterIt.text(),
  'too-late': await LocaleNotice.TooLate.text({ by: asDate(noticeDueOn(meeting, timeZone)) }),
  'too-late-hour': await LocaleNotice.TooLateHour.text(),
  'too-far': await LocaleNotice.TooFar.text({ days: MOST_AHEAD_DAYS }),
})

/** Where it stood as this was drawn, so that nobody sends one late whose page says that it isn't. */
const Stood = ({ whole: { meeting, timeZone } }: Pick<MeetingHere, 'whole'>) => <input type="hidden" name={STOOD} value={noticeDueIs(meeting, timeZone)} />

/** The question before it goes at once. */
const sure = (here: MeetingHere) => ({
  title: <LocaleNotice.Sure count={reachOf(here.whole).to} />,
  description: (
    <>
      <NotInIt {...here} /> <LocaleNotice.SureNote />
    </>
  ),
  keep: <LocaleNotice.NotNow />,
})

/** When it goes, and the button that has it do that. */
async function When({ here }: { here: MeetingHere }) {
  const { place, whole, on } = here
  const { meeting, timeZone } = whole
  const { code, agendaClosesAt, noticeInDocuments } = meeting
  const offered = offeredFor(meeting, timeZone, new Date(), takenBackOf(whole.mailings).findLast(({ what }) => what === 'notice')?.goesAt)
  const isOpenAfter = agendaClosesAt !== null && agendaClosesAt > new Date()
  return (
    <Section>
      <SendForm
        action={send.bind(null, place, code)}
        on={on}
        says={{ ...(await aboutTimes(whole)), 'is-missing': await LocaleNotice.NotYet.text(), 'late-since': await LocaleNotice.LateSince.text(), 'not-reached': await LocaleNotice.NotScheduled.text(), 'turned-away': await LocaleNotice.TurnedAway.text() }}
        submit={
          <>
            <span className={styles.ifDay}>
              <LocaleNotice.Schedule />
            </span>
            <span className={styles.ifNow}>
              <LocaleNotice.Send />
            </span>
          </>
        }
        sending={
          <>
            <span className={styles.ifDay}>
              <LocaleNotice.Scheduling />
            </span>
            <span className={styles.ifNow}>
              <LocaleNotice.Sending />
            </span>
          </>
        }
        saved={{ of: 'when', says: { day: await LocaleNotice.ScheduledToast.text(), now: await LocaleNotice.SentToast.text() } }}
        besides={<Print code={code} />}
        over={
          <>
            <WhatIsNotInIt here={here} />
            <NotHadBy {...here} />
            <Note>{isOpenAfter ? <LocaleNotice.ClosesOn on={asDate(wallAt(new Date(agendaClosesAt.getTime() - 1), timeZone).day)} /> : <LocaleNotice.Closes />}</Note>
          </>
        }
        ask={{ only: { name: 'when', value: 'now' }, submit: <LocaleNotice.Send />, ...sure(here) }}
      >
        <Stood whole={whole} />
        <RadioField
          name="when"
          label={<LocaleNotice.When />}
          note={offered.now ? <span className={styles.ifNow}>{NOW[offered.now][noticeInDocuments ? 'documents' : 'usual']}</span> : offered.isAsBefore ? <LocaleNotice.WhenHad /> : undefined}
          items={[
            { value: 'day', label: <LocaleNotice.WhenDay /> },
            { value: 'now', label: <LocaleNotice.WhenNow /> },
          ]}
          beside
          defaultValue={offered.now ? 'now' : 'day'}
        />
        <div className={styles.onADay}>
          <AtFields here={here} at={offered.at} />
          <Note>
            <LocaleNotice.LettersNote />
          </Note>
        </div>
      </SendForm>
    </Section>
  )
}

/** One that was scheduled, and doesn't go: whether anybody has it, and whether the service that delivers it knows. */
function TakenBack({ whole }: Pick<MeetingHere, 'whole'>) {
  const those = takenBackOf(whole.mailings).filter(({ lettersMailed }) => lettersMailed > 0)
  const mailed = those.reduce((sum, { lettersMailed }) => sum + lettersMailed, 0)
  const now = saidOf(whole)
  const Mailed = whole.meeting.nobodyOpens ? LocaleNotice.BackMailedStop : those.every(({ said }) => said && otherThan(said, now).length === 0) ? LocaleNotice.BackMailedRight : LocaleNotice.BackMailed
  const isGoing = isGoingBack(whole.mailings)
  if (!isGoing && !isToGoAgain(whole)) return null
  return (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleMeeting.WasTakenBack />} role="note">
      {isGoing ? <LocaleNotice.GoingBack /> : mailed > 0 ? <Mailed count={mailed} /> : <LocaleNotice.BackNobody />}
    </Alert>
  )
}

/** Before it has gone: what it is, to whom, when it goes, and the button that has it do so. Without a service that delivers it there is nothing to schedule: it is printed, and handed out. */
async function ToSend({ here }: { here: MeetingHere }) {
  const { site, place, whole, on } = here
  const { meeting } = whole
  const { code } = meeting
  const missing = missingIn(whole, { asksForWords: await noticeAsksForWords(site, meeting.body as BodyRef, meeting.kind) })
  const byEmail = isDelivered(site)
  return (
    <>
      <Stack>
        <TakenBack whole={whole} />
        <Due whole={whole} />
        <NeverEnough here={here} />
        <LongerFor here={here} />
        <ToPutRight here={here} missing={missing} />
        <Reach whole={whole} around={here.around} isDelivered={byEmail} />
      </Stack>
      {byEmail ? <Email here={here} what="notice" title={<LocaleNotice.Email />} /> : null}
      {!canGo(missing) ? null : byEmail ? (
        <When here={here} />
      ) : (
        <SendForm action={send.bind(null, place, code)} on={on} says={{ 'is-missing': await LocaleNotice.NotYet.text(), 'late-since': await LocaleNotice.LateSince.text() }} submit={<LocaleNotice.Given />} besides={<Print code={code} />} over={<><WhatIsNotInIt here={here} /><Note><LocaleNotice.Closes /></Note></>}>
          <Stood whole={whole} />
        </SendForm>
      )}
    </>
  )
}

const ToLetters = ({ url }: Pick<LettersHere, 'url'>) => (
  <Button size="sm" render={<a href={url} />} nativeButton={false}>
    <LocaleNotice.SeeLetters />
  </Button>
)

/** Once it has a time to go at, until then: when that is, how many letters there are to mail until then, and whatever can still be done about it. */
async function Scheduled({ here }: { here: MeetingHere }) {
  const { place, whole, on } = here
  const { meeting, timeZone } = whole
  const { code, noticeGoesAt } = meeting
  const waits = await lettersHere(here)
  if (!waits) {
    return (
      <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleNotice.BeingScheduledTitle />} role="note">
        <LocaleNotice.BeingScheduled />
      </Alert>
    )
  }
  const { letters, url } = waits
  const left = letters?.toMail
  const about = { 'not-reached': await LocaleNotice.NotReached.text(), 'moved-on': await LocaleMeeting.NoticeMovedOn.text() }
  const later = left === 0 ? <LocaleNotice.SendItNowNoteNoLetters /> : <LocaleNotice.SendItNowNote />
  return (
    <>
      <Stack>
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleMeeting.GoesOut at={{ value: noticeGoesAt!, timeZone }} />} role="note" action={<ToLetters url={url} />}>
          <Letters letters={letters} /> {left === 0 ? null : <LocaleNotice.WaitsMailBy />}
        </Alert>
        <NeverEnough here={here} />
        <LongerFor here={here} />
        <Reach whole={whole} around={here.around} isDelivered />
        <Stack row>
          <Print code={code} />
        </Stack>
      </Stack>
      <Joined here={here} />
      <Section plain>
        <Folded name={<LocaleNotice.ChangeWhen />}>
          <SendForm action={moveIt.bind(null, place, code)} on={on} says={{ ...(await aboutTimes(whole)), ...about }} submit={<LocaleNotice.ChangeWhenButton />} button={{ variant: 'outline' }} saved={await LocaleNotice.ChangeWhenToast.text()} inline>
            <p>
              <LocaleNotice.ChangeWhenNote />
            </p>
            <AtFields here={here} at={wallAt(noticeGoesAt!, timeZone)} />
          </SendForm>
        </Folded>
        <Folded name={<LocaleNotice.SendItNow />}>
          <SendForm
            action={sendNow.bind(null, place, code)}
            on={on}
            says={about}
            submit={<LocaleNotice.SendItNowButton />}
            button={{ variant: 'outline' }}
            saved={await LocaleNotice.SentToast.text()}
            inline
            ask={sure(here)}
          >
            <WhatIsNotInIt here={here} />
            <p>{later}</p>
          </SendForm>
        </Folded>
        <Folded name={<LocaleNotice.TakeBack />}>
          <Stack>
            <p>
              <LocaleMeeting.NoticeBackNote />
            </p>
            <TakeItBack here={here} from="notice" letters={letters} />
          </Stack>
        </Folded>
      </Section>
      <Email here={here} what="notice" title={<LocaleNotice.Email />} />
    </>
  )
}

/** Where the notice is by now. */
async function Went({ here }: { here: MeetingHere }) {
  const { site, whole } = here
  const { meeting, mailings, timeZone } = whole
  const notice = noticeOf(mailings)
  if (!notice && meeting.state === 'cancelled' && isDelivered(site)) return <p><LocaleNotice.NeverWent /></p>
  if (!notice) return meeting.noticedAt ? <p><LocaleNotice.WasGiven at={{ value: meeting.noticedAt, timeZone }} /></p> : null
  if (notice.sentAt) {
    const waits = await lettersHere(here)
    const left = waits?.letters?.toMail ?? 0
    return (
      <>
        <Alert status="success" statusLabel={<Locale.StatusSuccess />} title={<LocaleNotice.WentTitle />} role="note">
          <LocaleNotice.Went at={{ value: notice.sentAt, timeZone }} count={notice.sentTo ?? 0} />
        </Alert>
        {waits && left > 0 ? (
          <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleNotice.LettersLate />} role="note" action={<ToLetters url={waits.url} />}>
            <Letters letters={waits.letters} />
          </Alert>
        ) : null}
      </>
    )
  }
  return null
}

/** What the service that delivers it has not taken, and the button that tries it again at once. */
async function NotSent({ here: { site, place, whole, on } }: { here: MeetingHere }) {
  const { meeting, timeZone } = whole
  const again = isDelivered(site) && meeting.startsAt > new Date() ? <SendForm action={tryIt.bind(null, place, meeting.code)} on={on} submit={<LocaleNotice.TryAgain />} sending={<LocaleNotice.TryingAgain />} button={{ size: 'sm' }} saved={await LocaleNotice.TryAgainToast.text()} inline /> : undefined
  return unsentOf(whole).map((unsent) => <UnsentAlert key={unsent.what} unsent={unsent} meeting={meeting} timeZone={timeZone} action={again} triesAgain={again !== undefined} />)
}

/** Whoever joined once the notice was scheduled, or went. Theirs goes by itself for as long as it waits; after that it is sent from here. */
async function Joined({ here }: { here: MeetingHere }) {
  const { site, place, whole, around, on, can } = here
  const { meeting, attendees, mailings, timeZone } = whole
  const names = namesAt(attendees)
  const inOneLine = async (accounts: readonly (string | null)[]) => {
    const nobodys = await LocaleApp.AMember.text()
    return new Intl.ListFormat(around.locale).format(accounts.map((account) => names.get(account ?? '') ?? nobodys))
  }
  const without = notOn(whole)
  const those = await Promise.all(besidesOf(mailings).map(async (one) => ({ ...one, who: await inOneLine(one.whom ?? []), late: lateFor(meeting, one, timeZone) })))
  if (without.length === 0 && those.length === 0) return null
  const who = await inOneLine(without.map(({ account }) => account))
  const late = lateFor(meeting, { sentAt: null, goesAt: null }, timeZone)
  return (
    <Section title={<LocaleNotice.Joined />}>
      {without.length === 0 ? null : isWaiting(meeting) ? (
        <p>
          <LocaleNotice.NotOnYet names={who} />
        </p>
      ) : (
        <Alert
          status="warning"
          statusLabel={<Locale.StatusWarning />}
          title={<LocaleNotice.NotOnTitle count={without.length} />}
          role="note"
          action={
            can('send-notice') && isDelivered(site) ? (
              <SendForm action={sendToThem.bind(null, place, meeting.code)} on={on} submit={<LocaleNotice.SendToThem />} button={{ size: 'sm' }} saved={await LocaleNotice.SentToThemToast.text()} inline />
            ) : undefined
          }
        >
          <LocaleNotice.NotOn names={who} /> {late ? <LocaleNotice.NotOnLate by={asDate(late)} /> : null}
        </Alert>
      )}
      {those.length === 0 ? null : (
        <Facts>
          {those.map(({ id, who: name, sentAt, late: after }) => (
            <Fact key={id} label={name}>
              {sentAt ? <LocaleNotice.BesidesWent at={{ value: sentAt, timeZone }} /> : isWaiting(meeting) ? <LocaleNotice.BesidesGoes /> : <LocaleNotice.BesidesOnItsWay />}
              {after ? (
                <>
                  , <LocaleNotice.BesidesLate by={asDate(after)} />
                </>
              ) : null}
            </Fact>
          ))}
        </Facts>
      )}
    </Section>
  )
}

const SINCE = { correction: <LocaleNotice.SinceCorrection />, cancellation: <LocaleNotice.SinceCancellation />, reminder: <LocaleNotice.SinceReminder />, minutes: <LocaleNotice.SinceMinutes /> }
/** What else everybody was sent about it. */
function Since({ whole: { mailings, timeZone } }: Pick<MeetingHere, 'whole'>) {
  const those = mailings.flatMap(({ id, what, sentAt, sentTo }) => (what !== 'notice' && what !== 'notice-besides' && sentAt ? [{ id, what, at: sentAt, count: sentTo ?? 0 }] : [])).sort((one, other) => one.at.getTime() - other.at.getTime())
  if (those.length === 0) return null
  return (
    <Section title={<LocaleNotice.Since />}>
      <Facts>
        {those.map(({ id, what, at, count }) => (
          <Fact key={id} label={SINCE[what]}>
            <LocaleNotice.SinceAt at={{ value: at, timeZone }} count={count} />
          </Fact>
        ))}
      </Facts>
    </Section>
  )
}

/** Whether everybody has to have had the words of one of these before the meeting, and it is too late by the documents for new ones. */
const isLateFor = ({ whole: { meeting, timeZone } }: MeetingHere, drafts: readonly Item[]) => decidesAmendments(meeting.body) && noticeDueIs(meeting, timeZone) === 'late' && drafts.some(({ wordForWord }) => wordForWord !== false)

/** Something is not as everybody was told: what, and the email that says so. */
async function ToCorrect({ here, drafts }: { here: MeetingHere; /** Those that have other words by now. */ drafts: readonly Item[] }) {
  const { site, place, whole, around, on } = here
  const { meeting } = whole
  const { code, told } = meeting
  if (!told) return null
  const changed = changedSince(meeting)
  const lines = [...(await whatChanged(told, toldOf(meeting), around, { isSought: meeting.placeIs === 'sought', of: meeting })), ...(await otherWords({ drafts: drafts.map(({ id }) => id) }, { whole, ...around }))]
  const missing = holdingUp(missingIn(whole))
  const isTooLate = isPurposeTooLate(meeting, whole.timeZone)
  const byEmail = isDelivered(site)
  return (
    <>
      <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleNotice.ChangedTitle />} role="note">
        {await inOne(lines, around)}
      </Alert>
      {changed.includes('purpose') ? (
        <Facts>
          <Fact label={<LocaleNotice.PurposeWas />}>{told.purpose}</Fact>
          <Fact label={<LocaleNotice.PurposeIs />}>{meeting.purpose}</Fact>
        </Facts>
      ) : null}
      {isTooLate ? (
        <Alert
          status="warning"
          statusLabel={<Locale.StatusWarning />}
          title={<LocaleNotice.PurposeLateTitle />}
          role="note"
          action={
            <Button size="sm" render={<Link href={`/${code}/change`} />} nativeButton={false}>
              <LocaleNotice.PutRight />
            </Button>
          }
        >
          <LocaleNotice.PurposeLate by={asDate(noticeDueOn(meeting, whole.timeZone))} />
        </Alert>
      ) : changed.includes('startsAt') || changed.includes('purpose') ? (
        <Due whole={whole} />
      ) : null}
      {isLateFor(here, drafts) ? (
        <Note>
          <LocaleNotice.DraftLate by={asDate(noticeDueOn(meeting, whole.timeZone))} />
        </Note>
      ) : null}
      <ToPutRight here={here} missing={missing} />
      {byEmail ? <Email here={here} what="correction" title={<LocaleNotice.Correction />} drafts={drafts} /> : null}
      {missing.length === 0 && !isTooLate ? (
        <SendForm
          action={correct.bind(null, place, code)}
          on={on}
          says={{ 'is-missing': await LocaleNotice.NotYet.text(), 'purpose-too-late': await LocaleNotice.PurposeLateTitle.text() }}
          submit={byEmail ? <LocaleNotice.SendCorrection /> : <LocaleNotice.Given />}
          sending={byEmail ? <LocaleNotice.Sending /> : undefined}
          saved={byEmail ? await LocaleNotice.CorrectionToast.text() : undefined}
          besides={<Print code={code} />}
          over={<Note><LocaleNotice.CorrectionNote /></Note>}
          ask={byEmail ? { title: <LocaleNotice.CorrectionSure count={reachOf(whole).to} />, description: <LocaleNotice.CorrectionNote />, keep: <LocaleNotice.NotNow /> } : undefined}
        />
      ) : null}
    </>
  )
}

/** It is too late for one: an email or a page from before can still lead here. */
const NeverSent = ({ here: { whole: { meeting }, can } }: { here: MeetingHere }) => (
  <Section>
    <p>
      <LocaleNotice.NeverSent /> {meeting.state === 'planned' ? <LocaleNotice.NeverSentNote /> : null}
    </p>
    {meeting.state === 'planned' && can('change') ? (
      <Stack row>
        <Button size="lg" nativeButton={false} render={<Link href={`/${meeting.code}/change`} />}>
          <LocaleMeeting.ChangeDay />
        </Button>
      </Stack>
    ) : null}
  </Section>
)

/** The notice of a meeting: the email as it will be and to whom, before it goes; and what became of it after that. */
export default async function NoticePage(props: Props) {
  const here = await meetingHere(props, '/notice')
  const { site, whole, name, who, can } = here
  const { meeting } = whole
  if (!keeps(who, meeting)) notFound()
  const isSent = meeting.noticedAt !== null
  const isSet = isWaiting(meeting)
  const isNever = !isSent && !isSet && !can('send-notice')
  const drafts = can('send-notice') && meeting.state === 'noticed' ? await inOtherWordsNow(site, meeting.code, whole.items) : []
  const isChanged = can('send-notice') && (changedSince(meeting).length > 0 || drafts.length > 0)
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }]} title={isSent || isSet || isNever ? <LocaleNotice.TitleSent /> : <LocaleNotice.Title />} lede={isSent || isSet || isNever ? undefined : isDelivered(site) ? <LocaleNotice.Lede /> : <LocaleNotice.LedePrinted />}>
      {isSent ? (
        <>
          <Stack>
            <Went here={here} />
            <NotSent here={here} />
            <Reach whole={whole} around={here.around} isDelivered={isDelivered(site)} />
          </Stack>
          <Joined here={here} />
          {isChanged ? <ToCorrect here={here} drafts={drafts} /> : null}
          <Since whole={whole} />
          {isChanged ? null : (
            <Stack row>
              <Print code={meeting.code} />
            </Stack>
          )}
        </>
      ) : isSet ? (
        <Scheduled here={here} />
      ) : isNever ? (
        <NeverSent here={here} />
      ) : (
        <ToSend here={here} />
      )}
    </Page>
  )
}
