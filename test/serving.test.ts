import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mayServe } from '@fairgarden/meetings/lib/ballots/serving'
import type { Site } from '@fairgarden/meetings/lib/site'

/** What real documents say of somebody who stands in an election, and what they ask that nobody here knows. See `test/organizations`. */

let whose: string | undefined
let isRead = true
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => (isRead ? whose : undefined), async () => (isRead ? { answered: false } : undefined) as never) }
})
beforeEach(() => void ([whose, isRead] = [undefined, true]))

const site = { tenant: '11th.garden' } as Site
const TREASURER = { position: 'treasurer', sits: ['officers'] }
const dan = { account: 'dan', votes: true }
const ask = (who: Parameters<typeof mayServe>[2] = dan, holds: string[] = [], its = TREASURER) =>
  mayServe(site, its, who, holds.map((id) => ({ account: 'dan', position: { id, title: id } })), new Set(['president', 'treasurer']), 'Show')

describe('somebody who stands for an office', () => {
  it('may serve, where everything they ask is known', async () => {
    whose = 'usual'
    expect(await ask()).toEqual({ mayServe: true, whyNot: null })
    expect(await ask(dan, ['president'])).toMatchObject({ mayServe: false, whyNot: expect.stringContaining('office') })
  })
  it.each([
    ['terms', /term/],
    ['cause', /term/],
  ])('has beside them what they ask that nobody here knows: %s', async (name, what) => {
    whose = name
    const may = await ask()
    expect(may).toEqual({ mayServe: null, whyNot: expect.stringMatching(what) })
    // A sentence once, and only what is still open.
    expect(may.whyNot).not.toMatch(/good standing|one office/)
    expect(may.whyNot!.split('After that many')).toHaveLength(2)
  })
  it('has all of it, of somebody who is only a name', async () => {
    whose = 'usual'
    const { mayServe: may, whyNot } = await ask({ account: null })
    expect(may).toBeNull()
    expect(whyNot).toMatch(/good standing/)
    expect(whyNot).toMatch(/one office/)
  })
  it('has nothing said of them where nothing could be read, and may where nothing is said', async () => {
    expect(await ask()).toEqual({ mayServe: true, whyNot: null })
    isRead = false
    expect(await ask()).toEqual({ mayServe: null, whyNot: null })
  })
  it('may serve on a committee, whatever they ask of officers', async () => {
    whose = 'terms'
    expect(await ask(dan, [], { position: 'secretary', sits: ['plots'] })).toEqual({ mayServe: true, whyNot: null })
  })
})
