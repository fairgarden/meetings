import { beforeAll, expect, it } from 'vitest'
import { digestOf, readSigned, REQUEST_TOKEN_TYPE, servicesOf } from '@fairgarden/meetings/lib/services'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors } from './helpers/neighbors'

/** How this service knows which other one asks it something. */

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})

const BODY = JSON.stringify({ spec: { asks: 'something' } })
const asked = (token: string | undefined, body = BODY) => new Request(`${SITE_URL}/api/v1alpha1/anything`, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body })
const signed = (name: 'members' | 'procedure' = 'procedure', { type = REQUEST_TOKEN_TYPE, digest = digestOf(BODY), ...as }: { type?: string; digest?: string; audience?: string; goodFor?: string } = {}) => neighbors.sign(name, { digest }, { type, ...as })

it('knows the three there are, by where they are', () => {
  expect(servicesOf(site).map(({ name, url }) => [name, url === neighbors.urlOf(name)])).toEqual([
    ['members', true],
    ['procedure', true],
    ['delivery', true],
  ])
})

it('takes what one of them signed, once', async () => {
  const token = await signed()
  expect(await readSigned(site, asked(token))).toEqual({ service: { name: 'procedure', url: neighbors.urlOf('procedure') }, body: BODY })
  expect(await readSigned(site, asked(token))).toBeUndefined()
  // It is remembered for as long as it would be taken, and no longer.
  await database.pool.query("update meetings_replays set expires_at = now() - interval '1 second'")
  expect((await readSigned(site, asked(await signed('members'))))?.service.name).toBe('members')
  expect((await database.pool.query('select id from meetings_replays')).rows).toEqual([{ id: expect.stringContaining(neighbors.urlOf('members')) }])
})

it('takes what is asked by the address alone, where it was signed for that one', async () => {
  const at = async (about: string) => readSigned(site, new Request(`${SITE_URL}/api/v1alpha1/things/one`, { headers: { authorization: `Bearer ${await signed('procedure', { digest: digestOf('things/one') })}` } }), about)
  expect(await at('things/one')).toMatchObject({ body: 'things/one' })
  expect(await at('things/two')).toBeUndefined()
})

it('takes nothing that was signed for something else, somebody else or another time, or by nobody', async () => {
  const other = await signed('members')
  const [head, claims, signature] = other.split('.')
  const refused: Record<string, Request> = {
    'no token': asked(undefined),
    'another purpose': asked(await signed('procedure', { type: 'fg-roster+jwt' })),
    'another site': asked(await signed('procedure', { audience: 'https://elm.example' })),
    'another body': asked(await signed(), BODY.replace('something', 'anything')),
    'over': asked(await signed('procedure', { goodFor: '-1m' })),
    // Members', and saying that it is procedure's.
    'another service': asked([head, Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(claims, 'base64url').toString()), iss: neighbors.urlOf('procedure') })).toString('base64url'), signature].join('.')),
    'nobody known': asked([head, Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(claims, 'base64url').toString()), iss: 'https://elm.example/members' })).toString('base64url'), signature].join('.')),
  }
  for (const [what, request] of Object.entries(refused)) expect(await readSigned(site, request), what).toBeUndefined()
})
