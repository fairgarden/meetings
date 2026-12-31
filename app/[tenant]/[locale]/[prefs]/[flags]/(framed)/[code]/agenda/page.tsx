import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { inLine } from '@fairgarden/meetings/lib/agenda-order'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { attachedTo } from '@fairgarden/meetings/lib/attached'
import { sendsWork } from '@fairgarden/meetings/lib/bodies'
import { endedWith, onTheTable, type LastItem } from '@fairgarden/meetings/lib/carry-over'
import { inTheirWords, itemInWords } from '@fairgarden/meetings/lib/in-words'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { isTalk } from '@fairgarden/meetings/lib/kinds'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { db } from '@fairgarden/meetings/lib/db'
import { lastsOf, previousOf, type Item, type Section as ItsSection } from '@fairgarden/meetings/lib/meetings'
import { capital } from '@fairgarden/meetings/lib/motion-words'
import { everFrom } from '@fairgarden/meetings/lib/origins'
import { stillWithThem } from '@fairgarden/meetings/lib/referrals/asked'
import { taskInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import type { LeftFrom } from '@fairgarden/meetings/lib/referrals/over'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { procedureUrl } from '@fairgarden/meetings/lib/site'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Going } from '@fairgarden/meetings/lib/ui/Going'
import type { Line } from '@fairgarden/meetings/lib/ui/Order'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import { isWordless } from '@fairgarden/meetings/lib/year/asking'
import { daysItWaitsFor } from '@fairgarden/meetings/lib/year/bringing'
import { agendasBefore, couldBeSame, takenOffBefore, workToAdd } from '@fairgarden/meetings/lib/year/deciding'
import { Locale } from '../../../_locales'
import { MotionWords } from '../../_motion/MotionWords'
import { OfferedElections } from '../_election/Offered'
import { Locale as LocaleMeeting } from '../_locales'
import { Agenda, kindOf, Waiting } from '../_ui/Agenda'
import { AttachedCount } from '../_ui/Attached'
import { FromPolicies, NamedPart } from '../_ui/Year'
import { NoticeStands } from '../_ui/NoticeStands'
import { LocaleAgenda } from './_locales'
import { AgendaOrder } from './Order'
import { askLate, changeSection, moveTo, newSection, sayWhether, takeItUp } from './actions'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleAgenda.Title.text())

/** Sections and items as one line, each with what its row says. */
const linesOf = ({ site, whole: { meeting, sections, items, files }, around }: MeetingHere): Promise<Line[]> => {
  const isSection = (one: ItsSection | Item): one is ItsSection => !('kind' in one)
  return Promise.all(
    inLine<ItsSection | Item>([...sections, ...items.filter(({ state }) => state === 'on')]).map(async (one): Promise<Line> => {
      if (isSection(one)) return { id: one.id, name: one.name, row: <span className={type.typeSubhead}>{one.name}</span> }
      const { title, from, since, policies, parts, notes } = await itemInWords(one, around)
      const attached = await attachedTo(one, files, around)
      return {
        id: one.id,
        name: title,
        row: (
          <Stack tight>
            <TextLink render={<Link href={`/${meeting.code}/items/${one.id}`} />}>{title}</TextLink>
            <Note>
              {/* Of a report whoever it is from says that it is one, and work for committees by what it is called. */}
              <Dotted parts={[one.work || (one.kind === 'report' && from && !isTalk(one)) ? null : kindOf(one), from, since, policies.length > 0 && <FromPolicies policies={policies} documents={procedureUrl(site)} />, one.minutes && <LocaleMeeting.Takes minutes={one.minutes} />, attached && <AttachedCount attached={attached} />]} />
            </Note>
            {isWordless(one) ? notes.map((note) => <Note key={note}>{note}</Note>) : null}
            {/* Its title is a link here, and no heading, so this is none under it. */}
            {parts.map((part) => (
              <NamedPart key={part.id} part={part} level="p" />
            ))}
          </Stack>
        ),
      }
    })
  )
}

