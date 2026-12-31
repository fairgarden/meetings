import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { AddToCalendar } from '@fairgarden/design/data/event-calendar'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Badge } from '@fairgarden/design/feedback/badge'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { lookOver, toBeTold } from '@fairgarden/meetings/lib/ballots/telling'
import { isNothing } from '@fairgarden/meetings/lib/ballots/told'
import { db } from '@fairgarden/meetings/lib/db'
import { href } from '@fairgarden/meetings/lib/href'
import { calendarEntry, inSentence, nameOfWho, placeInWords, whenOf } from '@fairgarden/meetings/lib/in-words'
import { isWithoutNotice } from '@fairgarden/meetings/lib/joined-since'
import { isToCome, purposeOf } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { changesOf, lastsOf } from '@fairgarden/meetings/lib/meetings'
import { isApproved } from '@fairgarden/meetings/lib/minutes/approving'
import { minutesDueOn, minutesRules } from '@fairgarden/meetings/lib/minutes/due'
import { draftsSent } from '@fairgarden/meetings/lib/minutes/keeping'
import { lettersHere } from '@fairgarden/meetings/lib/notice-here'
import { isDelivered, reachOf, stepsBefore, type Step } from '@fairgarden/meetings/lib/notices'
import { namesOf } from '@fairgarden/meetings/lib/people'
import { isPlaceOpen, openersOf } from '@fairgarden/meetings/lib/placing'
import { noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { isAgendaOpen, keeps } from '@fairgarden/meetings/lib/rights'
import { serviceUrl } from '@fairgarden/meetings/lib/services'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { opensIt } from '@fairgarden/meetings/lib/usable'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { unsentOf } from '@fairgarden/meetings/lib/unsent'
import { isGoingBack, isWaiting, noticeOf } from '@fairgarden/meetings/lib/waiting-notice'
import { Locale } from '../../_locales'
import { DecidedAbout } from '../../_told/DecidedAbout'
import { StandsThere } from '../../_told/StandsThere'
import { Locale as LocaleMeeting } from './_locales'
import { OpenAtHome } from './_election/OpenAtHome'
import { Agenda, LeftBefore, Waiting } from './_ui/Agenda'
import { Changes } from './_ui/Changes'
import { Decided } from './_ui/Decided'
import { Coming } from './_ui/Coming'
import { NeverEnough } from './_ui/NeverEnough'
import { Letters } from './_ui/NoticeStands'
import { Status } from './_ui/Status'
import { Told } from './_ui/Told'
import { AboutUnsent, UnsentAlert } from './_ui/Unsent'
import { Where } from './_ui/Where'
import styles from './_ui/meeting.module.css'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props)

/** What is said of a step beside its name: nothing of one that is simply still to do. */
const IS = {
  'to-do': null,
  done: (
    <Badge status="success">
      <LocaleMeeting.StateDone />
    </Badge>
  ),
  late: (
    <Badge status="warning">
      <LocaleMeeting.StateLate />
    </Badge>
  ),
  set: (
    <Badge status="info">
      <LocaleMeeting.StateSet />
    </Badge>
  ),
  unsent: (
    <Badge status="warning">
      <LocaleMeeting.StateUnsent />
    </Badge>
  ),
}

