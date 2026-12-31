import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { IndexRow, IndexRowDek, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Badge } from '@fairgarden/design/feedback/badge'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import { href, languageOf } from '@fairgarden/meetings/lib/href'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { timeZoneOf, whoIs } from '@fairgarden/meetings/lib/meetings'
import { pastMeetings, type PastMeeting } from '@fairgarden/meetings/lib/minutes/past'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../_locales'
import { LocalePast } from './_locales'
import styles from './past.module.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.PastMeetings.text() }
}

const STATE = {
  approved: (
    <Badge status="success">
      <LocalePast.MinutesApproved />
    </Badge>
  ),
  draft: (
    <Badge status="info">
      <LocalePast.MinutesDraft />
    </Badge>
  ),
}

async function One({ one: { meeting, name, whose, minutes, decided, found }, timeZone, locale }: { one: PastMeeting; timeZone: string; locale: LanguageTag }) {
  const { code, startedAt, startsAt } = meeting
  const at = startedAt ?? startsAt
  const list = (outcome: string) => decided.filter((one) => one.outcome === outcome && one.elected.length === 0).map(({ title }) => title)
  const [adopted, notYet, lost] = [list('adopted'), list('not-yet'), list('lost')]
  const all = new Intl.ListFormat(locale)
  const elected = await Promise.all(decided.flatMap((one) => (one.elected.length > 0 ? [LocalePast.ElectedTo.text({ names: all.format(one.elected), position: one.title }, { locale })] : [])))
  return (
    <IndexRow
      date={
        <time dateTime={at.toISOString()}>
          <Locale.DayOf date={{ value: at, timeZone }} />
        </time>
      }
    >
      <IndexRowTitle render={<h3 />}>
        <RowLink href={minutes ? `/${code}/minutes` : `/${code}`}>{name}</RowLink> {minutes ? STATE[minutes] : null}
      </IndexRowTitle>
      <IndexRowMeta>{whose}</IndexRowMeta>
      {found.length > 0 ? (
        found.slice(0, 3).map(({ title, text }, nth) => (
          <IndexRowDek key={nth}>
            {title}
            {text ? `: ${text}` : null}
          </IndexRowDek>
        ))
      ) : (
        <>
          {adopted.length > 0 ? (
            <IndexRowDek>
              <LocalePast.Adopted what={adopted.join('; ')} />
            </IndexRowDek>
          ) : null}
          {elected.length > 0 ? (
            <IndexRowDek>
              <LocalePast.Elected what={elected.join('; ')} />
            </IndexRowDek>
          ) : null}
          {notYet.length > 0 ? (
            <IndexRowDek>
              <LocalePast.NotYet what={notYet.join('; ')} />
            </IndexRowDek>
          ) : null}
          {lost.length > 0 ? (
            <IndexRowDek>
              <LocalePast.Lost what={lost.join('; ')} />
            </IndexRowDek>
          ) : null}
          {decided.length === 0 ? (
            <IndexRowDek>
              {meeting.state === 'adjourned' ? <LocalePast.NothingDecided /> : <LocalePast.NotKept />}
            </IndexRowDek>
          ) : null}
        </>
      )}
    </IndexRow>
  )
}

/** The meetings that are over, by the year, with what was decided at each, and a box to look for something in. */
export default async function PastPage(props: PageProps) {
  const { site, place, standing } = await memberOf(props, '/past')
  const asked = (await props.searchParams)?.find
  const find = (typeof asked === 'string' ? asked : '').trim().slice(0, 100)
  const [all, zone] = await Promise.all([pastMeetings(site, await whoIs(site, standing), { find, locale: languageOf(place) }), timeZoneOf(site.tenant)])
  const timeZone = zone ?? 'UTC'
  const years = [...new Set(all.map(({ year }) => year))]
  return (
    <Page title={<Locale.PastMeetings />} lede={<Locale.PastMeetingsLede />}>
      {all.length > 0 || find ? (
        <form method="get" action={href('/past', place)} role="search" className={styles.find}>
          <Field name="find" className={styles.box}>
            <FieldLabel>
              <LocalePast.Find />
            </FieldLabel>
            <Input type="search" defaultValue={find} maxLength={100} />
          </Field>
          <Button type="submit" size="lg">
            <LocalePast.Look />
          </Button>
        </form>
      ) : null}
      {find ? (
        <Note>
          <LocalePast.Found count={all.length} find={find} />
        </Note>
      ) : null}
      {all.length === 0 ? (
        find ? null : (
          <Empty title={<LocalePast.NoPastMeetings />}>
            <LocalePast.NoPastMeetingsNote />
          </Empty>
        )
      ) : (
        years.map((year) => (
          <Section key={year} title={String(year)}>
            <IndexRows kind="event">
              <RowsList>
                {all.filter((one) => one.year === year).map((one) => (
                  <One key={one.meeting.code} one={one} timeZone={timeZone} locale={languageOf(place)} />
                ))}
              </RowsList>
            </IndexRows>
          </Section>
        ))
      )}
    </Page>
  )
}
