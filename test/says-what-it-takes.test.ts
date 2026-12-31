import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { takesOfMade } from '@fairgarden/meetings/lib/live/asks-of'
import { presentAt, takesNow } from '@fairgarden/meetings/lib/live/comes'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { isThere, topOf } from '@fairgarden/meetings/lib/live/held'
import { madeOf } from '@fairgarden/meetings/lib/live/moving'
import { showing } from '@fairgarden/meetings/lib/live/showing'
import type { Site } from '@fairgarden/meetings/lib/site'
import { useMeetings } from './helpers/meeting'

/** What the pages say that a vote takes stays what will come of it, by real documents: whoever comes and goes, and whatever the motion is by then. See `test/organizations`. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})

const { siteOf, acting, begun, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (whose = undefined))

/** A motion is up at a meeting with everybody there. */
const up = async (name: string, its: Partial<Written> = { title: 'The gate', motion: 'the gate be painted green.', mover: 'dan' }) => {
  whose = name
  const { ids, press, code } = await begun(its)
  // With so few that twice as many for it is no more than most of them, both would be the same.
  for (const one of ['Fay T.', 'Gus L.', 'Hana K.', 'Ike M.']) await press('person', { name: one, votes: 'yes' })
  const held = await now(code)
  await press('step', { step: `item:${ids[0]}` })
  const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
  await press('second', { motion })
  const all = held.attendees.map(({ id }) => id)
  /** What everybody reads. */
  const says = async () => {
    const { takes, asks, needs } = (await showing(site, await now(code), 'en')).pile.at(-1)!
    return { takes, asks, needs }
  }
  /** The same once so many of them are there. */
  const saysWith = async (many: number) => {
    const { attendees } = await now(code)
    for (const [nth, person] of all.entries()) if (isThere(attendees.find(({ id }) => id === person)!) !== nth < many) await press('mark', { person, as: nth < many ? 'here' : 'left' })
    return says()
  }
  return { press, motion, code, all: all.length, voters: presentAt(held).voters, says, saysWith }
}

describe('where a motion takes two-thirds with half of the members or fewer', () => {
  const BY_THE_BOOK = { takes: 'majority', asks: null, needs: null }
  const STRICT = expect.stringContaining('With half of the members or fewer here') as string

  it('says so once that many have gone home, and not any more once somebody is back', async () => {
    const { says, saysWith, voters } = await up('third')
    expect(await says()).toEqual(BY_THE_BOOK)
    const half = Math.floor(voters / 2)
    expect(await saysWith(half)).toEqual({ ...BY_THE_BOOK, asks: STRICT })
    expect(await saysWith(half + 1)).toEqual(BY_THE_BOOK)
    // Too few to decide anything: that is said by itself.
    expect(await saysWith(1)).toEqual(BY_THE_BOOK)
  })

  it('says it of a vote that is under way, with how many that is, and once the vote is taken back', async () => {
    const { says, saysWith, press, motion, voters, all, code } = await up('third')
    await press('put-to-vote', { motion, method: 'counted' })
    const before = (await now(code)).meeting.revision
    expect(await says()).toEqual({ ...BY_THE_BOOK, needs: { votes: Math.floor(all / 2) + 1, of: all } })
    const half = Math.floor(voters / 2)
    expect(await saysWith(half)).toEqual({ takes: 'majority', asks: STRICT, needs: { votes: Math.ceil((half * 2) / 3), of: half } })
    await press('undo', { revision: String(before) })
    expect(await says()).toEqual({ ...BY_THE_BOOK, asks: STRICT })
  })

  it('says it of the motion below the one that is voted on as well', async () => {
    const { saysWith, says, press, voters, code } = await up('third')
    const held = await makeIt({ ...acting(), code, form: new FormData() } as Press, { kind: 'recess', lasts: 10 })
    const recess = topOf(held.motions)!.id
    await press('second', { motion: recess })
    await saysWith(Math.floor(voters / 2))
    await press('put-to-vote', { motion: recess, method: 'voice' })
    await press('decide', { motion: recess, adopted: 'no' })
    expect(await says()).toEqual({ ...BY_THE_BOOK, asks: STRICT })
  })
})

