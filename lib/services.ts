import { createHash } from 'node:crypto'
import { lt } from 'drizzle-orm'
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose'
import { atMost, claimedIssuer } from '@fairgarden/policy/delivery'
import { db } from './db.ts'
import { replays } from './schema.ts'
import { deliveryUrl, membersUrl, procedureUrl, type Site } from './site.ts'

/**
 * The organization's other services, as far as this one has to do with them:
 * who its members are, what its documents say, and what is sent to anybody.
 * Each is mounted beside this one in a monolith, or is where
 * `FG_MEETINGS_<NAME>_URL` says. None has to be there: what it would have said
 * is then not known, and no email is sent.
 *
 * A request between two of them is signed with the key the one that asks signs
 * in to the id service with, whose other half it publishes at `/auth/jwks`: no
 * two share a secret. The signature is for one site and one body, and good
 * once. `asking.ts` is how this one asks; `readSigned` is how it is asked.
 */

export type ServiceName = 'members' | 'procedure' | 'delivery'

export interface Service {
  name: ServiceName
  /** Its URL for this site, which is who signs. */
  url: string
}

const WHERE: Record<ServiceName, (site: Site) => string | undefined> = { members: membersUrl, procedure: procedureUrl, delivery: deliveryUrl }

/** Where one of them is, or undefined where there is none. */
export const serviceUrl = (site: Site, name: ServiceName): string | undefined => {
  const url = WHERE[name](site)
  if (url === undefined || URL.canParse(url)) return url
  console.warn(`[meetings] FG_MEETINGS_${name.toUpperCase()}_URL is not a whole URL: there is no ${name} service without one.`)
  return undefined
}

export const servicesOf = (site: Site): Service[] =>
  (Object.keys(WHERE) as ServiceName[]).flatMap((name) => {
    const url = serviceUrl(site, name)
    return url ? [{ name, url }] : []
  })

/** What the header of a request's token says, so that one for anything else is of no use here. */
export const REQUEST_TOKEN_TYPE = 'fg-meetings+jwt'

const keys = new Map<string, ReturnType<typeof createRemoteJWKSet>>()
const keysOf = ({ url }: Service) => {
  const at = `${url}/auth/jwks`
  if (!keys.has(at)) {
    if (keys.size > 200) keys.clear()
    keys.set(at, createRemoteJWKSet(new URL(at), { cacheMaxAge: 60_000 }))
  }
  return keys.get(at)!
}

/** What a token says of what it goes with. */
export const digestOf = (body: string | Uint8Array): string => createHash('sha256').update(body).digest('base64url')

/** How many seconds another service's clock may be ahead of this one's, or behind it. */
const CLOCKS_APART = 5
/** More than any of them has to say here. */
const MOST_BYTES = 1024 * 1024

/**
 * Which service a request is from, and its body as that service signed it; or,
 * for one that has none, what it is `about`, which is signed in its place: what
 * comes after `/api/v1alpha1/` in the address.
 * Undefined for anybody else, and for a request that was made before. Throws
 * `TooLargeError`.
 */
export const readSigned = async (site: Site, request: Request, about?: string): Promise<{ service: Service; body: string } | undefined> => {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
  const issuer = claimedIssuer(request)
  const service = servicesOf(site).find(({ url }) => url === issuer)
  if (!token || !service) return undefined
  const body = about ?? (await atMost(request, MOST_BYTES).text())
  let payload: JWTPayload
  try {
    ;({ payload } = await jwtVerify(token, keysOf(service), { issuer: service.url, audience: site.url, typ: REQUEST_TOKEN_TYPE, maxTokenAge: '2m', clockTolerance: CLOCKS_APART, requiredClaims: ['jti', 'exp', 'digest'] }))
  } catch {
    return undefined
  }
  // What it signed is what came: a token for one request says nothing of another.
  if (payload.digest !== digestOf(body)) return undefined
  const database = await db()
  // For as long as it would be taken, which is that much longer than it says.
  const [first] = await database
    .insert(replays)
    .values({ tenant: site.tenant, id: `${service.url} ${payload.jti}`, expiresAt: new Date((payload.exp! + CLOCKS_APART) * 1000) })
    .onConflictDoNothing()
    .returning({ id: replays.id })
  // Those that nobody would take again anyway.
  await database.delete(replays).where(lt(replays.expiresAt, new Date()))
  return first ? { service, body } : undefined
}
