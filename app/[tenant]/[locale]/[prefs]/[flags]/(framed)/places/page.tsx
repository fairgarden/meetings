import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { IndexRow, IndexRowMeta, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { placesOf } from '@fairgarden/meetings/lib/places'
import { placesHere } from '@fairgarden/meetings/lib/places-here'
import type { KnownPlace } from '@fairgarden/meetings/lib/placing'
import { Dotted } from '@fairgarden/meetings/lib/ui/Dotted'
import { Empty } from '@fairgarden/meetings/lib/ui/Empty'
import { Note, Page, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../_locales'
import { LocalePlaces } from './_locales'
import { GETS_IN, HAS_RESTROOM } from './_ui/access'
import { PlacesOrder } from './_ui/Order'
import { whenUsed, type WhenUsed } from './_ui/when'
import { moveTo } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Places.text() }
}

/** What is said of one under its name. `books` is for whoever may: how many it holds, and whom to ask there. */
const factsOf = (one: KnownPlace, books: boolean, { under }: WhenUsed): ReactNode[] => {
  const { address, ours, wheelchair, restroom, holds, contactName, contactPhone } = one
  const when = under(one).filter(Boolean)
  return [
    address,
    when.length > 0 ? <Dotted key="when" parts={when} /> : null,
    <Dotted
      key="is"
      parts={[ours && <Locale.NeedsNoBooking key="ours" />, books && holds !== null && <LocalePlaces.HoldsCount key="holds" count={holds} />, GETS_IN[wheelchair], HAS_RESTROOM[restroom]]}
    />,
    books && (contactName || contactPhone) ? <Dotted key="ask" parts={[contactName && <LocalePlaces.AskFor key="name" name={contactName} />, contactPhone]} /> : null,
  ]
}

const Row = ({ one, when }: { one: KnownPlace; when: WhenUsed }) => (
  <Stack tight>
    <TextLink render={<Link href={`/places/${one.id}`} />}>{one.name}</TextLink>
    {factsOf(one, true, when).map((fact, nth) => (fact ? <Note key={nth}>{fact}</Note> : null))}
  </Stack>
)

/** Where meetings are held, in the order the places are asked in: for whoever books them to keep, and for whoever chairs or keeps minutes to read. */
export default async function PlacesPage(props: PageProps) {
  const { site, place, who, books } = await placesHere(props, '/places')
  const those = await placesOf(site.tenant)
  const when = await whenUsed(site, those, (await props.params).locale as LanguageTag)
  const on: OnPage = { page: '/places', whose: who.sub }
  return (
    <Page title={<Locale.Places />} lede={books ? <LocalePlaces.Lede /> : <LocalePlaces.LedeReading />}>
      {those.length === 0 ? (
        <Empty title={<LocalePlaces.None />}>{books ? <LocalePlaces.NoneNote /> : null}</Empty>
      ) : books ? (
        <Stack>
          <PlacesOrder lines={those.map((one) => ({ id: one.id, name: one.name, row: <Row one={one} when={when} /> }))} action={moveTo.bind(null, place)} on={on} />
          <noscript>
            <p>
              <LocalePlaces.NoScript />
            </p>
          </noscript>
        </Stack>
      ) : (
        <IndexRows kind="ranked">
          <RowsList>
            {those.map((one, nth) => (
              <IndexRow key={one.id} rank={nth + 1}>
                <IndexRowTitle render={<h2 />}>{one.name}</IndexRowTitle>
                {factsOf(one, false, when).map((fact, at) => (fact ? <IndexRowMeta key={at}>{fact}</IndexRowMeta> : null))}
              </IndexRow>
            ))}
          </RowsList>
        </IndexRows>
      )}
      {books ? (
        <Stack row>
          <Button variant="solid" render={<Link href="/places/new" />} nativeButton={false}>
            <LocalePlaces.Add />
          </Button>
        </Stack>
      ) : null}
    </Page>
  )
}
