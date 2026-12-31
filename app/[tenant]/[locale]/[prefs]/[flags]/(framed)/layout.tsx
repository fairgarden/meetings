import type { ReactNode } from 'react'
import { href, idHref, type Place } from '@fairgarden/meetings/lib/href'
import { brandOf } from '@fairgarden/meetings/lib/site-brand'
import { Frame } from '@fairgarden/meetings/lib/ui/Frame'
import { seesPlaces } from '@fairgarden/meetings/lib/places-here'
import { seesTemplates } from '@fairgarden/meetings/lib/templates-here'
import { viewerOf } from '@fairgarden/meetings/lib/viewer'
import { seesYearHere } from '@fairgarden/meetings/lib/year-here'

/** The bar over every page here, and for a member the sidebar beside it. */
export default async function Framed({ children, contents, params }: { children: ReactNode; /** See `@contents`. */ contents: ReactNode; params: Promise<{ tenant: string; locale: string }> }) {
  const { tenant, locale } = await params
  const place: Place = { tenant, locale }
  const { site, session, outsider } = await viewerOf(tenant)
  // Somebody it is not for has their account in the bar all the same: it says which they came with, and signs them out of it.
  const who = session ?? outsider
  return (
    <Frame
      brand={await brandOf(site, place)}
      member={session !== undefined}
      year={session !== undefined && (await seesYearHere(tenant))}
      places={session !== undefined && (await seesPlaces(tenant))}
      templates={session !== undefined && (await seesTemplates(tenant))}
      account={
        who
          ? {
              name: who.name ?? null,
              email: who.email ?? null,
              services: idHref(site.issuer, '', locale),
              account: idHref(site.issuer, '/account', locale),
              signOut: href('/auth/logout', place),
            }
          : null
      }
      contents={contents}
    >
      {children}
    </Frame>
  )
}
