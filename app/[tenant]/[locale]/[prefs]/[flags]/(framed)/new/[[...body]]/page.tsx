import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { isBodyRef, type Body } from '@fairgarden/meetings/lib/bodies'
import { href, pathToSchedule, type Place } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import type { MeetingKind } from '@fairgarden/meetings/lib/kinds'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { kindsOf, MOST } from '@fairgarden/meetings/lib/meeting-forms'
import { whoIs } from '@fairgarden/meetings/lib/meetings'
import { regularDayOf } from '@fairgarden/meetings/lib/planning-rules'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { bodiesKept, offerAs, offersFor, type Offers } from '@fairgarden/meetings/lib/scheduling'
import { regularFacts } from '@fairgarden/meetings/lib/season'
import { membersUrl, type Site } from '@fairgarden/meetings/lib/site'
import { asDate, type Regular } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { DayAndTime, RadioField, Sure, TextField, type Choice } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Page, Note } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { LocaleNew } from '../_locales'
import { ByKind, KindField } from '../_ui/ByKind'
import { inHours, lengthsWith } from '../_ui/lengths'
import { LinkField } from '../_ui/LinkField'
import { TimeZoneField } from '../_ui/TimeZoneField'
import { WhenFree } from '../_ui/WhenFree'
import { WhereField } from '../_ui/WhereField'
import styles from '../_ui/new.module.css'
import { schedule } from '../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleNew.Title.text() }
}

const TRAIL = [{ label: <Locale.Meetings />, href: '/' }]

/** Which of them, for somebody who keeps the meetings of several. */
async function Which({ site, bodies, locale }: { site: Site; bodies: readonly Body[]; locale: LanguageTag }) {
  const each = await Promise.all(bodies.map(async ({ ref, name }) => ({ ref, name: await nameOfWho(ref, name, { locale }), regular: await regularDayOf(site, ref) })))
  return (
    <IndexRows kind="article">
      <RowsList>
        {each.map(({ ref, name, regular }) => (
          <IndexRow key={ref}>
            <IndexRowTitle render={<h2 />}>
              <RowLink href={pathToSchedule(ref)}>{name}</RowLink>
            </IndexRowTitle>
            {regular ? (
              <IndexRowMeta>
                <LocaleNew.RegularDay {...regularFacts(regular, locale)} />
              </IndexRowMeta>
            ) : null}
          </IndexRow>
        ))}
      </RowsList>
    </IndexRows>
  )
}

const ByDocuments = ({ regular, locale }: { regular: Regular; locale: LanguageTag }) => <LocaleNew.BecauseDocuments {...regularFacts(regular, locale)} />

const choicesFrom = ({ offers, regular }: Offers, locale: LanguageTag): Choice[] => [
  ...offers.map((offer) => ({
    value: offerAs(offer),
    label: <LocaleNew.WhenOffer at={asDate(offer.day, offer.time)} />,
    note: (
      <>
        {offer.why === 'documents' && regular ? <ByDocuments regular={regular} locale={locale} /> : <LocaleNew.BecauseFree free={offer.free ?? 0} answered={offer.answered ?? 0} />}{' '}
        {offer.why === 'documents' && !regular?.starts ? (
          <>
            <LocaleNew.BecauseLastTime />{' '}
          </>
        ) : null}
        {offer.isLate ? <LocaleNew.NoticeLate /> : offer.noticeBy ? <LocaleNew.NoticeBy by={asDate(offer.noticeBy)} /> : null}
      </>
    ),
  })),
  { value: 'other', label: <LocaleNew.WhenOther /> },
]

const KINDS: Record<MeetingKind, ReactNode> = { regular: <LocaleNew.KindRegular />, annual: <LocaleNew.KindAnnual />, special: <LocaleNew.KindSpecial /> }

