import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { amendmentsOf, decidesAmendments, heldToOf } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { seatsToElect } from '@fairgarden/meetings/lib/ballots/offered'
import { holdersNow, wayFor } from '@fairgarden/meetings/lib/ballots/serving'
import { electsAnybody, isPositionOf } from '@fairgarden/meetings/lib/ballots/whose'
import { attachedTo, isEmptyReport } from '@fairgarden/meetings/lib/attached'
import { bodiesOf, nameOfBody, sendsWork } from '@fairgarden/meetings/lib/bodies'
import { begunFrom } from '@fairgarden/meetings/lib/blanks'
import { href } from '@fairgarden/meetings/lib/href'
import { itemInWords, yetToApprove } from '@fairgarden/meetings/lib/in-words'
import { changeableAt, MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Approval } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { whatTheySay } from '@fairgarden/meetings/lib/motion-rules'
import { sentenceOf } from '@fairgarden/meetings/lib/motion-sentences'
import { capital } from '@fairgarden/meetings/lib/motion-words'
import { positionsAsRead, type Position } from '@fairgarden/meetings/lib/planning-rules'
import { hasToWait } from '@fairgarden/meetings/lib/referrals/approving'
import { isAgendaOpen, isByYear, keeps } from '@fairgarden/meetings/lib/rights'
import { procedureUrl } from '@fairgarden/meetings/lib/site'
import { workKnown } from '@fairgarden/meetings/lib/year/known'
import { templatesAt, type Template } from '@fairgarden/meetings/lib/templates'
import { wallAt } from '@fairgarden/meetings/lib/times'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { RadioField, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { draftCounts } from '@fairgarden/meetings/lib/when-it-counts'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { Locale } from '../../../../_locales'
import { TemplateWords } from '../../../_motion/TemplateWords'
import { Locale as LocaleMeeting } from '../../_locales'
import { AddForm } from '../../_files/AddForm'
import { ElectionFields, WhichPosition, wordsOfPlanning } from '../../_election/Fields'
import { OTHER_POSITION } from '../../_election/planned'
import { About, MotionFields, Mover, ReportFields, Takes, Title } from '../../_item/Fields'
import { FromTemplate } from '../../_item/FromTemplate'
import { HeldBy, ItemStanding } from '../../_item/Standing'
import { knownAt, wordsOfBlanks } from '../../_item/blanks'
import { AttachedCount } from '../../_ui/Attached'
import { Counts } from '../../_ui/Counts'
import { NewWork } from '../../_item/WorkFields'
import { add, addAmendment, addElection, addFrom, ask, askForWork } from '../../_item/actions'
import styles from '../../_item/item.module.css'

const KINDS = ['motion', 'report', 'work', 'amendment', 'election'] as const
type Kind = (typeof KINDS)[number]
type Props = PageProps<{ code: string; kind?: string[] }>

const SAYS: Record<Kind, { title: ReactNode; lede: ReactNode; name: ReactNode; text: () => Promise<string> }> = {
  motion: { title: <LocaleMeeting.OwnWordsTitle />, lede: <LocaleMeeting.OwnWordsLede />, name: <LocaleMeeting.AddMotion />, text: () => LocaleMeeting.OwnWordsTitle.text() },
  report: { title: <LocaleMeeting.Report />, lede: <LocaleMeeting.ReportLede />, name: <LocaleMeeting.AddReport />, text: () => LocaleMeeting.Report.text() },
  work: { title: <LocaleMeeting.Work />, lede: <LocaleMeeting.WorkLede />, name: <LocaleMeeting.AddWork />, text: () => LocaleMeeting.Work.text() },
  amendment: { title: <LocaleMeeting.Amendment />, lede: <LocaleMeeting.AmendmentLede />, name: <LocaleMeeting.AddAmendment />, text: () => LocaleMeeting.Amendment.text() },
  election: { title: <LocaleMeeting.Election />, lede: <LocaleMeeting.ElectionLede />, name: <LocaleMeeting.AddElection />, text: () => LocaleMeeting.Election.text() },
}
/** What the address is of: one of those, a template by its id, or nothing yet, where somebody has to say. */
const kindIn = ([kind, position, ...rest]: string[] = []): Kind | { template: string } | null | undefined => {
  if (kind === undefined) return null
  if (rest.length > 0 || (position !== undefined && kind !== 'election')) return undefined
  return KINDS.find((one) => one === kind) ?? { template: decodeURIComponent(kind) }
}
/** The templates that a motion can be made from here, in order. */
const offeredAt = ({ site, whole: { meeting }, around }: Pick<MeetingHere, 'site' | 'whole' | 'around'>): Promise<Template[]> => templatesAt(site, meeting.body, around.locale as LanguageTag)

export async function generateMetadata(props: Props) {
  const kind = kindIn((await props.params).kind)
  return titleOf(props, async (here) => (typeof kind === 'string' ? SAYS[kind].text() : kind ? (await offeredAt(here)).find(({ id }) => id === kind.template)?.name : LocaleMeeting.Add.text()))
}

/** What each form here is told, whatever it is for. */
const wordsOf = async () => ({
  'needs-title': await LocaleMeeting.NeedsTitle.text(),
  'needs-motion': await LocaleMeeting.NeedsMotion.text(),
  'needs-reporter': await LocaleMeeting.NeedsReporter.text(),
  'needs-draft': await LocaleMeeting.NeedsDraft.text(),
  'no-such-draft': await LocaleMeeting.NoSuchDraft.text(),
  'not-asked': await LocaleMeeting.NotAsked.text(),
  'needs-position': await LocaleMeeting.NeedsPosition.text(),
  'needs-committee': await Locale.NeedsCommittee.text(),
  'not-a-day': await Locale.TaskNotADay.text(),
  'not-theirs': await Locale.ChooseNotTheirs.text(),
  'not-minutes': await LocaleMeeting.NotMinutes.text(),
  ...(await wordsOfBlanks()),
})

type FormProps = { here: MeetingHere; isKept: boolean; says: Record<string, string>; over: ReactNode }

/** A motion or a report, with its files. */
async function Written({ here: { place, whole, mine, who, on, around }, isKept, says, over, kind }: FormProps & { kind: 'motion' | 'report' }) {
  const { code } = whole.meeting
  // Whoever heads a committee reports for it; anybody else for the position they have.
  const [committee] = who.seats.chairs.flatMap((ref) => nameOfBody(ref, []) ?? [])
  const own = around.names.get(who.sub)
  return (
    <AddForm
      action={add.bind(null, place, code, kind)}
      on={on}
      says={says}
      submit={kind === 'motion' ? <LocaleMeeting.Send /> : <LocaleMeeting.SendReport />}
      sending={<LocaleMeeting.Sending />}
      over={over}
      files={href('/files', place)}
      code={code}
    >
      {kind === 'motion' ? <MotionFields by={own ?? (await LocaleApp.AMember.text())} isKept={isKept} locale={around.locale} /> : <ReportFields reporter={committee ?? mine?.positions[0] ?? own} code={code} />}
      {isKept ? <Takes /> : null}
    </AddForm>
  )
}

/** A motion that is made from a template: its blanks, its document, and then what every motion has. */
async function FromOne({ here: { site, place, whole, who, on, around }, isKept, says, over, template }: FormProps & { template: Template }) {
  const { code } = whole.meeting
  const filled = begunFrom(template)
  const known = await knownAt(site, whole.attendees, filled.blanks, around.locale)
  return (
    <AddForm
      action={addFrom.bind(null, place, code, template.id)}
      on={on}
      says={says}
      submit={<LocaleMeeting.Send />}
      sending={<LocaleMeeting.Sending />}
      over={over}
      files={href('/files', place)}
      code={code}
      document={filled.document ? { asked: filled.document, committees: known.committees } : undefined}
      first={
        <FromTemplate
          filled={filled}
          known={known}
          sentence={await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), around.locale)}
          by={around.names.get(who.sub) ?? (await LocaleApp.AMember.text())}
          mover={isKept ? { label: <LocaleMeeting.Mover />, note: <LocaleMeeting.MoverNote />, most: MOST.name } : undefined}
          said={await whatTheySay(site, filled, whole.meeting, whole.timeZone)}
          ask={ask.bind(null, place, code, template.id)}
        />
      }
    >
      {template.people ? null : <Title />}
      <About />
      {isKept ? <Takes /> : null}
    </AddForm>
  )
}

