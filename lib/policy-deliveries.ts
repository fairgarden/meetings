import { createHash } from 'node:crypto'
import { deliveredPolicies as delivered, receivePolicy, type DeliveryStore } from '@fairgarden/policy/delivery'
import { drizzleDeliveries } from '@fairgarden/policy/drizzle'
import { and, eq, lt } from 'drizzle-orm'
import { db } from './db.ts'
import { deliveredPolicies } from './schema.ts'
import { procedureUrl, resolveSite, type Site } from './site.ts'
import { PACKAGES } from './standards.ts'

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

export const receivingAt = (site: Site) => ({ tenant: site.tenant, audience: site.url, issuer: procedureUrl(site) })

/** What a delivery is kept under, after what it was built on: what was asked for of it. */
const ASKED = `#${createHash('sha256').update(JSON.stringify([...PACKAGES].sort())).digest('base64url').slice(0, 16)}`

/** What is kept, and a way to be rid of what is no longer in force. */
interface Kept extends DeliveryStore {
  /** Forget what a site was given that was adopted before this. */
  forget(tenant: string, before: Date): Promise<void>
}

/**
 * What decides in a delivered policy has only what this service asked for as
 * it came. A later release can ask more, and be deployed with the same policy
 * as the one before it: it would be taken to have the version in force
 * already, and what it asks besides would go unanswered until somebody adopts
 * something. So a delivery is kept by what was asked for, too, and where there
 * is none for this release procedure is asked for it, as somebody comes by or
 * the schedule does.
 *
 * Until it is here, the site goes by the documents that were delivered last,
 * and not by what it was deployed with, which may say nothing of them: it is
 * the organization's own that is in force. All of a delivered policy is kept
 * beside what decides, to be shown, so what an older release was given decides
 * by that, which leaves nothing out.
 *
 * What was adopted last is in force, whichever release or deployment it was
 * given to. So where another was given something newer, as after going back to
 * an older release and forward again, this one's own is as good as none: that
 * one decides, and procedure is asked for this one's as soon as somebody comes
 * by.
 */
const keptByWhatIsAsked = (kept: Kept): DeliveryStore => {
  /** This release's own, where nothing newer was given to another. */
  const own = async (tenant: string, base: string) => {
    const [here, last] = [await kept.peek(tenant, base + ASKED), await kept.last(tenant)]
    return here && last && last.adoptedAt > here.adoptedAt ? { last } : { here, last }
  }
  const newest = async (tenant: string, base: string) => {
    const { here, last } = await own(tenant, base)
    return here ? kept.find(tenant, base + ASKED) : last && kept.find(tenant, last.base)
  }
  return {
    peek: async (tenant, base) => (await own(tenant, base)).here,
    find: async (tenant, base) => {
      // Another process can keep something newer, and forget this one, between finding out which it is and reading it.
      const found = (await newest(tenant, base)) ?? (await newest(tenant, base))
      return found && { ...found, minified: found.minified && (found.base.endsWith(ASKED) ? found.minified : found.whole) }
    },
    last: (tenant) => kept.last(tenant),
    keep: async (given) => {
      await kept.keep({ ...given, base: given.base + ASKED })
      // An older release goes by its own for as long as it has one, and can be brought back. Only what is older than this one goes: this can be late itself, and something newer be there.
      await kept.forget(given.tenant, given.adoptedAt)
    },
  }
}

const store = keptByWhatIsAsked({
  ...drizzleDeliveries(db, deliveredPolicies),
  forget: async (tenant: string, before: Date) => {
    await (await db()).delete(deliveredPolicies).where(and(eq(deliveredPolicies.tenant, tenant), lt(deliveredPolicies.adoptedAt, before)))
  },
})

export const policies = delivered({ store })

/** Whether the documents that are in force were adopted after a moment, as far as anybody told this service. */
export const changedSince = async (tenant: string, when: Date): Promise<boolean> => {
  const last = await store.last(tenant)
  return last !== undefined && last.adoptedAt > when
}

/** `POST /api/v1alpha1/policydeliveries`: procedure saying which version is in force. */
export const takeDelivery = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  return receivePolicy(request, { ...receivingAt(site), only: PACKAGES, store })
}
