import { cache } from 'react'
import { redirect } from 'next/navigation'
import { href, signInHref, withQuery, type Place, type Query } from '@fairgarden/meetings/lib/href'
import { standingOf, type Standing } from '@fairgarden/meetings/lib/people'
import { keepForAgain, knownSession, type Session } from '@fairgarden/meetings/lib/session'
import type { Site } from '@fairgarden/meetings/lib/site'
import { looksAfter, siteAsked } from '@fairgarden/meetings/lib/site-request'

export interface PageProps<More = unknown> {
  params: Promise<{ tenant: string; locale: string; prefs: string; flags: string } & More>
  searchParams: Promise<Query>
}

export interface Viewer {
  site: Site
  /** A member who is signed in, whom every page here is for. */
  session: Session | undefined
  /** Somebody who signed in and is no member, to be told so: nothing else here is for them. */
  outsider: Session | undefined
}

/** Who is looking, by a route's tenant segment: worked out once for the frame and the page in it. */
export const viewerOf = cache(async (segment: string): Promise<Viewer> => {
  const site = await siteAsked(segment)
  const { session, outsider } = await knownSession(site)
  // Last: once anything is left for after an answer that nobody waits for any more, Next lets nothing be read of the request.
  looksAfter(site)
  return { site, session, outsider }
})

export interface MemberHere {
  site: Site
  place: Place
  /** What they are to the organization, whose roles say what they sit on: see `bodies.ts`. */
  standing: Standing
}

/**
 * Who a page is for. Somebody not signed in is sent to sign in, and comes back
 * to it, with what they asked it for; and somebody who is no member goes to
 * the front page, which says so.
 */
export const memberOf = async ({ params, searchParams }: PageProps, path: string): Promise<MemberHere> => {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const page = withQuery(path, await searchParams)
  const { site, session, outsider } = await viewerOf(tenant)
  if (outsider) redirect(href(`/auth/outside?${new URLSearchParams({ returnTo: page })}`, place))
  if (!session) redirect(signInHref(place, page))
  return { site, place, standing: await standingOf(site.tenant, session.sub) }
}

/**
 * Where a form leads that was sent by nobody it is for. It never begins a
 * sign-in, which only opening a page does: whoever is not signed in any more
 * is told that nothing came of it, and can go back to the page it was on.
 */
export const turnedAway = async (site: Site, place: Place, page: string): Promise<never> => {
  const { session, outsider } = await knownSession(site)
  if (session ?? outsider) redirect(href('/', place))
  await keepForAgain(site, page)
  redirect(href('/?error=signed_out', place))
}
