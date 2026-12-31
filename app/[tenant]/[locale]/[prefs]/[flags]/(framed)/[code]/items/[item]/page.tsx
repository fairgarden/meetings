import { Fragment, type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Motion, MotionFact, MotionFacts, type MotionStatus } from '@fairgarden/design/content/motion'
import { Figure, FigureCaption, FigureMedia } from '@fairgarden/design/data/figure'
import { Alert } from '@fairgarden/design/feedback/alert'
import { FileList, FileListItem } from '@fairgarden/design/forms/file-upload'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { inLine, inSections, stepIn } from '@fairgarden/meetings/lib/agenda-order'
import { isEmptyReport, PART } from '@fairgarden/meetings/lib/attached'
import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { wayFor } from '@fairgarden/meetings/lib/ballots/serving'
import { asLabel, openBlanks, type Document } from '@fairgarden/meetings/lib/blanks'
import { allAhead } from '@fairgarden/meetings/lib/decisions/ahead'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { effectOf } from '@fairgarden/meetings/lib/effects'
import { href, type Place } from '@fairgarden/meetings/lib/href'
import { Link } from '@fairgarden/meetings/lib/link'
import { filledInWords, inTheirWords, itemInWords, nameOfWho, whenOf, yetToApprove, type ItemInWords } from '@fairgarden/meetings/lib/in-words'
import { changeableAt, MOST } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import { becameOf, writtenAs, type Outcome } from '@fairgarden/meetings/lib/kinds'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import type { File, Item } from '@fairgarden/meetings/lib/meetings'
import { whatTheySay } from '@fairgarden/meetings/lib/motion-rules'
import { sentenceOf } from '@fairgarden/meetings/lib/motion-sentences'
import { capital } from '@fairgarden/meetings/lib/motion-words'
import { stillIn } from '@fairgarden/meetings/lib/live/electing'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { stillWithThem } from '@fairgarden/meetings/lib/referrals/asked'
import { approversOf, sentToNobody, type AskedThere } from '@fairgarden/meetings/lib/referrals/heads'
import { recommendationInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import { saysFor } from '@fairgarden/meetings/lib/referrals/saying'
import { hasToDoWith, keeps, keepsBody, reportsOn, seesItem } from '@fairgarden/meetings/lib/rights'
import { procedureUrl, type Site } from '@fairgarden/meetings/lib/site'
import { wallAt } from '@fairgarden/meetings/lib/times'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { RadioField, TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { countsOn, isInTime, unreachedOn } from '@fairgarden/meetings/lib/when-it-counts'
import { isWordless } from '@fairgarden/meetings/lib/year/asking'
import { couldApproveFor } from '@fairgarden/meetings/lib/year/deciding'
import { minutesOfDone } from '@fairgarden/meetings/lib/year/reading'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { Locale } from '../../../../_locales'
import { outcomeOf } from '../../../../_outcome/outcomes'
import { OtherWords, SaysFields, wordsOfSaying } from '../../../../_referral/Says'
import { NobodyHeads } from '../../../../_told/NobodyHeads'
import { BlankFields, DocumentWaits } from '../../../_motion/Blanks'
import motionStyles from '../../../_motion/motion.module.css'
import { MotionWords } from '../../../_motion/MotionWords'
import { Ties } from '../../../_decisions/Ties'
import { Locale as LocaleMeeting } from '../../_locales'
import { ElectionFields, wordsOfPlanning } from '../../_election/Fields'
import { FromHome } from '../../_election/FromHome'
import { AskedHere, Yours } from '../../_election/Mine'
import { WhoStands } from '../../_election/WhoStands'
import { Refused } from '../../_files/Refused'
import { destinationOf, refusalIn } from '../../_files/send'
import { Upload } from '../../_files/Upload'
import files from '../../_files/files.module.css'
import { Draft } from '../../_item/Draft'
import { About, MotionFields, Mover, ReportFields, Takes, Title } from '../../_item/Fields'
import { ItemBadge, Office } from '../../_item/Standing'
import { PeopleSaid, PeopleTie } from '../../../_decisions/People'
import { Said } from '../../_item/TheySay'
import { aside, back, change, changeFile, fill, move, report, takeItBack, untieItem } from '../../_item/actions'
import { knownAt, wordsOfBlanks } from '../../_item/blanks'
import { ChangeWork } from '../../_item/WorkFields'
import { kindOf } from '../../_ui/Agenda'
import { Counts } from '../../_ui/Counts'
import { NoticeStands } from '../../_ui/NoticeStands'
import { FromPolicies, PartLines } from '../../_ui/Year'

type Props = PageProps<{ code: string; item: string }>

/** The one this page is about, for whoever may read it. */
const itemHere = ({ whole, who }: Pick<MeetingHere, 'whole' | 'who'>, id: string): Item => {
  const item = whole.items.find((one) => one.id === id)
  if (!item || !seesItem(who, whole.meeting, item)) notFound()
  return item
}

export async function generateMetadata(props: Props) {
  const { item: id } = await props.params
  return titleOf(props, async (here) => {
    const item = here.whole.items.find((one) => one.id === id)
    return item && seesItem(here.who, here.whole.meeting, item) ? (await itemInWords(item, here.around)).title : undefined
  })
}

/** Whoever sets it aside takes nothing from the committee by that. */
const StillWithThem = ({ committee, locale }: { committee: string | null; locale: LanguageTag }) => <LocaleMeeting.AsideWithThem committee={capital(inTheirWords(committee ?? '', locale), locale)} />

const WAITS_FOR: Record<AskedThere, typeof LocaleMeeting.WaitsTold> = { told: LocaleMeeting.WaitsTold, 'not-told': LocaleMeeting.WaitsNotTold, 'no-head': LocaleMeeting.WaitsNoHead, 'no-committee': LocaleMeeting.WaitsNoCommittee }
/** Whose approval it waits for, whether they know, and what happens then. */
async function WaitsFor({ site, item, locale }: { site: Site; item: Item; locale: LanguageTag }) {
  const those = await approversOf(site, item)
  const all = new Intl.ListFormat(locale)
  return (
    <>
      {those.map(({ is, names }) => {
        const Says = WAITS_FOR[is]
        return (
          <Fragment key={is}>
            <Says who={capital(all.format(names), locale)} count={names.length} />{' '}
          </Fragment>
        )
      })}
      <LocaleMeeting.WaitsThen count={yetToApprove(item, locale).count} />
    </>
  )
}

/** Why it is not on the agenda, where it is not. */
async function Aside({ here: { site, around }, item }: { here: MeetingHere; item: Item }) {
  if (item.state === 'on') return null
  const isWithThem = item.state === 'aside' && (await stillWithThem(site.tenant, [item])).size > 0
  const says = {
    asked: { title: <LocaleMeeting.AskedTitle />, note: <LocaleMeeting.AskedNote /> },
    waits: { title: <LocaleMeeting.WaitsTitle />, note: item.state === 'waits' ? <WaitsFor site={site} item={item} locale={around.locale} /> : null },
    aside: { title: <LocaleMeeting.AsideTitle />, note: item.asideNote ?? <LocaleMeeting.AsideNote /> },
    withdrawn: { title: <LocaleMeeting.WithdrawnTitle />, note: null },
  }[item.state]
  return (
    <Alert status="info" statusLabel={<Locale.StatusInformation />} title={says.title} role="note">
      {says.note}
      {isWithThem ? (
        <>
          {' '}
          <StillWithThem committee={item.fromCommittee} locale={around.locale} />
        </>
      ) : null}
    </Alert>
  )
}

/** How a motion stands, by what became of it. */
const STANDS: Record<Outcome, MotionStatus> = { adopted: 'adopted', lost: 'failed', 'not-yet': 'pending', dropped: 'failed', withdrawn: 'withdrawn', unseconded: 'withdrawn', tabled: 'tabled', postponed: 'pending', referred: 'pending', unreached: 'pending', passed: 'pending', 'let-go': 'withdrawn', done: 'adopted' }

/** The words that are voted on, or what is decided by a ballot. */
async function Decided({ here: { site, around }, item, words }: { here: MeetingHere; item: Item; words: ItemInWords }) {
  const { kind } = item
  const effect = effectOf(item)
  if (kind === 'election' && effect?.what === 'office') return <Office site={site} effect={effect} around={around} />
  // Work for committees is read by whose it is, and what has no words yet has nothing to vote on.
  if (!words.pieces || item.work) return words.notes.length > 0 ? <p>{words.notes.join(' ')}</p> : null
  const says = [words.atMeeting, ...words.notes].filter((one) => one !== null)
  return (
    <Motion className={motionStyles.stated} headingLevel={2} title={<MotionWords pieces={words.pieces} />} status={item.outcome ? STANDS[item.outcome] : 'pending'} statusLabel={item.outcome ? outcomeOf(becameOf(item)) : <LocaleMeeting.Proposed />}>
      {says.map((one) => (
        <p key={one}>{one}</p>
      ))}
      {item.bylaws ? (
        <p>
          <LocaleMeeting.BylawsAsSent />
        </p>
      ) : null}
      {effect ? (
        <MotionFacts>
          <MotionFact label={<LocaleMeeting.IfAdopted />}>
            <PeopleSaid effect={effect} names={around.names} locale={around.locale} />
          </MotionFact>
        </MotionFacts>
      ) : null}
    </Motion>
  )
}

/** The documents by their names, and the photos to look at. */
async function Beside({ own, goesWith, place, locale, account }: { own: readonly File[]; /** Which of them the motion asks for. */ goesWith?: Document | null; place: Place; locale: string; /** Whoever looks at them. */ account: string }) {
  const its = own.find(({ id }) => id === goesWith?.file)
  const called = its && (await LocaleMeeting.DocumentNamed.text({ what: asLabel(goesWith!.name, locale), name: its.name }))
  const [photos, documents] = [own.filter(({ kind }) => kind === 'photo'), own.filter(({ kind }) => kind !== 'photo')]
  return (
    <>
      {documents.length > 0 ? (
        <FileList>
          {documents.map(({ id, name, size }) => (
            <FileListItem key={id} name={id === its?.id ? called! : name} size={size} href={href(`/files/${id}`, place)} />
          ))}
        </FileList>
      ) : null}
      {documents
        .filter(({ locked, addedBy }) => locked && addedBy === account)
        .map(({ id, name }) => (
          <Alert key={id} status="warning" statusLabel={<Locale.StatusWarning />} title={`${name}:`} role="note">
            <LocaleMeeting.LockedFile />
          </Alert>
        ))}
      {photos.length > 0 ? (
        <div className={files.photos}>
          {photos.map(({ id, name, alt, caption, width, height }) => (
            <Figure key={id}>
              <FigureMedia>
                {/* eslint-disable-next-line @next/next/no-img-element -- it is for whoever is signed in, and no larger than it is shown */}
                <img src={href(`/files/${id}`, place)} alt={alt ?? caption ?? name} width={width ?? undefined} height={height ?? undefined} loading="lazy" />
              </FigureMedia>
              {caption ? <FigureCaption>{caption}</FigureCaption> : null}
            </Figure>
          ))}
        </div>
      ) : null}
    </>
  )
}

interface Editing {
  here: MeetingHere
  item: Item
  on: OnPage
}

/** What each of them says of itself, or that it goes. */
async function ChangeFiles({ here: { place, whole }, item, on, own }: Editing & { own: readonly File[] }) {
  if (own.length === 0) return null
  const saved = await LocaleMeeting.Saved.text()
  return (
    <Folded name={<LocaleMeeting.ChangeFiles />}>
      <Stack>
        {own.map(({ id, name, kind, caption, alt }) => {
          const action = changeFile.bind(null, place, whole.meeting.code, item.id, id)
          const remove = (
            <Button type="submit" variant="outline" destructive name="do" value="remove">
              <LocaleMeeting.Remove />
            </Button>
          )
          return kind === 'photo' ? (
            <SendForm key={id} action={action} on={on} saved={saved} inline submit={<LocaleMeeting.Save />} button={{ variant: 'outline', name: 'do', value: 'save' }} besides={remove}>
              <p>{name}</p>
              <TextField name="caption" label={<LocaleMeeting.Caption />} note={<LocaleMeeting.CaptionNote />} optional most={300} defaultValue={caption} />
              <TextField name="alt" label={<LocaleMeeting.Alt />} note={<LocaleMeeting.AltNote />} optional most={300} defaultValue={alt} />
            </SendForm>
          ) : (
            <SendForm key={id} action={action} on={on} saved={saved} inline submit={<LocaleMeeting.Remove />} button={{ variant: 'outline', destructive: true, name: 'do', value: 'remove' }}>
              <p>{name}</p>
            </SendForm>
          )
        })}
      </Stack>
    </Folded>
  )
}

/** What was left open, for whoever may only fill that in, and whoever does so first. */
async function FillIn({ here: { site, place, whole, who, around }, item, on, words }: Editing & { words: ItemInWords }) {
  const committee = reportsOn(who, item) ? item.fromCommittee : null
  return (
    <Section title={<LocaleMeeting.FillIn />} plain>
      <Note>{committee ? <LocaleMeeting.FillInCommittee committee={committee} /> : <LocaleMeeting.FillInLede />}</Note>
      <SendForm action={fill.bind(null, place, whole.meeting.code, item.id)} on={on} says={await wordsOfBlanks()} saved={await LocaleMeeting.FilledIn.text()} submit={<LocaleMeeting.FillInButton />}>
        <BlankFields openOnly filled={item.filled!} known={await knownAt(site, whole.attendees, item.filled!.blanks, around.locale)} sentence={await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), around.locale)} by={words.by ?? (await LocaleApp.AMember.text())} />
      </SendForm>
    </Section>
  )
}