/** What a motion can be made from, each with its words, and a page for one in somebody's own. */
async function ToPick({ code, templates, around }: { code: string; templates: readonly Template[]; around: MeetingHere['around'] }) {
  return (
    <IndexRows kind="article">
      <RowsList>
        {templates.map((one) => (
          <IndexRow key={one.id}>
            <IndexRowTitle render={<h2 />}>
              <RowLink href={`/${code}/add/${one.id}`}>{one.name}</RowLink>
            </IndexRowTitle>
            <IndexRowDek>
              <TemplateWords template={one} locale={around.locale} />
            </IndexRowDek>
          </IndexRow>
        ))}
        <IndexRow>
          <IndexRowTitle render={<h2 />}>
            <RowLink href={`/${code}/add/motion`}>
              <LocaleMeeting.InOwnWords />
            </RowLink>
          </IndexRowTitle>
          <IndexRowDek>
            <LocaleMeeting.InOwnWordsNote />
          </IndexRowDek>
        </IndexRow>
      </RowsList>
    </IndexRows>
  )
}

async function Amendment({ here: { site, place, whole, on, around }, says, over }: FormProps) {
  if (!procedureUrl(site)) {
    return (
      <Empty title={<LocaleMeeting.NoProcedure />}>
        <LocaleMeeting.NoProcedureNote />
      </Empty>
    )
  }
  const drafts = await ifAtAll(amendmentsOf(site))
  const taken = new Set(whole.items.flatMap(({ draft, state }) => (draft && state !== 'withdrawn' ? [draft] : [])))
  /** Before it is sent, who has to approve it for the agenda: a draft that nobody has to wait for says nothing of that. */
  const first = (approvals: Approval[]) => {
    if (!hasToWait(whole.meeting, approvals, new Date())) return null
    const { who, count } = yetToApprove({ approvals }, around.locale)
    return <LocaleMeeting.DraftApprovedFirst who={capital(who, around.locale)} count={count} />
  }
  const items: Choice[] = await Promise.all(
    (drafts ?? [])
      .filter(({ draft }) => !taken.has(draft))
      .map(async (one) => {
        const { draft, title, state, approvals } = one
        const counts = await draftCounts(site, whole.meeting, whole.timeZone, heldToOf(one))
        return { value: draft, label: title, note: <>{state === 'open' ? <LocaleMeeting.DraftOpen /> : counts ? <LocaleMeeting.DraftSent /> : <LocaleMeeting.DraftReview />} {first(approvals)} {counts ? <Counts {...counts} /> : null}</> }
      })
  )
  const mayWait = decidesAmendments(whole.meeting.body) && isAgendaOpen(whole.meeting, new Date())
  return (
    <SendForm action={addAmendment.bind(null, place, whole.meeting.code)} on={on} says={says} submit={<LocaleMeeting.Send />} sending={<LocaleMeeting.Sending />} over={over}>
      {decidesAmendments(whole.meeting.body) ? null : (
        <p>
          <Locale.AdoptsNothing />
        </p>
      )}
      <div className={styles.withAddress}>
        {items.length > 0 ? <RadioField name="draft" label={<LocaleMeeting.Draft />} defaultValue={items[0].value} items={[...items, { value: 'other', label: <LocaleMeeting.DraftOther />, ...(mayWait ? { note: <LocaleMeeting.DraftOtherNote /> } : {}) }]} /> : <p>{drafts ? <LocaleMeeting.NoDrafts /> : <LocaleMeeting.DraftsNotAsked />}</p>}
        <div className={styles.address}>
          <TextField name="address" label={<LocaleMeeting.Address />} note={<LocaleMeeting.AddressNote />} type="url" most={MOST.address} />
        </div>
      </div>
      <Mover />
      <About label={<LocaleMeeting.AboutAmendment />} />
      <Takes />
    </SendForm>
  )
}

