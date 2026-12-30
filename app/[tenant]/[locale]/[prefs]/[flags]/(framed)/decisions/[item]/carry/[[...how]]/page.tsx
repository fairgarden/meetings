import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { IndexRow, IndexRowDek, IndexRows, IndexRowTitle } from '@fairgarden/design/content/index-rows'
import type from '@fairgarden/design/utils/type.module.css'
import { natureOf } from '@fairgarden/meetings/lib/decisions/decided'
import { decisionHere } from '@fairgarden/meetings/lib/decisions/carrying'
import { doersFor } from '@fairgarden/meetings/lib/decisions/doers'
import { decisionsIn } from '@fairgarden/meetings/lib/decisions/reading'
import { chosenBefore } from '@fairgarden/meetings/lib/decisions/choosing'
import { closeTo, tiesFrom } from '@fairgarden/meetings/lib/decisions/templating'
import { addressOf, keyOf } from '@fairgarden/meetings/lib/decisions/ties'
import { nameOfDoer } from '@fairgarden/meetings/lib/decisions/words'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import { peopleToName } from '@fairgarden/meetings/lib/naming'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { whoIs } from '@fairgarden/meetings/lib/meetings'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { RowLink, RowsList } from '@fairgarden/meetings/lib/ui/Rows'
import { templatesOf, type Template } from '@fairgarden/meetings/lib/templates'
import { memberOf, viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { LocaleDecisions } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/decisions/_locales'
import { Locale } from '../../../../../_locales'
import { stepOf } from '../../../../_decisions/Choosing'
import { TemplateWords } from '../../../../_motion/TemplateWords'
import { carry } from '../../../actions'

type Props = PageProps<{ item: string; how?: string[] }>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { session } = await viewerOf((await params).tenant)
  // What it is about is only for whoever may see its meeting.
  return session ? { title: await Locale.ChooseTitle.text() } : {}
}

/** Templates that say nearly the same, with what is to come of a motion made from each: one of those is filled in as far as this motion has what it asks for. */
function Close({ those, base, locale }: { those: readonly Template[]; base: string; locale: LanguageTag }) {
  if (those.length === 0) return null
  return (
    <Section title={<LocaleDecisions.CloseTitle />}>
      <Note>
        <LocaleDecisions.CloseNote />
      </Note>
      {those.map((one) => (
        <Stack tight key={one.id}>
          <h3 className={type.typeItemhead}>{one.name}</h3>
          <p>
            <TemplateWords template={one} locale={locale} />
          </p>
          <IndexRows kind="article">
            <RowsList>
              {one.changes.map((tie) => (
                <IndexRow key={keyOf(tie)}>
                  <IndexRowTitle render={<h4 />}>
                    <RowLink href={`${base}/${addressOf(tie)}`}>{tie.what === 'setting' ? tie.setting.label : tie.what === 'service' ? tie.action.title : tie.what === 'keep' ? <Locale.ChooseKeep /> : <Locale.ChooseWrite />}</RowLink>
                  </IndexRowTitle>
                  {tie.what === 'setting' ? <IndexRowDek>{tie.setting.title}</IndexRowDek> : null}
                </IndexRow>
              ))}
            </RowsList>
          </IndexRows>
        </Stack>
      ))}
    </Section>
  )
}

/** Say how something that was adopted is carried out, for whoever keeps the meeting it was adopted at. */
export default async function CarryPage(props: Props) {
  const { item: id, how = [], locale } = await props.params
  const path = how.map(decodeURIComponent)
  const page = `/decisions/${encodeURIComponent(id)}`
  const base = `${page}/carry`
  const { site, place, standing } = await memberOf(props, [base, ...path.map(encodeURIComponent)].join('/'))
  const who = await whoIs(site, standing)
  const here = await decisionHere(site, who, id).catch((error: unknown) => {
    if (error instanceof NotDone) return notFound()
    throw error
  })
  const { held, item } = here
  if (!keeps(who, held.meeting) || natureOf(here, held.meeting) !== 'ways') notFound()
  const [[decision], changeable, people, doers] = await Promise.all([decisionsIn(site, [held.meeting], locale as LanguageTag, { only: id }), changeableAt(site), peopleToName(site, held.attendees), path[0] === 'hand' ? doersFor(site, held) : []])
  const before = chosenBefore(item, decision.ways)
  const words = here.motion ? asText(here.motion, locale) : (item.motion ?? '')
  // One that was made from a template goes by that.
  const close = item.filled ? [] : await Promise.all(closeTo(words, await templatesOf(site, locale as LanguageTag), locale).map(async (template) => ({ template, ties: await tiesFrom(template.changes, words, { ...changeable, people, locale: locale as LanguageTag }) })))
  const step = await stepOf({
    site,
    where: 'decision',
    body: held.meeting.body,
    base,
    path,
    on: { page: base, whose: who.sub },
    send: (which) => carry.bind(null, place, id, which),
    filling: { ...changeable, blanks: [], people, filled: item.filled, said: decision.reads, locale: locale as LanguageTag },
    had: [...before, ...close.flatMap(({ ties }) => ties).filter((tie) => !before.some((one) => keyOf(one) === keyOf(tie)))],
    doers: [...new Set(doers.map(nameOfDoer))],
  })
  if (!step) notFound()
  return (
    <Page trail={[{ label: <Locale.Decisions />, href: '/decisions' }, { label: decision.title, href: page }, ...(path.length > 0 ? [{ label: <Locale.ChooseTitle />, href: base }] : []), ...step.above]} title={step.title}>
      {/* What they are to look for all of it in. */}
      {decision.reads ? <Note>{decision.reads}</Note> : null}
      {path.length === 0 ? <Close those={close.map(({ template }) => template)} base={base} locale={locale as LanguageTag} /> : null}
      {path.length === 0 && close.length > 0 ? <Section title={<LocaleDecisions.CloseElse />}>{step.body}</Section> : step.body}
    </Page>
  )
}
