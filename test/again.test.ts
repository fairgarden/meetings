import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addFile, type Written } from '@fairgarden/meetings/lib/agenda'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { makeIt, tieTo, type Press } from '@fairgarden/meetings/lib/live/deeds'
import type { Moved } from '@fairgarden/meetings/lib/live/doing'
import { notSentOf, takesOf, topOf } from '@fairgarden/meetings/lib/live/held'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import type { Site } from '@fairgarden/meetings/lib/site'
import { formOf, useMeetings, type Meeting } from './helpers/meeting'
import { ben } from './helpers/people'

/** What is before a meeting once more takes what it took at first: from the table, put off to later in the day, or left over from the last one. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

/** What the documents say, by the question: nothing, where a test says nothing of it. */
const documents: Record<string, (facts: Record<string, number>) => unknown> = {}
beforeEach(() => void Object.keys(documents).forEach((one) => delete documents[one]))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (_: unknown, question: string, facts: Record<string, number>) => documents[question]?.(facts) ?? { answered: false } }))

const { database, neighbors, siteOf, acting, noticed, begun, planned, inSession, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const PLOTS = { kind: 'amendment' as const, title: 'Plot sizes', draft: 'plot-sizes' }
const make = ({ code }: Pick<Meeting, 'code'>, moved: Moved) => makeIt({ ...acting(), code, form: formOf({}) } as Press, { mover: 'eva', ...moved })
/** Make a motion, and have it adopted by voice. */
const adopt = async (one: Pick<Meeting, 'code' | 'press'>, moved: Moved) => {
  const { id: motion } = topOf((await make(one, moved)).motions)!
  await one.press('second', { motion })
  await one.press('put-to-vote', { motion, method: 'voice' })
  return one.press('decide', { motion, adopted: 'yes' })
}
/** It is no more adopted by three to two than it was at first. */
const isTwoThirds = async ({ code, press }: Pick<Meeting, 'code' | 'press'>, version: string) => {
  const held = await now(code)
  const top = topOf(held.motions)!
  expect({ ...top, takes: takesOf(held, top) }).toMatchObject({ kind: 'main', takes: 'two-thirds', version })
  if (!top.seconded) await press('second', { motion: top.id })
  await press('put-to-vote', { motion: top.id, method: 'counted' })
  await expect(press('decide', { motion: top.id, adopted: 'yes', for: '3', against: '2' })).rejects.toThrow(NotTaken)
  await press('decide', { motion: top.id, adopted: 'yes', for: '4', against: '2' })
  expect((await now(code)).items.find(({ id }) => id === top.item)!.outcome).toBe('adopted')
}
const up = async (one: Meeting) => {
  await one.press('step', { step: `item:${one.ids[0]}` })
  const { id: motion } = topOf((await one.press('put', { item: one.ids[0] })).motions)!
  await one.press('second', { motion })
}

describe('a change to the documents takes two-thirds, and is about the words that there are', () => {
  it('as it is taken from the table', async () => {
    const one = await noticed(PLOTS)
    await up(one)
    const { version } = topOf((await now(one.code)).motions)!
    await adopt(one, { kind: 'table' })
    await adopt(one, { kind: 'take-from-table', item: one.ids[0] })
    await isTwoThirds(one, version!)
  })
  it('as it is taken up later in the day', async () => {
    const one = await noticed(PLOTS)
    await up(one)
    const { version } = topOf((await now(one.code)).motions)!
    await adopt(one, { kind: 'postpone', until: 'later' })
    await one.press('put', { item: one.ids[0] })
    await isTwoThirds(one, version!)
  })
  it('as it is reconsidered', async () => {
    const one = await noticed(PLOTS)
    await up(one)
    const lost = topOf((await now(one.code)).motions)!
    await one.press('put-to-vote', { motion: lost.id, method: 'counted' })
    await one.press('decide', { motion: lost.id, adopted: 'no', for: '1', against: '4' })
    await adopt(one, { kind: 'reconsider', on: lost.id })
    await isTwoThirds(one, lost.version!)
  })
})

it('a motion that would change the bylaws takes two-thirds, from when somebody says that it would', async () => {
  const one = await begun({ title: 'Terms', motion: 'the bylaws say three years.', mover: 'dan' })
  await up(one)
  const { id: motion } = topOf((await now(one.code)).motions)!
  const takes = async () => {
    const held = await now(one.code)
    return takesOf(held, topOf(held.motions)!)
  }
  expect(await takes()).toBe('majority')
  await one.press('bylaws', { motion, is: 'yes' })
  expect(await takes()).toBe('two-thirds')
  await one.press('let-through', { motion, ruling: 'Everybody read it on Monday.' })
  await one.press('put-to-vote', { motion, method: 'counted' })
  await expect(one.press('decide', { motion, adopted: 'yes', for: '3', against: '2' })).rejects.toThrow(NotTaken)
})

describe('a motion that would change the bylaws takes two-thirds, and a count', () => {
  const TERMS = { title: 'Terms', motion: 'the bylaws say three years.', mover: 'dan' }
  /** Somebody says that it would, at the meeting that it came up at first. */
  const marked = async (what: Partial<Written> = TERMS) => {
    const one = await begun(what)
    await up(one)
    const { id: motion } = topOf((await now(one.code)).motions)!
    await one.press('bylaws', { motion, is: 'yes' })
    return { ...one, motion }
  }
  const over = async ({ code, press }: Pick<Meeting, 'code' | 'press'>) => {
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    await database.pool.query("update meetings_meetings set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days' where code = $1", [code])
  }
  /** However it came to be before the meeting: nobody hears it, and three to two is not enough. */
  const isOfBylaws = async ({ code, press }: Pick<Meeting, 'code' | 'press'>) => {
    const held = await now(code)
    const top = topOf(held.motions)!
    expect([top.kind, takesOf(held, top)]).toEqual(['main', 'two-thirds'])
    if (!top.seconded) await press('second', { motion: top.id })
    // What everybody was sent is another matter.
    if (notSentOf(held, top)) await press('let-through', { motion: top.id, ruling: 'Everybody read it on Monday.' })
    // As nobody objects, everybody is for it: anything else has to be counted.
    await press('put-to-vote', { motion: top.id, method: 'consent' })
    await press('stop-vote', { motion: top.id })
    for (const method of ['voice', 'hands', 'standing']) await expect(press('put-to-vote', { motion: top.id, method })).rejects.toThrow(expect.objectContaining({ says: { error: 'must-count' } }) as never)
    await press('put-to-vote', { motion: top.id, method: 'counted' })
    await expect(press('decide', { motion: top.id, adopted: 'yes', for: '3', against: '2' })).rejects.toThrow(NotTaken)
    await press('decide', { motion: top.id, adopted: 'yes', for: '4', against: '2' })
  }
  /** The next one of the same people, with its notice sent, at what is on it by that name. */
  const atNext = async (title: string) => {
    const next = await planned()
    await sendNotice(site, next.code, ben)
    await inSession(next)
    const item = (await now(next.code)).items.find((one) => one.title === title)
    return { ...next, item }
  }

  it('where somebody says so as it is before them', async () => {
    await isOfBylaws(await marked())
  })
  it('at the next meeting, where it is put off to that', async () => {
    const first = await marked()
    await first.press('bring-next', { motion: first.motion })
    await over(first)
    const next = await atNext('Terms')
    await next.press('step', { step: `item:${next.item!.id}` })
    await next.press('put', { item: next.item!.id })
    await isOfBylaws(next)
  })
  it('as it is taken from the table, on the same day and at the next meeting', async () => {
    const same = await marked()
    await adopt(same, { kind: 'table' })
    await adopt(same, { kind: 'take-from-table', item: same.ids[0] })
    await isOfBylaws(same)
    await over(same)
    const first = await marked({ ...TERMS, title: 'Longer terms' })
    await adopt(first, { kind: 'table' })
    await over(first)
    const next = await atNext('Longer terms')
    expect(next.item).toBeUndefined()
    await adopt(next, { kind: 'take-from-table', item: first.ids[0] })
    await isOfBylaws(next)
  })
  it('where it is tied to one of their settings, or to a draft of them', async () => {
    const wait = (await settingsOf(site)).find(({ name }) => name === 'who-may-vote/wait')!
    for (const tie of [{ what: 'setting', setting: wait, value: { is: 2, says: '2 months' } }, { what: 'draft', draft: 'plot-sizes', title: 'Plot sizes', bylaws: true }] as const) {
      const one = await begun(TERMS)
      await up(one)
      await tieTo({ ...acting(), code: one.code, form: formOf({}) } as Press, one.ids[0], () => [tie])
      const { id: motion } = topOf((await now(one.code)).motions)!
      await expect(one.press('bylaws', { motion, is: 'no' })).rejects.toThrow(expect.objectContaining({ why: 'is-tied' }) as never)
      await isOfBylaws(one)
      await over(one)
    }
  })
  it('and a majority again, where it doesn’t after all', async () => {
    const one = await marked()
    await one.press('bylaws', { motion: one.motion, is: 'no' })
    await one.press('put-to-vote', { motion: one.motion, method: 'voice' })
    await one.press('decide', { motion: one.motion, adopted: 'yes' })
  })
  it('or what the documents ask of whatever takes that, in their words', async () => {
    documents.supermajority = ({ 'votes-for': votes, 'votes-cast': cast }) => (votes * 4 >= cast * 3 ? { answered: true, allow: true } : { answered: true, allow: false, reasons: { enough: 'Three quarters of the votes.' } })
    const one = await marked()
    const held = await now(one.code)
    const top = topOf(held.motions)!
    expect([takesOf(held, top), top.asks]).toEqual(['two-thirds', 'Three quarters of the votes.'])
    await one.press('let-through', { motion: top.id, ruling: 'Everybody read it on Monday.' })
    await one.press('put-to-vote', { motion: top.id, method: 'counted' })
    await expect(one.press('decide', { motion: top.id, adopted: 'yes', for: '4', against: '2' })).rejects.toThrow(NotTaken)
    await one.press('decide', { motion: top.id, adopted: 'yes', for: '5', against: '1' })
    // As one that would not, it takes what any other does, and nothing is said of three quarters.
    const other = await marked()
    expect((await other.press('bylaws', { motion: other.motion, is: 'no' })).motions[0]).toMatchObject({ takes: null, asks: null })
  })
})

it('what lay on the table since the last meeting has its files with it', async () => {
  const first = await planned({ title: 'A gate', motion: 'the organization have a gate.', mover: 'dan' })
  await addFile(site, ben, first.ids[0], { name: 'gate.pdf', bytes: Buffer.from('%PDF-1.7') })
  await inSession(first)
  await up(first)
  await adopt(first, { kind: 'table' })
  await first.press('step', { step: 'adjourn' })
  await first.press('adjourn')
  await database.pool.query("update meetings_meetings set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days' where code = $1", [first.code])
  const next = await begun()
  const held = await make(next, { kind: 'take-from-table', item: first.ids[0] })
  const it = held.items.find(({ fromItem }) => fromItem === first.ids[0])!
  expect((await now(next.code)).files.map(({ item }) => item)).toEqual([it.id])
  void neighbors
})
