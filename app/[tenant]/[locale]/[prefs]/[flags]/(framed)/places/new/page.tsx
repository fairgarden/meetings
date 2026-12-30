import type { Metadata } from 'next'
import { placesHere } from '@fairgarden/meetings/lib/places-here'
import { Page } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { LocalePlaces } from '../_locales'
import { PlaceFields } from '../_ui/Fields'
import { whatIsWrong } from '../_ui/wrong'
import { add } from '../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocalePlaces.NewTitle.text() }
}

/** Put a place on the list. */
export default async function NewPlacePage(props: PageProps) {
  const { site, place, who } = await placesHere(props, '/places/new', { toBook: true })
  return (
    <Page trail={[{ label: <Locale.Places />, href: '/places' }]} title={<LocalePlaces.NewTitle />}>
      <SendForm action={add.bind(null, place)} on={{ page: '/places/new', whose: who.sub }} says={await whatIsWrong()} submit={<LocalePlaces.SaveNew />}>
        <PlaceFields site={site} />
      </SendForm>
    </Page>
  )
}
