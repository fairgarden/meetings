import { notFound } from 'next/navigation'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { lookAt } from '@fairgarden/meetings/lib/decisions/looking'
import { meaningOf, timeOf } from '@fairgarden/meetings/lib/decisions/meaning'
import { wholeOf } from '@fairgarden/meetings/lib/decisions/whole'
import { Link } from '@fairgarden/meetings/lib/link'
import { meetingHere, titleOf } from '@fairgarden/meetings/lib/meeting-here'
import { canBeCorrected } from '@fairgarden/meetings/lib/minutes/saying'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import { Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { WithGlyph } from '@fairgarden/meetings/lib/ui/WithGlyph'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale as LocaleBase } from '../../../../_locales'
import { HowItStands, kindOf } from '../../../_decisions/Stands'
import { WhenItBegins } from '../../../_decisions/Texts'
import { Said } from '../../../_said/Said'
import { Locale } from '../../_locales'
import { Suggested } from '../../_suggested/Suggested'
import { WholeChange } from '../../_whole/WholeChange'

type Props = PageProps<{ code: string; item: string }>

export async function generateMetadata(props: Props) {
  const { item } = await props.params
  return titleOf(props, async ({ site, who, around }) => (await lookAt(site, who, item, around.locale))?.decision.title)
}

/** One thing that a meeting decided as it was written down: the words that were adopted, what they were taken to mean, and all of what that changes. */
export default async function WrittenDownPage(props: Props) {
  const { item: id } = await props.params
  const here = await meetingHere(props, `/changes/${encodeURIComponent(id)}`)
  const { site, who, whole, name, around } = here
  const { code } = whole.meeting
  const { locale } = around
  const looking = await lookAt(site, who, id, locale)
  // What fills a position, or what a report says, has nothing to read into it.
  if (!looking || looking.held.meeting.code !== code || (looking.decision.nature !== 'ways' && looking.decision.nature !== 'documents')) notFound()
  const { decision, said, corrections } = looking
  const { ways, each, reads } = decision
  const [those, wholes, meanings] = await Promise.all([toCorrect(site, code, locale), Promise.all(ways.map((way) => wholeOf(site, way))), Promise.all(ways.map((way) => meaningOf(way, locale)))])
  return (
    <Page
      trail={[
        { label: <LocaleBase.Meetings />, href: '/' },
        { label: name, href: `/${code}` },
        { label: <Locale.TheMinutes />, href: `/${code}/minutes` },
      ]}
      eyebrow={kindOf(decision)}
      title={decision.title}
    >
      <Section title={<Locale.ChangeWasDecided />}>
        {said.length > 0 ? said.map((one) => <Said key={one.key} said={one} />) : reads ? <p>{reads}</p> : null}
        {corrections.map((words) => (
          <WithGlyph key={words} status="info">
            {words}
          </WithGlyph>
        ))}
        <p>
          <TextLink render={<Link href={`/${code}/minutes`} />}>
            <LocaleApp.MinutesOpen />
          </TextLink>
        </p>
      </Section>
      <Section title={<Locale.ChangeMeans />}>
        {ways.length === 0 ? (
          <p>
            <Locale.ChangeMeansNobody />
          </p>
        ) : null}
        {ways.map((way, nth) => {
          const all = wholes[nth]
          return (
            <Stack key={way.id}>
              <Stack tight>
                <p>{meanings[nth]}</p>
                <HowItStands stands={each[nth]} way={way} locale={locale} />
              </Stack>
              {/* Of a value that sentence says it, and of what is in force nobody has to know it. */}
              {all?.effectiveOn && timeOf(way) !== 'done' && !('begins' in way.does && way.does.begins) ? <WhenItBegins day={all.effectiveOn} /> : null}
              {all === undefined ? null : <WholeChange whole={all} time={timeOf(way)} />}
            </Stack>
          )
        })}
      </Section>
      {those ? (
        <Suggested here={here} those={those} from={{ item: id }} title={<Locale.ChangeIsRight />}>
          {ways.length > 0 && !ways.some(canBeCorrected) && ways.some(({ further }) => further === null) ? (
            <p>
              <Locale.ChangeInTheWords />
            </p>
          ) : null}
        </Suggested>
      ) : null}
    </Page>
  )
}