/** What the committee says that an earlier meeting sent it to, with how it would read in other words of theirs, and the boxes for whoever speaks for it. */
async function FromCommittee({ here: { place, whole, can, around }, item, on, committee, words }: Editing & { committee: string; words: ItemInWords }) {
  const { code } = whole.meeting
  const isMine = can('report', item)
  const { report: says, recommends } = item
  const isEmpty = !says && !recommends
  if (isEmpty && !isMine) return null
  const reads = asText({ words: item.motion, filled: item.filled }, around.locale) || null
  const isDraft = item.kind === 'amendment'
  return (
    <Section title={<Locale.CommitteeSays committee={inTheirWords(committee, around.locale)} />} id={PART.report}>
      {recommends ? <p>{recommendationInWords(recommends, inTheirWords(committee, around.locale), around.locale)}</p> : null}
      <OtherWords words={words.otherWords} />
      {says ? <Words>{says}</Words> : null}
      {isEmpty ? (
        <p>
          <LocaleMeeting.ReportMissing />
        </p>
      ) : null}
      {isMine ? (
        <Folded name={isEmpty ? <LocaleMeeting.WriteReport /> : <LocaleMeeting.ChangeReport />} isOpen={isEmpty}>
          <SendForm action={report.bind(null, place, code, item.id)} on={on} says={await wordsOfSaying()} submit={<LocaleMeeting.Save />} saved={await LocaleMeeting.Saved.text()}>
            <SaysFields those={saysFor({ hasMotion: isDraft || reads !== null })} was={item} reads={reads} isDraft={isDraft} />
          </SendForm>
        </Folded>
      ) : null}
    </Section>
  )
}

