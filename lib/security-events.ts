import { after } from 'next/server'
import { decodeJwt } from 'jose'
import { atMost } from '@fairgarden/policy/delivery'
import { receiveEvent } from '@fairgarden/policy/signals'
import { failure } from './api.ts'
import { serverMetadata } from './auth.ts'
import { logError } from './log.ts'
import { lookAgainFor } from './meetings.ts'
import { changeClaims, endSessionsOf } from './people.ts'
import { holding, revoke } from './revocations.ts'
import { membersUrl, resolveSite, type Site } from './site.ts'

/**
 * `POST /api/v1alpha1/securityevents`: what is known here of somebody from
 * when they signed in has changed, and they need not sign in again for that to
 * hold. The contract is `@fairgarden/policy`'s: see its `signals.ts`.
 *
 * - The members service says that what somebody is to the organization has
 *   changed, and not what they are now, so they do sign in again: whoever is
 *   no longer the secretary writes no minutes from that moment on.
 * - The id service says that every session of somebody is over, or those of one
 *   sign-in; or what they let this service know now.
 */
export const takeEvent = async (request: Request, segment: unknown): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  const { tenant, issuer, url } = site
  try {
    const members = membersUrl(site)
    return await receiveEvent(request, {
      audience: url,
      subjects: issuer,
      among: members ? [members] : [],
      revoke: async (sub) => {
        await endSessionsOf(tenant, sub)
        // Somebody may be on a body no more whom a meeting there needs to be let in.
        after(() => lookAgainFor(site, sub).catch((error: unknown) => logError('[meetings] who opens a place could not be looked up again', error)))
      },
      id: (await saysItIsFrom(issuer, request))
        ? {
            jwks: await keysOf(site),
            endSessions: ({ sub, before }) => holding(tenant, sub, (tx) => revoke(tx, tenant, 'told', sub, before)),
            endSignIn: ({ sub, sid }) => holding(tenant, sub, (tx) => revoke(tx, tenant, 'sign-in', sid)),
            changeClaims: (change) => changeClaims(tenant, change),
          }
        : undefined,
    })
  } catch (error) {
    logError('[meetings] an event could not be taken', error)
    return failure(503, 'ServiceUnavailable', 'It could not be taken just now. Send it again.')
  }
}

/** Whether an event says that it is from somebody, which `receiveEvent` is still to check: the id service is only asked for its keys where one is its own. */
const saysItIsFrom = async (issuer: string, request: Request): Promise<boolean> => {
  try {
    return decodeJwt(await atMost(request.clone(), 16 * 1024).text()).iss === issuer
  } catch {
    return false
  }
}

const keysOf = async (site: Site): Promise<string> => {
  const { jwks_uri: keys } = await serverMetadata(site)
  if (!keys) throw new Error('The id service does not say where its keys are')
  return keys
}