/** What is left to do before it, in order, each a link to where that is done. */
async function Before({ here }: { here: MeetingHere }) {
  const { site, whole } = here
  const { meeting, at, items, mailings, timeZone } = whole
  const notice = noticeOf(mailings)
  const waits = await lettersHere(here)
  const letters = waits?.letters
  const on = items.filter(({ state }) => state === 'on')
  const minutes = on.reduce((sum, item) => sum + (item.minutes ?? 0), 0)
  const asked = items.filter(({ state }) => state === 'asked').length
  const sent = notice?.sentAt ? notice : undefined
  // Whoever has no account gets it on paper or not at all.
  const byHand = isDelivered(site) && (isWaiting(meeting) || meeting.state === 'noticed') ? reachOf(whole).without : 0
  const by = asDate(noticeDueOn(meeting, timeZone))
  // Past what is usual alone there is no day to name: nothing is late.
  const isAny = noticeDueIs(meeting, timeZone) === 'past-usual'
  const unsent = unsentOf(whole)
  const aboutUnsent = (which: Step['what']): ReactNode => {
    const its = unsent.find(({ what }) => what === which)
    return its ? <AboutUnsent unsent={its} meeting={meeting} timeZone={timeZone} /> : null
  }
  const aboutNotice = ({ is }: Step): ReactNode => {
    if (is === 'unsent') return aboutUnsent('notice')
    if (is === 'set') return <LocaleMeeting.GoesOut at={{ value: meeting.noticeGoesAt!, timeZone }} />
    if (is === 'late') return <LocaleMeeting.StepNoticeLate by={by} />
    if (is === 'to-do') return isAny ? <LocaleMeeting.StepNoticeAny /> : <LocaleMeeting.StepNoticeBy by={by} />
    return sent ? <LocaleMeeting.StepSentNote at={{ value: sent.sentAt!, timeZone }} count={sent.sentTo ?? 0} /> : <LocaleMeeting.StepGivenNote at={{ value: meeting.noticedAt!, timeZone }} />
  }
  const mailBy = notice?.goesAt && asDate(wallAt(notice.goesAt, timeZone).day)
  const steps: Record<Step['what'], { to: string; title: ReactNode; note?: (step: Step) => ReactNode }> = {
    opens: {
      to: 'place',
      title: <LocaleMeeting.StepOpens place={at ? inSentence(at.name, here.around) : ''} />,
      note: ({ is }) => (meeting.state === 'noticed' ? <LocaleMeeting.StepOpensTold /> : is === 'late' ? <LocaleMeeting.StepOpensLate by={by} /> : isAny ? <LocaleMeeting.StepOpensAny /> : <LocaleMeeting.StepOpensBy by={by} />),
    },
    again: { to: 'notice', title: <LocaleMeeting.StepAgain />, note: ({ is }) => (is === 'late' ? <LocaleMeeting.StepAgainLate by={by} /> : isAny ? <LocaleMeeting.StepAgainAny /> : <LocaleMeeting.StepAgainNote by={by} />) },
    where: { to: 'change', title: <LocaleMeeting.StepWhere />, note: () => <LocaleMeeting.StepWhereNote /> },
    place: {
      to: 'place',
      title: <LocaleMeeting.StepPlace />,
      note: ({ is }) => (is === 'done' ? <LocaleMeeting.StepPlaceDone place={at?.name ?? ''} /> : is === 'late' ? <LocaleMeeting.StepPlaceLate by={by} /> : isAny ? <LocaleMeeting.StepPlaceAny /> : <LocaleMeeting.StepPlaceBy by={by} />),
    },
    purpose: { to: 'change', title: <LocaleMeeting.StepPurpose /> },
    runs: { to: 'change', title: <LocaleMeeting.StepRuns />, note: () => <LocaleMeeting.StepRunsNote /> },
    agenda: { to: 'agenda', title: <LocaleMeeting.StepAgenda />, note: () => (minutes > 0 ? <LocaleMeeting.StepAgendaTime count={on.length} minutes={minutes} lasts={lastsOf(meeting)} /> : <LocaleMeeting.StepAgendaNote count={on.length} />) },
    waiting: { to: 'agenda', title: <LocaleMeeting.StepWaiting />, note: () => <LocaleMeeting.StepWaitingNote count={asked} /> },
    notice: { to: 'notice', title: <LocaleMeeting.StepNotice />, note: aboutNotice },
    letters: {
      to: 'notice',
      title: <LocaleMeeting.StepLetters />,
      note: ({ is }) => (
        <>
          {is === 'done' || !mailBy ? null : is === 'late' ? <LocaleMeeting.StepLettersLate by={mailBy} /> : <LocaleMeeting.StepLettersBy by={mailBy} />} <Letters letters={letters} />
        </>
      ),
    },
    correction: { to: 'notice', title: <LocaleMeeting.StepCorrection />, note: ({ is }) => (is === 'unsent' ? aboutUnsent('correction') : <LocaleMeeting.StepCorrectionNote />) },
    print: byHand > 0 ? { to: 'print', title: <LocaleMeeting.StepPrintNotice />, note: () => <LocaleMeeting.StepPrintNoticeNote count={byHand} /> } : { to: 'print', title: <LocaleMeeting.StepPrint />, note: () => <LocaleMeeting.StepPrintNote /> },
  }
  const left = stepsBefore(whole, letters)
  return left.length === 0 ? null : (
    <Section title={<LocaleMeeting.Before />}>
      <IndexRows kind="ranked">
        <RowsList>
          {left.map((step, nth) => {
            const { to, title, note } = steps[step.what]
            return (
              <IndexRow key={step.what} rank={nth + 1}>
                <IndexRowTitle render={<h3 />}>
                  {/* They are printed, and ticked off, at the service that delivers it. */}
                  {step.what === 'letters' && waits ? <RowLink away={waits.url}>{title}</RowLink> : <RowLink href={`/${meeting.code}/${to}`}>{title}</RowLink>} {step.what === 'print' ? null : IS[step.is]}
                </IndexRowTitle>
                {note ? <IndexRowMeta>{note(step)}</IndexRowMeta> : null}
              </IndexRow>
            )
          })}
        </RowsList>
      </IndexRows>
      <Note>
        <LocaleMeeting.BeforeLede />
      </Note>
    </Section>
  )
}