/** What a committee is to do, thing by thing, and how each stands. */
const Work = ({ tasks }: Pick<ItemInWords, 'tasks'>) =>
  tasks.length === 0 ? null : (
    <Section title={<LocaleMeeting.TheWork />} plain>
      <ul>
        {tasks.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </Section>
  )

/** What another body asked of this one, and the page on which its head answers without a meeting. */
function Asked({ here: { who, whole }, item }: Pick<Editing, 'here' | 'item'>) {
  if (!item.asks || item.asks.isBack || !item.referral || !keepsBody(who, whole.meeting.body)) return null
  return (
    <p>
      <TextLink render={<Link href={`/asked/${item.referral}`} />}>
        <LocaleMeeting.AnswerWithoutMeeting />
      </TextLink>
    </p>
  )
}

/** What the organization's documents have about a motion like this one, as it is filled in so far. */
async function TheirWords({ here: { site, whole, around }, item }: { here: MeetingHere; item: Item }) {
  const said = item.filled && (await whatTheySay(site, item.filled, whole.meeting, whole.timeZone))
  if (!said) return null
  return (
    <Section title={<LocaleMeeting.TheySay />} plain={!item.about}>
      <Said said={said} locale={around.locale} isMade />
    </Section>
  )
}

/** A motion from a template: its blanks as they were filled in, and who writes the document that is not there. */
async function TemplateFields({ here: { site, whole, around }, item, name, by, isKept }: Omit<Editing, 'on'> & { name?: string; by: string; isKept: boolean }) {
  const filled = item.filled!
  const known = await knownAt(site, whole.attendees, filled.blanks, around.locale)
  return (
    <>
      {filled.people ? null : <Title was={item} />}
      <BlankFields filled={filled} known={known} sentence={await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), around.locale)} by={by} mover={isKept ? { label: <LocaleMeeting.Mover />, was: name, most: MOST.name } : undefined} />
      {filled.document && !filled.document.file ? <DocumentWaits document={filled.document} committees={known.committees} /> : null}
      <About was={item} />
    </>
  )
}

