import type { Metadata } from 'next'
import { Button } from '@fairgarden/design/actions/button'
import { Link as TextLink } from '@fairgarden/design/actions/link'
import type { OnPage } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { Link } from '@fairgarden/meetings/lib/link'
import { templatesOf, type Template } from '@fairgarden/meetings/lib/templates'
import { templatesHere } from '@fairgarden/meetings/lib/templates-here'
import { Note, Page, Section, Stack } from '@fairgarden/meetings/lib/ui/Page'
import { SendForm } from '@fairgarden/meetings/lib/ui/SendForm'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'
import { Locale } from '../../_locales'
import { TemplateWords } from '../_motion/TemplateWords'
import { LocaleTemplates } from './_locales'
import { TemplatesOrder } from './_ui/Order'
import { moveTo, offer } from './actions'

export async function generateMetadata(): Promise<Metadata> {
  return { title: await Locale.Templates.text() }
}

const Row = ({ one, locale }: { one: Template; locale: LanguageTag }) => (
  <Stack tight>
    <TextLink render={<Link href={`/templates/${one.id}`} />}>{one.name}</TextLink>
    <p>
      <TemplateWords template={one} locale={locale} />
    </p>
    {one.document ? (
      <Note>
        <LocaleTemplates.GoesWith what={one.document.name} />
      </Note>
    ) : null}
    {one.isForCommittees ? (
      <Note>
        <LocaleTemplates.ForCommittees />
      </Note>
    ) : null}
    {one.isBegun ? (
      <Note>
        <LocaleTemplates.Begun />
      </Note>
    ) : null}
  </Stack>
)

/** What a motion can be made from, in the order it is offered in, and under that what is left out of it. */
export default async function TemplatesPage(props: PageProps) {
  const { site, place, sub } = await templatesHere(props, '/templates')
  const locale = (await props.params).locale as LanguageTag
  const all = await templatesOf(site, locale)
  const [there, leftOut] = [all.filter((one) => !one.isLeftOut), all.filter((one) => one.isLeftOut)]
  const on: OnPage = { page: '/templates', whose: sub }
  return (
    <Page title={<Locale.Templates />} lede={<LocaleTemplates.Lede />}>
      <Stack>
        {there.length > 0 ? <TemplatesOrder lines={there.map((one) => ({ id: one.id, name: one.name, row: <Row one={one} locale={locale} /> }))} action={moveTo.bind(null, place)} on={on} /> : null}
        <noscript>
          <p>
            <LocaleTemplates.NoScript />
          </p>
        </noscript>
      </Stack>
      <Stack row>
        <Button variant="solid" render={<Link href="/templates/new" />} nativeButton={false}>
          <LocaleTemplates.Add />
        </Button>
      </Stack>
      {leftOut.length > 0 ? (
        <Section title={<LocaleTemplates.LeftOut />}>
          <p>
            <LocaleTemplates.LeftOutNote />
          </p>
          {leftOut.map((one) => (
            <SendForm key={one.id} action={offer.bind(null, place, '/templates', one.id, true)} on={on} inline submit={<LocaleTemplates.PutBack />} button={{ variant: 'outline' }}>
              <Row one={one} locale={locale} />
            </SendForm>
          ))}
        </Section>
      ) : null}
    </Page>
  )
}
