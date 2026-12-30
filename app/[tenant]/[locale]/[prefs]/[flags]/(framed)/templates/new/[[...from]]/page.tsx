import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale as LocaleApp } from '@fairgarden/meetings/app/_locales'
import { beginningFrom } from '@fairgarden/meetings/lib/decisions/beginning'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { sentenceOf, startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { templatesHere } from '@fairgarden/meetings/lib/templates-here'
import { Page } from '@fairgarden/meetings/lib/ui/Page'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../../_locales'
import { LocaleTemplates } from '../../_locales'
import { Editor } from '../../_ui/Editor'
import { begin } from '../../actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await LocaleTemplates.NewTitle.text() }
}

/** Begin a template, from nothing or from what another has: its name and its words. What its blanks ask for is on its own page, once they are known. */
export default async function NewTemplatePage(props: PageProps<{ from?: string[] }>) {
  const { from = [], locale } = await props.params
  const path = from.map(decodeURIComponent)
  const page = ['/templates/new', ...path.map(encodeURIComponent)].join('/')
  const { site, place, who, sub, name } = await templatesHere(props, page)
  const before = path.length > 0 ? await beginningFrom(site, who, path, locale as LanguageTag) : undefined
  if (path.length > 0 && !before) notFound()
  const isOfDecision = path.length > 1
  return (
    <Page
      wide
      trail={[{ label: <Locale.Templates />, href: '/templates' }]}
      here={<LocaleTemplates.NewTitle />}
      title={before ? <LocaleTemplates.StartTitle name={before.name} /> : <LocaleTemplates.NewTitle />}
      lede={isOfDecision ? <LocaleTemplates.OfDecisionLede /> : <LocaleTemplates.NewLede />}
    >
      <Editor
        isNew
        was={before ? { name: isOfDecision ? before.name : '', motion: before.motion, blanks: before.blanks, document: before.document } : { name: '', motion: '', blanks: [], document: null }}
        action={begin.bind(null, place, path.length > 0 ? path.join('/') : null)}
        on={{ page, whose: sub }}
        submit={<LocaleTemplates.Next />}
        known={{ people: [], committees: (await changeableAt(site)).committees }}
        sentence={await sentenceOf((its, words) => LocaleApp.Moves.text(its, words), locale as LanguageTag)}
        by={name ?? (await LocaleApp.AMember.text())}
        starts={await startsIn(locale as LanguageTag)}
      />
    </Page>
  )
}
