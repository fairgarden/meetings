import { beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { amendmentAt, amendmentsOf, decidesAmendments, recordVote } from '@fairgarden/meetings/lib/amendments'
import { ask, CouldNotAsk, ifAtAll, orNothing, SaidNo } from '@fairgarden/meetings/lib/asking'
import { whenFree } from '@fairgarden/meetings/lib/availability'
import { holdersOf } from '@fairgarden/meetings/lib/holders'
import { rosterOf } from '@fairgarden/meetings/lib/rosters'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'

/** What this service asks members and procedure for, over HTTP, as they would answer it. */

useDatabase()
const neighbors = useNeighbors()
let site: Site
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})

const EVENING = { purpose: 'Meeting', accounts: ['ana', 'ben', 'cleo', 'dan', 'not a member'], minutes: 90, from: '17:00', to: '21:00' } as const

describe('who is on a body', () => {
  it('is what members says: who chairs, who keeps the minutes, who votes', async () => {
    const { people, withoutAccount } = await rosterOf(site, 'board')
    expect(people.map(({ name, chairs, keepsMinutes, votes }) => [name, chairs, keepsMinutes, votes])).toEqual([
      ['Ana R.', true, false, true],
      ['Ben O.', false, true, true],
      ['Cleo M.', false, false, true],
    ])
    expect(withoutAccount).toBeUndefined()
    expect((await rosterOf(site, 'committee:tool')).people.map(({ name }) => name)).toEqual(['Dan W.', 'Eva S.'])
    expect(await rosterOf(site, 'membership')).toMatchObject({ people: { length: 6 }, withoutAccount: 2 })
    expect(await rosterOf(site, 'membership')).not.toHaveProperty('suspended')
    neighbors.suspended = 1
    expect(await rosterOf(site, 'membership')).toMatchObject({ people: { length: 6 }, suspended: 1 })
    expect(neighbors.kept[0]).toEqual({ to: 'members', method: 'POST', path: 'rosterreviews', body: { apiVersion: 'members.fairgarden.org/v1alpha1', kind: 'RosterReview', spec: { body: 'board' } } })
  })
})

describe('who holds a position', () => {
  it('is what the id service says, of everybody or of some, to a client of its own', async () => {
    vi.stubEnv('FG_MEETINGS_ID_URL', neighbors.urlOf('id'))
    const site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
    expect((await holdersOf(site)).map(({ account, position }) => [account, position.title])).toEqual([
      ['ana', 'President'],
      ['ben', 'Secretary'],
      ['cleo', 'Treasurer'],
    ])
    expect(await holdersOf(site, ['cleo'])).toEqual([{ account: 'cleo', position: { id: 'treasurer', title: 'Treasurer' }, from: '2025-01-14' }])
    vi.unstubAllEnvs()
  })
})

describe('when people are free', () => {
  it('is how many, and never who', async () => {
    neighbors.free = { ana: { tuesday: [17, 21] }, ben: { tuesday: [18, 21] }, cleo: { tuesday: [19, 21], friday: [17, 19] } }
    const found = await whenFree(site, EVENING)
    expect(found).toMatchObject({ of: 4, answered: 3, suggested: [{ day: 'tuesday', starts: '19:00', ends: '20:30', free: 3 }] })
    expect(found.slots).toContainEqual({ day: 'friday', starts: '17:00', free: 1 })
    expect(JSON.stringify(found)).not.toMatch(/ana|ben|cleo/)
  })

  it('is not said where so few answered that it would say who', async () => {
    neighbors.free = { ana: { tuesday: [17, 21] }, ben: { tuesday: [18, 21] } }
    expect(await whenFree(site, EVENING)).toEqual({ of: 4, answered: 2, slots: [], suggested: [], reason: 'TooFew' })
  })
})