/** The way to every text that it changes, whole, and to what the apps would go by. */
const AllOfIt = ({ code, item: { id } }: { code: string; item: Item }) => (
  <p>
    <TextLink render={<Link href={`/${code}/items/${id}/change`} />}>
      <LocaleMeeting.WholeRead />
    </TextLink>
  </p>
)

/** What it changes once it is adopted, for everybody to read before they vote on it, and the way to say so. */
async function WhatItDoes({ here: { site, place, whole, around, who }, item, on, mayChange }: Editing & { mayChange: boolean }) {
  // One that is about people from its template on says so by itself.
  if (item.kind !== 'motion' || item.filled?.people || item.work || item.asks || item.outcome !== null) return null
  const [ties, { effect }] = [tiesOf(item), item]
  if (ties.length === 0 && (!mayChange || (effect && !keeps(who, whole.meeting)))) return null
  const { code } = whole.meeting
  const base = `/${code}/items/${item.id}/changes`
  const changing = { base, on, remove: (key: string) => untieItem.bind(null, place, code, item.id, key) }
  const { title, motion } = await itemInWords(item, around)
  const ahead = await allAhead(site, ties, { body: around.body, title, text: item.motion ?? title, filled: item.filled })
  return (
    <Section title={<LocaleMeeting.WhatItChanges />} id={PART.change} plain>
      {effect && mayChange && keeps(who, whole.meeting) ? <PeopleTie effect={effect} names={around.names} locale={around.locale} changing={changing} /> : null}
      <Ties ties={ties} filled={item.filled} said={mayChange ? motion : null} locale={around.locale} ahead={ahead} changing={mayChange ? changing : undefined} />
      {ties.some(({ what }) => what === 'draft') ? <AllOfIt code={code} item={item} /> : null}
      {mayChange && !effect ? (
        <>
          <Note>{ties.length === 0 ? <LocaleMeeting.ChangesNothing /> : <Locale.MotionThenDone />}</Note>
          <Stack row>
            <Button variant="outline" nativeButton={false} render={<Link href={base} />}>
              {ties.length === 0 ? <LocaleMeeting.ChangesSay /> : <LocaleMeeting.ChangesAdd />}
            </Button>
          </Stack>
        </>
      ) : null}
    </Section>
  )
}

