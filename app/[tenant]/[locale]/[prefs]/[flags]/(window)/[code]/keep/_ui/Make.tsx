import { Locale as LocalePages } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { wordsOfBlanks } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_item/blanks'
import type { Made } from '@fairgarden/meetings/lib/live/moving'
import { isMain, isOfficer, nowOf, quorumOf, whyNotNow } from '@fairgarden/meetings/lib/live/held'
import { tableAt } from '@fairgarden/meetings/lib/live/table'
import { sentenceOf } from '@fairgarden/meetings/lib/motion-sentences'
import { Alert } from '@fairgarden/design/feedback/alert'
import { Note } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import { KindFields, ToPick } from '../../../_live/MotionFields'
import { TemplateFields } from '../../../_live/TemplateFields'
import { WHY } from '../../../_live/why'
import { bookName, KIND, takesInWords } from '../../../_live/words'
import { Locale as LocaleLive } from '../../../_locales'
import { LocaleKeep as Locale } from '../_locales'
import { move } from '../actions'
import { Head } from './Head'
import { knownHere, moversHere, type Kept } from './kept'
import { MoverField } from './Motion'
import { Moves } from './Moves'
import { saysHere } from './words'
import { rulesOf } from '@fairgarden/meetings/lib/order/motions'

/** A motion was made: what of? */
export function PickMotion({ kept }: { kept: Kept }) {
  const { here, held } = kept
  return (
    <>
      <Head title={<Locale.Motion />}>
        <Locale.MotionLede />
      </Head>
      <ToPick site={here.site} body={held.meeting.body} locale={here.around.locale} to={(made) => `/${held.meeting.code}/keep/motion/${encodeURIComponent(made)}`} />
      <Moves kept={kept} />
    </>
  )
}

/** One of them: as little to fill in as there can be, and then it is on the screen. */
export async function MakeMotion({ kept, made }: { kept: Kept; made: Made }) {
  const { here, held, screen } = kept
  const { site, place, around } = here
  const { code } = held.meeting
  const kind = 'kind' in made ? made.kind : 'main'
  const id = 'kind' in made ? made.kind : made.template.id
  const [table, known, quorum] = [await tableAt(site, held), await knownHere(kept, 'template' in made ? made.template.blanks : []), quorumOf(held, isOfficer)]
  const why = whyNotNow(held, kind, nowOf(held, { ...(quorum ? { quorum } : {}), onTable: table.length > 0 }))
  const words = { clear: await LocalePages.PickClear.text(), show: await LocalePages.PickShow.text(), none: await LocalePages.PickNone.text() }
  return (
    <>
      <Head over={'kind' in made && kind !== 'main' ? <Locale.InTheBook name={await bookName(kind)} /> : <Locale.Motion />} title={'template' in made ? made.template.name : kind === 'main' ? <LocaleLive.SomethingElse /> : KIND[kind]}>
        {isMain(kind) ? null : takesInWords({ kind, takes: rulesOf(kind).takes, asks: null, told: false })}
      </Head>
      {why ? <Alert status="warning" statusLabel={<LocalePages.StatusWarning />} title={WHY[why]} role="note" /> : null}
      <SendForm action={move.bind(null, place, code, id)} on={{ ...here.on, page: `/${code}/keep/motion/${encodeURIComponent(id)}` }} says={{ ...(await saysHere()), ...(await wordsOfBlanks()) }} submit={<Locale.PutOnScreen />}>
        {'template' in made ? (
          <>
            <TemplateFields template={made.template} known={known} sentence={await sentenceOf((its, words) => LocaleApp.Moved.text(its, words), around.locale)} by={await LocaleApp.AMember.text()} mover={{ label: <Locale.FromWhom />, names: moversHere(kept), words }} />
            <Note>
              <Locale.AnyBlank />
            </Note>
          </>
        ) : (
          <>
            <KindFields
              kind={kind}
              site={site}
              held={held}
              screen={screen}
              known={known}
              locale={around.locale}
              timeZone={around.timeZone}
              own={{ note: <Locale.OwnMotionNote />, sentence: await sentenceOf((its, words) => LocaleApp.Moved.text(its, words), around.locale), by: await LocaleApp.AMember.text(), movers: { label: <Locale.FromWhom />, names: moversHere(kept), words } }}
            />
            {isMain(kind) ? null : <MoverField kept={kept} />}
          </>
        )}
      </SendForm>
    </>
  )
}
