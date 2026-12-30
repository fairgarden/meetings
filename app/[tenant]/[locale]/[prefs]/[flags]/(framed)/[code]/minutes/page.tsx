import type { ReactNode } from 'react'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { RecordHeaderFact } from '@fairgarden/design/page/record-header'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { decisionsIn } from '@fairgarden/meetings/lib/decisions/reading'
import { asTyped, href } from '@fairgarden/meetings/lib/href'
import { itemInWords, nameOfMeeting, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { correctedSince, nextToAsk } from '@fairgarden/meetings/lib/minutes/approved-where'
import { approvedOf, changesIn, draftOf, draftsSent, keptOf, nameOfEdition, rightsOf, type Edition } from '@fairgarden/meetings/lib/minutes/keeping'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { NotOnPaper, Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { keeps } from '@fairgarden/meetings/lib/rights'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../_locales'
import { LocaleMinutes as Locale } from './_locales'
import { Suggested } from '../_suggested/Suggested'
import { Decided } from '../_ui/Decided'
import { correctLater } from './actions'
import { MinutesBody, type Shown } from './_ui/Body'
import { RightBy, StateOf, WhatItIs } from './_ui/facts'
import { RightAndSend, why } from './_ui/Right'
import styles from './_ui/minutes.module.css'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Minutes.text())

const pdfAt = (code: string, which: string) => `/print/${code}/minutes/${which}/minutes.pdf`

/** Everything that was sent or approved: each as it was, for good. */
function Versions({ here: { place, whole }, all }: { here: MeetingHere; all: readonly Edition[] }) {
  const { meeting, timeZone } = whole
  const drafts = all.filter(({ kind }) => kind === 'draft').length
  return (
    <Folded name={<Locale.Versions />}>
      <ul className={styles.list}>
        {all.map((one) => (
          <li key={one.id}>
            <TextLink href={href(pdfAt(meeting.code, nameOfEdition(one)), place)}>{one.kind === 'approved' ? <Locale.VersionApproved /> : drafts > 1 ? <Locale.VersionDraft nth={one.nth} /> : <Locale.VersionDraftOnly />}</TextLink>, <Locale.VersionMade date={{ value: one.madeAt, timeZone }} />
          </li>
        ))}
      </ul>
    </Folded>
  )
}

/** What was decided about them afterwards, and the way to have something in them put right. They stay as they are. */
async function Since({ here: { site, place, who, whole, on, around } }: { here: MeetingHere }) {
  const { meeting, timeZone } = whole
  const [since, next, says] = await Promise.all([correctedSince(site.tenant, meeting.code), nextToAsk(site.tenant, who, meeting), why()])
  const all = await Promise.all(since.map(async ({ item, meeting: at }) => ({ at, ...(await itemInWords(item, { ...around, body: at.body }, { isPast: true })) })))
  const at = next && { name: await nameOfMeeting(next, around), date: { value: next.startsAt, timeZone } }
  return (
    <>
      {all.length > 0 ? (
        <Section title={<Locale.CorrectedSince />} id="since">
          <Note>
            <Locale.CorrectedSinceNote />
          </Note>
          <ul className={styles.list}>
            {all.map(({ at: where, title, motion }) => (
              <li key={`${where.code} ${motion}`}>
                {motion ?? title}{' '}
                <TextLink render={<Link href={`/${where.code}/minutes`} />}>
                  <Locale.OnDay date={{ value: where.startedAt ?? where.startsAt, timeZone }} />
                </TextLink>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      <Folded name={<Locale.WrongLater />}>
        {at ? (
          <SendForm action={correctLater.bind(null, place, meeting.code)} on={on} says={{ ...says, needed: await Locale.WrongLaterNeeded.text() }} submit={<Locale.WrongLaterAsk />}>
            <Note>
              <Locale.WrongLaterNote {...at} />
            </Note>
            <TextField name="words" label={<Locale.WrongLaterWords />} lines={3} most={MOST.note} />
          </SendForm>
        ) : (
          <Note>
            <Locale.WrongLaterNoNext />
          </Note>
        )}
      </Folded>
    </>
  )
}

/** The minutes of a meeting as everybody reads them: the last draft that was sent, or what was approved. */
export default async function MinutesPage(props: Props) {
  const here = await meetingHere(props, '/minutes')
  const { site, place, who, whole, name, can, around } = here
  const { meeting, timeZone } = whole
  const { code, state } = meeting
  const { locale } = around
  const isOver = state === 'adjourned'
  const [approved, drafts, now] = isOver ? await Promise.all([approvedOf(site, code), draftsSent(site.tenant, code), draftOf(site, code)]) : [undefined, [], undefined]
  const writes = can('write-minutes') && !approved
  const last = approved ?? drafts.at(-1)
  // Whoever says that they are right reads them before that: also once more, where they changed since a draft was sent. Whoever writes them has a page for it.
  const looksOver = !approved && now !== undefined && rightsOf(who, now.held).length > 0
  const unsent = now && ((!last && (writes || looksOver)) || (looksOver && !writes && last?.digest !== now.digest)) ? now : undefined
  const edition = unsent ? undefined : last
  const shown: Shown | undefined = edition ?? (unsent && { minutes: unsent.minutes, changes: await changesIn(site, unsent.minutes, { atAll: true }) })
  const which = edition ? nameOfEdition(edition) : 'now'
  const [those, decisions] = shown ? await Promise.all([toCorrect(site, code, locale), decisionsIn(site, [meeting], locale)]) : [undefined, []]
  const writtenDown = new Set(decisions.flatMap(({ id, nature }) => (nature === 'ways' || nature === 'documents' ? [id] : [])))
  const write = (
    <Button variant={edition ? 'outline' : 'solid'} nativeButton={false} render={<Link href={`/${code}/minutes/edit`} />}>
      {edition ? <Locale.GoOnWriting /> : <Locale.WriteThem />}
    </Button>
  )
  const facts: [key: string, label: ReactNode, value: ReactNode][] = [
    ...(edition && drafts.length > 0 ? [['sent', <Locale.LabelSent key="sent" />, <Locale.OnDay key="day" date={{ value: drafts.at(-1)!.madeAt, timeZone }} />] satisfies [string, ReactNode, ReactNode]] : []),
    ...(approved?.approved ? [['approved', <Locale.LabelApproved key="approved" />, <Locale.OnDay key="day" date={asDate(approved.approved.on)} />] satisfies [string, ReactNode, ReactNode]] : []),
    ...(edition?.chair && edition.secretary ? [['right', <Locale.LabelRight key="right" />, <RightBy key="by" {...edition} />] satisfies [string, ReactNode, ReactNode]] : []),
  ]
  const header = {
    trail: [
      { label: <LocaleBase.Meetings />, href: '/' },
      { label: name, href: `/${code}` },
    ],
    here: <Locale.Minutes />,
    eyebrow: nameOfWho(meeting.body, meeting.bodyName, { locale }),
    title: <LocaleApp.MinutesOf name={name} />,
  }
  if (!shown) {
    return (
      <Page {...header}>
        {isOver ? (
          <Empty title={<Locale.NotYetTitle />}>
            <Locale.NotYet />
          </Empty>
        ) : (
          <Empty title={<Locale.NotOverTitle />}>
            <Locale.NotOver />
          </Empty>
        )}
      </Page>
    )
  }
  return (
    <Page
      {...header}
      status={<StateOf is={edition?.kind ?? 'writing'} />}
      facts={
        <>
          <RecordHeaderFact label={<LocaleBase.When />}>
            <Locale.OnDay date={{ value: meeting.startedAt ?? meeting.startsAt, timeZone }} />
          </RecordHeaderFact>
          {facts.map(([key, label, value]) => (
            <RecordHeaderFact key={key} label={label}>
              {value}
            </RecordHeaderFact>
          ))}
        </>
      }
    >
      <p>
        <WhatItIs here={here} edition={edition} />
      </p>
      <NotOnPaper>
        <Stack row>
          {writes && !edition ? write : null}
          <Button variant={edition ? 'solid' : 'outline'} nativeButton={false} render={<a href={href(pdfAt(code, which), place)} />}>
            <Locale.Download />
          </Button>
          <Button variant="text" nativeButton={false} render={<Link href={`/${code}/minutes/${which}`} />}>
            <Locale.Print />
          </Button>
          {writes && edition ? write : null}
        </Stack>
      </NotOnPaper>
      <MinutesBody shown={shown} showing={{ code, place, locale, address: asTyped(`${site.url}/${code}/minutes`), writtenDown }} />
      <NotOnPaper>
        {keeps(who, meeting) ? <Decided here={here} /> : null}
        {approved ? <Since here={here} /> : null}
        {those && last && !approved ? <Suggested here={here} those={those} from="read" /> : null}
        {unsent && looksOver && !writes ? <RightAndSend here={here} draft={unsent} kept={await keptOf(site.tenant, code)} last={drafts.at(-1)} named={[]} from="read" /> : null}
        {last ? (
          <>
            <Versions here={here} all={[...(approved ? [approved] : []), ...drafts.toReversed()]} />
            <Note>
              <Locale.VersionsNote />
            </Note>
          </>
        ) : null}
      </NotOnPaper>
    </Page>
  )
}