/** The words of it, in the boxes they were written in. */
async function ChangeForm({ here, item, on }: Editing) {
  const { site, place, whole, around, who } = here
  const isKept = keeps(who, whole.meeting)
  const says = {
    'needs-title': await LocaleMeeting.NeedsTitle.text(),
    'needs-motion': await LocaleMeeting.NeedsMotion.text(),
    'needs-reporter': await LocaleMeeting.NeedsReporter.text(),
    'not-minutes': await LocaleMeeting.NotMinutes.text(),
    'not-a-day': await Locale.TaskNotADay.text(),
    ...(item.filled ? await wordsOfBlanks() : {}),
    ...(item.kind === 'election' ? await wordsOfPlanning() : {}),
  }
  const { kind, mover } = item
  const as = writtenAs(item)
  const [isReport, isTalkedAbout] = [as === 'report', as === 'talk']
  const isWritten = as !== null
  const isToWrite = isWordless(item)
  const name = item.moverName ?? (mover ? around.names.get(mover) : undefined)
  const by = name ?? ((isToWrite && !isKept && around.names.get(who.sub)) || (await LocaleApp.AMember.text()))
  // Who approves the minutes of this meeting is one of a few, and no words of anybody's own.
  if (item.year?.as === 'minutes') {
    if (!isKept) return null
    const those = await Promise.all((await couldApproveFor(site, whole.meeting, { ref: item.year.to })).map(async ({ ref, name }) => ({ value: ref, label: capital(await nameOfWho(ref, name, around), around.locale) })))
    return those.length < 2 ? null : (
      <Folded name={<LocaleMeeting.Change />}>
        <SendForm action={change.bind(null, place, whole.meeting.code, item.id)} on={on} says={says} submit={<LocaleMeeting.Save />} saved={await LocaleMeeting.Saved.text()}>
          <RadioField name="to" label={<LocaleMeeting.WhoApproves />} defaultValue={item.year.to} items={those} />
        </SendForm>
      </Folded>
    )
  }
  // Nothing about the minutes of the last meeting is said here but how long it takes to approve them.
  if ((!isWritten || item.work) && !isKept) return null
  return (
    <Folded name={isToWrite ? <LocaleMeeting.WriteWords /> : <LocaleMeeting.Change />} isOpen={isReport ? !item.report : isToWrite && (!isKept || item.year?.whom?.includes(who.sub) === true)}>
      <SendForm action={change.bind(null, place, whole.meeting.code, item.id)} on={on} says={says} submit={<LocaleMeeting.Save />} saved={await LocaleMeeting.Saved.text()}>
        {item.work ? (
          <>
            <ChangeWork work={item.work} committees={(await changeableAt(site)).committees} day={wallAt(whole.meeting.startsAt, around.timeZone).day} locale={around.locale} />
            <About was={item} />
          </>
        ) : isReport ? (
          <ReportFields was={item} code={whole.meeting.code} />
        ) : isTalkedAbout ? (
          <>
            <Title was={item} />
            <About was={item} />
          </>
        ) : item.filled ? <TemplateFields here={here} item={item} name={name} by={by} isKept={isKept} /> : isWritten ? <MotionFields was={item} name={name} by={by} isKept={isKept} locale={around.locale} /> : kind === 'amendment' ? <Mover name={name} /> : null}
        {kind === 'election' && item.effect?.what === 'office' ? <ElectionFields was={item.effect} years={(await wayFor(site, item.effect.position.id)).term} /> : null}
        {isWritten || kind === 'minutes' ? null : <About was={item} label={kind === 'amendment' ? <LocaleMeeting.AboutAmendment /> : <LocaleMeeting.AboutElection />} />}
        {isKept ? (
          <Takes was={item} />
        ) : null}
      </SendForm>
    </Folded>
  )
}

