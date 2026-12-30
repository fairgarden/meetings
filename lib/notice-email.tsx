import { render } from 'react-email'
import { plainTextOptions } from '@fairgarden/design/email/email'
import { Locale } from '@fairgarden/meetings/app/_locales'
import { Notice, type NoticeProps } from '@fairgarden/meetings/emails/Notice'
import { href } from './href.ts'
import { DEFAULT_LANGUAGE } from './languages.ts'
import { brandOf } from './site-brand.ts'
import type { Site } from './site.ts'

/** What there is of an email to everybody at a meeting before it is made one. */
export type Written = Omit<NoticeProps, 'site' | 'locale' | 'preview' | 'note'>
export type Said = { subject: string } & Written

const placeOf = ({ segment }: Pick<Site, 'segment'>) => ({ tenant: segment, locale: DEFAULT_LANGUAGE })

/** Where a page is, whole, for whoever is not on the site. */
export const pagesOf =
  (site: Site) =>
  (path: string): string =>
    `${new URL(site.url).origin}${href(path, placeOf(site))}`

/** What an email says, with the organization's name around it and what becomes of an answer under it. */
export const noticeEmail = async (site: Site, { subject, ...said }: Said): Promise<{ subject: string; html: string; text: string }> => {
  const name = (await brandOf(site, placeOf(site)))?.name ?? site.tenant
  const props = { ...said, site: { name, url: pagesOf(site)('/') }, locale: DEFAULT_LANGUAGE, note: await Locale.AnswerThis.text({ name }, { locale: DEFAULT_LANGUAGE }) }
  return {
    subject,
    html: await render(<Notice {...props} preview={said.lede[0]} />),
    text: await render(<Notice {...props} />, { plainText: true, htmlToTextOptions: plainTextOptions }),
  }
}
