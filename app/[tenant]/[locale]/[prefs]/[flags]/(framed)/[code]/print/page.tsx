import type { ReactNode } from 'react'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { inSections } from '@fairgarden/meetings/lib/agenda-order'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import { allAhead, type Ahead } from '@fairgarden/meetings/lib/decisions/ahead'
import { tiesOf } from '@fairgarden/meetings/lib/decisions/ties'
import { wholeOfDraft } from '@fairgarden/meetings/lib/decisions/whole'
import { asTyped } from '@fairgarden/meetings/lib/href'
import { inTheirWords, itemInWords, nameOfWho, placeInWords, whenOf, whereOf } from '@fairgarden/meetings/lib/in-words'
import { isToCome, purposeOf } from '@fairgarden/meetings/lib/kinds'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import type { Item } from '@fairgarden/meetings/lib/meetings'
import { isDelivered } from '@fairgarden/meetings/lib/notices'
import { recommendationInWords } from '@fairgarden/meetings/lib/referrals/in-words'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Fact, Facts } from '@fairgarden/meetings/lib/ui/Facts'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import { PrintButton } from '@fairgarden/meetings/lib/ui/PrintButton'
import { Words } from '@fairgarden/meetings/lib/ui/Words'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { Locale as LocaleMeeting } from '../_locales'
import { OtherWords } from '../../../_referral/Says'
import { Texts } from '../../_decisions/Texts'
import { Draft } from '../_item/Draft'
import { Agenda, Waiting } from '../_ui/Agenda'
import { Told } from '../_ui/Told'
import { RulesOnPaper } from '../_whole/WholeChange'
import styles from './print.module.css'

type Props = PageProps<{ code: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => LocaleMeeting.Print.text())

/** When and where, and who runs it. */
async function WhenAndWhere({ here: { site, who, whole, around } }: { here: MeetingHere }) {
  const { at } = whole
  const [place, there] = await Promise.all([whereOf(whole.meeting, around), at && isToCome(whole.meeting.state) ? placeInWords(at, around) : []])
  const { code, joinUrl, kind, chair, secretary, ...meeting } = whole.meeting
  // Where nothing here delivers, this is what is handed out to tell everybody of a new one.
  const purpose = keeps(who, whole.meeting) && !isDelivered(site) ? whole.meeting.purpose : purposeOf(whole.meeting)
  const called = (account: string) => around.names.get(account) ?? <LocaleApp.AMember />
  const facts: [label: ReactNode, value: ReactNode][] = [
    [<LocaleApp.LabelWhen key="when" />, whenOf(meeting, around)],
    ...(place ? [[<LocaleApp.LabelWhere key="where" />, place] satisfies [ReactNode, ReactNode]] : []),
    ...there.flatMap(({ label, value, isText }): [ReactNode, ReactNode][] => (isText ? [] : [[label, value]])),
    ...(joinUrl ? [[<LocaleApp.LabelCall key="call" />, asTyped(joinUrl)] satisfies [ReactNode, ReactNode]] : []),
    ...(kind === 'special' && purpose ? [[<LocaleApp.LabelPurpose key="purpose" />, purpose] satisfies [ReactNode, ReactNode]] : []),
    ...(chair ? [[<LocaleMeeting.Chair key="chair" />, called(chair)] satisfies [ReactNode, ReactNode]] : []),
    ...(secretary ? [[<LocaleMeeting.Secretary key="secretary" />, called(secretary)] satisfies [ReactNode, ReactNode]] : []),
    [<LocaleMeeting.Online key="online" />, asTyped(`${site.url}/${code}`)],
  ]
  return (
    <>
      <Facts>
        {facts.map(([label, value], nth) => (
          <Fact key={nth} label={label}>
            {value}
          </Fact>
        ))}
      </Facts>
      {there.map(({ label, value, isText }) => (isText ? <Told key={label} label={label} what={value} /> : null))}
    </>
  )
}

/** Whether there is more to read of one than its line on the agenda. */
const hasMore = ({ about, report, recommends, asks, draft }: Item, ahead: readonly (Ahead | null)[]): boolean => Boolean(about || report || (recommends && !asks) || draft) || ahead.length > 0

