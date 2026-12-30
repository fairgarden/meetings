import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { templateOf } from '@fairgarden/meetings/lib/templates'
import { templatesHere } from '@fairgarden/meetings/lib/templates-here'
import { Page } from '@fairgarden/meetings/lib/ui/Page'
import { viewerOf, type PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../../../../_locales'
import { stepOf } from '../../../../_decisions/Choosing'
import { TemplateWords } from '../../../../_motion/TemplateWords'
import { tie } from '../../../actions'

type Props = PageProps<{ id: string; how?: string[] }>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { session } = await viewerOf((await params).tenant)
  return session ? { title: await Locale.ChooseWhenAdopted.text() } : {}
}

/** Say what is to come of every motion that is made from a template, once it is adopted. */
export default async function AdoptedPage(props: Props) {
  const { id, how = [], locale } = await props.params
  const path = how.map(decodeURIComponent)
  const page = `/templates/${encodeURIComponent(id)}`
  const base = `${page}/adopted`
  const { site, place, sub } = await templatesHere(props, [base, ...path.map(encodeURIComponent)].join('/'))
  const one = await templateOf(site, id, locale as LanguageTag)
  if (!one || one.isForCommittees) notFound()
  const step = await stepOf({
    site,
    where: 'template',
    body: null,
    base,
    path,
    on: { page: base, whose: sub },
    send: (which) => tie.bind(null, place, id, which),
    filling: { ...(await changeableAt(site)), blanks: one.blanks, people: [], filled: null, locale: locale as LanguageTag },
    had: one.changes,
  })
  if (!step) notFound()
  return (
    <Page trail={[{ label: <Locale.Templates />, href: '/templates' }, { label: one.name, href: page }, ...(path.length > 0 ? [{ label: <Locale.ChooseWhenAdopted />, href: base }] : []), ...step.above]} title={step.title}>
      <p>
        <TemplateWords template={one} locale={locale as LanguageTag} />
      </p>
      {step.body}
    </Page>
  )
}