/** To somebody who can open the place, and to nobody else: so that they say early that they can't come. */
async function YouOpenIt({ here: { who, whole, around } }: { here: MeetingHere }) {
  const { meeting, at, attendees } = whole
  const opens = at && opensIt({ openers: await openersOf(await db(), meeting.tenant, at.id) }, who.sub, { people: attendees, isKnown: true })
  if (!at || !opens) return null
  const place = inSentence(at.name, around)
  return <p>{opens.alone ? <LocaleApp.OpensAlone place={place} /> : <LocaleApp.OpensToo place={place} />}</p>
}

/** The way in, from an hour before it begins, and for whoever keeps it the way to hold it: also on a later day, where nobody opened it on its own. */
function AtIt({ here: { whole, can } }: { here: MeetingHere }) {
  const { code, state, startsAt, endsAt } = whole.meeting
  if (!can('join') && state !== 'gathering' && state !== 'inSession') return null
  const now = new Date()
  if (isToCome(state) && endsAt < now) {
    return can('keep') ? (
      <Section title={<LocaleMeeting.NeverOpened />}>
        <p>
          <LocaleMeeting.NeverOpenedNote />
        </p>
        <Stack row>
          <Button size="lg" nativeButton={false} render={<Link href={`/${code}/keep`} />}>
            <Locale.HoldIt />
          </Button>
          <Button size="lg" nativeButton={false} render={<Link href={`/${code}/change`} />}>
            <LocaleMeeting.ChangeDay />
          </Button>
        </Stack>
      </Section>
    ) : null
  }
  return (
    <Section title={!isToCome(state) ? <LocaleMeeting.BeingHeld /> : startsAt > now ? <LocaleMeeting.OpensSoon /> : <LocaleMeeting.OpensNow />}>
      <Stack row>
        {can('keep') ? (
          <Button variant="solid" size="lg" nativeButton={false} render={<Link href={`/${code}/keep`} />}>
            <Locale.HoldIt />
          </Button>
        ) : null}
        <Button variant={can('keep') ? 'text' : 'solid'} size="lg" nativeButton={false} render={<Link href={`/${code}/live`} />}>
          <Locale.OpenMeeting />
        </Button>
        <Button size="lg" variant="text" nativeButton={false} render={<Link href={`/${code}/screen`} />}>
          <LocaleMeeting.SeeScreen />
        </Button>
      </Stack>
    </Section>
  )
}

/** What there is to know of the place before somebody goes there, and the way to where it is booked for whoever does that. */
async function ThePlace({ here: { whole, can, around } }: { here: MeetingHere }) {
  const { meeting, at } = whole
  const isOpen = isPlaceOpen(meeting)
  const books = can('book')
  if (!isToCome(meeting.state) || (!at && !isOpen)) return null
  const about = at ? await placeInWords(at, around) : []
  return (
    <Section title={<LocaleMeeting.ThePlace />}>
      {at ? (
        <>
          <Facts>
            {about.map(({ label, value, isText }) =>
              isText ? null : (
                <Fact key={label} label={label}>
                  {value}
                </Fact>
              )
            )}
          </Facts>
          {about.map(({ label, value, isText }) => (isText ? <Told key={label} label={label} what={value} /> : null))}
        </>
      ) : (
        <p>
          <LocaleMeeting.ThePlaceSought />
        </p>
      )}
      {books && meeting.nobodyOpens ? (
        <p>
          <LocaleMeeting.NobodyOpens />
        </p>
      ) : null}
      {books ? (
        <Stack row>
          <Button render={<Link href={`/${meeting.code}/place`} />} nativeButton={false}>
            {isOpen ? <LocaleMeeting.BookThePlace /> : meeting.placeIs === 'booked' ? <LocaleMeeting.SeeBooking /> : <LocaleApp.SeeThePlace />}
          </Button>
        </Stack>
      ) : null}
    </Section>
  )
}