/** What it all takes, against the time there is. */
function Time({ whole: { meeting, items } }: Pick<MeetingHere, 'whole'>) {
  const on = items.filter(({ state }) => state === 'on')
  const untimed = on.filter(({ minutes }) => minutes === null).length
  const minutes = on.reduce((sum, item) => sum + (item.minutes ?? 0), 0)
  const lasts = lastsOf(meeting)
  if (on.length === 0) return null
  if (untimed === on.length) {
    return (
      <Note>
        <LocaleAgenda.UntimedAll count={on.length} />
      </Note>
    )
  }
  const says = (
    <>
      <LocaleAgenda.Time count={on.length} minutes={minutes} lasts={lasts} /> {untimed > 0 ? <LocaleAgenda.Untimed count={untimed} /> : null}
    </>
  )
  return minutes > lasts ? (
    <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocaleAgenda.TooLong />} role="note">
      {says} <LocaleAgenda.TooLongNote />
    </Alert>
  ) : (
    <Note>{says}</Note>
  )
}

/** The parts of the agenda by their names, each to be called something else or to go. */
async function Sections({ here: { place, whole, on } }: { here: MeetingHere }) {
  const { code } = whole.meeting
  const says = { 'needs-name': await LocaleAgenda.NeedsName.text() }
  const saved = await LocaleMeeting.Saved.text()
  return (
    <Section title={<LocaleAgenda.Sections />}>
      <div>
        {whole.sections.map(({ id, name }) => (
          <Folded key={id} name={<LocaleAgenda.ChangeSection name={name} />}>
            <SendForm
              action={changeSection.bind(null, place, code, id)}
              on={on}
              says={says}
              saved={saved}
              inline
              submit={<LocaleAgenda.Rename />}
              button={{ variant: 'outline', name: 'do', value: 'rename' }}
              over={
                <Note>
                  <LocaleAgenda.RemoveSectionNote />
                </Note>
              }
              besides={
                <Button type="submit" variant="outline" name="do" value="remove">
                  <LocaleAgenda.RemoveSection />
                </Button>
              }
            >
              <TextField name="name" label={<LocaleAgenda.SectionName />} most={MOST.name} defaultValue={name} />
            </SendForm>
          </Folded>
        ))}
        <Folded name={<LocaleAgenda.AddSection />} isOpen={whole.sections.length === 0}>
          <SendForm action={newSection.bind(null, place, code)} on={on} says={says} saved={saved} inline submit={<LocaleAgenda.AddSectionButton />} button={{ variant: 'outline' }}>
            <TextField name="name" label={<LocaleAgenda.SectionName />} note={<LocaleAgenda.SectionExample />} most={MOST.name} />
          </SendForm>
        </Folded>
      </div>
    </Section>
  )
}

/** Some of what the last meeting did not decide, each with the button that has it on this agenda. */
async function FromLast({ here: { place, whole, around, on }, those, title, note, put }: { here: MeetingHere; those: readonly LastItem[]; title: ReactNode; note: ReactNode; put: ReactNode }) {
  const words = await Promise.all(those.map((item) => itemInWords({ ...item, fromOutcome: null, fromCommittee: null }, around)))
  const added = await Promise.all(words.map(({ title }) => LocaleAgenda.Added.text({ name: title })))
  return those.length === 0 ? null : (
    <Section title={title}>
      <p>{note}</p>
      {those.map(({ id }, nth) => (
        <SendForm key={id} action={takeItUp.bind(null, place, whole.meeting.code, id)} on={on} inline submit={put} saved={added[nth]} button={{ variant: 'outline' }}>
          <Stack tight>
            <h3 className={type.typeFieldLabel}>{words[nth].title}</h3>
            {words[nth].pieces ? (
              <p>
                <MotionWords pieces={words[nth].pieces} />
              </p>
            ) : null}
          </Stack>
        </SendForm>
      ))}
    </Section>
  )
}