/** Where it comes on the agenda, and one place up or down from there. */
async function Placed({ here: { place, whole }, item, on }: Editing) {
  const { sections, meeting } = whole
  const onIt = whole.items.filter(({ state }) => state === 'on')
  const line = [...sections, ...onIt]
  const nth = inLine(onIt).findIndex(({ id }) => id === item.id) + 1
  const section = inSections(sections, onIt).find(({ items }) => items.includes(item))?.section?.name
  const canGo = (way: 'up' | 'down') => stepIn(line, item.id, way) !== undefined
  return (
    <Section title={<LocaleMeeting.Place />}>
      <SendForm
        action={move.bind(null, place, meeting.code, item.id)}
        on={on}
        inline
        saved={await LocaleMeeting.Moved.text()}
        submit={<LocaleMeeting.MoveDown />}
        button={{ variant: 'outline', name: 'way', value: 'down', icon: 'arrow_downward', disabled: !canGo('down') }}
        besides={
          <Button type="submit" variant="outline" name="way" value="up" icon="arrow_upward" disabled={!canGo('up')}>
            <LocaleMeeting.MoveUp />
          </Button>
        }
      >
        <p>{section ? <LocaleMeeting.PlaceIn place={nth} count={onIt.length} section={section} /> : <LocaleMeeting.PlaceOf place={nth} count={onIt.length} />}</p>
      </SendForm>
    </Section>
  )
}

