import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { RegularTerms } from '@fairgarden/meetings/lib/regular'
import { useDatabase } from './helpers/database'
import { organization } from './helpers/organization'

/** What a meeting is planned by, as an organization's documents have it; and what is usual where they say nothing. */

const TENANT = '11th.garden'
useDatabase()

const load = async (env: Record<string, string> = { FG_POLICY_BUNDLE: 'none' }) => {
  vi.resetModules()
  for (const key of Object.keys(process.env)) if (key.startsWith('FG_POLICY_')) delete process.env[key]
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_PROCEDURE_URL: '', FG_MEETINGS_SECRET: 'a test secret' }, env)
  const [rules, { minutesRules }, { resolveSite }] = await Promise.all([import('@fairgarden/meetings/lib/planning-rules'), import('@fairgarden/meetings/lib/minutes/due'), import('@fairgarden/meetings/lib/site')])
  return { ...rules, minutesRules, site: resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))! }
}

const policy = (standard: string, rego: string) => `# METADATA
# title: "A rule"
package handbook["maple-street-community-garden"].policies["${standard.split('/').at(-1)}"]

import rego.v1

# METADATA
# title: "A rule"
# description: "What it says."
# entrypoint: true
# custom:
#   kind: ${rego.includes('"terms"') ? 'statement' : 'permission'}
#   standard: "${standard}"
${rego}
`
/** With an agenda that closes five days before, and that only the scribe puts in order; with places that the host books, and each committee's head; and with days beside the bodies there are. */
const more = (documents: string) => {
  const write = (name: string, standard: string, rego: string) => {
    mkdirSync(path.join(documents, name))
    writeFileSync(path.join(documents, name, `${name}.rego`), policy(standard, rego))
  }
  write('closing', 'meetings.fairgarden.org/policies/agenda', 'decision := {"allow": allow, "missing": []}\n\ndefault allow := false\n\nallow if input.facts["days-before-meeting"] >= 5')
  write('ordering', 'meetings.fairgarden.org/policies/ordering-the-agenda', 'decision := {"allow": allow, "missing": []}\n\ndefault allow := false\n\nallow if "Scribe" in input.facts.roles')
  write('keepers', 'meetings.fairgarden.org/policies/place-keepers', 'decision := {"statement": "The host books the places.", "terms": {"positions": ["Host", "Co-Host"], "committee-heads": true}}')
  write('booking', 'meetings.fairgarden.org/policies/booking-the-place', 'decision := {"allow": allow, "missing": []}\n\ndefault allow := false\n\nallow if "Host" in input.facts.roles\n\nallow if {\n\tinput.facts.body == "committee:tool"\n\t"Tool Committee Head" in input.facts.roles\n}')
  const bodies = path.join(documents, 'bylaws/committees/bodies/bodies.rego')
  const words = readFileSync(bodies, 'utf8')
  writeFileSync(bodies, words.replace('{"id": "membership"}', '{"id": "membership", "meets": {"often": "weekly", "day": "friday"}}').replace('{"id": "executive"}', '{"id": "executive", "meets": {"often": "twice-a-month", "week": "first-and-third", "day": "wednesday"}}'))
}

describe('where the documents say nothing', () => {
  it('there is no day, nothing is late, and nobody but whoever keeps a meeting orders it', async () => {
    const { site, regularDayOf, noticeFor, noticeAsksForWords, agendaClosesBefore, orderOfBusiness, mayOrder, positionsOf, mayBook, placeKeepersOf, minutesRules } = await load()
    expect(await regularDayOf(site, 'membership')).toBeNull()
    expect(await noticeFor(site, 'membership', 'regular')).toEqual({ days: 7, inDocuments: false })
    expect([await agendaClosesBefore(site), await orderOfBusiness(site), await positionsOf(site)]).toEqual([null, [], []])
    expect(await mayOrder(site, { sub: 'ana', roles: ['President'], body: 'membership' }, 'Show')).toBeNull()
    expect([await placeKeepersOf(site), await mayBook(site, { sub: 'ana', roles: ['President'], body: 'membership' }, 'Show')]).toEqual([null, null])
    // Nobody is late with minutes that no document asks for.
    expect(await minutesRules(site)).toEqual({ due: null, remind: null, listNames: false })
    // Only a special meeting is kept to what everybody was told of.
    expect([await noticeAsksForWords(site, 'membership', 'regular'), await noticeAsksForWords(site, 'board', 'special')]).toEqual([false, true])
  })
})