/** What motions that are no change to the documents by themselves do to them, by the item. */
const aheadIn = async ({ site, around }: MeetingHere, items: readonly Item[]): Promise<ReadonlyMap<string, readonly (Ahead | null)[]>> =>
  new Map(
    await Promise.all(
      items.map(async (item) => {
        const { title } = await itemInWords(item, around)
        const isOpen = item.kind === 'motion' && item.outcome === null
        return [item.id, isOpen ? [...(await allAhead(site, tiesOf(item), { body: around.body, title, text: item.motion ?? title, filled: item.filled })).values()] : []] as const
      })
    )
  )

/** What there is to read of an item besides its line on the agenda, under the number it has there. */
async function ToRead({ here: { site, around }, item, nth, ahead }: { here: MeetingHere; item: Item; nth: number; ahead: readonly (Ahead | null)[] }) {
  const { title, otherWords } = await itemInWords(item, around)
  const { recommends, report, fromCommittee } = item
  const isTheirs = (recommends || report) && item.kind !== 'report' && fromCommittee !== null
  // What it means is as much a part of what everybody has beforehand as its words.
  const whole = item.draft ? await ifAtAll(wholeOfDraft(site, item.draft)) : undefined
  return (
    <section className={styles.item}>
      <h3 className={type.typeFieldLabel}>
        <LocaleMeeting.NumberedItem nth={nth} title={title} />
      </h3>
      {item.about ? <Words deeper>{item.about}</Words> : null}
      {isTheirs ? (
        <h4 className={type.typeRunin}>
          <Locale.CommitteeSays committee={inTheirWords(fromCommittee, around.locale)} />
        </h4>
      ) : null}
      {isTheirs && recommends ? <p>{recommendationInWords(recommends, inTheirWords(fromCommittee, around.locale), around.locale)}</p> : null}
      <OtherWords words={otherWords} />
      {report ? <Words deeper>{report}</Words> : null}
      {item.draft ? <Draft site={site} draft={item.draft} body={around.body} deeper /> : null}
      {whole ? <RulesOnPaper rules={whole.rules} /> : null}
      {ahead.map((one, at) => (
        <Texts key={at} texts={one && one.texts} />
      ))}
    </section>
  )
}

/** The notice and the agenda on paper: for the wall, for whoever has no email, and as the file that goes with the notice. */
export default async function PrintPage(props: Props) {
  const here = await meetingHere(props, '/print')
  const { site, place, whole, name, around } = here
  const { meeting, sections, items } = whole
  const counted = inSections(sections, items.filter(({ state }) => state === 'on')).flatMap(({ items: own }) => own)
  const own = (await brandOf(site, place))?.name
  const ahead = await aheadIn(here, counted)
  const its = (item: Item) => ahead.get(item.id) ?? []
  return (
    <Page
      signed
      trail={[{ label: <Locale.Meetings />, href: '/' }, { label: name, href: `/${meeting.code}` }]}
      here={<LocaleMeeting.Print />}
      eyebrow={own ? `${own} · ${await nameOfWho(meeting.body, meeting.bodyName, around)}` : nameOfWho(meeting.body, meeting.bodyName, around)}
      title={name}
      lede={meeting.kind === 'special' ? <LocaleApp.NoticeLedeSpecial /> : <LocaleApp.NoticeLede />}
    >
      <div className={styles.controls}>
        <span className={styles.button}>
          <PrintButton>
            <LocaleMeeting.Print />
          </PrintButton>
        </span>
        <Note>
          <LocaleMeeting.PrintNote />
        </Note>
      </div>
      <WhenAndWhere here={here} />
      <Section title={<LocaleMeeting.Agenda />}>
        {counted.length > 0 ? <Agenda here={here} onPaper /> : <Empty title={<LocaleMeeting.AgendaEmpty />} />}
        <Waiting here={here} onPaper />
      </Section>
      {counted.some((item) => hasMore(item, its(item))) ? (
        <Section title={<LocaleMeeting.AdditionalInformation />}>
          <Note>
            <LocaleMeeting.AdditionalInformationNote />
          </Note>
          {counted.map((item, nth) => (hasMore(item, its(item)) ? <ToRead key={item.id} here={here} item={item} nth={nth + 1} ahead={its(item)} /> : null))}
        </Section>
      ) : null}
    </Page>
  )
}
