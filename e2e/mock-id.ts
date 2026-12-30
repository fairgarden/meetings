import { generateKeyPairSync } from 'node:crypto'
import http from 'node:http'
import type { JWK } from 'jose'
import Provider from 'oidc-provider'
import { revokeSessions } from '@fairgarden/policy/signals'
import { neighborsOf, PEOPLE } from './neighbors.ts'

/**
 * Stands in for everything this service has around it, so its browser tests
 * need nothing but itself.
 *
 * The id service: an OpenID Provider (oidc-provider's own development screens:
 * any login, any password) that knows this service as a client. Whatever login
 * is typed is the account, and what comes before a `-` in it is who that is:
 * `ana` is the president, `vera` the vice president, `ben` the secretary,
 * `cleo` the treasurer, `dan` the head of the tool committee, and `eva` and
 * `finn` members. `guest` is none, and nor is anybody else, until
 * `POST /test/joined?sub=` says that they are, and with a `body` that they are
 * on that one from now on, at its head with `heads`.
 * `ana-2` is Ana with another account, for a test that does something to it.
 *
 * It cannot be reached by whoever signs in for a page with `away` in its query.
 *
 * And members, procedure and delivery, each under its own name: see
 * `neighbors.ts`. `GET /test/kept` is what they were sent, and
 * `POST /test/changed?sub=` has members say that what somebody is has changed.
 * `POST /test/mailed?about=&many=` has somebody at delivery mail letters of the
 * notice of a meeting, by its name, and `POST /test/stopped?about=` stop it.
 * `POST /test/draft?name=` puts a draft in procedure, with the title and the
 * texts that are sent, and `POST /test/approved?name=` has everybody approve it
 * whose approval it takes.
 *
 * Run with `node e2e/mock-id.ts`; Playwright starts it.
 */

const PORT = Number(process.env.MOCK_ID_PORT ?? 3161)
const ISSUER = `http://localhost:${PORT}`
const MEETINGS = process.env.MEETINGS_URL ?? 'http://localhost:3160'

const own: JWK = { ...(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }) as JWK), kid: 'mock-id', alg: 'ES256', use: 'sig' }

const neighbors = neighborsOf({
  url: () => ISSUER,
  asker: () => MEETINGS,
  keys: async () => (await fetch(`${MEETINGS}/auth/jwks`)).json(),
  id: () => ISSUER,
})

// Most evenings suit somebody: Tuesdays the most.
neighbors.free = {
  ana: { tuesday: [17, 22], thursday: [18, 21], saturday: [9, 13] },
  ben: { monday: [18, 21], tuesday: [18, 22], thursday: [18, 22] },
  dan: { tuesday: [17, 21], wednesday: [19, 22], saturday: [10, 16] },
  eva: { tuesday: [18, 20], thursday: [17, 21], sunday: [12, 17] },
  finn: { monday: [17, 20], thursday: [18, 21], saturday: [9, 12] },
}

// Four of them get their notice in a letter. And delivery is away for a meeting that has the word in its name, so that no other test has to do without.
neighbors.byLetter = ['cleo', 'dan', 'eva', 'finn']
/** One that has the other words in it is taken back at the fourth try. */
const tries = new Map<string, number>()
neighbors.instead = ({ to, method, path, body }) => {
  if (to !== 'delivery') return undefined
  if (String(body?.spec.subject).includes('out of reach')) return { status: 503 }
  const name = path.split('/')[1]
  if (method !== 'DELETE' || !neighbors.mailings.get(name)?.subject.includes('hard to stop')) return undefined
  tries.set(name, (tries.get(name) ?? 0) + 1)
  return tries.get(name)! < 4 ? { status: 503 } : undefined
}

/** Those who became members while the tests run. */
const joined = new Set<string>()
/** What somebody is called whom nobody has a name for: by how they sign in. */
const nameOf = (sub: string) => `${sub.charAt(0).toUpperCase()}${sub.split('-')[0].slice(1)}`

