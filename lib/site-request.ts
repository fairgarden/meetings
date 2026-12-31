import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { after } from 'next/server'
import { logError } from './log.ts'
import { policies, receivingAt } from './policy-deliveries.ts'
import { resolveSite, type Site } from './site.ts'

/**
 * The site a page or server action is for, from its tenant segment and the
 * request; not found for a segment the rewrites did not write. Apart from
 * `site.ts` so the CLI, which loads that natively, never loads Next.
 */
export const siteAsked = async (segment: unknown): Promise<Site> => resolveSite(segment, await headers()) ?? notFound()

/** Once they have their page, whether this deployment has the policy in force is looked into: see `policy-deliveries.ts`. */
export const looksAfter = (site: Site): void =>
  after(() => policies.look(receivingAt(site)).catch((error: unknown) => logError('[meetings] whether the policy is the one in force could not be looked into', error)))

/** Both. */
export const siteOf = async (segment: unknown): Promise<Site> => {
  const site = await siteAsked(segment)
  looksAfter(site)
  return site
}
