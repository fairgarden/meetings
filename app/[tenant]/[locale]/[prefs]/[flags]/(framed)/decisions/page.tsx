import type { Metadata } from 'next'
import { after } from 'next/server'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { IndexRow, IndexRows, IndexRowsHeader, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import { Field, FieldLabel } from '@fairgarden/design/forms/field'
import { Input } from '@fairgarden/design/forms/input'
import type from '@fairgarden/design/utils/type.module.css'
import { afterwards } from '@fairgarden/meetings/lib/afterwards'
import { findDecisions, isLookedFor, type Found, type Looked } from '@fairgarden/meetings/lib/decisions/finding'
import { DECISION_KINDS } from '@fairgarden/meetings/lib/decisions/kinds'
import { canDoNow, type CanDoNow } from '@fairgarden/meetings/lib/decisions/since'
import { refresh } from '@fairgarden/meetings/lib/decisions/telling'
import { addressOf } from '@fairgarden/meetings/lib/decisions/ties'
import { href, languageOf, type Query } from '@fairgarden/meetings/lib/href'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { whoIs } from '@fairgarden/meetings/lib/meetings'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { RadioField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { memberOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../_locales'
import { OnPreview } from '../../_told/OnPreview'
import { DecisionRows } from '../_decisions/Rows'
import { WhereItStands } from '../_decisions/Stands'
import { LocaleDecisions } from './_locales'
import styles from './decisions.module.css'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Decisions.text() }
}

const ANY = 'any'
const lookedFor = (query: Query): Looked => {
  const one = (name: string) => {
    const value = query[name]
    return typeof value === 'string' ? value.trim().slice(0, 200) : ''
  }
  const year = one('year')
  const body = one('body')
  return { find: one('find').slice(0, 100), kind: DECISION_KINDS.find((kind) => kind === one('kind')) ?? null, body: body && body !== ANY ? body : null, year: /^\d{4}$/.test(year) ? Number(year) : null }
}

/** The box, and under it what else there is to look by, where there is more than one of it. */
function Look({ looked, found: { bodies, years }, at }: { looked: Looked; found: Found; at: string }) {
  const { find, kind, body, year } = looked
  const kinds = { purchase: <LocaleDecisions.KindPurchase />, project: <LocaleDecisions.KindProject />, event: <LocaleDecisions.KindEvent />, other: <LocaleDecisions.KindOther /> }
  return (
    <form method="get" action={at} role="search" className={styles.find}>
      <div className={styles.line}>
        <Field name="find" className={styles.box}>
          <FieldLabel>
            <LocaleDecisions.Find />
          </FieldLabel>
          <Input type="search" defaultValue={find} maxLength={100} />
        </Field>
        <Button type="submit" size="lg">
          <LocaleDecisions.Look />
        </Button>
      </div>
      <Folded name={<LocaleDecisions.Narrow />} isOpen={isLookedFor({ ...looked, find: '' })}>
        <div className={styles.narrow}>
          <RadioField name="kind" beside label={<LocaleDecisions.Kind />} defaultValue={kind ?? ANY} items={[{ value: ANY, label: <LocaleDecisions.KindAny /> }, ...DECISION_KINDS.map((value) => ({ value, label: kinds[value] }))]} />
          {bodies.length > 1 ? <RadioField name="body" beside label={<LocaleDecisions.Body />} defaultValue={body ?? ANY} items={[{ value: ANY, label: <LocaleDecisions.BodyAny /> }, ...bodies.map(({ id, name }) => ({ value: id, label: name }))]} /> : null}
          {years.length > 1 ? <RadioField name="year" beside label={<LocaleDecisions.Year />} defaultValue={year === null ? ANY : String(year)} items={[{ value: ANY, label: <LocaleDecisions.YearAny /> }, ...years.map((one) => ({ value: String(one), label: String(one) }))]} /> : null}
        </div>
      </Folded>
    </form>
  )
}

/** What was recorded before a service did it, for whoever kept those meetings to look over. */
function CanBeDone({ those: all, locale }: { those: readonly CanDoNow[]; locale: LanguageTag }) {
  if (all.length === 0) return null
  return (
    <Section title={<LocaleDecisions.CanNow />}>
      <Note>
        <LocaleDecisions.CanNowNote />
      </Note>
      {all.map(({ action, those }) => (
        <IndexRows key={`${action.service} ${action.id}`} kind="event">
          <IndexRowsHeader>
            <p className={type.typeFieldLabel}>{action.title}</p>
          </IndexRowsHeader>
          <RowsList>
            {those.map((one) => (
              <IndexRow
                key={one.id}
                date={
                  <time dateTime={one.heldOn}>
                    <Locale.DecisionOn date={asDate(one.heldOn)} />
                  </time>
                }
              >
                <IndexRowTitle render={<h3 />}>
                  <RowLink href={`/decisions/${one.id}/carry/${addressOf({ what: 'service', action })}`}>{one.title}</RowLink>
                </IndexRowTitle>
                <WhereItStands decision={one} locale={locale} />
              </IndexRow>
            ))}
          </RowsList>
        </IndexRows>
      ))}
    </Section>
  )
}

/** Everything that was adopted at the meetings somebody may see: what there is still something to do about, and under that the rest. */
export default async function DecisionsPage(props: PageProps) {
  const { site, place, standing } = await memberOf(props, '/decisions')
  const looked = lookedFor(await props.searchParams)
  const locale = languageOf(place)
  const who = await whoIs(site, standing)
  const found = await findDecisions(site, who, looked, locale)
  const { current, archived, more, isAny } = found
  const isSearch = isLookedFor(looked)
  const now = isSearch ? [] : await canDoNow(site, who, current, locale)
  afterwards(site)
  // For the next one who looks: nobody waits for what the other services say. What is in force can have gone out of it since, however long ago it was archived.
  after(() => refresh(site, [...current, ...archived].flatMap(({ ways }) => ways)))
  if (!isAny) {
    return (
      <Page title={<Locale.Decisions />} lede={<Locale.DecisionsLede />}>
        <Empty title={<LocaleDecisions.NoDecisions />}>
          <LocaleDecisions.NoDecisionsNote />
        </Empty>
      </Page>
    )
  }
  const others = (
    <Stack>
      {archived.length > 0 ? (
        <>
          <Note>
            <LocaleDecisions.ArchivedNote />
          </Note>
          <DecisionRows those={archived} locale={locale} />
          {more > 0 ? (
            <Note>
              <LocaleDecisions.ArchivedMore count={more} />
            </Note>
          ) : null}
        </>
      ) : (
        <p>
          <LocaleDecisions.NoArchivedFound />
        </p>
      )}
    </Stack>
  )
  return (
    <Page title={<Locale.Decisions />} lede={<Locale.DecisionsLede />}>
      <OnPreview />
      <Look looked={looked} found={found} at={href('/decisions', place)} />
      {isSearch ? (
        <p role="status">
          <LocaleDecisions.Found count={current.length + archived.length + more} />{' '}
          <TextLink render={<Link href="/decisions" />}>
            <LocaleDecisions.ShowAll />
          </TextLink>
        </p>
      ) : null}
      <CanBeDone those={now} locale={locale} />
      <Section title={<LocaleDecisions.Current />}>
        {current.length > 0 ? <DecisionRows those={current} locale={locale} /> : <p>{isSearch ? <LocaleDecisions.NoCurrentFound /> : <LocaleDecisions.NoCurrent />}</p>}
      </Section>
      {isSearch ? (
        <Section title={<LocaleDecisions.Archived />}>{others}</Section>
      ) : archived.length > 0 ? (
        <Section plain>
          <Folded name={<LocaleDecisions.Archived />}>{others}</Folded>
        </Section>
      ) : null}
    </Page>
  )
}
