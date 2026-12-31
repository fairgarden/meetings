import { cache, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { afterwards } from '@fairgarden/meetings/lib/afterwards'
import { attachedTo } from '@fairgarden/meetings/lib/attached'
import { mayArchive } from '@fairgarden/meetings/lib/decisions/carrying'
import { lookAt } from '@fairgarden/meetings/lib/decisions/looking'
import { nameOfMeeting } from '@fairgarden/meetings/lib/in-words'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { whoIs, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { keeps, keepsTemplates, may } from '@fairgarden/meetings/lib/rights'
import { asDate, wallAt } from '@fairgarden/meetings/lib/times'
import { TextField } from '@fairgarden/meetings/lib/ui/fields'
import { Folded } from '@fairgarden/meetings/lib/ui/Folded'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import { memberOf, viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../_locales'
import { OnPreview } from '../../../_told/OnPreview'
import { AttachedList } from '../../[code]/_ui/Attached'
import { whyArchived } from '../../_decisions/Archived'
import { HowItStands, kindOf } from '../../_decisions/Stands'
import { Said } from '../../_said/Said'
import { LocaleDecisions } from '../_locales'
import { OneWay, type About } from '../_ui/OneWay'
import { bringBack, putAway } from '../actions'

type Props = PageProps<{ item: string }>

/** Once for the page and its title. */
const look = cache(async (segment: string, id: string, locale: string) => {
  const { site, session } = await viewerOf(segment)
  if (!session) return undefined
  const standing = await standingOf(site.tenant, session.sub)
  const who = await whoIs(site, standing)
  const looking = await lookAt(site, who, id, locale as LanguageTag)
  return looking && { site, who, roles: standing.roles, looking }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tenant, item, locale } = await params
  const found = await look(tenant, item, locale)
  return found ? { title: `${found.looking.decision.title} | ${await Locale.Decisions.text()}` } : {}
}

/** What carries it out where nothing in `ways` does. */
const otherwise = ({ who, looking: { decision } }: About): ReactNode => {
  const { nature, meeting, stands, handed } = decision
  if (nature === 'nothing') return <LocaleDecisions.CarriesDone />
  if (nature === 'work') return stands === 'done' ? <LocaleDecisions.CarriesWorkDone /> : <LocaleDecisions.CarriesWork />
  if (nature === 'minutes') {
    if (!handed) return <LocaleDecisions.CarriesMinutesDone />
    return (
      <>
        <LocaleDecisions.CarriesMinutes />{' '}
        {handed.meeting && may('see', who, handed.meeting) ? (
          <TextLink render={<Link href={`/${handed.meeting.code}`} />}>
            <LocaleDecisions.SeeMeeting />
          </TextLink>
        ) : null}
      </>
    )
  }
  if (nature === 'advice') return <LocaleDecisions.CarriesAdvice />
  if (nature === 'people') {
    return (
      <>
        <LocaleDecisions.CarriesPeople />{' '}
        <TextLink render={<Link href={`/${meeting.code}`} />}>
          <LocaleDecisions.SeeMeeting />
        </TextLink>
      </>
    )
  }
  return null
}

async function Carries(about: About) {
  const { who, looking } = about
  const { decision, held } = looking
  const { ways, each, nature, stands } = decision
  const isKept = keeps(who, held.meeting)
  const says = otherwise(about)
  // What was made of a motion without a template is there to be had again.
  const canKeep = keepsTemplates(who) && !decision.item.filled && ways.some(({ does }) => does.what !== 'hand' && does.what !== 'amendment')
  return (
    <Section title={<LocaleDecisions.Carries />}>
      {isKept ? <OnPreview /> : null}
      {says ? (
        <Stack tight>
          <HowItStands stands={stands} whole={decision} locale={about.locale} />
          <p>{says}</p>
        </Stack>
      ) : null}
      {nature === 'ways' && ways.length === 0 ? (
        <Stack tight>
          <WithGlyph status="warning">
            <LocaleDecisions.CarriesNothing />
          </WithGlyph>
          <Note>
            <LocaleDecisions.CarriesNothingNote />
          </Note>
        </Stack>
      ) : null}
      {ways.map((way, nth) => (
        <OneWay key={way.id} {...about} way={way} stands={each[nth]} />
      ))}
      {isKept && nature === 'ways' ? (
        <Stack row>
          <Button variant={ways.length === 0 ? 'solid' : 'outline'} nativeButton={false} render={<Link href={`/decisions/${decision.id}/carry`} />}>
            {ways.length === 0 ? <LocaleDecisions.Choose /> : <LocaleDecisions.ChooseOther />}
          </Button>
          {canKeep ? (
            <Button variant="outline" nativeButton={false} render={<Link href={`/templates/new/decision/${decision.id}`} />}>
              <LocaleDecisions.MakeTemplate />
            </Button>
          ) : null}
        </Stack>
      ) : null}
    </Section>
  )
}

/** Put it among the archived ones by hand, or have it back. What is there by itself is there for as long as nothing is left of it. */
function Archive({ place, on, who, roles, looking: { decision, held } }: About) {
  const { id, archived, archivedBy, ways } = decision
  if (!mayArchive(who, roles, { held }, ways) || (archived && !archivedBy)) return null
  if (archivedBy)
    return (
      <Section plain>
        <SendForm action={bringBack.bind(null, place, id)} on={on} inline submit={<LocaleDecisions.BringBack />} button={{ variant: 'outline' }} />
      </Section>
    )
  return (
    <Folded name={<LocaleDecisions.Archive />}>
      <SendForm action={putAway.bind(null, place, id)} on={on} submit={<LocaleDecisions.ArchiveButton />} button={{ variant: 'outline' }}>
        <Note>
          <LocaleDecisions.ArchiveNote />
        </Note>
        <TextField name="archive-why" label={<LocaleDecisions.ArchiveWhy />} note={<LocaleDecisions.ArchiveWhyNote />} optional lines={2} most={MOST.note} />
      </SendForm>
    </Folded>
  )
}

/** One thing that was decided: how, what carries it out, and how far that has come. */
export default async function DecisionPage(props: Props) {
  const { item: id, tenant, locale } = await props.params
  const page = `/decisions/${encodeURIComponent(id)}`
  const { site, place } = await memberOf(props, page)
  const found = await look(tenant, id, locale)
  if (!found) notFound()
  const { who, roles, looking } = found
  const { decision, said, item, corrections } = looking
  const { meeting, heldOn, reads } = decision
  const whole = await wholeMeeting(site.tenant, meeting.code)
  const timeZone = whole?.timeZone ?? 'UTC'
  afterwards(site)
  const about: About = { site, place, who, roles, looking, locale: locale as LanguageTag, timeZone, today: wallAt(new Date(), timeZone).day, on: { page, whose: who.sub } }
  const attached = await attachedTo({ id, meeting: meeting.code, kind: item.kind, report: item.report, draft: item.draft }, (whole?.files ?? []).filter((file) => file.item === id), { locale: locale as LanguageTag })
  return (
    <Page
      trail={[{ label: <Locale.Decisions />, href: '/decisions' }]}
      eyebrow={kindOf(decision)}
      title={decision.title}
      lede={<LocaleDecisions.DecidedAt date={asDate(heldOn)} name={await nameOfMeeting(meeting, { locale: locale as LanguageTag })} />}
    >
      {/* What took its place is said where it is linked to. */}
      {decision.archived ? <p>{decision.archived.because === 'replaced' ? <Locale.DecisionArchivedByHand date={asDate(decision.archived.on ?? heldOn)} /> : whyArchived(decision)}</p> : null}
      <Section title={<LocaleDecisions.WhatWasDecided />}>
        {said.length > 0 ? said.map((one) => <Said key={one.key} said={one} />) : reads ? <p>{reads}</p> : null}
        {corrections.map((words) => (
          <WithGlyph key={words} status="info">
            <LocaleDecisions.Corrected words={words} />
          </WithGlyph>
        ))}
        {attached ? (
          <p>
            <AttachedList attached={attached} place={place} />
          </p>
        ) : null}
        <p>
          <TextLink render={<Link href={`/${meeting.code}/minutes`} />}>
            <LocaleApp.MinutesOpen />
          </TextLink>
        </p>
        {decision.nature === 'ways' || decision.nature === 'documents' ? (
          <p>
            <TextLink render={<Link href={`/${meeting.code}/changes/${id}`} />}>
              <Locale.ChangeSee />
            </TextLink>
          </p>
        ) : null}
      </Section>
      <Carries {...about} />
      <Archive {...about} />
    </Page>
  )
}
