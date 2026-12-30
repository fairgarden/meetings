import { notFound, redirect } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { effectOf } from '@fairgarden/meetings/lib/effects'
import { href } from '@fairgarden/meetings/lib/href'
import { itemInWords, nameOfWho } from '@fairgarden/meetings/lib/in-words'
import { Link } from '@fairgarden/meetings/lib/link'
import type { Held, HeldMotion } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import { meetingHere, titleOf, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { isApproved } from '@fairgarden/meetings/lib/minutes/approving'
import { datesKept, saidMotion } from '@fairgarden/meetings/lib/minutes/drafting'
import { saidInWords } from '@fairgarden/meetings/lib/minutes/written'
import { db } from '@fairgarden/meetings/lib/db'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../../_locales'
import { LocaleMinutes as Locale } from '../../_locales'
import { RecordOfElection, RecordOfMotion, RecordOfPeople, wordsOfRecord } from '../../../../../_record/Record'
import { Said } from '../../../../_said/Said'
import { why } from '../../_ui/Right'
import { correctElection, correctMotion, correctPeople } from './actions'

type Props = PageProps<{ code: string; of: string }>
export const generateMetadata = (props: Props) => titleOf(props, () => Locale.Correcting.text())

const saysOf = async () => ({ ...(await why()), ...(await wordsOfRecord()), 'needs-why': await Locale.NeedsWhy.text() })

/** What every one of these ends with: why it is changed, that whoever was told is told again, and what there is no box for. */
const Ending = ({ isTold }: { isTold: boolean }) => (
  <>
    <TextField name="why" label={<Locale.CorrectWhy />} note={<Locale.CorrectWhyNote />} most={300} />
    {isTold ? (
      <Note>
        <Locale.CorrectingTold />
      </Note>
    ) : null}
    <Folded name={<Locale.CorrectNoBox />}>
      <TextField name="correction" label={<Locale.CorrectNoBoxWhat />} note={<Locale.CorrectNoBoxNote />} optional lines={2} most={MOST.note} />
    </Folded>
  </>
)
const back = (code: string) => (
  <Button variant="text" nativeButton={false} render={<Link href={`/${code}/minutes/edit`} />}>
    <Locale.BackToWriting />
  </Button>
)

interface Correcting {
  here: MeetingHere
  held: Held
}

async function OfMotion({ here: { site, place, whole, around, on }, held, motion }: Correcting & { motion: HeldMotion }) {
  const { code } = held.meeting
  const { locale } = around
  const item = held.items.find(({ id }) => id === motion.item)
  const about = item ? (await itemInWords(item, around)).title : motion.title
  const said = await saidInWords({ body: held.meeting.body, timeZone: whole.timeZone, ...datesKept(around.dates) }, saidMotion(held, motion), locale)
  return (
    <>
      {about ? <h2>{about}</h2> : null}
      <Section title={<Locale.AsItIs />}>
        <Said said={said} />
      </Section>
      <Section title={<Locale.AsItWas />}>
        <SendForm action={correctMotion.bind(null, place, code, motion.id, about)} on={on} says={await saysOf()} submit={<Locale.CorrectSave />} besides={back(code)}>
          <RecordOfMotion site={site} held={held} motion={motion} locale={locale} />
          <Ending isTold={!item || effectOf(item) !== null || item.kind === 'amendment'} />
        </SendForm>
      </Section>
    </>
  )
}

async function OfElection({ here: { place, on }, held, id }: Correcting & { id: string }) {
  const { code } = held.meeting
  const its = held.elections.find((one) => one.id === id)!
  return (
    <SendForm action={correctElection.bind(null, place, code, id, its.title)} on={on} says={await saysOf()} submit={<Locale.CorrectSave />} besides={back(code)}>
      <RecordOfElection held={held} election={its} />
      <Ending isTold />
    </SendForm>
  )
}

async function OfPeople({ here: { place, on }, held }: Correcting) {
  const { code } = held.meeting
  return (
    <SendForm action={correctPeople.bind(null, place, code)} on={on} says={await saysOf()} submit={<Locale.CorrectSave />} besides={back(code)}>
      <RecordOfPeople held={held} />
      <Ending isTold={false} />
    </SendForm>
  )
}

/** Put right what was written down at the meeting about one thing: a motion, an election, or who was there. */
export default async function CorrectPage(props: Props) {
  const { of } = await props.params
  const here = await meetingHere(props, `/minutes/correct/${encodeURIComponent(of)}`)
  const { site, place, whole, name, can, around } = here
  const { meeting } = whole
  const { code } = meeting
  if (!can('write-minutes')) notFound()
  if (await isApproved(await db(), site.tenant, code)) redirect(href(`/${code}/minutes`, place))
  const held = await heldAt(site.tenant, code)
  const motion = held?.motions.find(({ id, outcome }) => id === of && outcome !== null)
  const election = held?.elections.find(({ id }) => id === of)
  if (!held || !(motion || election || of === 'people')) notFound()
  return (
    <Page
      trail={[
        { label: <LocaleBase.Meetings />, href: '/' },
        { label: name, href: `/${code}` },
        { label: <Locale.Minutes />, href: `/${code}/minutes` },
        { label: <Locale.Writing />, href: `/${code}/minutes/edit` },
      ]}
      eyebrow={nameOfWho(meeting.body, meeting.bodyName, { locale: around.locale })}
      title={election ? <Locale.CorrectingElection position={election.title} /> : motion ? <Locale.Correcting /> : <Locale.CorrectPeople />}
      lede={<Locale.CorrectingLede />}
    >
      {motion ? <OfMotion here={here} held={held} motion={motion} /> : election ? <OfElection here={here} held={held} id={election.id} /> : <OfPeople here={here} held={held} />}
    </Page>
  )
}
