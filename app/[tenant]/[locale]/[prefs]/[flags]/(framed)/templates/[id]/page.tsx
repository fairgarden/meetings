import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { stepIn } from '@fairgarden/meetings/lib/agenda-order'
import type { Place } from '@fairgarden/meetings/lib/href'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { sentenceOf, startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { templatesOf, type Template } from '@fairgarden/meetings/lib/templates'
import { templatesHere } from '@fairgarden/meetings/lib/templates-here'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { Ties } from '../../_decisions/Ties'
import { LocaleTemplates } from '../_locales'
import { Editor } from '../_ui/Editor'
import { Beside, Preview } from '../_ui/Preview'
import { change, offer, step, takeAway, untie } from '../actions'

type Props = PageProps<{ id: string }>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { session } = await viewerOf((await params).tenant)
  // By its name only on the page itself, which is for whoever keeps them.
  return session ? { title: await Locale.Templates.text() } : {}
}

interface Editing {
  place: Place
  one: Template
  on: OnPage
}

/** Where it is among those that are offered, and one place up or down from there. */
async function Placed({ place, one, on, all }: Editing & { all: readonly Template[] }) {
  const canGo = (way: 'up' | 'down') => stepIn(all, one.id, way) !== undefined
  return (
    <Section title={<LocaleTemplates.Order />}>
      <SendForm
        action={step.bind(null, place, one.id)}
        on={on}
        inline
        saved={await LocaleTemplates.Moved.text()}
        submit={<LocaleTemplates.MoveDown />}
        button={{ variant: 'outline', name: 'way', value: 'down', icon: 'arrow_downward', disabled: !canGo('down') }}
        besides={
          <Button type="submit" variant="outline" name="way" value="up" icon="arrow_upward" disabled={!canGo('up')}>
            <LocaleTemplates.MoveUp />
          </Button>
        }
      >
        <p>
          <LocaleTemplates.PlaceOf place={all.indexOf(one) + 1} count={all.length} />
        </p>
      </SendForm>
    </Section>
  )
}

/** What is to come of a motion that is made from it, and what else there is to choose for that. */
function WhenAdopted({ place, one, on, locale }: Editing & { locale: LanguageTag }) {
  const base = `/templates/${encodeURIComponent(one.id)}/adopted`
  return (
    <Section title={<Locale.ChooseWhenAdopted />}>
      {one.isForCommittees ? (
        <p>
          <LocaleTemplates.AdoptedPeople />
        </p>
      ) : one.changes.length > 0 ? (
        <Ties ties={one.changes} filled={null} locale={locale} changing={{ base, on, remove: (key) => untie.bind(null, place, one.id, key) }} />
      ) : (
        <p>{one.isGiven ? <LocaleTemplates.AdoptedByHand /> : <LocaleTemplates.AdoptedOpen />}</p>
      )}
      {one.isForCommittees ? null : (
        <Stack row>
          <Button variant="outline" nativeButton={false} render={<Link href={base} />}>
            {one.changes.length > 0 ? <LocaleTemplates.AdoptedAdd /> : <LocaleTemplates.AdoptedSay />}
          </Button>
        </Stack>
      )}
    </Section>
  )
}

const StartFrom = ({ one }: Pick<Editing, 'one'>) => (
  <Button render={<Link href={`/templates/new/${one.id}`} />} nativeButton={false}>
    <LocaleTemplates.StartFrom />
  </Button>
)

/** What there is to do with one that comes with the app: begin another from it, and leave it out or put it back. */
function Given({ place, one, on }: Editing) {
  return (
    <Stack>
      <p>{one.isForCommittees ? <LocaleTemplates.GivenForCommittees /> : <LocaleTemplates.Given />}</p>
      {one.isForCommittees ? null : (
        <Stack row>
          <StartFrom one={one} />
        </Stack>
      )}
      <SendForm action={offer.bind(null, place, on.page, one.id, one.isLeftOut)} on={on} inline submit={one.isLeftOut ? <LocaleTemplates.PutBack /> : <LocaleTemplates.LeaveOut />} button={{ variant: 'outline' }}>
        <Note>{one.isLeftOut ? <LocaleTemplates.WasLeftOut /> : <LocaleTemplates.LeaveOutNote />}</Note>
      </SendForm>
    </Stack>
  )
}

function TakeAway({ place, one, on }: Editing) {
  return (
    <Folded name={<LocaleTemplates.TakeAway />}>
      <SendForm
        action={takeAway.bind(null, place, one.id)}
        on={on}
        inline
        submit={<LocaleTemplates.TakeAwayButton />}
        button={{ variant: 'outline', destructive: true }}
        ask={{ title: <LocaleTemplates.TakeAwaySure />, description: <LocaleTemplates.TakeAwayNote />, keep: <LocaleTemplates.Keep /> }}
      >
        <p>
          <LocaleTemplates.TakeAwayNote />
        </p>
      </SendForm>
    </Folded>
  )
}

/** One template: one of their own to change, and one that comes with the app to look at. */
export default async function TemplatePage(props: Props) {
  const { id, locale } = await props.params
  const page = `/templates/${encodeURIComponent(id)}`
  const { site, place, sub, name } = await templatesHere(props, page)
  const all = await templatesOf(site, locale as LanguageTag)
  const one = all.find((each) => each.id === id)
  if (!one) notFound()
  const there = all.filter(({ isLeftOut }) => !isLeftOut)
  const editing: Editing = { place, one, on: { page, whose: sub } }
  const shown = { known: { people: [], committees: (await changeableAt(site)).committees }, sentence: await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), locale as LanguageTag), by: name ?? (await LocaleApp.AMember.text()) }
  return (
    <Page wide trail={[{ label: <Locale.Templates />, href: '/templates' }]} title={one.name}>
      {one.isBegun ? (
        <Alert status="info" statusLabel={<Locale.StatusInformation />} title={<LocaleTemplates.Begun />} role="note">
          <LocaleTemplates.AskOfEach />
        </Alert>
      ) : null}
      {one.isGiven ? (
        <Beside preview={<Preview asked={one} reads {...shown} />}>
          <Given {...editing} />
        </Beside>
      ) : (
        <Editor
          was={one}
          action={change.bind(null, place, id)}
          on={editing.on}
          submit={one.isBegun ? <LocaleTemplates.Finish /> : <LocaleTemplates.Save />}
          saved={await LocaleTemplates.Saved.text()}
          starts={await startsIn(locale as LanguageTag)}
          {...shown}
        />
      )}
      {one.isBegun ? null : <WhenAdopted {...editing} locale={locale as LanguageTag} />}
      {one.isLeftOut || there.length < 2 ? null : <Placed {...editing} all={there} />}
      {one.isGiven ? null : (
        <Section plain>
          <Stack row>
            <StartFrom one={one} />
          </Stack>
          <TakeAway {...editing} />
        </Section>
      )}
    </Page>
  )
}