/** What a committee is to do. What there is for others already is by the same motion. */
async function Work({ here: { site, place, whole, on, around }, says, over }: FormProps) {
  const { meeting, timeZone } = whole
  const [{ committees }, known] = await Promise.all([changeableAt(site), workKnown(site, meeting.body, timeZone)])
  return (
    <SendForm action={askForWork.bind(null, place, whole.meeting.code)} on={on} says={says} submit={<LocaleMeeting.Send />} sending={<LocaleMeeting.Sending />} over={over}>
      <NewWork committees={committees} known={known} day={wallAt(meeting.startsAt, timeZone).day} locale={around.locale} />
    </SendForm>
  )
}

/** The positions that somebody can be elected to at a meeting of these. */
const positionsToFill = async (site: MeetingHere['site'], body: string): Promise<{ positions: Position[]; isUnread: boolean }> => {
  const [read, bodies] = await Promise.all([positionsAsRead(site), bodiesOf(site)])
  const positions = read ?? []
  return { positions: positions.filter((one) => isPositionOf(body, one, { positions, bodies })), isUnread: read === undefined }
}

/** An election to one position; or, before it is said which, all there are. */
async function Election({ here: { site, place, whole, around, on }, says, over, which }: FormProps & { which: string | undefined }) {
  const { meeting, timeZone } = whole
  const [{ positions, isUnread }, holders] = await Promise.all([positionsToFill(site, meeting.body), holdersNow(site)])
  const elected = positions.filter((one) => one.elected)
  if (which === undefined && elected.length > 0) return <WhichPosition code={meeting.code} positions={elected} holders={holders} around={around} />
  const position = positions.find(({ id }) => id === which)
  if (!position && !isUnread && which !== undefined && which !== OTHER_POSITION) notFound()
  return (
    <SendForm action={addElection.bind(null, place, meeting.code, position?.id ?? OTHER_POSITION)} on={on} says={{ ...says, ...(await wordsOfPlanning()) }} submit={<LocaleMeeting.Send />} sending={<LocaleMeeting.Sending />} over={over}>
      {position ? (
        <p>
          <HeldBy position={position.id} holders={holders} around={around} />
        </p>
      ) : (
        <TextField name="position" label={<LocaleMeeting.Position />} note={<>{isUnread ? <Locale.PositionsUnread /> : null} <LocaleMeeting.PositionNote /></>} most={MOST.name} />
      )}
      <ElectionFields seats={position && seatsToElect(position, holders, wallAt(meeting.startsAt, timeZone).day)} years={position && (position.term ?? (await wayFor(site, position.id)).term)} />
      <About label={<LocaleMeeting.AboutElection />} />
      <Takes />
      <Note>
        <LocaleMeeting.ElectionNote />
      </Note>
    </SendForm>
  )
}