async function NewForm({ site, place, who, body, day: picked, locale }: { site: Site; place: Place; who: Who; body: Body; /** The day of it, where they come from the year ahead. */ day: string | undefined; locale: LanguageTag }) {
  const { ref, name } = body
  const offered = await offersFor(site, ref, new Date(), picked)
  const { timeZone, notice, regular, dayAlone, offers, lasts, week, last } = offered
  const [says, called, length, lengths] = await Promise.all([
    Promise.all([LocaleNew.NeedsPurpose.text(), Locale.NeedsDay.text(), Locale.NeedsTime.text(), Locale.IsPast.text(), Locale.NotALink.text(), LocaleNew.NeedsZone.text(), Locale.WhereNotForThis.text(), Locale.WhereNobodyOpens.text()]),
    nameOfMeeting({ title: null, body: ref, bodyName: name, kind: 'regular' }, { locale }),
    inHours(lasts),
    lengthsWith(lasts),
  ])
  const members = membersUrl(site)
  const [purpose, day, time, past, link, zone, notForThis, nobodyOpens] = says
  return (
    <SendForm
      action={schedule.bind(null, place, ref)}
      on={{ page: pathToSchedule(ref, picked), whose: who.sub }}
      says={{ 'needs-purpose': purpose, 'needs-day': day, 'needs-time': time, 'is-past': past, 'not-a-link': link, 'needs-zone': zone, 'not-for-this': notForThis, 'nobody-to-open-it': nobodyOpens }}
      submit={<LocaleNew.Schedule />}
      sending={<LocaleNew.Scheduling />}
      over={
        <Note>
          <span className={styles.usual}>{last ? <LocaleNew.AgendaNext /> : <LocaleNew.AgendaFirst />}</span>
          <span className={styles.special}>
            <LocaleNew.AgendaSpecial />
          </span>
        </Note>
      }
    >
      <ByKind>
        <KindField label={<LocaleNew.Kind />} items={kindsOf(ref).map((kind) => ({ value: kind, label: KINDS[kind] }))} />
        <div className={styles.special}>
          <TextField name="purpose" label={<Locale.Purpose />} note={<Locale.PurposeNote />} lines={3} most={MOST.purpose} />
        </div>
        {offers.length > 0 ? (
          <RadioField
            name="when"
            label={<LocaleNew.When />}
            defaultValue={offerAs(offers[0])}
            items={choicesFrom(offered, locale)}
            note={!notice.inDocuments ? <LocaleNew.NoticeUsual days={notice.days} /> : notice.days === 0 ? <LocaleNew.NoticeNone /> : notice.hours ? <LocaleNew.NoticeHours hours={notice.hours} /> : <LocaleNew.NoticeDocuments days={notice.days} />}
          />
        ) : null}
        <div className={styles.other}>
          <DayAndTime>
            <TextField name="day" label={<Locale.Day />} type="date" defaultValue={dayAlone ?? undefined} note={dayAlone && regular ? <ByDocuments regular={regular} locale={locale} /> : undefined} />
            <TextField name="time" label={<Locale.Time />} type="time" />
          </DayAndTime>
        </div>
        <Sure name="all-the-same">
          <Locale.OutOfSeasonYes />
        </Sure>
        <Folded name={<LocaleNew.Free />}>
          <WhenFree week={week} lasts={length} sayAt={members && `${members}/availability`} />
        </Folded>
        <RadioField name="lasts" label={<Locale.Lasts />} beside defaultValue={String(lasts)} items={lengths} />
        <WhereField site={site} who={who} body={ref} locale={locale} last={last} />
        <LinkField site={site} body={ref} defaultValue={last?.joinUrl} />
        {timeZone === null ? <TimeZoneField name="zone" /> : null}
        <TextField name="title" label={<Locale.Name />} note={<Locale.NameNote name={called} />} optional most={MOST.title} />
      </ByKind>
    </SendForm>
  )
}

/** What comes last in the address of a meeting on a day of the documents. */
const A_DAY = /^\d{4}-\d{2}-\d{2}$/

/** Schedule a meeting: of the one body whose meetings they keep, or of the one they pick. */
export default async function NewPage(props: PageProps<{ body?: string[] }>) {
  const { body: segments, locale: tag } = await props.params
  const locale = tag as LanguageTag
  const { site, place, standing } = await memberOf(props, ['/new', ...(segments ?? []).map(encodeURIComponent)].join('/'))
  const who = await whoIs(site, standing)
  const bodies = await bodiesKept(site, who)
  const day = segments?.at(-1)?.match(A_DAY)?.[0]
  const ref = (day ? segments?.slice(0, -1) : segments)?.map(decodeURIComponent).join(':')
  if (ref !== undefined && !isBodyRef(ref)) notFound()
  if (bodies.length === 0) {
    return (
      <Page trail={TRAIL} title={<LocaleNew.Title />}>
        <Empty title={<LocaleNew.None />}>
          <LocaleNew.NoneNote />
        </Empty>
      </Page>
    )
  }
  if (ref === undefined) {
    if (bodies.length === 1) redirect(href(pathToSchedule(bodies[0].ref), place))
    return (
      <Page trail={TRAIL} title={<LocaleNew.Which />} lede={<LocaleNew.WhichLede />} here={<LocaleNew.Title />}>
        <Which site={site} bodies={bodies} locale={locale} />
      </Page>
    )
  }
  const body = bodies.find((one) => one.ref === ref)
  if (!body) notFound()
  return (
    <Page trail={TRAIL} eyebrow={nameOfWho(ref, body.name, { locale })} title={<LocaleNew.Title />}>
      <NewForm site={site} place={place} who={who} body={body} day={day} locale={locale} />
    </Page>
  )
}
