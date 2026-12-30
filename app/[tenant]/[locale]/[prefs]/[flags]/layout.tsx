import type { Metadata } from 'next'
// Before any component: it says which of their cascade layers comes first.
import '@fairgarden/design/utils/global.css'
import '@fairgarden/design/utils/fonts'
import { Ground } from '@fairgarden/design/foundations/ground'
import { ClientProvider } from '@fairgarden/design/utils/ClientProvider'
import { DocumentHead } from '@fairgarden/design/utils/document'
import { GROUND } from '@fairgarden/meetings/lib/ground'
import { indicators } from '@fairgarden/meetings/lib/indicators'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { viewerOf } from '@fairgarden/meetings/lib/viewer'

import { Locale, LocaleProvider } from './_locales'

export async function generateMetadata({ params }: { params: Promise<{ tenant: string; locale: string }> }): Promise<Metadata> {
  const { tenant, locale } = await params
  const { site } = await viewerOf(tenant)
  const brand = await brandOf(site, { tenant, locale })
  const meetings = await Locale.Meetings.text()
  const title = brand ? `${brand.name} ${meetings}` : meetings
  return {
    // Each page under it says which it is.
    title: { default: title, template: `%s | ${title}` },
    description: await Locale.MeetingsDescription.text(),
    // What is here is for the members: for nobody else to find.
    robots: { index: false, follow: false },
  }
}

/**
 * The design system's viewport: as wide as the device, at `initial-scale=1`,
 * so a page that runs wider than the screen in large text scrolls sideways
 * rather than zooming out and undoing the reader's text size.
 */
export { viewport } from '@fairgarden/design/utils/document'

// Every locale, theme and flag combination, for the one tenant a deployment
// serves when it serves one. The pages read the session cookie, so each
// renders on request all the same; this names the variants there are.
export const generateStaticParams = indicators.generateStaticParams

// Who is signed in decides everything on a page, so every request renders
// afresh: serving many tenants, no variant is built ahead for Next to learn
// that from.
export const dynamic = 'force-dynamic'

// What a page's actions do goes on after the answer: an agenda is printed, and
// what can't wait is tried for some minutes where the service that delivers it
// is away. See lib/outbox.ts.
export const maxDuration = 300

/**
 * The root layout sits below all four segments, as id's does, so the theme
 * can go on <html>, where the design system reads it: `data-theme` forces a
 * mode, and leaving it off follows the OS.
 *
 * What is around a page is one of two things: the frame, with the bar and the
 * sidebar (`(framed)`), or nothing, for a page that fills the window while a
 * meeting is held (`(window)`).
 */
export default indicators.layout(async ({ children, locale, prefs }) => (
  // The ground is on <html> too, for what is outside the body: the gutter
  // the scrollbar has to itself, and past the end of the page.
  <LocaleProvider.Html locale={locale} data-theme={prefs.theme} data-ground={GROUND} data-scroll-behavior="smooth">
    <head>
      {/* Text is as large as the device is set to make it, Apple's included. */}
      <DocumentHead />
    </head>
    <Ground preset={GROUND} render={<body />}>
      <ClientProvider locale={locale}>{children}</ClientProvider>
    </Ground>
  </LocaleProvider.Html>
))
