import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { exportJWK, generateKeyPair, type JWK } from 'jose'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { PACKAGES, STANDARDS, type Question } from '@fairgarden/meetings/lib/standards'
import { rebuild } from '@fairgarden/policy/build'
import { announcePolicy, answerBundleRequest, BUNDLES_PATH, DELIVERIES_PATH, readBundleRequest } from '@fairgarden/policy/delivery'
import { useDatabase } from './helpers/database'
import { organization } from './helpers/organization'

/** What this service asks, once procedure has delivered the documents: everything, as when it was deployed with them, for what decides in a delivered policy has only what was asked for. */

const TENANT = '11th.garden'
const PROCEDURE = `https://${TENANT}/procedure`
const QUESTIONS = Object.keys(STANDARDS) as Question[]

/** What 0.1.0-alpha.0 took in. */
const BEFORE = [
  'org/fairgarden/meetings',
  'org/fairgarden/authorities/policies/seats',
  'org/fairgarden/authorities/policies/bodies',
  'org/fairgarden/membership/policies/voting',
  'org/fairgarden/procedure/policies/parliamentary-authority',
]

/** A document somebody adopted, which answers one of the questions, and says which; with the version it was adopted as. */
const adopted = (question: Question, version: number) => `# Version ${version}.

# METADATA
# title: "Adopted since"
package handbook["maple-street-community-garden"].policies["adopted-${question}"]

import rego.v1

# METADATA
# title: "Adopted since"
# entrypoint: true
# custom:
#   kind: statement
#   standard: "${STANDARDS[question]}"
decision := {"statement": "Adopted since: ${question}."}
`

const load = async () => {
  vi.resetModules()
  for (const key of Object.keys(process.env)) if (key.startsWith('FG_POLICY_')) vi.stubEnv(key, undefined)
  for (const [name, value] of Object.entries({ FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_PROCEDURE_URL: 'https://{tenant}/procedure', FG_MEETINGS_SECRET: 'a test secret', FG_MEETINGS_URL: '', FG_TENANT: '' })) vi.stubEnv(name, value)
  const [{ askRules, rulesToRead }, { policies, receivingAt, takeDelivery }, { resolveSite }] = await Promise.all([import('@fairgarden/meetings/lib/policy'), import('@fairgarden/meetings/lib/policy-deliveries'), import('@fairgarden/meetings/lib/site')])
  const here = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
  return {
    here,
    takeDelivery,
    ask: (question: Question) => askRules(here, question, {}, { purpose: 'Show' }),
    pages: async () => (await rulesToRead(here)).pages.map(({ title }) => title),
    /** Somebody comes by, and has their page. */
    comesBy: () => policies.look(receivingAt(here)),
  }
}
type App = Awaited<ReturnType<typeof load>>