/** Who runs it, and how many are at it. */
function Runs({ here: { whole, around }, isKept }: { here: MeetingHere; isKept: boolean }) {
  const { meeting, attendees } = whole
  const { timeZone, names } = around
  const called = (account: string | null) => (account === null ? <LocaleMeeting.NobodyYet /> : (names.get(account) ?? <LocaleApp.AMember />))
  const cannot = attendees.filter(({ said }) => said === 'cannot')
  return (
    <Section title={<LocaleMeeting.People />}>
      <Facts>
        <Fact label={<LocaleMeeting.Chair />}>{called(meeting.chair)}</Fact>
        <Fact label={<LocaleMeeting.Secretary />}>{called(meeting.secretary)}</Fact>
        <Fact label={<LocaleMeeting.Invited />}>
          <LocaleMeeting.InvitedCount count={attendees.length + meeting.withoutAccount} />
        </Fact>
        <Fact label={<LocaleMeeting.Notice />}>{unsentOf(whole).some(({ what }) => what === 'notice') ? <LocaleMeeting.NoticeNotYet /> : meeting.noticedAt ? <LocaleMeeting.NoticeWent at={{ value: noticeOf(whole.mailings)?.sentAt ?? meeting.noticedAt, timeZone }} /> : isWaiting(meeting) ? <LocaleMeeting.NoticeGoes at={{ value: meeting.noticeGoesAt!, timeZone }} /> : <LocaleMeeting.NoticeNotYet />}</Fact>
      </Facts>
      {isKept ? (
        <Folded name={<LocaleMeeting.CannotCome />}>
          {cannot.length === 0 ? (
            <p>
              <LocaleMeeting.CannotComeNone />
            </p>
          ) : (
            <IndexRows kind="article">
              <RowsList>
                {cannot.map(({ id, name, reason }) => (
                  <IndexRow key={id}>
                    <IndexRowTitle render={<h3 />}>{name ?? <LocaleApp.AMember />}</IndexRowTitle>
                    <IndexRowMeta>{reason ?? <LocaleMeeting.NoReason />}</IndexRowMeta>
                  </IndexRow>
                ))}
              </RowsList>
            </IndexRows>
          )}
        </Folded>
      ) : null}
    </Section>
  )
}

/** An entry for whatever calendar they have. Without JavaScript it is the file, which every one of them takes. */
async function ToCalendar({ here: { site, place, whole, around } }: { here: MeetingHere }) {
  const { meeting } = whole
  return (
    <>
      <span className={styles.scripted}>
        <AddToCalendar
          event={await calendarEntry(meeting, around, `${site.url}/${meeting.code}`)}
          label={<LocaleMeeting.AddToCalendar />}
          googleLabel={<LocaleApp.CalendarGoogle />}
          outlookLabel={<LocaleApp.CalendarOutlook />}
          fileLabel={<LocaleApp.CalendarFile />}
        />
      </span>
      <noscript>
        <TextLink href={href(`/calendar/${meeting.code}.ics`, place)}>
          <LocaleMeeting.AddToCalendar />
        </TextLink>
      </noscript>
    </>
  )
}

