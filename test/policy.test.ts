import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { STANDARDS, type Question } from '@fairgarden/meetings/lib/standards'
import { useDatabase } from './helpers/database'
import { organization } from './helpers/organization'

/** What an organization's own documents say of its meetings, and that this service says so where they say nothing. */

const TENANT = '11th.garden'

const load = async (env: Record<string, string> = {}) => {
  vi.resetModules()
  for (const key of Object.keys(process.env)) if (key.startsWith('FG_POLICY_')) delete process.env[key]
  // Whatever a build left in .policy/, each test says which policy it means.
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_PROCEDURE_URL: '', FG_MEETINGS_SECRET: 'a test secret' }, env.FG_POLICY_BUNDLE || env.FG_POLICY_OPA_URL ? {} : { FG_POLICY_BUNDLE: 'none' }, env)
  const [policy, { resolveSite }, bodies] = await Promise.all([import('@fairgarden/meetings/lib/policy'), import('@fairgarden/meetings/lib/site'), import('@fairgarden/meetings/lib/bodies')])
  const site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
  return {
    ...policy,
    ask: <Of extends Parameters<typeof policy.askRules>[1]>(question: Of, facts: Parameters<typeof policy.askRules<Of>>[2], how: Parameters<typeof policy.askRules>[3] = { purpose: 'Show' }) => policy.askRules(site, question, facts, how),
    rules: () => policy.rulesToRead(site),
    seats: (roles: string[], member = true) => bodies.seatsOf(site, { member, roles }),
  }
}

/** With one more document: who sits on what. */
const seats = (documents: string) => {
  const folder = path.join(documents, 'seats')
  mkdirSync(folder)
  writeFileSync(path.join(folder, 'page.md'), '# Policy 1.1: Who sits on what\n\nThe coordinator presides over every meeting, and the scribe writes down what is decided.\n')
  writeFileSync(
    path.join(folder, 'seats.rego'),
    `# METADATA
# title: "Who sits on what"
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.seats

import rego.v1

# METADATA
# title: "Who sits on what"
# description: "The coordinator presides, and the scribe writes."
# entrypoint: true
# custom:
#   kind: statement
#   standard: "authorities.fairgarden.org/policies/seats"
decision := {"statement": "The coordinator presides, and the scribe writes.", "terms": terms}

terms := {
	"bodies": [body | some role in input.facts.roles; some body in on[role]],
	"chairs": [body | some role in input.facts.roles; some body in chaired[role]],
	"keeps-minutes": [body | some role in input.facts.roles; some body in written[role]],
}

on := {"Coordinator": ["officers"], "Scribe": ["officers", "no body at all"]}

chaired := {"Coordinator": ["membership", "board"], "Keeper of the Keys": ["committee:tool-shed"]}

written := {"Scribe": ["membership", "board"]}
`
  )
}

const database = useDatabase()
const decisions = async () => (await database.pool.query('select path, subject, input, result, error, labels from meetings_policy_decisions order by decided_at')).rows
beforeEach(() => database.pool.query('delete from meetings_policy_decisions'))
afterEach(() => vi.restoreAllMocks())

describe('where no document says anything', () => {
  it('that is the answer, to every question there is', async () => {
    const { ask } = await load()
    for (const question of Object.keys(STANDARDS) as Question[]) expect(await ask(question, {}), question).toEqual({ answered: false })
    expect(await decisions()).toEqual([])
  })

  it('there is nothing to read', async () => {
    expect(await (await load()).rules()).toEqual({ engine: 'builtin', pages: [] })
  })

  it('what somebody does by it is written down all the same', async () => {
    const { ask } = await load()
    await ask('notice', { 'notice-days': 3 }, { purpose: 'Act', by: 'ana' })
    expect(await decisions()).toMatchObject([
      { subject: 'ana', input: { tenant: TENANT, user: { name: 'ana' }, purpose: 'Act', facts: { 'notice-days': 3 } }, result: { answered: false }, labels: { service: 'meetings', engine: 'builtin' } },
    ])
  })
})

