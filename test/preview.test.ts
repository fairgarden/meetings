import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { doAllThatIsDue } from '@fairgarden/meetings/lib/afterwards'
import { lookOver, sendTellings } from '@fairgarden/meetings/lib/ballots/telling'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { sendDecisions } from '@fairgarden/meetings/lib/decisions/telling'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, useMeetings, type Meeting } from './helpers/meeting'

/** A preview is often on the same database as the site that people use. What somebody tries out there is nobody else's business. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const { neighbors, siteOf, begun, noticed, counted } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
afterEach(() => vi.unstubAllEnvs())

/** What another app was told, and not only asked. */
const told = () => neighbors.kept.filter(({ path, method, body }) => method === 'POST' && (/results$|votes$|approval$/.test(path) || (path === 'decisions' && body!.spec.vote)))
const dues = async () => ({ title: 'Dues', mover: 'dan', motion: 'the dues be $30 a year.', changes: [{ what: 'setting' as const, setting: (await settingsOf(site)).find(({ name }) => name === 'dues/amount')!, value: { is: 30, says: '$30' } }] })
const secretary = election({ id: 'secretary', title: 'Secretary' })
const over = async ({ code, press }: Pick<Meeting, 'code' | 'press'>) => {
  await press('step', { step: 'adjourn' })
  await press('adjourn')
  await press('tell', { seen: (await lookOver(site, code)).digest })
}
const elects = async ({ press }: Pick<Meeting, 'press'>, item: string) => {
  await press('step', { step: `item:${item}` })
  await press('ask-names', { item })
  await press('nominate', { item, candidate: 'Dan W.' })
  await press('close-names', { item })
  await press('declare-alone', { item })
}
const everything = async (code: string) => {
  await sendTellings(site)
  await sendDecisions(site)
  await tellVotes(site, code)
  await doAllThatIsDue(site)
}

describe('what was decided', () => {
  it('on a preview goes to no other app, from there or from the site', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    const its = await noticed(await dues(), secretary, { kind: 'amendment', title: 'Plot sizes', draft: 'plot-sizes' })
    await counted(its, its.ids[0], ['5', '1'])
    await elects(its, its.ids[1])
    await counted(its, its.ids[2], ['5', '1'])
    await over(its)
    await everything(its.code)
    expect(told()).toEqual([])
    vi.unstubAllEnvs()
    await everything(its.code)
    expect(told()).toEqual([])
  })

  it('on the site goes from the site, and not from a preview that comes by first', async () => {
    const its = await begun(await dues(), secretary)
    await counted(its, its.ids[0], ['5', '1'])
    await elects(its, its.ids[1])
    await over(its)
    vi.stubEnv('VERCEL_ENV', 'preview')
    await everything(its.code)
    expect(told()).toEqual([])
    vi.unstubAllEnvs()
    await everything(its.code)
    expect(told().map(({ path }) => path).sort()).toEqual(['decisions', 'electionresults'])
  })
})