describe('a policy that procedure delivered', () => {
  const database = useDatabase()
  let garden: ReturnType<typeof organization>
  let deployed: string
  let key: { sign: JWK & { kid: string }; published: JWK }
  /** What each bundle that procedure was asked for was to have in it. */
  let fetched: string[][]
  /** Whether procedure can be reached. */
  let isUp: boolean
  /** What an answer of its waits for. */
  let held: Promise<void> | undefined
  /** The process it tells. */
  let app: App
  let errors: ReturnType<typeof vi.spyOn>
  /** What the documents answered before anything was adopted. */
  let answeredBefore: Question[]

  beforeAll(async () => {
    garden = organization()
    // As a site is deployed: beside the service, with nothing of it in the environment.
    deployed = mkdtempSync(path.join(tmpdir(), 'fg-meetings-deployed-'))
    mkdirSync(path.join(deployed, '.policy'))
    cpSync(garden.env.FG_POLICY_BUNDLE, path.join(deployed, '.policy/policies.min.tar.br'))
    cpSync(garden.env.FG_POLICY_WHOLE_BUNDLE, path.join(deployed, '.policy/policies.tar.gz'))
    const pair = await generateKeyPair('ES256', { extractable: true })
    const named = { kid: 'procedure', alg: 'ES256' }
    key = { sign: { ...(await exportJWK(pair.privateKey)), ...named }, published: { ...(await exportJWK(pair.publicKey)), ...named } }
  })
  afterAll(() => {
    garden.forget()
    rmSync(deployed, { recursive: true, force: true })
  })

  /** The version that is in force, the later the higher. */
  const adoptedAs = (version: number) => ({ version, adoptedAt: new Date(Date.UTC(2026, 11, version)) })
  let inForce: ReturnType<typeof adoptedAs>

  /** The documents in force: those it was deployed with, and one more for every question that none of them answers. */
  const build = (from: Uint8Array) =>
    rebuild({
      from,
      change: (sources) => {
        const said = [...sources.values()].join('\n')
        const layer = [...sources.keys()].find((file) => file.endsWith('notice/notice.rego'))!.split('bylaws/')[0]
        answeredBefore = QUESTIONS.filter((question) => said.includes(`#   standard: "${STANDARDS[question]}"`))
        return new Map([...sources, ...QUESTIONS.filter((question) => !answeredBefore.includes(question)).map((question) => [`${layer}bylaws/adopted/${question}.rego`, adopted(question, inForce.version)] as const)])
      },
    })

  /** Procedure tells this service which version is in force, signed with its own keys. */
  const tells = () =>
    announcePolicy({
      issuer: PROCEDURE,
      key: key.sign,
      to: app.here.url,
      ...inForce,
      fetch: async (url, init) => app.takeDelivery(new Request(url as string, { ...init, headers: { ...(init?.headers as Record<string, string>), host: TENANT } }), `host~${TENANT}`),
    })

  /** What 0.1.0-alpha.0 kept, as it asked for it: by the policy it was deployed with, and nothing besides. */
  const keptBefore = async () => {
    const [{ drizzleDeliveries }, { db }, { deliveredPolicies }] = await Promise.all([import('@fairgarden/policy/drizzle'), import('@fairgarden/meetings/lib/db'), import('@fairgarden/meetings/lib/schema')])
    const built = await build(new Uint8Array(readFileSync(path.join(deployed, '.policy/policies.tar.gz'))))
    await drizzleDeliveries(db, deliveredPolicies).keep({ tenant: TENANT, base: built.from, ...inForce, revision: built.revision, minified: await built.minified(BEFORE), whole: await built.whole() })
    built.close()
  }

  beforeEach(async () => {
    vi.spyOn(process, 'cwd').mockReturnValue(deployed)
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    ;[fetched, isUp, inForce] = [[], true, adoptedAs(1)]
    vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
      if (!isUp) throw new TypeError('fetch failed')
      if (String(url) === `${PROCEDURE}/auth/jwks`) return Response.json({ keys: [key.published] })
      // Asked whether there is anything newer, it tells of what is in force.
      if (String(url) === `${PROCEDURE}${DELIVERIES_PATH}`) return Response.json(await tells())
      if (String(url) !== `${PROCEDURE}${BUNDLES_PATH}`) return new Response('', { status: 503 })
      const said = inForce
      const wanted = (await readBundleRequest(new Request(url, init), { issuer: PROCEDURE, keys: [key.published] }))!
      fetched.push(wanted.only)
      const built = await build(wanted.from)
      const [minified, whole] = [await built.minified(wanted.only), await built.whole()]
      built.close()
      await held
      return answerBundleRequest({ base: built.from, ...said, revision: built.revision, minified, whole })
    })
    await database.pool.query('delete from meetings_delivered_policies')
    app = await load()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  /** What was said to be wrong with an answer. Which revision it was by is kept beside it, and where the computer is too busy for that within two seconds, the policy tries again the next time: nothing that anybody asked is wrong with that. */
  const wrong = () => errors.mock.calls.filter(([said]: unknown[]) => !String(said).includes('could not keep revision'))

  /** Each question there is, asked as a page asks it: that it is answered, by the document that answers it. */
  const answersEverything = async () => {
    const answers = Object.fromEntries(await Promise.all(QUESTIONS.map(async (question) => [question, await app.ask(question)] as const)))
    expect(QUESTIONS.filter((question) => answers[question]?.answered !== true)).toEqual([])
    expect(answers).toMatchObject(Object.fromEntries(QUESTIONS.filter((question) => !answeredBefore.includes(question)).map((question) => [question, { statement: `Adopted since: ${question}.` }])))
    expect(wrong()).toEqual([])
    // So whoever adds an election has the positions there are to pick from, and how long each is for.
    const [{ positionsAsRead }, { wayFor }] = await Promise.all([import('@fairgarden/meetings/lib/planning-rules'), import('@fairgarden/meetings/lib/ballots/serving')])
    const positions = (await positionsAsRead(app.here)) ?? []
    expect(positions.filter(({ elected }) => elected).map(({ id }) => id)).toEqual(expect.arrayContaining(['president', 'secretary', 'treasurer']))
    const treasurer = positions.find(({ id }) => id === 'treasurer')!
    expect(treasurer.term ?? (await wayFor(app.here, 'treasurer')).term).toBe(1)
  }

  it('has an answer to everything that is asked', async () => {
    isUp = false
    expect(await app.ask('notice')).toMatchObject({ answered: true })
    expect(await app.ask('holding-office')).toEqual({ answered: false })
    isUp = true
    expect(await tells()).toMatchObject({ accepted: true, version: 1 })
    app = await load()
    await answersEverything()
    expect(fetched).toEqual([[...PACKAGES]])
    // Some of both: what it was deployed with, and what was adopted since.
    expect(answeredBefore.length).toBeGreaterThan(5)
    expect(QUESTIONS.length - answeredBefore.length).toBeGreaterThan(5)
    expect(await app.pages()).toEqual(expect.arrayContaining(['Quorum', 'Adopted since']))
  })

  it('is known to have been adopted after a meeting, or before it; and with none nobody knows', async () => {
    const { changedSince } = await import('@fairgarden/meetings/lib/policy-deliveries')
    const [before, after] = [new Date('2026-12-04T23:30:00Z'), new Date('2026-12-05T00:30:00Z')]
    expect(await changedSince(TENANT, before)).toBe(false)
    inForce = adoptedAs(5)
    await keptBefore()
    expect([await changedSince(TENANT, before), await changedSince(TENANT, after)]).toEqual([true, false])
  })

  it('has all of it too where an older release took in less of it, though procedure can’t be reached', async () => {
    await keptBefore()
    isUp = false
    await answersEverything()
    expect(fetched).toEqual([])
  })

  it('is had again by itself where an older release took in less of it, with nothing adopted', async () => {
    await keptBefore()
    await app.comesBy()
    await vi.waitFor(async () => expect((await database.pool.query('select base from meetings_delivered_policies')).rows).toHaveLength(2), { timeout: 30_000 })
    expect(fetched).toEqual([[...PACKAGES]])
    // In the process that went by the older one, and in one that starts now.
    await answersEverything()
    app = await load()
    await answersEverything()
    // It is there now, and not fetched once more, whoever says or asks what is in force.
    await tells()
    await app.comesBy()
    expect(fetched).toHaveLength(1)
  })

  it('is had again as well where only the schedule comes by, which asks the documents something', async () => {
    await keptBefore()
    await app.ask('minutes')
    await vi.waitFor(async () => expect((await database.pool.query('select base from meetings_delivered_policies')).rows).toHaveLength(2), { timeout: 30_000 })
    expect(fetched).toEqual([[...PACKAGES]])
    await answersEverything()
  })

  /** The versions that are kept, and the one that a process that starts now goes by. */
  const kept = async (): Promise<number[]> => (await database.pool.query('select version from meetings_delivered_policies order by version')).rows.map(({ version }) => version)
  const goesBy = async (): Promise<number> => {
    app = await load()
    const [{ policies, receivingAt }, { deliveredPolicies }, { db }] = await Promise.all([import('@fairgarden/meetings/lib/policy-deliveries'), import('@fairgarden/meetings/lib/schema'), import('@fairgarden/meetings/lib/db')])
    const source = (await policies.sourceFor(receivingAt(app.here))) as { whole?: () => Uint8Array } | undefined
    const whole = source?.whole && Buffer.from(source.whole())
    return (await (await db()).select().from(deliveredPolicies)).find((row) => whole?.equals(Buffer.from(row.whole!)))?.version ?? 0
  }

  it('is what was adopted last, after going back to an older release, something adopted there, and forward again', async () => {
    await keptBefore()
    inForce = adoptedAs(2)
    expect(await tells()).toMatchObject({ accepted: true, version: 2 })
    // Back: the older release finds nothing older of its own to go by.
    expect(await kept()).toEqual([2])
    inForce = adoptedAs(3)
    await keptBefore()
    // And forward again: what this one had itself is older by now, whether or not procedure can be reached.
    expect(await kept()).toEqual([2, 3])
    isUp = false
    expect(await goesBy()).toBe(3)
    await answersEverything()
    isUp = true
    ;[app, fetched] = [await load(), []]
    await app.comesBy()
    await vi.waitFor(() => expect(fetched).toEqual([[...PACKAGES]]), { timeout: 30_000 })
    await vi.waitFor(async () => expect(await kept()).toEqual([3, 3]), { timeout: 30_000 })
  })

  it('takes nothing newer away where it comes late', async () => {
    let go = () => {}
    held = new Promise<void>((resolve) => (go = resolve))
    const slow = tells()
    await vi.waitFor(() => expect(fetched).toHaveLength(1), { timeout: 30_000 })
    held = undefined
    ;[app, inForce] = [await load(), adoptedAs(2)]
    expect(await tells()).toMatchObject({ version: 2 })
    go()
    await slow
    expect(await kept()).toEqual([2])
    expect(await goesBy()).toBe(2)
    // The same where an older release was given the newer one.
    await database.pool.query('delete from meetings_delivered_policies')
    await keptBefore()
    ;[app, inForce] = [await load(), adoptedAs(1)]
    await tells()
    expect(await kept()).toEqual([1, 2])
    expect(await goesBy()).toBe(2)
  })
})