describe('an organization’s documents', () => {
  let garden: ReturnType<typeof organization>
  beforeAll(() => {
    garden = organization(seats)
  })
  afterAll(() => garden.forget())

  it('are asked by names that are the same everywhere, and answer what they have', async () => {
    const { ask } = await load(garden.env)
    expect(await ask('notice', { 'notice-days': 12 })).toMatchObject({ answered: true, allow: true })
    expect(await ask('notice', { 'notice-days': 3 })).toEqual({ answered: true, allow: false, reasons: { 'notice-days': 'Everybody has to be told 10 days before.' }, missing: [] })
    // Not told how many days: it does not guess.
    expect(await ask('notice', {})).toMatchObject({ allow: false, missing: ['notice-days'] })
    expect(await ask('quorum', { 'members-present': 7, 'voting-members': 20 })).toMatchObject({ allow: true })
    expect(await ask('quorum', { 'members-present': 6, 'voting-members': 20 })).toMatchObject({ allow: false })
    expect(await ask('when-the-members-meet', {})).toMatchObject({ statement: expect.stringContaining('second Tuesday'), terms: { often: 'monthly', week: 'second', day: 'tuesday', starts: '19:00', ends: '21:00' } })
    // And of what they don't have, that they don't.
    expect(await ask('chair-votes', { tied: true })).toEqual({ answered: false })
  })

  it('are read in their own words, in the order they are in', async () => {
    const { rules } = await load(garden.env)
    const { engine, pages, disclosure } = await rules()
    expect(engine).not.toBe('builtin')
    expect(pages.map(({ title, cited }) => [title, cited?.in, cited?.number])).toEqual([
      ['Regular meetings', 'bylaws', '1.1'],
      ['Notice of a meeting', 'bylaws', '1.2'],
      ['Quorum', 'bylaws', '1.3'],
      ['Order of business', 'bylaws', '1.4'],
      ['Voting before a meeting', 'bylaws', '1.5'],
      ['Minutes', 'bylaws', '1.6'],
      ['Positions', 'bylaws', '2.1'],
      ['Elections', 'bylaws', '2.2'],
      ['Who meets', 'bylaws', '3.1'],
      ['Who sits on what', 'procedures', '1.1'],
    ])
    expect(pages[1].words).toContain('**10 days** before it, or sooner')
    expect(disclosure!.packages.some(({ sources }) => sources.some(({ text }) => text.includes('input.facts["notice-days"] >= 10')))).toBe(true)
  })

  it('say who sits on what, and the names of roles mean nothing beside that', async () => {
    const { seats: seatsOf } = await load(garden.env)
    expect(await seatsOf(['Coordinator'])).toEqual({ bodies: ['membership', 'board'], chairs: ['membership', 'board'], keepsMinutes: [], officer: true })
    // What is no body is left out.
    expect(await seatsOf(['Scribe', 'Keeper of the Keys'])).toEqual({ bodies: ['membership', 'committee:tool-shed', 'board'], chairs: ['committee:tool-shed'], keepsMinutes: ['membership', 'board'], officer: true })
    expect(await seatsOf(['President', 'Secretary'])).toEqual({ bodies: ['membership'], chairs: [], keepsMinutes: [], officer: false })
    // Nobody but a member is on anything.
    expect(await seatsOf(['Coordinator'], false)).toEqual({ bodies: [], chairs: [], keepsMinutes: [], officer: false })
  })

  it('that cannot be read are not taken for ones that say nothing', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { ask, seats: seatsOf, rules } = await load({ ...garden.env, FG_POLICY_BUNDLE: path.join(path.dirname(garden.env.FG_POLICY_BUNDLE), 'nowhere.tar.br'), FG_POLICY_WHOLE_BUNDLE: '' })
    expect(await ask('notice', { 'notice-days': 12 }, { purpose: 'Act' })).toBeUndefined()
    // Nor is anybody the chair by the name of a role that may mean something else there.
    expect(await seatsOf(['President'])).toEqual({ bodies: ['membership'], chairs: [], keepsMinutes: [], officer: false })
    expect(await rules()).toMatchObject({ pages: [], unavailable: true })
    expect(said).toHaveBeenCalled()
  })
})