/** Items of one meeting, each by its title and what there is to say of it, as links to change them. */
async function Listed({ here: { whole, around }, items, title, note, says }: { here: MeetingHere; items: readonly Item[]; title: ReactNode; note?: ReactNode; says?: (item: Item) => ReactNode }) {
  if (items.length === 0) return null
  const [words, attached] = await Promise.all([Promise.all(items.map((item) => itemInWords(item, around))), Promise.all(items.map((item) => attachedTo(item, whole.files, around)))])
  return (
    <Section title={title}>
      {note ? <p>{note}</p> : null}
      <IndexRows kind="article">
        <RowsList>
          {items.map((item, nth) => (
            <IndexRow key={item.id}>
              <IndexRowTitle render={<h3 />}>
                <RowLink href={`/${whole.meeting.code}/items/${item.id}`}>{words[nth].title}</RowLink>
              </IndexRowTitle>
              {says ? (
                <IndexRowMeta>
                  <Dotted parts={[says(item), attached[nth] && <AttachedCount attached={attached[nth]} />]} />
                </IndexRowMeta>
              ) : null}
              {item.state === 'aside' && item.asideNote ? <IndexRowDek>{item.asideNote}</IndexRowDek> : null}
            </IndexRow>
          ))}
        </RowsList>
      </IndexRows>
    </Section>
  )
}

/** Whether this is drawn as the answer to a form, which it only is without JavaScript. */
const isPosted = async () => (await headers()).get('content-type')?.startsWith('multipart/form-data') === true