/** What committees were to be asked for at one meeting, and weren't: each with the button that has it in this one's motion. */
async function LateWork({ here: { place, whole, around, on }, from: { day, isOff, those } }: { here: MeetingHere; from: LeftFrom }) {
  const { locale } = around
  const words = await Promise.all(those.map(({ task }) => taskInWords(task, locale)))
  const added = await Promise.all(words.map((name) => LocaleAgenda.Added.text({ name })))
  return (
    <Section title={<LocaleAgenda.LateWork date={asDate(day)} />}>
      <p>
        <LocaleAgenda.LateWorkNote was={isOff ? 'off' : 'ended'} />
      </p>
      {those.map(({ committee, task: { id } }, nth) => (
        <SendForm key={id} action={askLate.bind(null, place, whole.meeting.code, id)} on={on} inline submit={<LocaleAgenda.AskLate />} saved={added[nth]} button={{ variant: 'outline' }}>
          <Stack tight>
            <h3 className={type.typeFieldLabel}>{words[nth]}</h3>
            {committee ? <Note>{capital(inTheirWords(committee, locale), locale)}</Note> : null}
          </Stack>
        </SendForm>
      ))}
    </Section>
  )
}

/** What the year brought that somebody put there as well, as far as anybody can tell: they say so. */
async function CouldBeSame({ here: { place, whole, on, around } }: { here: MeetingHere }) {
  const saved = await LocaleMeeting.Saved.text()
  const those = await Promise.all(couldBeSame(whole.items).map(async ({ brought, other }) => ({ id: brought.id, policy: brought.year?.policy?.title ?? '', brought: brought.title ?? '', other: (await itemInWords(other, around)).title })))
  return those.length === 0 ? null : (
    <Section title={<LocaleAgenda.CouldBeSame />}>
      {those.map(({ id, ...facts }) => (
        <SendForm
          key={id}
          action={sayWhether.bind(null, place, whole.meeting.code, id)}
          on={on}
          inline
          saved={saved}
          submit={<LocaleAgenda.AreSame />}
          button={{ variant: 'outline', name: 'is', value: 'one' }}
          besides={
            <Button type="submit" variant="outline" name="is" value="two">
              <LocaleAgenda.AreTwo />
            </Button>
          }
        >
          <p>
            <LocaleAgenda.CouldBeSameNote {...facts} />
          </p>
        </SendForm>
      ))}
    </Section>
  )
}

/** What the last meeting laid on the table, or left undone long ago, what was taken off its agenda, and what was set aside of this one: none of it is on it unless somebody puts it there. */
async function Besides({ here }: { here: MeetingHere }) {
  const { site, whole, around } = here
  const { meeting, items, timeZone } = whole
  const [previous, aside] = [await previousOf(site.tenant, meeting), items.filter(({ state }) => state === 'aside')]
  const [taken, { day }] = [await everFrom(await db(), site.tenant, items), wallAt(meeting.startsAt, timeZone)]
  const before = await agendasBefore(site.tenant, meeting)
  // What committees were to do is worth asking for one by one: whoever keeps the meeting has a list of that.
  const work = workToAdd(here.who, before, whole)
  const [tabled, ended, off] = [onTheTable(previous, taken, day), endedWith(previous, day, taken).filter((item) => !item.work || item.asks), takenOffBefore(before)]
  const asideWords = await Promise.all(aside.map((item) => itemInWords(item, around)))
  const withThem = await stillWithThem(site.tenant, aside)
  const date = asDate(previous?.day ?? day)
  return (
    <>
      <FromLast here={here} those={tabled} title={<LocaleAgenda.OnTheTable />} note={<LocaleAgenda.OnTheTableNote />} put={<LocaleAgenda.TakeUp />} />
      <FromLast here={here} those={ended} title={<LocaleAgenda.NotReached date={date} />} note={<LocaleAgenda.NotReachedNote />} put={<LocaleAgenda.PutOn />} />
      {work.map((from) => (
        <LateWork key={from.day} here={here} from={from} />
      ))}
      {off.map(({ day: its, those }) => (
        <Section key={those[0].id} title={<LocaleAgenda.TakenOff date={asDate(its)} />}>
          <IndexRows kind="article">
            <RowsList>
              {those.map(({ id, title, why }) => (
                <IndexRow key={id}>
                  <IndexRowTitle render={<h3 />}>{title}</IndexRowTitle>
                  {why ? <IndexRowMeta>{why}</IndexRowMeta> : null}
                </IndexRow>
              ))}
            </RowsList>
          </IndexRows>
        </Section>
      ))}
      {aside.length > 0 ? (
        <Section title={<LocaleAgenda.Aside />}>
          <IndexRows kind="article">
            <RowsList>
              {aside.map(({ id, asideNote, fromCommittee }, nth) => (
                <IndexRow key={id}>
                  <IndexRowTitle render={<h3 />}>
                    <RowLink href={`/${meeting.code}/items/${id}`}>{asideWords[nth].title}</RowLink>
                  </IndexRowTitle>
                  {asideNote ? <IndexRowMeta>{asideNote}</IndexRowMeta> : null}
                  {withThem.has(id) ? (
                    <IndexRowMeta>
                      <LocaleMeeting.AsideWithThem committee={capital(inTheirWords(fromCommittee ?? '', around.locale), around.locale)} />
                    </IndexRowMeta>
                  ) : null}
                </IndexRow>
              ))}
            </RowsList>
          </IndexRows>
        </Section>
      ) : null}
    </>
  )
}

