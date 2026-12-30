import { linkHref } from '@fairgarden/indicators'
import { mountPrefix } from '@fairgarden/monolith/link'
import { indicators } from './indicators.ts'
import type { LanguageTag } from './languages.ts'

const mount = mountPrefix('@fairgarden/meetings')

/** Where a page is: its tenant and locale segments, as the route has them. */
export interface Place {
  tenant: string
  locale?: string
}

/** The language somebody has a page in, for what is said outside of it: by an action, or in what is printed. */
export const languageOf = ({ locale }: Place): LanguageTag => (indicators.isLocale(locale) ? locale : indicators.defaultLocale)

/**
 * Every path to this app's own routes that the server builds — redirects,
 * form actions, links to route handlers — goes through this, as `Link` does
 * in the browser: it carries the locale, the tenant on a preview, and the
 * mount point when the app is served inside a monolith. On its own, on a
 * tenant's domain, in the default locale, a path comes back unchanged.
 */
export const href = (path: string, place: Place): string =>
  linkHref(indicators.config, path, {
    locale: languageOf(place),
    tenantSegment: place.tenant,
    mount,
  })

/**
 * A page of the id service's, or of the members service's, in the language of
 * the page linking to it: they speak the same ones, each at the same prefix.
 */
export const idHref = (issuer: string, path: string, locale: string | undefined): string =>
  indicators.isLocale(locale) && locale !== indicators.defaultLocale ? `${issuer}/${locale}${path}` : `${issuer}${path}`

/** What a page was asked for with, as Next has it. */
export type Query = Record<string, string | string[] | undefined>

/** A page as somebody came to it, for them to come back to that very one. */
export const withQuery = (page: string, query: Query): string => {
  const pairs = Object.entries(query).flatMap(([name, value]) => [value ?? []].flat().map((one) => [name, one]))
  return pairs.length > 0 ? `${page}?${new URLSearchParams(pairs)}` : page
}

/** To a route handler, which is the same for every locale: never `Link`, which would fetch it. */
export const signInHref = (place: Place, returnTo: string, consent = false): string =>
  href(`/auth/login?${new URLSearchParams({ returnTo, ...(consent ? { consent: '' } : {}) })}`, place)

/** An address without what every one begins with, as somebody types it in from paper. */
export const asTyped = (address: string): string => address.replace(/^https?:\/\/(?:www\.)?/, '').replace(/\/$/, '')

/** Where a meeting of a body is scheduled: the next one, or the one on a day that the documents have. */
export const pathToSchedule = (body: string, day?: string): string => `/new/${body.replace(':', '/')}${day ? `/${day}` : ''}`