/** Have it leave the agenda, or come back to it. */
async function Leaves({ here: { site, place, whole, can, around }, item, on }: Editing) {
  const { code } = whole.meeting
  const { state, id } = item
  const isThere = state === 'on' || state === 'asked' || state === 'waits'
  const isWithThem = isThere && (await stillWithThem(site.tenant, [item])).size > 0
  return (
    <>
      {can('order') && state === 'aside' ? <SendForm action={back.bind(null, place, code, id)} on={on} inline submit={<LocaleMeeting.PutBack />} button={{ variant: 'outline' }} /> : null}
      {can('order') && isThere ? (
        <Folded name={<LocaleMeeting.SetAside />}>
          <SendForm action={aside.bind(null, place, code, id)} on={on} submit={<LocaleMeeting.SetAsideButton />} button={{ variant: 'outline' }}>
            {/* What the year brought nobody asked for: there is nobody to tell, and somebody to ask why the next time. */}
            <TextField name="note" label={item.year?.said ? <LocaleMeeting.WorkWhy /> : <LocaleMeeting.SetAsideWhy />} note={item.year?.said ? <LocaleMeeting.WorkWhyNote /> : <LocaleMeeting.SetAsideNote />} optional lines={3} most={MOST.note} />
            {isWithThem ? (
              <p>
                <StillWithThem committee={item.fromCommittee} locale={around.locale} />
              </p>
            ) : null}
          </SendForm>
        </Folded>
      ) : null}
      {can('take-back', item) && isThere ? (
        <Folded name={<LocaleMeeting.TakeBack />}>
          <SendForm
            action={takeItBack.bind(null, place, code, id)}
            on={on}
            inline
            submit={<LocaleMeeting.TakeBackButton />}
            button={{ variant: 'outline', destructive: true }}
            ask={{ title: <LocaleMeeting.TakeBackSure />, description: <LocaleMeeting.TakeBackNote />, keep: <LocaleMeeting.Keep /> }}
          >
            <p>
              <LocaleMeeting.TakeBackNote />
            </p>
          </SendForm>
        </Folded>
      ) : null}
    </>
  )
}