/** The minutes of one that is over: where they are read, and for whoever writes them where that is, and by when. */
async function TheMinutes({ here: { site, whole, can } }: { here: MeetingHere }) {
  const { meeting, timeZone } = whole
  const { code } = meeting
  const [approved, last, { due }] = await Promise.all([isApproved(await db(), site.tenant, code), draftsSent(site.tenant, code).then((all) => all.at(-1)), minutesRules(site)])
  const writes = can('write-minutes') && !approved
  const dueOn = due === null || last || approved ? null : asDate(minutesDueOn(meeting, due, timeZone))
  const isThere = approved || last !== undefined
  return (
    <Section title={<LocaleMeeting.TheMinutes />}>
      <p>{approved ? <LocaleMeeting.MinutesAreApproved /> : last ? <LocaleMeeting.MinutesWereSent at={{ value: last.madeAt, timeZone }} /> : writes ? <LocaleMeeting.MinutesToWrite /> : <LocaleMeeting.MinutesNotYet />}{writes && dueOn ? <> <LocaleMeeting.MinutesDueBy by={dueOn} /></> : null}</p>
      {isThere || writes ? (
        <Stack row>
          {isThere ? (
            <Button variant="solid" nativeButton={false} render={<Link href={`/${code}/minutes`} />}>
              <LocaleApp.MinutesOpen />
            </Button>
          ) : null}
          {writes ? (
            <Button variant={isThere ? 'outline' : 'solid'} nativeButton={false} render={<Link href={`/${code}/minutes/edit`} />}>
              {isThere ? <LocaleMeeting.MinutesGoOn /> : <LocaleMeeting.MinutesWrite />}
            </Button>
          ) : null}
        </Stack>
      ) : null}
    </Section>
  )
}

/** Who does what by what it decided; and for whoever keeps the meeting, whether the other apps have it. */
async function FromNowOn({ here: { site, whole, around }, isKept }: { here: MeetingHere; isKept: boolean }) {
  const decided = await lookOver(site, whole.meeting.code)
  const all = decided.all.filter(({ spec }) => isKept || !isNothing(spec))
  if (all.length === 0) return null
  return (
    <Section title={<LocaleMeeting.FromNowOn />}>
      <DecidedAbout decided={{ ...decided, all }} around={around} members={serviceUrl(site, 'members')} isKept={isKept} />
      {isKept && toBeTold(decided).length > 0 ? (
        <Stack row>
          <Button variant="solid" nativeButton={false} render={<Link href={`/${whole.meeting.code}/keep`} />}>
            <LocaleMeeting.LookItOver />
          </Button>
        </Stack>
      ) : null}
    </Section>
  )
}

