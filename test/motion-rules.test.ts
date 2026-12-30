import { rmSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Blank } from '@fairgarden/meetings/lib/blanks'
import { useDatabase } from './helpers/database'
import { organization } from './helpers/organization'

/** What an organization's documents say about a motion from a template, and that nothing is said where they don't. */

const TENANT = '11th.garden'
useDatabase()

const load = async (env: Record<string, string>) => {
  vi.resetModules()
  for (const key of Object.keys(process.env)) if (key.startsWith('FG_POLICY_')) delete process.env[key]
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://id.example.org', FG_MEETINGS_SECRET: 'a test secret' }, env)
  const { resolveSite } = await import('@fairgarden/meetings/lib/site')
  return { site: resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!, ...(await import('@fairgarden/meetings/lib/motion-rules')) }
}

const MEETING = { body: 'membership', startsAt: new Date('2027-01-12T23:30:00Z') }
const ZONE = 'America/New_York'
const blank = (is: Blank['is'], kind: Blank['kind'] = 'money'): Blank => ({ name: 'one', kind, canWait: true, waits: null, is })
const costs = (money: number) => blank({ money, currency: 'USD' })
const on = (date: string) => blank({ date }, 'date')

describe('the documents of an organization', () => {
  let garden: ReturnType<typeof organization>
  let bare: ReturnType<typeof organization>
  beforeAll(() => {
    garden = organization()
    bare = organization((documents) => rmSync(path.join(documents, 'procedures'), { recursive: true }))
  })
  afterAll(() => {
    garden.forget()
    bare.forget()
  })

  it('say who approves an amount, in the budget and out of it', async () => {
    const { site, whatTheySay } = await load(garden.env)
    const said = await whatTheySay(site, { from: 'buy', blanks: [costs(40)] }, MEETING, ZONE)
    expect(said).toEqual({ spending: { amount: 40, currency: 'USD', inBudget: 'the treasurer', other: 'the members at a meeting', besides: true }, proposal: [], project: [] })
    const more = await whatTheySay(site, { from: 'buy', blanks: [costs(900)] }, MEETING, ZONE)
    expect(more?.spending).toMatchObject({ inBudget: 'the members at a meeting', other: 'the members at a meeting' })
    // Of an amount nobody has said, and of nothing, there is nothing to say.
    expect(await whatTheySay(site, { from: 'buy', blanks: [blank(null)] }, MEETING, ZONE)).toBeUndefined()
    expect(await whatTheySay(site, { from: 'buy', blanks: [costs(0)] }, MEETING, ZONE)).toBeUndefined()
  })

  it('say what the document of a project has to say, and what it needs besides', async () => {
    const { site, whatTheySay } = await load(garden.env)
    const said = await whatTheySay(site, { from: 'project', blanks: [costs(1200)] }, MEETING, ZONE)
    expect(said?.proposal).toEqual(expect.arrayContaining(['It has a sketch of where it goes.', 'It says what it costs, and where that comes from.']))
    expect(said?.proposal).toHaveLength(5)
    // Its proposal is the document, which is asked for by itself.
    expect(said?.project).toEqual(['Somebody has agreed to look after it.', 'The members have approved it at a meeting.'])
    expect(said?.spending?.other).toBe('the members at a meeting')
  })

  it('say what an event needs, by how long there is from the meeting to it', async () => {
    const { site, whatTheySay } = await load(garden.env)
    const event = async (day: string | null, body = MEETING.body) => (await whatTheySay(site, { from: 'event', blanks: [day ? on(day) : blank(null, 'date')] }, { ...MEETING, body }, ZONE))?.event
    // The meeting is on January 12 where the organization is.
    expect(await event('2027-05-15')).toEqual({ days: 123, asks: ['Somebody is in charge of it.', 'What it costs is approved.'], more: true })
    expect((await event('2027-01-30'))?.asks).toContain('It is discussed at least 30 days before.')
    // Nobody knows when it is, so nothing is said of that.
    expect(await event(null)).toEqual({ days: null, asks: ['Somebody is in charge of it.', 'What it costs is approved.'], more: true })
    // Only a meeting of the members is where it is discussed.
    expect((await event('2027-05-15', 'board'))?.asks).toContain('It is discussed at a meeting.')
  })

  it('are asked about nothing but the three that come with the app', async () => {
    const { site, whatTheySay } = await load(garden.env)
    expect(await whatTheySay(site, { from: 'b1f0', blanks: [costs(40), on('2027-05-15')] }, MEETING, ZONE)).toBeUndefined()
  })

  it('say nothing where they have nothing about it, and where there are none', async () => {
    for (const env of [bare.env, { FG_POLICY_BUNDLE: 'none' }]) {
      const { site, whatTheySay } = await load(env)
      for (const from of ['buy', 'project', 'event']) expect(await whatTheySay(site, { from, blanks: [costs(40), on('2027-05-15')] }, MEETING, ZONE)).toBeUndefined()
    }
  })

  it('are said to be unread where they can’t be, and not to say nothing', async () => {
    const { site, whatTheySay } = await load({ ...garden.env, FG_POLICY_BUNDLE: '/nowhere/at-all.tar.br' })
    for (const from of ['buy', 'project', 'event']) expect(await whatTheySay(site, { from, blanks: [costs(40), on('2027-05-15')] }, MEETING, ZONE)).toEqual({ proposal: [], project: [], isUnread: true })
    expect(await whatTheySay(site, { from: 'b1f0', blanks: [costs(40)] }, MEETING, ZONE)).toBeUndefined()
  })

  it('have positions nobody can read then, which isn’t having none', async () => {
    const read = async (env: Record<string, string>) => {
      const { site } = await load(env)
      const { positions, isUnread } = await (await import('@fairgarden/meetings/lib/item-forms')).changeableAt(site)
      return { any: positions.length > 0, isUnread: isUnread === true }
    }
    expect(await read(garden.env)).toEqual({ any: true, isUnread: false })
    expect(await read({ FG_POLICY_BUNDLE: 'none' })).toEqual({ any: false, isUnread: false })
    expect(await read({ ...garden.env, FG_POLICY_BUNDLE: '/nowhere/at-all.tar.br' })).toEqual({ any: false, isUnread: true })
  })
})
