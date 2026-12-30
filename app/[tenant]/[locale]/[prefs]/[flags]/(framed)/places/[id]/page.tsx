import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { stepIn } from '@fairgarden/meetings/lib/agenda-order'
import { bodiesOf, isBodyRef, nameOfBody } from '@fairgarden/meetings/lib/bodies'
import type { Place } from '@fairgarden/meetings/lib/href'
import { nameOfWho } from '@fairgarden/meetings/lib/in-words'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { keptAtPlace, noticesFor, placesOf } from '@fairgarden/meetings/lib/places'
import { placesHere } from '@fairgarden/meetings/lib/places-here'
import type { KnownPlace } from '@fairgarden/meetings/lib/placing'
import type { Site } from '@fairgarden/meetings/lib/site'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { LocalePlaces } from '../_locales'
import { PlaceFields } from '../_ui/Fields'
import { whatIsWrong } from '../_ui/wrong'
import { change, endKept, step, takeItOff } from '../actions'

type Props = PageProps<{ id: string }>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant } = await params
  const { session } = await viewerOf(tenant)
  // By its name only on the page itself, which is for whoever books it.
  return session ? { title: await LocalePlaces.ChangeTitle.text() } : {}
}

interface Editing {
  place: Place
  one: KnownPlace
  on: OnPage
}

/** Where it is on the list, and one place up or down from there. */
async function Placed({ place, one, on, all }: Editing & { all: readonly KnownPlace[] }) {
  const canGo = (way: 'up' | 'down') => stepIn(all, one.id, way) !== undefined
  return (
    <Section title={<LocalePlaces.Order />}>
      <SendForm
        action={step.bind(null, place, one.id)}
        on={on}
        inline
        saved={await LocalePlaces.Moved.text()}
        submit={<LocalePlaces.MoveDown />}
        button={{ variant: 'outline', name: 'way', value: 'down', icon: 'arrow_downward', disabled: !canGo('down') }}
        besides={
          <Button type="submit" variant="outline" name="way" value="up" icon="arrow_upward" disabled={!canGo('up')}>
            <LocalePlaces.MoveUp />
          </Button>
        }
      >
        <p>
          <LocalePlaces.PlaceOf place={all.indexOf(one) + 1} count={all.length} />
        </p>
      </SendForm>
    </Section>
  )
}

/** For whose regular meetings they keep it, and until when. */
async function Kept({ site, place, one, on, locale }: Editing & { site: Site; locale: LanguageTag }) {
  const [kept, bodies] = await Promise.all([keptAtPlace(site.tenant, one.id), bodiesOf(site)])
  if (kept.length === 0) return null
  const names = await Promise.all(kept.map(({ body }) => nameOfWho(body, isBodyRef(body) ? nameOfBody(body, bodies) : null, { locale })))
  return (
    <Section title={<LocalePlaces.Kept />}>
      {kept.map(({ body, until }, nth) => (
        <SendForm key={body} action={endKept.bind(null, place, one.id, body)} on={on} inline submit={<LocalePlaces.KeptEnd />} button={{ variant: 'outline' }}>
          <p>
            <LocalePlaces.KeptUntil body={names[nth]} until={asDate(until)} />
          </p>
        </SendForm>
      ))}
      <Note>
        <LocalePlaces.KeptNote />
      </Note>
    </Section>
  )
}

/** One place on the list, for whoever may book it: all there is known of it. */
export default async function PlacePage(props: Props) {
  const { id, locale } = await props.params
  const page = `/places/${encodeURIComponent(id)}`
  const { site, place, who } = await placesHere(props, page, { toBook: true })
  const all = await placesOf(site.tenant)
  const one = all.find((each) => each.id === id)
  if (!one) notFound()
  const scheduled = await noticesFor(site.tenant, id)
  const editing = { place, one, on: { page, whose: who.sub } }
  return (
    <Page trail={[{ label: <Locale.Places />, href: '/places' }]} title={one.name}>
      {scheduled > 0 ? (
        <Alert status="warning" statusLabel={<Locale.StatusWarning />} title={<LocalePlaces.NoticesTitle count={scheduled} />} role="note">
          <LocalePlaces.NoticesNote count={scheduled} />
        </Alert>
      ) : null}
      {/* Afresh once somebody else can open it. */}
      <SendForm key={one.openers.map(({ account }) => account).join()} action={change.bind(null, place, id)} on={editing.on} says={await whatIsWrong()} submit={<LocalePlaces.Save />} saved={await LocalePlaces.Saved.text()}>
        <PlaceFields site={site} was={one} />
      </SendForm>
      {all.length > 1 ? <Placed {...editing} all={all} /> : null}
      <Kept {...editing} site={site} locale={locale as LanguageTag} />
      <Section plain>
        <Folded name={<LocalePlaces.TakeOff />}>
          <SendForm
            action={takeItOff.bind(null, place, id)}
            on={editing.on}
            inline
            submit={<LocalePlaces.TakeOffButton />}
            button={{ variant: 'outline', destructive: true }}
            ask={{ title: <LocalePlaces.TakeOffSure />, description: <LocalePlaces.TakeOffNote />, keep: <LocalePlaces.Keep /> }}
          >
            <p>
              <LocalePlaces.TakeOffNote />
            </p>
          </SendForm>
        </Folded>
      </Section>
    </Page>
  )
}
