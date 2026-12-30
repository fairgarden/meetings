import { deliveredPolicies as delivered, receivePolicy } from '@fairgarden/policy/delivery'
import { drizzleDeliveries } from '@fairgarden/policy/drizzle'
import { db } from './db.ts'
import { deliveredPolicies } from './schema.ts'
import { procedureUrl, resolveSite, type Site } from './site.ts'

/**
 * The organization's policy as its documents have it now, not only as they
 * were when this service was deployed. Procedure, where they are drafted and
 * adopted, says when there is another version, in a request signed with its
 * own keys. This service sends back what it was deployed with, is given that
 * with the documents in force put into it, and keeps it: what it needs to
 * decide, and the whole of it to show. So it decides by itself, whether or
 * not procedure can be reached then. The contract is `@fairgarden/policy`'s:
 * see its `delivery.ts`. `policy.ts` decides by it.
 */

/** Whose decisions this service asks: what the documents say of meetings, who sits on what, who votes, and by which book. */
const ASKS = [
  'org/fairgarden/meetings',
  'org/fairgarden/authorities/policies/seats',
  'org/fairgarden/authorities/policies/bodies',
  'org/fairgarden/membership/policies/voting',
  'org/fairgarden/procedure/policies/parliamentary-authority',
]

export const receivingAt = (site: Site) => ({ tenant: site.tenant, audience: site.url, issuer: procedureUrl(site) })

const store = drizzleDeliveries(db, deliveredPolicies)

export const policies = delivered({ store })

/** `POST /api/v1alpha1/policydeliveries`: procedure saying which version is in force. */
export const takeDelivery = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  return receivePolicy(request, { ...receivingAt(site), only: ASKS, store })
}
