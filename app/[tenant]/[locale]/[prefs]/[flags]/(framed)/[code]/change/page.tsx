import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { FormRow } from '@fairgarden/design/forms/form'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { MOST } from '@fairgarden/meetings/lib/meeting-forms'
import { isToCome, purposeOf } from '@fairgarden/meetings/lib/kinds'
import { lastsOf } from '@fairgarden/meetings/lib/meetings'
import { nextAfter } from '@fairgarden/meetings/lib/minutes/keeping'
import { lettersHere } from '@fairgarden/meetings/lib/notice-here'
import { wasTold } from '@fairgarden/meetings/lib/notices'
import { noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { ChecksField, RadioField, Sure, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { NameField } from '@fairgarden/meetings/lib/ui/NameField'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import { Locale } from '../../../_locales'
import { lengthsWith } from '../../new/_ui/lengths'
import { WhereField } from '../../new/_ui/WhereField'
import { Locale as LocaleMeeting } from '../_locales'
import { NoticeStands } from '../_ui/NoticeStands'
import { LocaleChange } from './_locales'
import { cancel, change, expect, expectNoMore } from './actions'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleChange.Title.text())

/** What it means to change what everybody was told that a meeting is called for: they need a new notice, until when, and that the old one holds until then. */
function PurposeSays({ whole: { meeting, timeZone } }: Pick<MeetingHere, 'whole'>) {
  if (meeting.state !== 'noticed') return <Locale.PurposeNote />
  const was = purposeOf(meeting)
  const by = asDate(noticeDueOn(meeting, timeZone))
  const is = noticeDueIs(meeting, timeZone)
  if (was === null || was === meeting.purpose)
    return (
      <>
        <LocaleChange.PurposeTold /> {is === 'late' ? <LocaleChange.PurposeOver by={by} /> : meeting.noticeInDocuments ? <LocaleChange.PurposeBy by={by} /> : <LocaleChange.PurposeAny />}
      </>
    )
  return (
    <>
      <LocaleChange.PurposeWas was={ended(was)} /> {is === 'late' ? <LocaleChange.PurposeWasOver by={by} /> : meeting.noticeInDocuments ? <LocaleChange.PurposeWasBy by={by} /> : <LocaleChange.PurposeWasAny />}
    </>
  )
}

/** When and where, what it is called, and who runs it. */
async function Details({ here: { site, place, who, whole, around, on } }: { here: MeetingHere }) {
  const { meeting, attendees, timeZone } = whole
  const { code, body, bodyName, kind } = meeting
  const { locale, names } = around
  const { day, time } = wallAt(meeting.startsAt, timeZone)
  const lasts = lastsOf(meeting)
  const [called, somebody] = await Promise.all([nameOfMeeting({ title: null, body, bodyName, kind }, { locale }), LocaleApp.AMember.text()])
  const those = attendees.flatMap(({ account, name }) => (account && name ? [name] : []))
  const whose = (account: string | null) => (account === null ? '' : (names.get(account) ?? somebody))
  const words = { clear: await LocaleChange.Clear.text(), show: await LocaleChange.ShowNames.text(), none: await LocaleChange.NoSuchName.text() }
  const says = {
    'needs-purpose': await LocaleChange.NeedsPurpose.text(),
    'needs-day': await Locale.NeedsDay.text(),
    'needs-time': await Locale.NeedsTime.text(),
    'is-past': await Locale.IsPast.text(),
    'not-a-link': await Locale.NotALink.text(),
    'not-there': await LocaleChange.NotThere.text(),
    'not-for-this': await Locale.WhereNotForThis.text(),
    'nobody-to-open-it': await Locale.WhereNobodyOpens.text(),
  }
  const runs = (part: 'chair' | 'secretary', label: ReactNode, note: ReactNode) => <NameField name={part} label={label} note={note} names={those} defaultValue={whose(meeting[part])} words={words} />
  return (
    <SendForm
      action={change.bind(null, place, code)}
      on={on}
      says={says}
      submit={<LocaleMeeting.Save />}
      over={
        meeting.state === 'noticed' ? (
          <Note>
            <LocaleChange.Tells />
          </Note>
        ) : null
      }
    >
      {kind === 'special' ? <TextField name="purpose" label={<Locale.Purpose />} note={<PurposeSays whole={whole} />} lines={3} most={MOST.purpose} defaultValue={meeting.purpose} /> : null}
      <FormRow>
        <TextField name="day" label={<Locale.Day />} type="date" defaultValue={day} />
        <TextField name="time" label={<Locale.Time />} type="time" defaultValue={time} />
      </FormRow>
      <RadioField name="lasts" label={<Locale.Lasts />} beside defaultValue={String(lasts)} items={await lengthsWith(lasts)} />
      <WhereField site={site} who={who} body={body} locale={locale} now={meeting} />
      <TextField name="link" label={<Locale.Link />} note={<Locale.LinkNote />} optional type="url" most={MOST.link} defaultValue={meeting.joinUrl} />
      <TextField name="title" label={<Locale.Name />} note={<Locale.NameNote name={called} />} optional most={MOST.title} defaultValue={meeting.title} />
      {runs('chair', <LocaleMeeting.Chair />, <LocaleChange.ChairNote />)}
      {runs('secretary', <LocaleMeeting.Secretary />, <LocaleChange.SecretaryNote />)}
      <Sure name="all-the-same">
        <Locale.OutOfSeasonYes />
      </Sure>
      {meeting.state === 'noticed' ? (
        <>
          <Sure name="tell" orElse="late">
            <LocaleChange.TellYes />
          </Sure>
          <Sure name="late" orElse="tell">
            <LocaleChange.LateYes />
          </Sure>
        </>
      ) : null}
    </SendForm>
  )
}

/** Whoever is expected and has no account, by their names. */
async function People({ here: { place, whole, on } }: { here: MeetingHere }) {
  const { meeting, attendees } = whole
  const { code } = meeting
  const those = attendees.filter(({ account }) => account === null)
  const [added, needsName, sameName] = await Promise.all([LocaleChange.Added.text(), LocaleChange.NeedsName.text(), Locale.SameName.text()])
  const removed = await Promise.all(those.map(({ name }) => LocaleChange.Removed.text({ name: name ?? '' })))
  return (
    <Folded name={<LocaleChange.People />} isOpen={those.length > 0}>
      <Stack>
        <p>
          <LocaleChange.PeopleLede />
        </p>
        {those.length > 0 ? (
          <IndexRows kind="article">
            <RowsList>
              {those.map(({ id, name, votes }, nth) => (
                <IndexRow key={id}>
                  <IndexRowTitle render={<h3 />}>{name}</IndexRowTitle>
                  <IndexRowMeta>{votes ? <LocaleChange.HasVote /> : <LocaleChange.DoesNotVote />}</IndexRowMeta>
                  <SendForm action={expectNoMore.bind(null, place, code, id)} on={on} inline submit={<LocaleChange.Remove />} saved={removed[nth]} button={{ variant: 'outline', size: 'sm', destructive: true }} />
                </IndexRow>
              ))}
            </RowsList>
          </IndexRows>
        ) : null}
        {/* Afresh once somebody was added. */}
        <SendForm key={those.map(({ id }) => id).join()} action={expect.bind(null, place, code)} on={on} says={{ 'needs-name': needsName, 'same-name': sameName }} submit={<LocaleChange.Add />} saved={added} button={{ variant: 'outline' }} inline>
          <TextField name="name" label={<LocaleChange.Name />} most={MOST.name} />
          <ChecksField name="votes" label={<LocaleChange.Votes />} items={[{ value: 'yes', label: <LocaleChange.VotesYes /> }]} />
          <Sure name="another">
            <Locale.SameNameAnother />
          </Sure>
        </SendForm>
      </Stack>
    </Folded>
  )
}

/** Call it off, and say why. */
async function Cancel({ here }: { here: MeetingHere }) {
  const { place, whole, on, site } = here
  const { meeting, items, timeZone } = whole
  const isCarried = meeting.kind !== 'special' && items.some(({ state }) => state === 'on')
  const next = isCarried ? await nextAfter(site.tenant, meeting) : undefined
  const date = next && isToCome(next.state) ? { value: next.startsAt, timeZone } : undefined
  // Somebody can have a letter of a notice that waits. Where that can't be looked up, both are said.
  const letters = isWaiting(meeting) ? (await lettersHere(here))?.letters : undefined
  const told =
    wasTold(whole) || (letters && letters.mailed > 0) ? (
      <LocaleChange.CancelTold />
    ) : isWaiting(meeting) ? (
      letters ? (
        <LocaleChange.CancelWaits />
      ) : (
        <LocaleChange.CancelWaitsLetters />
      )
    ) : (
      <LocaleChange.CancelUntold />
    )
  return (
    <Folded name={<LocaleChange.Cancel />}>
      <SendForm
        action={cancel.bind(null, place, meeting.code)}
        on={on}
        submit={<LocaleChange.CancelButton />}
        button={{ variant: 'solid', destructive: true }}
        over={
          <Note>
            <LocaleChange.CancelSureNote />
          </Note>
        }
        ask={{ title: <LocaleChange.CancelSure />, description: <>{told} <LocaleChange.CancelSureNote /></>, keep: <LocaleChange.Keep />, status: 'danger' }}
      >
        <p>
          {told} {!isCarried ? null : !date ? <LocaleChange.CancelCarried /> : next!.noticedAt ? <LocaleChange.CancelCarriedNoticed date={date} /> : <LocaleChange.CancelCarriedTo date={date} />}
        </p>
        <TextField name="because" label={<LocaleChange.Because />} note={<LocaleChange.BecauseNote />} optional lines={2} most={MOST.because} />
      </SendForm>
    </Folded>
  )
}

/** Change what a meeting is, or call it off. */
export default async function ChangePage(props: Props) {
  const here = await meetingHere(props, '/change')
  const { whole, name, can } = here
  if (!can('change')) notFound()
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${whole.meeting.code}` }]} title={<LocaleChange.Title />}>
      <NoticeStands here={here} of="change" />
      <Details here={here} />
      <Section plain>
        <People here={here} />
        <Cancel here={here} />
      </Section>
    </Page>
  )
}
