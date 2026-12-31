import { Link as TextLink } from '@fairgarden/design/actions/link'
import { Alert } from '@fairgarden/design/feedback/alert'
import type from '@fairgarden/design/utils/type.module.css'
import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { amendmentAt } from '@fairgarden/meetings/lib/amendments'
import { ifAtAll } from '@fairgarden/meetings/lib/asking'
import type { HeldMotion } from '@fairgarden/meetings/lib/live/held'
import type { Site } from '@fairgarden/meetings/lib/site'
import { isCounted } from '@fairgarden/meetings/lib/order/votes'
import { asDate } from '@fairgarden/meetings/lib/times'
import { Stack } from '@fairgarden/meetings/lib/ui/Page'
import { meansOf, resultOf } from '../../../_live/words'
import { LocaleKeep as Locale } from '../_locales'
import { Head } from './Head'
import { Press } from '../../../_live/Keeping'
import type { Kept } from './kept'

/** What just came of a vote, for as long as that is on the screen: and the way back where somebody doubts it. */
function Result({ kept: { screen, held, last } }: { kept: Kept }) {
  if (screen.over?.what !== 'result') return null
  const { motion } = screen.over
  const row = held.motions.find(({ id }) => id === motion.id)
  const canDoubt = last?.what === 'decision' && row?.method != null && row.method !== 'consent' && !isCounted(row.method)
  return (
    <Alert status={motion.outcome === 'adopted' ? 'success' : 'info'} statusLabel={motion.outcome === 'adopted' ? <LocalePages.StatusSuccess /> : <LocalePages.StatusInformation />} title={<>{resultOf(motion)}.</>} role="note">
      {meansOf(motion)} {motion.unmet.join(' ')}
      <Stack row>
        {canDoubt ? (
          <Press does="again" about={{ motion: motion.id, revision: last.revision }}>
            <Locale.SomebodyDoubts />
          </Press>
        ) : null}
        <Press does="go-on">
          <Locale.OffTheScreen />
        </Press>
      </Stack>
    </Alert>
  )
}

/** What procedure made of a vote on the organization's documents. */
async function Told({ site, draft, motion: { procedure, version, outcome } }: { site: Site; draft: string | null; motion: HeldMotion }) {
  if (outcome !== 'adopted' && outcome !== 'not-yet' && outcome !== 'lost') return null
  if (!procedure?.isTold) return version ? <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.ToldNot />} role="note" /> : null
  const { refused, ready, missing = [], instead } = procedure
  if (refused === 'Conflict') return <Alert status="danger" statusLabel={<LocalePages.StatusError />} title={<Locale.ToldConflict />} />
  if (refused === 'AnotherBody') return <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.ToldBody />} role="note" />
  if (refused === 'Finished') return <Alert status="danger" statusLabel={<LocalePages.StatusError />} title={<Locale.ToldFinished />} />
  if (refused) return <Alert status="danger" statusLabel={<LocalePages.StatusError />} title={<Locale.ToldRefused />} />
  if (instead)
    return (
      <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.ToldInstead date={asDate(instead.heldOn)} />} role="note">
        {instead.minutes ? (
          <TextLink href={instead.minutes}>
            <Locale.ToldInsteadMinutes />
          </TextLink>
        ) : null}
      </Alert>
    )
  if (ready || missing.length === 0) {
    const url = outcome === 'adopted' && draft ? (await ifAtAll(amendmentAt(site, draft)))?.editUrl : undefined
    return (
      <Alert status="success" statusLabel={<LocalePages.StatusSuccess />} title={<Locale.ToldProcedure />} role="note">
        {outcome === 'adopted' ? <Locale.ToldOfficer /> : null}
        {url ? (
          <p>
            <TextLink href={url} target="_blank" rel="noreferrer">
              <LocalePages.OpenInProcedure />
            </TextLink>
          </p>
        ) : null}
      </Alert>
    )
  }
  return (
    <Alert status="info" statusLabel={<LocalePages.StatusInformation />} title={<Locale.ToldNotReady />} role="note">
      <ul className={type.typeBodyUi}>
        {missing.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </Alert>
  )
}

/** What was just decided, and what became of telling it: over what there is to do next. */
export function Came({ kept }: { kept: Kept }) {
  const { held, looking, here } = kept
  const told = held.motions.findLast(({ item, isItems, state }) => isItems && state === 'decided' && looking === `item:${item}`)
  const amendment = told && held.items.find(({ id, kind }) => id === told.item && kind === 'amendment')
  return (
    <>
      <Result kept={kept} />
      {told && amendment ? <Told site={here.site} draft={amendment.draft} motion={told} /> : null}
    </>
  )
}

/** The meeting is on a break. */
export function Break({ kept: { held, here } }: { kept: Kept }) {
  const { over } = held.meeting
  const until = over?.what === 'recess' ? over.until : null
  return (
    <>
      <Head title={until ? <Locale.BreakUntil time={{ value: new Date(until), timeZone: here.around.timeZone }} /> : <Locale.OnBreak />} />
      <Press does="go-on" variant="solid" size="lg">
        <Locale.GoOn />
      </Press>
    </>
  )
}
