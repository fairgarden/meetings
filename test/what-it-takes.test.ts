import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { takesNow } from '@fairgarden/meetings/lib/live/comes'
import { takesOf, topOf } from '@fairgarden/meetings/lib/live/held'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import type { Site } from '@fairgarden/meetings/lib/site'
import { useMeetings } from './helpers/meeting'
import { ben, dan } from './helpers/people'

/** What a vote on a change to the documents takes, by whose meeting it is: two-thirds where that is what changes them, and a majority where it is what a body thinks of it. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const documents: Record<string, (facts: Record<string, number>) => unknown> = {}
beforeEach(() => void Object.keys(documents).forEach((one) => delete documents[one]))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (_: unknown, question: string, facts: Record<string, number>) => documents[question]?.(facts) ?? { answered: false } }))

const { siteOf, plannedOf, inSession, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const DRAFT = { kind: 'amendment' as const, title: 'Plot sizes', draft: 'plot-sizes' }
const TERMS = { title: 'Terms', motion: 'the bylaws say three years.', mover: 'dan' }

/** One of them is before a meeting of that body, and seconded. */
const upAt = async (body: BodyRef, by: Who, what: typeof DRAFT | typeof TERMS) => {
  const one = await plannedOf(body, by, what)
  // Nobody has to have had the words of what is only recommended.
  if (body === 'membership') await sendNotice(site, one.code, by)
  await inSession(one)
  await one.press('step', { step: `item:${one.ids[0]}` })
  const { id: motion } = topOf((await one.press('put', { item: one.ids[0] })).motions)!
  // Of one in somebody's own words it is said by whoever keeps the meeting.
  if (what === TERMS) await one.press('bylaws', { motion, is: 'yes' })
  await one.press('second', { motion })
  const held = await now(one.code)
  return { ...one, motion, held, takes: takesOf(held, topOf(held.motions)!), mustCount: (await takesNow(site, held, topOf(held.motions)!))!.mustCount }
}

describe('work for committees, with nobody who objects', () => {
  const asked = async () => {
    const one = await plannedOf('membership', ben, { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' })
    const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [{ id: 'a', title: 'sharpening the shears', due: null }] }, 'en')
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    return { ...one, id }
  }

  it('is asked of the documents too: that is everybody here for it, and they can ask for more', async () => {
    const one = await asked()
    let isEnough = false
    documents['enough-votes'] = ({ 'votes-for': yes, 'entire-body': all }) => (isEnough || yes * 10 > all * 9 ? { answered: true, allow: true, reasons: {} } : { answered: true, allow: false, reasons: { few: 'Nine of ten of all of us.' } })
    const { attendees } = await now(one.code)
    await one.press('mark', { person: attendees[0].id, as: 'left' })
    await expect(one.press('no-objection', { item: one.id })).rejects.toThrow(expect.objectContaining({ says: { error: 'few-for-all' } }) as never)
    expect((await now(one.code)).motions).toEqual([])
    isEnough = true
    expect((await one.press('no-objection', { item: one.id })).motions).toMatchObject([{ method: 'consent', outcome: 'adopted', takingPart: attendees.length - 1 }])
  })

  it('has the votes and doesn’t count, where the documents ask for something else that isn’t so', async () => {
    const one = await asked()
    documents['enough-votes'] = () => ({ answered: true, allow: true, reasons: {}, also: { unmet: { notice: 'Everybody has to have had it a week before.' }, unsaid: {} } })
    const { motions, items } = await one.press('no-objection', { item: one.id })
    expect([motions[0].outcome, motions[0].unmet, items.find(({ id }) => id === one.id)!.outcome]).toEqual(['not-yet', ['Everybody has to have had it a week before.'], 'not-yet'])
  })
})

describe.each([['a draft', DRAFT], ['a motion that would change the bylaws', TERMS]])('%s', (_, what) => {
  it.each([['a committee', 'committee:tool', dan], ['a board that only recommends', 'board', ben]] as const)('is recommended by %s with a majority, by voice as well', async (_, body, by) => {
    const { takes, mustCount, press, motion } = await upAt(body, by, what)
    expect({ takes, mustCount }).toEqual({ takes: 'majority', mustCount: false })
    await press('put-to-vote', { motion, method: 'voice' })
    expect((await press('decide', { motion, adopted: 'yes' })).items[0].outcome).toBe('adopted')
  })

  it('takes two-thirds, and a count, of those whose vote changes them: the members, or a board where nobody else votes', async () => {
    const { takes, mustCount, press, motion } = await upAt('membership', ben, what)
    expect({ takes, mustCount }).toEqual({ takes: 'two-thirds', mustCount: true })
    await expect(press('put-to-vote', { motion, method: 'voice' })).rejects.toThrow(expect.objectContaining({ says: { error: 'must-count' } }) as never)
    await press('put-to-vote', { motion, method: 'counted' })
    await expect(press('decide', { motion, adopted: 'yes', for: '3', against: '2' })).rejects.toThrow(NotTaken)
  })

  it('takes what the documents ask of a committee, or of a board, where that is more', async () => {
    const atLeast = (share: number, says: string) => (yes: number, of: number) => (yes >= of * share ? { answered: true, allow: true } : { answered: true, allow: false, reasons: { it: says } })
    const twoThirds = atLeast(2 / 3, 'Two-thirds of a committee.')
    documents.deciding = ({ 'votes-for': yes, 'votes-cast': cast }) => twoThirds(yes, cast)
    documents['board-decisions'] = ({ 'votes-for': yes, 'entire-body': all }) => atLeast(3 / 4, 'Three quarters of the board.')(yes, all)
    const committee = await upAt('committee:tool', dan, what)
    expect(committee).toMatchObject({ takes: 'two-thirds', mustCount: false })
    expect(topOf(committee.held.motions)).toMatchObject({ asks: 'Two-thirds of a committee.' })
    const board = await upAt('board', ben, what)
    expect(topOf(board.held.motions)).toMatchObject({ asks: 'Three quarters of the board.' })
  })
})