/** One thing on the agenda: what is asked for, why, and what to read beforehand; and for whoever may, the boxes to change it in. */
export default async function ItemPage(props: Props) {
  const { item: id } = await props.params
  const { error } = await props.searchParams
  const here = await meetingHere(props, `/items/${encodeURIComponent(id)}`)
  const item = itemHere(here, id)
  const { whole, place, name, around, can, on, who } = here
  const { meeting } = whole
  const { code } = meeting
  const [words, minutes, nobody, counts, unreached] = await Promise.all([
    // What it waits for is over all of it here.
    itemInWords(item.state === 'waits' ? { ...item, state: 'on' } : item, around),
    minutesOfDone(here.site.tenant, who, [item]),
    sentToNobody(here.site, meeting, item),
    countsOn(here.site, { ...whole, items: [item] }).then((those) => those.get(item.id)),
    keeps(who, meeting) ? unreachedOn(here.site, { meeting, items: [item] }).then((those) => those.get(item.id)) : undefined,
  ])
  const own = whole.files.filter((file) => file.item === item.id)
  // Who stands is only there for an election, and what is voted on from home for whatever is.
  const held = item.state === 'on' && item.kind !== 'report' && item.kind !== 'minutes' ? await heldAt(here.site.tenant, code) : undefined
  const election = held?.elections.find((one) => one.id === item.id)
  // Nobody has to be elected to it any more: that is all there is to say, unless somebody stands all the same.
  const filled = election && isFilledAlready(election, whole.filled) ? whole.filled.get(item.id)! : null
  const mayChange = can('change-item', item)
  const mayAdd = can('add-files', item)
  const mayFill = item.filled !== null && can('fill', item)
  const awaited = mayFill && item.filled!.document?.file === null ? item.filled!.document : null
  const editing = { here, item, on }
  // The motion ends in a rule of its own, and what comes after it needs no other.
  const hasMotion = item.kind !== 'election' && words.motion !== null && !item.work
  const isMissing = isEmptyReport(item, whole.files) && hasToDoWith(who, meeting, item)
  const facts: [label: ReactNode, value: ReactNode][] = [
    [<Locale.When key="when" />, whenOf(meeting, around)],
    ...(words.by && !words.isNamed ? [[<LocaleMeeting.From key="from" />, words.by] satisfies [ReactNode, ReactNode]] : []),
    ...(item.minutes ? [[<LocaleMeeting.Time key="time" />, <LocaleMeeting.Takes key="takes" minutes={item.minutes} />] satisfies [ReactNode, ReactNode]] : []),
  ]
  return (
    <Page
      trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${code}` }]}
      eyebrow={kindOf(item)}
      title={words.title}
      status={<ItemBadge item={item} />}
      facts={facts.map(([label, value], nth) => (
        <RecordHeaderFact key={nth} label={label}>
          {value}
        </RecordHeaderFact>
      ))}
    >
      {error !== undefined && mayChange ? (
        <Alert status="danger" statusLabel={<Locale.StatusError />} title={<LocaleMeeting.NotAdded />}>
          <Refused why={refusalIn(error)} />
        </Alert>
      ) : null}
      {/* What waits for the meeting to take it up is nothing the notice says. */}
      {item.state === 'on' || item.state === 'aside' ? <NoticeStands here={here} of="item" /> : null}
      <Aside here={here} item={item} />
      {filled ? <WithGlyph status="success">{await filledInWords(filled, around)}</WithGlyph> : null}
      {held && election ? <AskedHere here={here} held={held} election={election} /> : null}
      <Decided here={here} item={item} words={words} />
      {counts ? (
        <Alert status={isInTime(counts) ? 'info' : 'warning'} statusLabel={isInTime(counts) ? <Locale.StatusInformation /> : <Locale.StatusWarning />} role="note">
          <Counts {...counts} />
        </Alert>
      ) : null}
      {unreached ? (
        <WithGlyph status="info">
          <Locale.Unreached count={unreached} />
        </WithGlyph>
      ) : null}
      <WhatItDoes {...editing} mayChange={mayChange} />
      {words.since || words.from || words.policies.length > 0 ? (
        <Note>
          <Dotted parts={[words.isNamed || words.by ? null : words.from, words.since, words.policies.length > 0 && <FromPolicies policies={words.policies} documents={procedureUrl(here.site)} />]} />
        </Note>
      ) : null}
      {mayFill && openBlanks(item.filled!).length > 0 ? <FillIn {...editing} words={words} /> : null}
      {item.about ? (
        <Section title={<LocaleMeeting.Why />} plain={hasMotion}>
          <Words>{item.about}</Words>
        </Section>
      ) : null}
      <TheirWords here={here} item={item} />
      {words.parts.map(({ id: part, name: called, lines }) => (
        <Section key={part} title={called ?? <LocaleMeeting.WhatWasDone />} plain>
          <PartLines lines={lines} minutes={minutes} />
        </Section>
      ))}
      <Work tasks={words.tasks} />
      <NobodyHeads those={nobody} locale={around.locale} />
      <Asked here={here} item={item} />
      {item.kind !== 'report' && item.fromCommittee && !item.asks ? <FromCommittee {...editing} committee={item.fromCommittee} words={words} /> : null}
      {item.asks ? <OtherWords words={words.otherWords} /> : null}
      {item.kind === 'report' && (item.report || isMissing) ? (
        <Section title={<LocaleMeeting.TheReport />} id={PART.report}>
          {item.report ? (
            <Words>{item.report}</Words>
          ) : (
            <p>
              <LocaleMeeting.ReportMissing />
            </p>
          )}
        </Section>
      ) : null}
      {item.kind === 'amendment' && item.draft ? (
        <Section title={<LocaleMeeting.WhatItChanges />} id={PART.change} plain={!item.about}>
          <Draft site={here.site} draft={item.draft} body={around.body} leads />
          <AllOfIt code={code} item={item} />
        </Section>
      ) : null}
      {held && election && (!filled || stillIn(held, election.id).length > 0) ? (
        <Section title={<LocaleMeeting.ElectionWhoStands />}>
          <WhoStands here={here} held={held} election={election} />
          <Yours here={here} held={held} election={election} />
        </Section>
      ) : null}
      {held ? <FromHome here={here} held={held} item={item} /> : null}
      {own.length > 0 || mayAdd || awaited ? (
        <Section title={<LocaleMeeting.Files />} id={PART.files} plain={hasMotion && !item.about && item.kind !== 'amendment'}>
          {own.length > 0 ? <Beside own={own} goesWith={item.filled?.document} place={place} locale={around.locale} account={who.sub} /> : null}
          {awaited ? <Upload what={awaited.name} to={destinationOf(href('/files', place), { code, item: item.id, isDocument: true })} whose={on.whose} /> : null}
          {mayAdd ? (
            <>
              <Upload to={destinationOf(href('/files', place), { code, item: item.id })} whose={on.whose} />
              <ChangeFiles {...editing} own={mayChange ? own : own.filter(({ addedBy }) => addedBy === who.sub)} />
            </>
          ) : null}
        </Section>
      ) : null}
      {can('order') && item.state === 'on' ? <Placed {...editing} /> : null}
      {mayChange || can('order') || can('take-back', item) ? (
        <Section plain id={isWordless(item) ? PART.words : undefined}>
          {mayChange ? <ChangeForm {...editing} /> : null}
          <Leaves {...editing} />
        </Section>
      ) : null}
    </Page>
  )
}