/** Where a meeting is planned long ahead it has what is due before it as well, until somebody plans to meet by then. */
async function UntilPlanned({ here: { site, whole } }: { here: MeetingHere }) {
  const [day, ...others] = (await ifAtAll(daysItWaitsFor(site, whole.meeting))) ?? []
  return day ? (
    <Note>
      <LocaleAgenda.UntilPlanned day={asDate(day)} others={others.length} /> <TextLink render={<Link href="/year" />}><Locale.YearAhead /></TextLink>
    </Note>
  ) : null
}

/** While the notice waits for its time there is nothing to press here: where the work is that nobody asked for. */
async function LateOnceSent({ here: { site, who, whole } }: { here: MeetingHere }) {
  if (workToAdd(who, await agendasBefore(site.tenant, whole.meeting), whole).length === 0) return null
  return (
    <Note>
      <LocaleAgenda.LateWorkSet />
    </Note>
  )
}

/** Put the agenda in order: for whoever keeps the meeting, or may by the organization's documents. While its notice waits for its time it is only there to read, so that nobody takes that back with a slip of the hand. */
export default async function AgendaPage(props: Props) {
  const here = await meetingHere(props, '/agenda')
  const { whole, name, who, can, place, around, on } = here
  const { meeting } = whole
  if (!can('order')) notFound()
  const isSet = isWaiting(meeting)
  const lines = await linesOf(here)
  const kinds: [below: string, name: ReactNode][] = [
    ['', <LocaleMeeting.AddMotion key="motion" />],
    ['/report', <LocaleMeeting.AddReport key="report" />],
    ...(keeps(who, meeting) ? ([...(sendsWork(meeting.body) ? [['/work', <LocaleMeeting.AddWork key="work" />] satisfies [string, ReactNode]] : []), ['/amendment', <LocaleMeeting.AddAmendment key="amendment" />], ['/election', <LocaleMeeting.AddElection key="election" />]] satisfies [string, ReactNode][]) : []),
  ]
  return (
    <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }]} title={<LocaleAgenda.Title />} lede={isSet ? undefined : <LocaleAgenda.Lede />}>
      <NoticeStands here={here} of="agenda" />
      {isSet ? (
        <Section>
          {lines.length > 0 ? <Agenda here={here} /> : <Empty title={<LocaleAgenda.Empty />} />}
          <Time whole={whole} />
          <LateOnceSent here={here} />
        </Section>
      ) : (
        <Stack>
          <UntilPlanned here={here} />
          {lines.length > 0 ? <AgendaOrder lines={lines} action={moveTo.bind(null, place, meeting.code)} on={on} /> : <Empty title={<LocaleAgenda.Empty />} />}
          <noscript>
            <p>
              <LocaleAgenda.NoScript />
            </p>
          </noscript>
          <Time whole={whole} />
        </Stack>
      )}
      <Waiting here={here} />
      {can('ask') && !isSet ? (
        <Section title={<LocaleAgenda.More />}>
          <Stack row>
            {kinds.map(([below, called]) => (
              <Button key={below} render={<Link href={`/${meeting.code}/add${below}`} />} nativeButton={false}>
                {called}
              </Button>
            ))}
          </Stack>
        </Section>
      ) : null}
      {isSet ? null : (
        <>
          <Going>
            <CouldBeSame here={here} />
            {keeps(who, meeting) ? <OfferedElections here={here} /> : null}
            <Besides here={here} />
          </Going>
          <Sections here={here} />
        </>
      )}
    </Page>
  )
}
