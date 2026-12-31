import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { bodiesOf, isSameBody, nameOfBody, type Body } from '@fairgarden/meetings/lib/bodies'
import { languageOf, pathToSchedule } from '@fairgarden/meetings/lib/href'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { timeZoneOf, whoIs } from '@fairgarden/meetings/lib/meetings'
import { keepsBody, plansMeetings, seesYear } from '@fairgarden/meetings/lib/rights'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { monthsAheadOf, type MeetingAhead } from '@fairgarden/meetings/lib/year/ahead'
import { Status } from '../[code]/_ui/Status'
import { NamedPart } from '../[code]/_ui/Year'
import { Locale } from '../../_locales'
import { LocaleYear } from './_locales'
import styles from './year.module.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.YearAhead.text() }
}

const TRAIL = [{ label: <Locale.Meetings />, href: '/' }]

/** One meeting, planned or not, with what comes before it. Or something that is due while nobody plans to meet. */
async function One({ one: { body, bodyName, day, planned, lines, work }, isKept, locale }: { one: MeetingAhead; isKept: boolean; locale: LanguageTag }) {
  const name = await nameOfMeeting(planned ?? { title: null, body, bodyName, kind: 'regular' }, { locale })
  const isToSchedule = !planned && isKept
  const schedules = isToSchedule && day ? await LocaleYear.ScheduleThis.text({ name, date: asDate(day) }) : undefined
  return (
    <IndexRow
      date={
        day ? (
          <time dateTime={day}>
            <Locale.DayOf date={asDate(day)} />
          </time>
        ) : (
          <LocaleYear.NoDay />
        )
      }
    >
      <IndexRowTitle render={<h3 />}>{planned ? <RowLink href={`/${planned.code}`}>{name}</RowLink> : name}</IndexRowTitle>
      <IndexRowMeta>{planned ? <Status meeting={planned} /> : day ? <LocaleYear.NotPlanned /> : <LocaleYear.NoMeetingNote />}</IndexRowMeta>
      {lines.length > 0 ? (
        <ul className={styles.lines}>
          {lines.map(({ id, title, by }) => (
            <li key={id}>
              {title}
              {by ? (
                <>
                  {' '}
                  <span className={styles.by}>
                    <LocaleYear.By who={by} />
                  </span>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {work.length > 0 ? (
        <div className={styles.work}>
          <h4 className={type.typeFieldLabel}>
            <LocaleApp.WorkTitle />
          </h4>
          {work.map((part) => (
            <NamedPart key={part.id} part={part} level="h5" />
          ))}
        </div>
      ) : null}
      {isToSchedule ? (
        <Stack row>
          {day ? (
            <Button render={<Link href={pathToSchedule(body, day)} />} nativeButton={false} aria-label={schedules}>
              <LocaleYear.ScheduleIt />
            </Button>
          ) : (
            <Button render={<Link href={pathToSchedule(body)} />} nativeButton={false}>
              <Locale.Schedule />
            </Button>
          )}
        </Stack>
      ) : null}
    </IndexRow>
  )
}

/** What there is to come in a year, month by month, for whoever plans meetings: each regular day, planned or not, and what the documents have for it. */
export default async function YearPage(props: PageProps) {
  const { site, place, standing } = await memberOf(props, '/year')
  const who = await whoIs(site, standing)
  const { bodies: refs, officer } = who.seats
  if (!seesYear(who)) notFound()
  const [known, zone] = await Promise.all([bodiesOf(site), timeZoneOf(site.tenant)])
  // An officer reads what anybody has who meets; everybody else what is theirs.
  const theirs: Body[] = [...known.filter(({ ref }) => officer || refs.some((one) => isSameBody(one, ref))), ...refs.filter((ref) => !known.some((one) => isSameBody(one.ref, ref))).map((ref) => ({ ref, name: nameOfBody(ref, known) }))]
  const locale = languageOf(place)
  const months = await monthsAheadOf(site, theirs, locale, zone ?? 'UTC')
  const some = months.filter(({ meetings }) => meetings.length > 0)
  const schedule = plansMeetings(who) ? (
    <Button variant="outline" render={<Link href="/new" />} nativeButton={false}>
      <Locale.Schedule />
    </Button>
  ) : null
  return (
    <Page trail={TRAIL} title={<Locale.YearAhead />} lede={<Locale.YearAheadLede />}>
      {some.length === 0 ? (
        <Empty title={<LocaleYear.Nothing />} action={schedule}>
          <LocaleYear.NothingNote />
        </Empty>
      ) : (
        <>
          {months.map(({ month, meetings }) => (
            <Section key={month} title={<Locale.Month date={asDate(`${month}-01`)} />}>
              {meetings.length > 0 ? (
                <IndexRows kind="event">
                  <RowsList>
                    {meetings.map((one) => (
                      <One key={one.id} one={one} isKept={keepsBody(who, one.body)} locale={locale} />
                    ))}
                  </RowsList>
                </IndexRows>
              ) : (
                <p className={styles.none}>
                  <LocaleYear.NobodyMeets />
                </p>
              )}
            </Section>
          ))}
          {schedule ? <Stack row>{schedule}</Stack> : null}
        </>
      )}
    </Page>
  )
}