describe('a change to the organization’s documents', () => {
  const VOTE = { version: 'sha256-one', revision: 1, body: 'membership', heldOn: '2027-03-09', meeting: { id: 'abc', startedAt: '2027-03-09T23:32:00.000Z' }, inFavor: 14, against: 3, entitled: 20, minutes: `https://${TENANT}/abc/minutes` }

  it('is one of those there are to vote on', async () => {
    const approvals = [{ from: 'committee:tool', name: 'the Tool Committee', met: false }]
    neighbors.drafts.set('no-more-hoses', { title: 'Hoses', state: 'open', version: 'sha256-two', texts: [], approvals })
    neighbors.drafts.set('old', { title: 'Old', state: 'adopted', version: 'sha256-three', texts: [] })
    expect(await amendmentsOf(site)).toEqual([
      { draft: 'plot-sizes', title: 'Smaller plots', state: 'review', approvals: [], editUrl: `${neighbors.urlOf('procedure')}/drafts/plot-sizes` },
      { draft: 'no-more-hoses', title: 'Hoses', state: 'open', approvals, editUrl: `${neighbors.urlOf('procedure')}/drafts/no-more-hoses` },
    ])
  })

  it('is read in procedure, and the vote on it told there', async () => {
    expect(await amendmentAt(site, 'plot-sizes')).toEqual({
      draft: 'plot-sizes',
      title: 'Smaller plots',
      state: 'review',
      version: 'sha256-one',
      texts: [{ title: 'Section 2.3: Plots', before: 'A plot is 100 square feet.', after: 'A plot is 80 square feet.' }],
      editUrl: `${neighbors.urlOf('procedure')}/drafts/plot-sizes`,
      // Nobody's, where procedure says nothing of it.
      approvals: [],
    })
    expect(await recordVote(site, 'plot-sizes', VOTE)).toEqual({ counts: true, ready: true, missing: [], revision: 1, taken: true })
    expect(neighbors.kept.map(({ method, path }) => `${method} ${path}`)).toEqual(['GET amendments/plot-sizes', 'POST amendments/plot-sizes/votes'])
    expect(neighbors.kept[1].body!.spec).toEqual(VOTE)
  })

  it('says what is missing where the vote does not count', async () => {
    expect(await recordVote(site, 'plot-sizes', { ...VOTE, inFavor: 3, against: 14 })).toEqual({ counts: false, ready: false, missing: ['It did not get enough votes.'], revision: 1, taken: true })
  })

  it('is decided by everybody who votes, and by no committee', async () => {
    expect(['membership', 'board', 'committee/tool-committee'].map(decidesAmendments)).toEqual([true, false, false])
    await expect(recordVote(site, 'plot-sizes', { ...VOTE, body: 'board' })).rejects.toMatchObject({ code: 422, reason: 'AnotherBody' })
  })

  it('that is none, or is another by now, is a no', async () => {
    await expect(amendmentAt(site, 'no/such draft')).rejects.toMatchObject({ name: 'SaidNo', service: 'procedure', code: 404, reason: 'NotFound' })
    neighbors.drafts.get('plot-sizes')!.version = 'sha256-two'
    await expect(recordVote(site, 'plot-sizes', VOTE)).rejects.toMatchObject({ code: 409, reason: 'Conflict' })
  })
})

describe('what is no answer', () => {
  const why = async (asked: Promise<unknown>): Promise<string> => {
    const error = await asked.then(
      () => undefined,
      (thrown: unknown) => thrown
    )
    expect(error).toBeInstanceOf(CouldNotAsk)
    return (error as Error).message
  }

  it('is not taken for a no, whatever is there in its place', async () => {
    const instead: [status: number, body: string | undefined, said: RegExp][] = [
      [503, undefined, /answered 503/],
      [500, '{"kind":"Status","reason":"InternalError"}', /answered 500/],
      [401, '{"kind":"Status","reason":"Unauthorized"}', /answered 401/],
      [429, '{"kind":"Status","reason":"TooManyRequests"}', /answered 429/],
      // An older release’s page, which has no such thing to ask.
      [404, '{"page":"nothing here"}', /answered 404/],
      [404, '<!doctype html>', /could not be asked/],
      [200, '{"apiVersion":"members.fairgarden.org/v1alpha1","kind":"RosterReview","status":{"people":[{"account":"ana","name":7}]}}', /something else than was agreed, at status\.people\.0\.name, /],
    ]
    for (const [status, body, said] of instead) {
      neighbors.instead = () => ({ status, body })
      const message = await why(rosterOf(site, 'board'))
      expect(message, `${status} ${body}`).toMatch(said)
      // What is there may be somebody's.
      expect(message).not.toContain('ana')
    }
  })

  it('is one that takes too long, or that nobody is there to give', async () => {
    neighbors.instead = () => ({ status: 200, body: '{}', afterMs: 500 })
    expect(await why(ask(site, 'members', { path: 'rosterreviews', type: 'fg-roster+jwt', body: {}, answer: z.unknown(), patienceMs: 50 }))).toMatch(/could not be asked/)
    const at = process.env.FG_MEETINGS_MEMBERS_URL
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      process.env.FG_MEETINGS_MEMBERS_URL = ''
      expect(await why(rosterOf(site, 'board'))).toMatch(/is not there/)
      process.env.FG_MEETINGS_MEMBERS_URL = 'members.example.com'
      expect(await why(rosterOf(site, 'board'))).toMatch(/is not there/)
      expect(warned).toHaveBeenCalledWith(expect.stringContaining('FG_MEETINGS_MEMBERS_URL is not a whole URL'))
    } finally {
      process.env.FG_MEETINGS_MEMBERS_URL = at
      warned.mockRestore()
    }
  })

  it('is gone on without, and a no is not', async () => {
    neighbors.instead = () => ({ status: 503 })
    expect(await orNothing(rosterOf(site, 'board'))).toBeUndefined()
    neighbors.instead = () => undefined
    await expect(orNothing(amendmentAt(site, 'none'))).rejects.toBeInstanceOf(SaidNo)
  })

  it('leaves a page as it is, and only what somebody should look into is written down', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect((await ifAtAll(amendmentAt(site, 'plot-sizes')))?.title).toBe('Smaller plots')
    expect(await ifAtAll(amendmentAt(site, 'none'))).toBeUndefined()
    neighbors.instead = () => ({ status: 503 })
    expect(await ifAtAll(amendmentAt(site, 'plot-sizes'))).toBeUndefined()
    expect(logged).not.toHaveBeenCalled()
    neighbors.instead = () => ({ status: 403, body: JSON.stringify({ kind: 'Status', status: 'Failure', code: 403, reason: 'Forbidden', message: 'Not that.' }) })
    expect(await ifAtAll(amendmentAt(site, 'plot-sizes'))).toBeUndefined()
    expect(logged).toHaveBeenCalledOnce()
    logged.mockRestore()
  })
})