/** One meeting: when and where, what it is about, and what there is to do before it. */
export default async function MeetingPage(props: Props) {
  const here = await meetingHere(props)
  const { site, place, who, whole, name, mine, can, around, on } = here
  const { meeting, items } = whole
  const { code, joinUrl, state } = meeting
  const { locale, timeZone } = around
  const isKept = keeps(who, meeting)
  const unsent = unsentOf(whole)
  const isPlanned = can('change') || state === 'planned' || state === 'noticed'
  const changes = isKept ? await changesOf(site.tenant, code) : []
  const nobody = changes.length > 0 ? await namesOf(site.tenant, changes.map(({ by }) => by)) : new Map<string, string>()
  const isOpen = isAgendaOpen(meeting, new Date())
  const hasAny = items.some((item) => item.state === 'on')
  const until = meeting.agendaClosesAt && asDate(wallAt(new Date(meeting.agendaClosesAt.getTime() - 1), timeZone).day)
  return (
    <Page
      trail={[{ label: <Locale.Meetings />, href: '/' }]}
      eyebrow={nameOfWho(meeting.body, meeting.bodyName, { locale })}
      title={name}
      status={<Status meeting={meeting} unsent={unsent} />}
      facts={
        <>
          <RecordHeaderFact label={<Locale.When />}>
            <time dateTime={meeting.startsAt.toISOString()}>{whenOf(meeting, { locale, timeZone })}</time>
          </RecordHeaderFact>
          <RecordHeaderFact label={<Locale.Where />}><Where meeting={meeting} /></RecordHeaderFact>
          {joinUrl && isPlanned ? (
            <RecordHeaderFact label={<LocaleMeeting.Call />}>
              <TextLink href={joinUrl} rel="noreferrer" target="_blank">
                <Locale.Join />
              </TextLink>
            </RecordHeaderFact>
          ) : null}
        </>
      }
      actions={
        can('change') ? (
          <Button render={<Link href={`/${code}/change`} />} nativeButton={false}>
            <LocaleMeeting.ChangeMeeting />
          </Button>
        ) : undefined
      }
    >
      {state === 'cancelled' ? (
        <Alert status="danger" statusLabel={<Locale.StateCancelled />} title={<LocaleMeeting.CancelledTitle />} role="note">
          {meeting.cancelledBecause} {meeting.kind !== 'special' && hasAny ? <LocaleMeeting.CancelledCarried /> : null}
        </Alert>
      ) : null}
      {state === 'cancelled' && isKept && isGoingBack(whole.mailings) ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleMeeting.UnsentBackTitle />} role="note">
          <LocaleMeeting.UnsentBack />
        </Alert>
      ) : null}
      {state === 'cancelled' && isKept
        ? unsent.flatMap((one) =>
            one.what === 'cancellation' ? (
              <UnsentAlert
                key={one.what}
                unsent={one}
                meeting={meeting}
                timeZone={timeZone}
                action={
                  <Button size="sm" render={<Link href={`/${code}/notice`} />} nativeButton={false}>
                    <LocaleMeeting.UnsentSee />
                  </Button>
                }
              />
            ) : (
              []
            )
          )
        : null}
      {meeting.kind === 'special' && meeting.purpose ? (
        <Section title={<LocaleMeeting.Purpose />}>
          <p>{purposeOf(meeting)}</p>
          <Note>
            <LocaleMeeting.PurposeNote />
          </Note>
          {isKept && purposeOf(meeting) !== meeting.purpose ? (
            <Note>
              <LocaleMeeting.PurposeToCome purpose={meeting.purpose ?? ''} />
            </Note>
          ) : null}
        </Section>
      ) : null}
      <NeverEnough here={here} />
      <AtIt here={here} />
      {isKept ? <StandsThere site={site} code={code} items={items} around={around} /> : null}
      {state === 'adjourned' ? <TheMinutes here={here} /> : null}
      {state === 'adjourned' ? <Decided here={here} /> : null}
      {state === 'adjourned' ? <FromNowOn here={here} isKept={isKept} /> : null}
      {isKept && isPlanned ? <Before here={here} /> : null}
      {can('answer') ? (
        <Section title={<LocaleMeeting.Coming />}>
          <YouOpenIt here={here} />
          {(await isWithoutNotice(meeting, here.who.sub)) ? (
            <p>
              <LocaleMeeting.JoinedSince />
            </p>
          ) : null}
          <Coming code={code} place={place} on={on} mine={mine} />
          <OpenAtHome site={site} meeting={meeting} sub={who.sub} reading={around} />
          <Stack row>
            <ToCalendar here={here} />
            <Button variant="text" render={<Link href="/reminders" />} nativeButton={false}>
              <LocaleMeeting.ChangeReminders />
            </Button>
          </Stack>
        </Section>
      ) : null}
      <ThePlace here={here} />
      {state === 'cancelled' && !hasAny ? null : (
        <Section title={<LocaleMeeting.Agenda />}>
          {hasAny ? (
            <Agenda here={here} />
          ) : (
            <>
              <Empty title={<LocaleMeeting.AgendaEmpty />}>{can('ask') ? <LocaleMeeting.AgendaEmptyNote /> : null}</Empty>
              <LeftBefore here={here} />
            </>
          )}
          <Waiting here={here} />
          {can('ask') || can('order') ? (
            <Stack>
              {can('ask') ? <Note>{!isOpen ? isWaiting(meeting) ? <LocaleMeeting.AgendaClosedWaits at={{ value: meeting.noticeGoesAt!, timeZone }} /> : <LocaleMeeting.AgendaClosed /> : until ? <LocaleMeeting.AgendaOpenUntil until={until} /> : <LocaleMeeting.AgendaOpen />} <LocaleMeeting.AgendaMayMove /></Note> : null}
              <Stack row>
                {can('ask') ? (
                  <Button variant="solid" render={<Link href={`/${code}/add`} />} nativeButton={false}>
                    <Locale.AddToAgenda />
                  </Button>
                ) : null}
                {can('order') ? (
                  <Button render={<Link href={`/${code}/agenda`} />} nativeButton={false}>
                    <LocaleMeeting.ChangeAgenda />
                  </Button>
                ) : null}
                <Button variant="text" render={<Link href={`/${code}/print`} />} nativeButton={false}>
                  <LocaleMeeting.Print />
                </Button>
              </Stack>
            </Stack>
          ) : null}
        </Section>
      )}
      <Runs here={here} isKept={isKept} />
      {isKept ? (
        <Folded name={<LocaleMeeting.Changes />}>
          <Changes changes={changes} around={around} names={new Map([...nobody, ...around.names])} />
        </Folded>
      ) : null}
    </Page>
  )
}