const provider = new Provider(ISSUER, {
  // As strict as the id service is: FAPI 2.0, for every client.
  clients: [
    {
      client_id: 'meetings',
      token_endpoint_auth_method: 'private_key_jwt',
      jwks_uri: `${MEETINGS}/auth/jwks`,
      redirect_uris: [`${MEETINGS}/auth/callback`],
      post_logout_redirect_uris: [MEETINGS],
      require_pushed_authorization_requests: true,
      dpop_bound_access_tokens: true,
      id_token_signed_response_alg: 'ES256',
    },
  ],
  clientAuthMethods: ['private_key_jwt'],
  features: {
    fapi: { enabled: true, profile: '2.0' },
    pushedAuthorizationRequests: { enabled: true, requirePushedAuthorizationRequests: true },
  },
  // The service is on this machine, which oidc-provider would not ask.
  fetch: (url, options) => fetch(url, { headers: options?.headers, signal: options?.signal }),
  jwks: { keys: [own] } as never,
  cookies: { keys: ['mock-id'] },
  claims: { openid: ['sub'], email: ['email', 'email_verified'], profile: ['name', 'locale'], membership: ['membership'] },
  conformIdTokenClaims: false,
  async findAccount(_ctx, sub) {
    const [first] = sub.split('-')
    const person = PEOPLE.find(({ account }) => account === first)
    return {
      accountId: sub,
      claims: async () => ({
        sub,
        email: `${sub}@example.com`,
        email_verified: true,
        name: person?.name ?? nameOf(sub),
        ...(person || joined.has(sub) ? { membership: { status: 'active', since: '2026-01-01T00:00:00Z', roles: person?.roles ?? [] } } : {}),
      }),
    }
  },
})
// That it cannot be reached, for one test and none of those beside it: by the page somebody signs in for, which their `state` has.
provider.use(async (ctx, next) => {
  await next()
  const { state = '' } = (ctx.oidc?.params ?? {}) as { state?: string }
  if (ctx.path === '/request' && Buffer.from(state.split('.')[1] ?? '', 'base64url').toString().includes('away')) Object.assign(ctx, { status: 503, body: {} })
})
provider.on('server_error', (_ctx, error) => console.error('[mock-id]', error))

/** As the members service does once somebody's roles have changed. */
const sayChanged = (sub: string) => revokeSessions({ issuer: neighbors.urlOf('members'), key: neighbors.keyOf('members') as JWK & { kid: string }, to: MEETINGS }, { issuer: ISSUER, sub })

const callback = provider.callback()
http
  .createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', ISSUER)
    try {
      if (pathname === '/health') return response.end('ok')
      if (pathname === '/test/kept') return response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(neighbors.kept))
      // How many the last mailing about a meeting doesn't go to any more.
      if (pathname === '/test/taken-back') return response.end(String([...neighbors.mailings.values()].findLast(({ subject }) => subject.includes(searchParams.get('about')!))!.cancelled.length))
      // Of the mailings about a meeting, by its name: somebody at delivery mailed letters of the last, or stopped it.
      if (pathname === '/test/mailed' || pathname === '/test/stopped') {
        const { name } = [...neighbors.mailings.values()].findLast(({ subject }) => subject.includes(searchParams.get('about')!))!
        if (pathname === '/test/stopped') neighbors.stop(name)
        else neighbors.mail(name, Number(searchParams.get('many')))
        return response.end('ok')
      }
      if (pathname === '/test/draft') {
        let sent = ''
        for await (const chunk of request) sent += String(chunk)
        neighbors.drafts.set(searchParams.get('name')!, { state: 'review', version: 'sha256-sent', ...JSON.parse(sent) })
        return response.end('ok')
      }
      if (pathname === '/test/approved') {
        const draft = neighbors.drafts.get(searchParams.get('name')!)!
        draft.approvals = (draft.approvals ?? []).map((one) => ({ ...one, met: true }))
        return response.end('ok')
      }
      // An officer puts what a decision said into force.
      if (pathname === '/test/in-force') {
        neighbors.decides.putIntoForce(searchParams.get('uid')!, searchParams.get('since') ?? undefined)
        return response.end('ok')
      }
      // Something that was adopted since says something else in a part of it.
      if (pathname === '/test/changed-in-part') {
        neighbors.decides.putInPlaceOfPart(searchParams.get('uid')!, { since: searchParams.get('since')!, title: searchParams.get('title')! })
        return response.end('ok')
      }
      if (pathname === '/test/changed') {
        await sayChanged(searchParams.get('sub') ?? '')
        return response.end('ok')
      }
      if (pathname === '/test/joined') {
        const [sub, body] = [searchParams.get('sub') ?? '', searchParams.get('body')]
        joined.add(sub)
        if (body) neighbors.people = [...neighbors.people, { account: sub, name: nameOf(sub), roles: [], bodies: [body], ...(searchParams.has('heads') ? { chairs: [body] } : {}) }]
        return response.end('ok')
      }
      if (await neighbors.handle(request, response)) return
      return callback(request, response)
    } catch (error) {
      return response.writeHead(500).end(String(error))
    }
  })
  .listen(PORT, () => console.info(`[mock-id] on ${ISSUER}, for ${MEETINGS}`))