/** Ask for something to be on the agenda: first what it is for, and then a form for that. A change to the documents, or an election, is for whoever keeps the meeting to add. */
export default async function AddPage(props: Props) {
  const { kind: segments } = await props.params
  const kind = kindIn(segments)
  if (kind === undefined) notFound()
  const which = segments?.[1] === undefined ? undefined : decodeURIComponent(segments[1])
  const path = kind === null ? '/add' : `/add/${encodeURIComponent(typeof kind === 'string' ? kind : kind.template)}${which === undefined ? '' : `/${encodeURIComponent(which)}`}`
  const here = await meetingHere(props, path)
  const { whole, name, who, can, site, around } = here
  const { meeting, items, files } = whole
  const isKept = keeps(who, meeting)
  const those: readonly Kind[] = isKept ? KINDS.filter((one) => (one !== 'election' || electsAnybody(meeting.body)) && (one !== 'work' || sendsWork(meeting.body))) : ['motion', 'report']
  if (!can('ask') && can('join') && !(await isPosted())) {
    return (
      <Page trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }]} title={<LocaleMeeting.Add />}>
        <Empty title={<LocaleMeeting.BegunTitle />}>
          <LocaleMeeting.BegunNote />
        </Empty>
        <Stack row>
          <Button variant="solid" render={<Link href={`/${meeting.code}/live/motion`} />} nativeButton={false}>
            <LocaleMeeting.BegunMotion />
          </Button>
          <Button render={<Link href={`/${meeting.code}/live`} />} nativeButton={false}>
            <LocaleMeeting.BegunGo />
          </Button>
        </Stack>
      </Page>
    )
  }
  // A form that came too late, without JavaScript, is drawn anew with what was typed.
  if (!(can('ask') || can('join')) || (typeof kind === 'string' && !those.includes(kind))) notFound()
  const templates = kind === null || typeof kind === 'object' ? await offeredAt(here) : []
  // With nothing to pick from there is only one form.
  if (kind === null && templates.length === 0) redirect(href(`/${meeting.code}/add/motion`, here.place))
  const template = kind && typeof kind === 'object' ? templates.find(({ id }) => id === kind.template) : undefined
  if (kind && typeof kind === 'object' && !template) notFound()
  const says = await wordsOf()
  const over = (
    <Note>
      {isAgendaOpen(meeting, new Date()) ? null : <LocaleMeeting.AgendaClosed />} <LocaleMeeting.MayMove />
    </Note>
  )
  const form = { here, isKept, says, over }
  // What a meeting brings by itself was put there by whoever scheduled it, and nobody asked for it.
  const isTheirs = (item: Item) => item.mover === who.sub || (item.askedBy === who.sub && !isByYear(item) && item.fromItem === null && item.asks === null)
  // A report that was on the last agenda is on this one, and has nothing in it yet.
  const expected = kind === 'report' ? items.filter((item) => item.state === 'on' && isEmptyReport(item, files) && can('change-item', item)) : []
  const isMotion = kind === 'motion' || template !== undefined
  const asked = isMotion ? [] : items.filter((item) => isTheirs(item) && item.kind !== 'minutes' && !expected.includes(item))
  const trail = [{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }, ...(isMotion ? [{ label: <LocaleMeeting.Add />, href: `/${meeting.code}/add` }] : []), ...(which === undefined ? [] : [{ label: <LocaleMeeting.Election />, href: `/${meeting.code}/add/election` }])]
  const elects = which === undefined ? undefined : (await positionsToFill(site, meeting.body)).positions.find(({ id }) => id === which)
  const { title, lede } = elects ? { title: <LocaleApp.ItemElection position={elects.title} />, lede: undefined } : typeof kind === 'string' ? SAYS[kind] : template ? { title: template.name, lede: undefined } : { title: <LocaleMeeting.Add />, lede: <LocaleMeeting.AddLede /> }
  return (
    <Page trail={trail} title={title} lede={lede}>
      <Listed here={here} items={expected} title={<LocaleMeeting.Expected />} note={<LocaleMeeting.ExpectedNote />} />
      {template ? (
        <FromOne {...form} template={template} />
      ) : kind === null ? (
        <ToPick code={meeting.code} templates={templates} around={around} />
      ) : kind === 'amendment' ? (
        <Amendment {...form} />
      ) : kind === 'work' ? (
        <Work {...form} />
      ) : kind === 'election' ? (
        <Election {...form} which={which} />
      ) : kind === 'motion' || kind === 'report' ? (
        <Written {...form} kind={kind} />
      ) : null}
      {isMotion ? null : (
        <Section title={<LocaleMeeting.Instead />}>
          <Stack row>
            {those
              .filter((one) => one !== (kind ?? 'motion'))
              .map((one) => (
                <Button key={one} render={<Link href={one === 'motion' ? `/${meeting.code}/add` : `/${meeting.code}/add/${one}`} />} nativeButton={false}>
                  {SAYS[one].name}
                </Button>
              ))}
          </Stack>
        </Section>
      )}
      <Listed here={here} items={asked} title={<LocaleMeeting.Yours />} says={({ state }) => <ItemStanding state={state} />} />
    </Page>
  )
}
