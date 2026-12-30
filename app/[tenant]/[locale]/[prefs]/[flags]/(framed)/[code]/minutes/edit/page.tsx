import type { ReactNode } from 'react'
import { notFound, redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Badge } from '@fairgarden/design/feedback/badge'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import type from '@fairgarden/design/utils/type.module.css'
import { href } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import type { HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { approvedWhere, couldApprove } from '@fairgarden/meetings/lib/minutes/approved-where'
import { isIn, saidMotion } from '@fairgarden/meetings/lib/minutes/drafting'
import { minutesDueOn, minutesRules } from '@fairgarden/meetings/lib/minutes/due'
import { approvedOf, draftOf, draftsSent, keptOf, type DraftNow } from '@fairgarden/meetings/lib/minutes/keeping'
import type { Named } from '@fairgarden/meetings/lib/minutes/names'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { saidInWords, writtenMinutes, type WrittenEntry } from '@fairgarden/meetings/lib/minutes/written'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { RadioField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { LookAgain } from '@fairgarden/meetings/lib/ui/LookAgain'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../_locales'
import { LocaleMinutes as Locale } from '../_locales'
import { approveAt, include, saveSummary } from '../actions'
import { Said } from '../../../_said/Said'
import { Suggested } from '../../_suggested/Suggested'
import { StateOf } from '../_ui/facts'
import { namedAt, whereNamed } from '../_ui/named'
import { RightAndSend, why } from '../_ui/Right'
import { SummaryBox } from '../_ui/SummaryBox'
import styles from './edit.module.css'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Writing.text())

/** What was moved about one thing, whether the minutes have it, and the way to put it right. */
async function Motions({ here: { place, on, around }, draft: { minutes, held }, motions }: { here: MeetingHere; draft: DraftNow; motions: readonly HeldMotion[] }) {
  const { code } = held.meeting
  const says = await why()
  const all = await Promise.all(motions.map(async (motion) => ({ motion, is: isIn(motion), said: await saidInWords(minutes, saidMotion(held, motion), around.locale) })))
  return all.map(({ motion, is, said }) => (
      <Stack tight key={motion.id}>
        <Said said={said} />
        <Stack row>
          {is ? (
            <Badge status="success">
              <Locale.IsIn />
            </Badge>
          ) : (
            <Badge>
              <Locale.IsOut />
            </Badge>
          )}
          <SendForm action={include.bind(null, place, code, motion.id, !is)} on={on} says={says} inline="row" submit={is ? <Locale.LeaveOut /> : <Locale.PutIn />} button={{ variant: 'outline', size: 'sm' }} />
          <Correct at={`/${code}/minutes/correct/${motion.id}`} />
        </Stack>
      </Stack>
  ))
}
const Correct = ({ at }: { at: string }) => (
  <TextLink render={<Link href={at} />}>
    <Locale.Correct />
  </TextLink>
)

/** One thing on the agenda: what the minutes say of it, a box for more, and beside it what the two typed at the meeting. */
function Piece({ here, draft, entry, people }: { here: MeetingHere; draft: DraftNow; entry: WrittenEntry; people: readonly Named[] }) {
  const { place, on } = here
  const { held } = draft
  const { code } = held.meeting
  const { id, title, said, summary } = entry
  const notes = held.items.find((one) => one.id === id)?.notes?.trim()
  const motions = held.motions.filter(({ item, outcome }) => item === id && outcome !== null).sort((one, other) => one.nth - other.nth)
  const isElection = entry.entry.said.some((one) => one.said === 'election')
  return (
    <section className={styles.piece}>
      <div className={styles.said}>
        <h3 className={type.typeFieldLabel}>{title}</h3>
        {said.map((one, nth) => (
          <Said key={`${one.key} ${nth}`} said={one} />
        ))}
        {said.length === 0 && !summary ? (
          <Note>
            <Locale.NothingSaid />
          </Note>
        ) : null}
        <SummaryBox code={code} item={id} of={title} summary={summary ?? ''} people={people} on={on} path={href(`/api/v1alpha1/meetings/${code}/items/${id}/summary`, place)} action={saveSummary.bind(null, place, code, id)} />
        {isElection ? (
          <p>
            <Correct at={`/${code}/minutes/correct/${id}`} />
          </p>
        ) : null}
        {motions.length > 0 ? (
          <Folded name={<Locale.Which />}>
            <Stack>
              <Note>
                <Locale.WhichNote />
              </Note>
              <Motions here={here} draft={draft} motions={motions} />
            </Stack>
          </Folded>
        ) : null}
      </div>
      <aside className={styles.notes} aria-label={title}>
        <h4 className={type.typeFieldLabel}>
          <Locale.Notes />
        </h4>
        {notes ? (
          <p className={`${type.typeSmall} ${styles.typed}`}>{notes}</p>
        ) : (
          <Note>
            <Locale.NoNotes />
          </Note>
        )}
      </aside>
    </section>
  )
}

/** Which meeting approves them, and the way to have another do it where the same people don't meet for long. */
async function Where({ here: { site, place, who, whole, on, around } }: { here: MeetingHere }) {
  const { meeting, timeZone } = whole
  const at = await approvedWhere(site.tenant, meeting.code)
  const could = at ? [] : await couldApprove(site.tenant, who, meeting)
  const { locale } = around
  return (
    <Section title={<Locale.WhereTitle />} id="where">
      {at ? (
        <p>
          <Locale.WhereIs name={await nameOfMeeting(at, around)} date={{ value: at.startsAt, timeZone }} />
        </p>
      ) : (
        <p>
          <Locale.WhereNone />
        </p>
      )}
      {could.length > 0 ? (
        <SendForm action={approveAt.bind(null, place, meeting.code)} on={on} says={await why()} submit={<Locale.WherePut />} button={{ variant: 'outline' }}>
          <Note>
            <Locale.WhereOther />
          </Note>
          <RadioField
            name="at"
            label={<Locale.WhereWhich />}
            defaultValue={could[0].code}
            items={await Promise.all(could.map(async (one) => ({ value: one.code, label: [await nameOfWho(one.body, one.bodyName, { locale }), await nameOfMeeting(one, around), await Locale.OnDay.text({ date: { value: one.startsAt, timeZone } }, { locale })].join(', ') })))}
          />
        </SendForm>
      ) : null}
    </Section>
  )
}

/** Write the minutes: what was done is there, and whoever ran the meeting or kept its minutes adds to it, looks it over, and sends it. */
export default async function EditMinutesPage(props: Props) {
  const here = await meetingHere(props, '/minutes/edit')
  const { site, place, whole, name, can, around } = here
  const { meeting, timeZone } = whole
  const { code } = meeting
  const { locale } = around
  if (!can('write-minutes')) notFound()
  const [draft, approved, drafts, kept, { due }] = await Promise.all([draftOf(site, code), approvedOf(site, code), draftsSent(site.tenant, code), keptOf(site.tenant, code), minutesRules(site)])
  if (!draft) notFound()
  if (approved) redirect(href(`/${code}/minutes`, place))
  const { minutes, pieces, held } = draft
  const [{ opening, parts, closing }, people] = await Promise.all([writtenMinutes({ ...minutes, parts: pieces }, locale), namedAt(held, locale)])
  const those = await toCorrect(site, code, locale)
  const last = drafts.at(-1)
  const dueOn = due === null || last ? null : minutesDueOn(meeting, due, timeZone)
  const isLate = dueOn !== null && dueOn < wallAt(new Date(), timeZone).day
  const besides = held.motions.filter(({ item, outcome }) => item === null && outcome !== null)
  const facts: [key: string, label: ReactNode, value: ReactNode][] = [
    ['held', <LocaleBase.When key="held" />, <Locale.OnDay key="day" date={{ value: meeting.startedAt ?? meeting.startsAt, timeZone }} />],
    ...(last ? [['sent', <Locale.LabelSent key="sent" />, <Locale.OnDay key="day" date={{ value: last.madeAt, timeZone }} />] satisfies [string, ReactNode, ReactNode]] : []),
    ...(dueOn ? [['due', <Locale.LabelDue key="due" />, isLate ? <Locale.DueWas key="was" by={asDate(dueOn)} /> : <Locale.DueBy key="by" by={asDate(dueOn)} />] satisfies [string, ReactNode, ReactNode]] : []),
  ]
  return (
    <Page
      wide
      trail={[
        { label: <LocaleBase.Meetings />, href: '/' },
        { label: name, href: `/${code}` },
        { label: <Locale.Minutes />, href: `/${code}/minutes` },
      ]}
      eyebrow={nameOfWho(meeting.body, meeting.bodyName, { locale })}
      title={<Locale.Writing />}
      status={<StateOf is={last ? 'draft' : 'writing'} />}
      facts={facts.map(([key, label, value]) => (
        <RecordHeaderFact key={key} label={label}>
          {value}
        </RecordHeaderFact>
      ))}
      actions={
        <Button nativeButton={false} render={<Link href={`/${code}/minutes/now`} />}>
          <Locale.SeeIt />
        </Button>
      }
    >
      <LookAgain />
      <Stack tight>
        <p>
          <Locale.WritingLede />
        </p>
        <Note>
          <Locale.NotesOnlyYou />
        </Note>
      </Stack>
      <Section title={<Locale.Opening />}>
        <div className={styles.said}>
          {opening.map((one, nth) => (
            <p key={nth}>{one}</p>
          ))}
          <p>
            <Correct at={`/${code}/minutes/correct/people`} />
          </p>
          {besides.length > 0 ? (
            <Folded name={<Locale.Which />}>
              <Stack>
                <Motions here={here} draft={draft} motions={besides} />
              </Stack>
            </Folded>
          ) : null}
        </div>
      </Section>
      {parts.filter(({ entries }) => entries.length > 0).map(({ section, entries }, nth) => (
        <Section key={nth} title={section ?? undefined}>
          {entries.map((entry) => (
            <Piece key={entry.id} here={here} draft={draft} entry={entry} people={people} />
          ))}
        </Section>
      ))}
      <Section title={<Locale.Closing />}>
        <div className={styles.said}>
          {closing.map((one, nth) => (
            <p key={nth}>{one}</p>
          ))}
        </div>
      </Section>
      <RightAndSend
        here={here}
        draft={draft}
        kept={kept}
        last={last}
        named={whereNamed(
          parts.flatMap(({ entries }) => entries),
          people
        )}
        from="edit"
      />
      <Where here={here} />
      {those ? <Suggested here={here} those={those} from="edit" /> : null}
    </Page>
  )
}