describe('where nobody can reach it', () => {
  it('says that it can’t be adopted at this meeting, before the vote and while it goes on', async () => {
    const { press, motion, code, says, saysWith, all, voters } = await up('removing', { title: 'A director', motion: 'Cleo be removed as a director.', mover: 'dan', effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } })
    const ofAll = expect.stringContaining('More than half of all members') as string
    expect(await says()).toMatchObject({ asks: ofAll })
    const suspended = String(2 * all - voters)
    await press('suspended', { suspended })
    const held = await now(code)
    expect(await takesNow(site, held, topOf(held.motions)!)).toMatchObject({ needs: { votes: null, of: all }, says: [ofAll] })
    await press('put-to-vote', { motion, method: 'counted' })
    expect(await says()).toMatchObject({ asks: ofAll, needs: { votes: null, of: all } })
    // One fewer, and it takes every one of them.
    await press('suspended', { suspended: String(Number(suspended) - 1) })
    expect(await says()).toMatchObject({ needs: { votes: all, of: all, always: true, by: { whose: 'members', share: 'more-than-half', all: voters + Number(suspended) - 1 } } })
    expect(await saysWith(all - 1)).toMatchObject({ asks: ofAll, needs: { votes: null, of: all - 1 } })
  })
})

describe('where it goes by all the members, and not by how many vote', () => {
  const removal: Partial<Written> = { title: 'A director', motion: 'Cleo be removed as a director.', mover: 'dan', effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } }

  it('says of whom that is, and how many in all, for as long as they vote on it', async () => {
    const { press, motion, says, saysWith, all, voters } = await up('removing', removal)
    const by = { whose: 'members', share: 'more-than-half', all: voters }
    const votes = Math.floor(voters / 2) + 1
    // Nobody votes yet: it is what our documents ask, in their words.
    expect(await says()).toMatchObject({ asks: expect.stringContaining('More than half of all members') as string, needs: null })
    await press('put-to-vote', { motion, method: 'counted' })
    expect(await says()).toMatchObject({ needs: { votes, of: all, always: true, by } })
    // Somebody goes home, and it is as many as before.
    expect(await saysWith(all - 1)).toMatchObject({ needs: { votes, of: all - 1, always: true, by } })
    await press('suspended', { suspended: '2' })
    expect(await says()).toMatchObject({ needs: { votes: votes + 1, by: { ...by, all: voters + 2 } } })
  })

  it('says it by ballot too, where what somebody voted at home changes nothing of it', async () => {
    const { press, motion, says, voters, code } = await up('removing', removal)
    await press('open-ballot', { method: 'paper', motion, 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })
    expect((await now(code)).ballots).toHaveLength(1)
    expect(await says()).toMatchObject({ needs: { by: { whose: 'members', all: voters } } })
    // Of a share of the votes nobody can say yet how many that is.
    const other = await up('three-quarters')
    await other.press('open-ballot', { method: 'paper', motion: other.motion, 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })
    expect(await other.says()).toMatchObject({ needs: null })
  })
})

describe('for whoever is about to move one', () => {
  it('says what the documents ask of one like it', async () => {
    const { code } = await up('three-quarters')
    const held = await now(code)
    expect(await takesOfMade(site, held, { kind: 'main' })).toEqual({ kind: 'main', takes: 'majority', asks: expect.stringMatching(/quarters|75/) as string, told: false })
    // A recess is for the book.
    expect(await takesOfMade(site, held, { kind: 'recess' })).toEqual({ kind: 'recess', takes: 'majority', asks: null, told: false })
    const buy = (await madeOf(site, 'membership', 'buy', 'en'))!
    expect(await takesOfMade(site, held, buy)).toMatchObject({ kind: 'main', asks: expect.stringMatching(/quarters|75/) as string })
    whose = 'usual'
    expect(await takesOfMade(site, held, buy)).toEqual({ kind: 'main', takes: 'majority', asks: null, told: false })
    // Nobody was told of it.
    expect(await takesOfMade(site, held, { kind: 'rescind' })).toMatchObject({ takes: 'more-if-untold', told: false })
  })
})