describe('an organization’s documents', () => {
  let garden: ReturnType<typeof organization>
  beforeAll(() => {
    garden = organization(more)
  })
  afterAll(() => garden.forget())

  it('say how soon a draft of the minutes goes out, when whoever writes them is reminded, and whether they name who was there', async () => {
    const { site, minutesRules } = await load(garden.env)
    expect(await minutesRules(site)).toEqual({ due: 14, remind: 3, listNames: false })
  })

  it('say when the members meet, how long before they are told, and in which order it goes', async () => {
    const { site, regularDayOf, noticeFor, orderOfBusiness } = await load(garden.env)
    expect(await regularDayOf(site, 'membership')).toEqual({ often: 'monthly', week: 'second', day: 'tuesday', starts: '19:00', ends: '21:00' })
    expect(await noticeFor(site, 'membership', 'regular')).toEqual({ days: 10, inDocuments: true })
    expect(await orderOfBusiness(site)).toEqual(['Approval of the minutes', 'Reports', 'Unfinished business', 'New business'])
    // Nothing of a board, or of how long before a committee meets.
    expect([await regularDayOf(site, 'board'), await noticeFor(site, 'committee:tools', 'regular')]).toEqual([null, { days: 7, inDocuments: false }])
  })

  it('say when a committee meets, where they have a day for it', async () => {
    const { site, regularDayOf } = await load(garden.env)
    expect(await regularDayOf(site, 'committee:tools')).toEqual({ often: 'monthly', week: 'first', day: 'monday', starts: '18:30', ends: '19:30' })
    // Of one nothing is said, and one they don't have.
    expect([await regularDayOf(site, 'committee:compost'), await regularDayOf(site, 'committee:seeds')]).toEqual([null, null])
    // The hour may be missing; and the members' own rule goes before what is said beside them in that list.
    expect(await regularDayOf(site, 'executive')).toEqual({ often: 'twice-a-month', week: 'first-and-third', day: 'wednesday', starts: null })
    expect((await regularDayOf(site, 'membership'))?.day).toBe('tuesday')
  })

  it('say whose job it is to book a place, and who may', async () => {
    const { site, placeKeepersOf, mayBook } = await load(garden.env)
    expect(await placeKeepersOf(site)).toEqual({ positions: ['Host', 'Co-Host'], heads: true })
    const may = (sub: string, role: string, body: string) => mayBook(site, { sub, roles: [role], body }, 'Act')
    expect([await may('eva', 'Host', 'membership'), await may('dan', 'Tool Committee Head', 'committee:tool'), await may('dan', 'Tool Committee Head', 'membership'), await may('ana', 'President', 'membership')]).toEqual([true, true, false, false])
  })

  it('say until when something can be asked for, and who puts it in order', async () => {
    const { site, agendaClosesBefore, mayOrder } = await load(garden.env)
    expect(await agendaClosesBefore(site)).toBe(5)
    expect(await mayOrder(site, { sub: 'ana', roles: ['President'], body: 'membership' }, 'Show')).toBe(false)
    expect(await mayOrder(site, { sub: 'eva', roles: ['Scribe'], body: 'membership' }, 'Act')).toBe(true)
  })

  it('say which positions there are, and which of them are elected', async () => {
    const { site, positionsOf } = await load(garden.env)
    expect((await positionsOf(site)).map(({ id, elected }) => [id, elected])).toEqual([
      ['president', true],
      ['secretary', true],
      ['treasurer', true],
      ['director', true],
      ['compost-manager', false],
    ])
  })
})

describe('what the notice has to say', () => {
  it('is what is to be decided, where the documents don’t take one without it', async () => {
    const usual = organization()
    const strict = organization((documents) => {
      const notice = path.join(documents, 'bylaws/meetings/notice/notice.rego')
      const words = readFileSync(notice, 'utf8')
      const now = words.replace('input.facts["notice-days"] >= 10\n}', 'input.facts["notice-days"] >= 10\n\tnot unsaid\n}\n\nunsaid if input.facts["purpose-stated"] == false')
      expect(now).not.toBe(words)
      writeFileSync(notice, now)
    })
    try {
      for (const [{ env }, asks] of [[usual, false], [strict, true]] as const) {
        const { site, noticeAsksForWords } = await load(env)
        expect(await noticeAsksForWords(site, 'membership', 'regular')).toBe(asks)
        // Of a board's or a committee's they say nothing here.
        expect([await noticeAsksForWords(site, 'committee:tools', 'regular'), await noticeAsksForWords(site, 'committee:tools', 'special')]).toEqual([false, true])
      }
    } finally {
      for (const one of [usual, strict]) one.forget()
    }
  })
})

describe('a day somebody meets by itself, as a document has it', () => {
  const said = (more: object) => RegularTerms.parse({ often: 'monthly', week: 'first', day: 'monday', starts: '18:30', ends: '19:30', ...more })
  const whole = said({})

  it('is what they say, but for what is not known', () => {
    expect(whole).toEqual({ often: 'monthly', week: 'first', day: 'monday', starts: '18:30', ends: '19:30' })
    expect(said({ often: 'weekly', week: undefined })).toEqual({ ...whole, often: 'weekly', week: null })
    expect(RegularTerms.parse({ often: 'weekly', day: 'monday' })).toEqual({ often: 'weekly', week: null, day: 'monday', starts: null })
    // There is no week to say of one that meets in each.
    expect(said({ often: 'weekly' })).toEqual({ ...whole, often: 'weekly', week: null })
    expect(said({ often: 'twice-a-month', week: 'second-and-fourth' })).toEqual({ ...whole, often: 'twice-a-month', week: 'second-and-fourth' })
    expect(said({ ends: 'late' })).toEqual({ often: 'monthly', week: 'first', day: 'monday', starts: '18:30' })
    expect([said({ starts: undefined }), said({ starts: '6:30 PM' })]).toEqual(Array(2).fill({ often: 'monthly', week: 'first', day: 'monday', starts: null }))
  })

  it('is in the months they name, each once, and in whatever order they are said in', () => {
    expect(said({ months: ['march', 'april', 'March', 'smarch', 'march', 3] })).toEqual({ ...whole, months: ['march', 'april'] })
    expect(said({ months: ['october', 'january'] })).toEqual({ ...whole, months: ['october', 'january'] })
    for (const months of [undefined, null, 'march', [], ['smarch']]) expect(said({ months }), JSON.stringify(months)).toEqual(whole)
  })

  it('is nothing where nobody could find it on a calendar', () => {
    for (const more of [{ often: 'now and then' }, { often: undefined }, { week: 'fifth' }, { week: undefined }, { week: 'first-and-third' }, { often: 'twice-a-month' }, { day: 'someday' }]) expect(said(more), JSON.stringify(more)).toBeNull()
    expect([RegularTerms.parse(undefined), RegularTerms.parse('monthly')]).toEqual([null, null])
  })
})
