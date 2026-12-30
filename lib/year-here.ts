import { cache } from 'react'
import { whoIs } from './meetings'
import { standingOf } from './people'
import { seesYear } from './rights'
import { viewerOf } from './viewer'

/** Whether the year ahead is for whoever is looking, once for the frame of a page. */
export const seesYearHere = cache(async (segment: string): Promise<boolean> => {
  const { site, session } = await viewerOf(segment)
  return session !== undefined && seesYear(await whoIs(site, await standingOf(site.tenant, session.sub)))
})
