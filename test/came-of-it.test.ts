import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { lookOver } from '@fairgarden/meetings/lib/ballots/telling'
import { putMotionRight } from '@fairgarden/meetings/lib/minutes/correcting'
import type { MotionSaid } from '@fairgarden/meetings/lib/minutes/came-of-it'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'
import { putMotionsVoteRight } from './helpers/put-right'

/** What came of a motion is put right by its votes, and by what real documents make of those: nobody writes down that a vote was won that was lost. See `test/organizations`. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})

const { neighbors, database, siteOf, begun, noticed, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (whose = 'usual'))

const wrong = (outcome: string) => expect.objectContaining({ says: { wrong: { outcome } } }) as never
const BENCHES: Partial<Written> = { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' }
type Its = Awaited<ReturnType<typeof begun>>
/** It is voted on, and the meeting is over. By `count`, or by voice. */
const voted = async (its: Its, count: [string, string] | null, adopted: 'yes' | 'no', leave: readonly string[] = []) => {
  await its.press('step', { step: `item:${its.ids[0]}` })
  const motion = (await its.press('put', { item: its.ids[0] })).motions.at(-1)!.id
  await its.press('second', { motion })
  await its.press('put-to-vote', { motion, method: count ? 'counted' : 'voice' })
  await its.press('decide', { motion, adopted, ...(count ? { for: count[0], against: count[1] } : {}) })
  for (const { id, account } of (await now(its.code)).attendees) if (leave.includes(account!)) await its.press('mark', { person: id, as: 'left' })
  await its.press('step', { step: 'adjourn' })
  await its.press('adjourn')
  const [one] = (await now(its.code)).motions
  const right = (says: Partial<MotionSaid>) => putMotionsVoteRight(site, its.code, ben, { motion, about: 'It', why: 'It was written down wrong.' }, () => ({ text: one.words, count: null, ...says }))
  const came = async () => (await now(its.code)).motions.find(({ id }) => id === motion)!
  return { motion, right, came }
}

describe('what came of a motion that was counted', () => {
  it('can’t be said to be another than the count comes to', async () => {
    const tied = await voted(await begun(BENCHES), ['3', '3'], 'no')
    await expect(tied.right({ outcome: 'adopted', count: { for: 3, against: 3 } })).rejects.toEqual(wrong('came-lost'))
    await expect(tied.right({ outcome: 'withdrawn', count: { for: 3, against: 3 } })).rejects.toEqual(wrong('came-lost'))
    expect(await tied.came()).toMatchObject({ outcome: 'lost', for: 3, against: 3 })
    const won = await voted(await begun(BENCHES), ['4', '2'], 'yes')
    await expect(won.right({ outcome: 'lost', count: { for: 4, against: 2 } })).rejects.toEqual(wrong('came-adopted'))
  })

  it('goes by the count that is put right, also by a majority of the documents’ own', async () => {
    const one = await voted(await begun(BENCHES), ['2', '4'], 'no')
    await one.right({ count: { for: 4, against: 2 } })
    expect(await one.came()).toMatchObject({ outcome: 'adopted', for: 4, against: 2, state: 'decided' })
    await one.right({ count: { for: 3, against: 3 } })
    expect(await one.came()).toMatchObject({ outcome: 'lost', for: 3, against: 3, wordsAdopted: null })
    // Three-quarters of the votes are asked for there.
    whose = 'three-quarters'
    await expect(one.right({ outcome: 'adopted', count: { for: 4, against: 2 } })).rejects.toEqual(wrong('came-lost'))
    await one.right({ count: { for: 5, against: 1 } })
    expect((await one.came()).outcome).toBe('adopted')
  })

  it('stays for as long as the votes are what they were, though the documents ask something else by now', async () => {
    whose = 'three-quarters'
    const one = await voted(await begun(BENCHES), ['4', '2'], 'no')
    expect((await one.came()).outcome).toBe('lost')
    // By these it would be adopted.
    whose = 'usual'
    const count = { for: 4, against: 2 }
    await one.right({ count, mover: { mover: 'eva', moverName: null } })
    expect(await one.came()).toMatchObject({ outcome: 'lost', mover: 'eva', ...count })
    await one.right({ count: { for: 5, against: 1 } })
    expect((await one.came()).outcome).toBe('adopted')
    whose = 'three-quarters'
    await one.right({ count })
    expect((await one.came()).outcome).toBe('lost')
  })

  it('counts whoever was there for the vote, also where they have left since', async () => {
    // With the two who stayed, nothing could have been decided any more.
    const one = await voted(await begun(BENCHES), ['2', '4'], 'no', ['cleo', 'dan', 'eva', 'finn'])
    expect((await one.came()).takingPart).toBe(6)
    await one.right({ count: { for: 4, against: 2 } })
    expect((await one.came()).outcome).toBe('adopted')
    await expect(one.right({ count: { for: 7, against: 0 } })).rejects.toMatchObject({ why: 'too-many-votes' })
  })

  it('counts as many as took part in it, whoever somebody finds to have been there or not since', async () => {
    const said = { count: { for: 3, against: 0 } }
    // Three of six are too few, and six had a say in it.
    const one = await voted(await begun(BENCHES), ['2', '4'], 'no')
    const { meeting } = await one.came()
    await database.pool.query("update meetings_attendees set status = 'absent' where meeting = $1 and account in ('dan', 'eva', 'finn')", [meeting])
    await one.right(said)
    expect(await one.came()).toMatchObject({ outcome: 'adopted', takingPart: 6 })
    // Where that wasn't written down, whoever has left since was there.
    const other = await voted(await begun(BENCHES), ['2', '4'], 'no', ['cleo', 'dan', 'eva', 'finn'])
    await database.pool.query('update meetings_motions set taking_part = null where id = $1', [other.motion])
    await other.right(said)
    expect((await other.came()).outcome).toBe('adopted')
  })

  it('has the votes and doesn’t count, where that is what the documents make of it, and is not adopted by a correction', async () => {
    const today = wallAt(new Date(), ZONE).day
    Object.assign(neighbors.drafts.get('plot-sizes')!, { bylaws: true, heldTo: ['bylaws'], noticedOn: addDays(today, -10), voteFrom: addDays(today, 4) })
    const its = await noticed({ kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes' })
    const one = await voted(its, ['3', '3'], 'no')
    expect((await one.came()).outcome).toBe('lost')
    await one.right({ count: { for: 6, against: 0 } })
    expect(await one.came()).toMatchObject({ outcome: 'not-yet', unmet: [expect.stringContaining('14')], wordsAdopted: null })
    expect((await now(its.code)).items[0].outcome).toBe('not-yet')
    await expect(one.right({ outcome: 'lost', count: { for: 6, against: 0 } })).rejects.toEqual(wrong('came-not-yet'))
    // Said to be adopted, it is what it is.
    await expect(one.right({ outcome: 'adopted', count: { for: 6, against: 0 } })).rejects.toMatchObject({ why: 'nothing-other' })
    await one.right({ count: { for: 3, against: 3 } })
    expect(await one.came()).toMatchObject({ outcome: 'lost', unmet: null })
  })
})

describe('the words of a motion that was counted', () => {
  const action = { service: 'members', id: 'end-membership', title: 'End a membership', undo: false, asks: [] }
  const ends = { what: 'service', action, values: { member: { is: 'finn', says: 'Finn L.' } } }
  const Finn = { name: 'Member', kind: 'person', canWait: false, is: { person: 'Finn L.', account: 'finn' }, waits: null }
  const ENDS = { title: 'A membership', filled: { from: 'end', words: 'the membership of [Member] be ended, dues not payed.', blanks: [Finn], changes: [ends] }, mover: 'dan' } as unknown as Partial<Written>
  const SPELLED = 'the membership of Finn Lopez be ended, dues not paid.'

  it('change nothing about what came of it, where that is what is put right alone', async () => {
    whose = 'ends'
    const one = await voted(await begun(ENDS), ['3', '2'], 'no')
    await one.right({ text: SPELLED, count: { for: 3, against: 2 } })
    // It takes two-thirds, also though nothing in the words says any more what it was.
    expect(await one.came()).toMatchObject({ outcome: 'lost', words: SPELLED, filled: null, for: 3, against: 2 })
    await expect(one.right({ text: SPELLED, outcome: 'adopted', count: { for: 3, against: 2 } })).rejects.toEqual(wrong('came-lost'))
    await expect(one.right({ text: SPELLED, outcome: 'withdrawn', count: { for: 3, against: 2 } })).rejects.toEqual(wrong('came-lost'))
  })

  it('are asked about as they were voted on, where the votes are others', async () => {
    whose = 'ends'
    const one = await voted(await begun(ENDS), ['3', '2'], 'no')
    // First the words, and the votes by themselves after that.
    await one.right({ text: SPELLED, count: { for: 3, against: 2 } })
    await one.right({ text: 'Finn Lopez be no member any more.', count: { for: 3, against: 3 } })
    await one.right({ text: 'Finn Lopez be no member any more.', count: { for: 3, against: 2 } })
    expect(await one.came()).toMatchObject({ outcome: 'lost', for: 3, against: 2, words: 'Finn Lopez be no member any more.', wordsVotedOn: { words: null, filled: { from: 'end' } } })
  })

  it('that everybody was sent are still those, once a letter of them is put right', async () => {
    whose = 'usual'
    const its = await noticed({ title: 'Plots', motion: 'the bylaws say that a plott is ten feet long.', mover: 'dan' })
    await database.pool.query("update meetings_meetings set noticed_at = noticed_at - interval '20 days' where noticed_at is not null and code = $1", [its.code])
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = (await its.press('put', { item: its.ids[0] })).motions.at(-1)!.id
    await its.press('bylaws', { motion, is: 'yes' })
    const count = async (says: Partial<MotionSaid>) => {
      await putMotionsVoteRight(site, its.code, ben, { motion, about: 'It', why: 'A letter.' }, (record) => ({ text: record.motions[0].words, count: null, ...says }))
      return (await now(its.code)).motions[0]
    }
    await its.press('second', { motion })
    await its.press('put-to-vote', { motion, method: 'counted' })
    await its.press('decide', { motion, adopted: 'yes', for: '5', against: '0' })
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    const words = 'the bylaws say that a plot is ten feet long.'
    expect(await count({ text: words, count: { for: 5, against: 0 } })).toMatchObject({ outcome: 'adopted', words, wordsAdopted: words })
    expect(await count({ count: { for: 6, against: 0 } })).toMatchObject({ outcome: 'adopted', for: 6 })
    expect(await count({ count: { for: 2, against: 4 } })).toMatchObject({ outcome: 'lost' })
  })
})

describe('what came of a motion that nobody counted', () => {
  it('is what whoever writes it down says the chair heard', async () => {
    const one = await voted(await begun(BENCHES), null, 'no')
    await one.right({ outcome: 'adopted' })
    expect(await one.came()).toMatchObject({ outcome: 'adopted', method: 'voice' })
    await one.right({ outcome: 'lost' })
    expect((await one.came()).outcome).toBe('lost')
  })

  it('can’t be adopted without a count, where the documents ask for one', async () => {
    const one = await voted(await begun(BENCHES), null, 'no')
    whose = 'three-quarters'
    await expect(one.right({ outcome: 'adopted' })).rejects.toEqual(wrong('came-must-count'))
    expect((await one.came()).outcome).toBe('lost')
  })

  it('can’t be of a draft, which procedure is told the numbers of', async () => {
    // More for it than against is enough, which nobody had to count.
    Object.assign(neighbors.drafts.get('plot-sizes')!, { bylaws: false, heldTo: ['decision'], noticedOn: addDays(wallAt(new Date(), ZONE).day, -10) })
    const its = await noticed({ kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes' })
    const one = await voted(its, ['0', '6'], 'no')
    await database.pool.query("update meetings_motions set method = 'voice', \"for\" = null, against = null, abstained = null where id = $1", [one.motion])
    await expect(one.right({ outcome: 'adopted' })).rejects.toEqual(wrong('came-must-count'))
    expect((await one.came()).outcome).toBe('lost')
  })

  it('goes by the count once somebody writes that down', async () => {
    const one = await voted(await begun(BENCHES), null, 'yes')
    whose = undefined
    await one.right({ outcome: 'withdrawn' })
    expect((await one.came()).outcome).toBe('withdrawn')
  })
})

describe('a correction by the meeting that approves the minutes', () => {
  it('is held to the same, and nobody is told that somebody was elected who wasn’t', async () => {
    const its = await begun({ title: 'A treasurer', motion: 'Eva be the treasurer until the next election.', mover: 'ana', effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how: 'filled', who: ['eva'] } })
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = (await its.press('put', { item: its.ids[0] })).motions.at(-1)!.id
    await its.press('second', { motion })
    await its.press('put-to-vote', { motion, method: 'counted' })
    await its.press('decide', { motion, adopted: 'no', for: '3', against: '3' })
    await overAndSent(its)
    const { correct, corrections, approve } = await approving(its.code)
    const words = { mover: 'Ana R.', words: 'Eva be the treasurer until the next election.' }
    await expect(correct(motion, { ...words, for: '3', against: '3', outcome: 'adopted' })).rejects.toEqual(wrong('came-lost'))
    const one = await correct(motion, { ...words, for: '4', against: '2' })
    // What comes of the count is no part of it.
    expect(one).toMatchObject({ words: 'There were 4 for and 2 against, and not 3 for and 3 against.' })
    expect(one.right).toEqual({ of: 'motion', count: { for: 4, against: 2 } })
    expect((await lookOver(site, its.code)).all).toEqual([])
    await approve()
    expect((await now(its.code)).motions[0]).toMatchObject({ outcome: 'adopted', for: 4, against: 2 })
    expect(await corrections()).toMatchObject([{ came: 'It was adopted, and not lost.' }])
    expect((await lookOver(site, its.code)).all).toMatchObject([{ spec: { takesOffice: [{ account: 'eva' }] } }])
  })

  it('says nothing of what came of a count where that is the same as before', async () => {
    const its = await begun(BENCHES)
    const { motion } = await voted(its, ['4', '2'], 'yes')
    await overAndSent(its).catch(() => undefined)
    const { correct, corrections, approve } = await approving(its.code)
    const one = await correct(motion, { mover: 'Dan W.', words: BENCHES.motion!, for: '5', against: '1' })
    expect(one).toMatchObject({ words: 'There were 5 for and 1 against, and not 4 for and 2 against.', right: { count: { for: 5, against: 1 } } })
    expect(one).not.toHaveProperty('read')
    await approve()
    expect((await corrections())[0]).not.toHaveProperty('came')
  })
})

it('has nothing written down as adopted that as many were against as for, whoever asks', async () => {
  const one = await voted(await begun(BENCHES), ['3', '3'], 'no')
  const held = await now((await one.came()).meeting)
  expect(() => putMotionRight(held, one.motion, { text: BENCHES.motion!, outcome: 'adopted', count: { for: 3, against: 3 } }, { locale: 'en' })).toThrow(expect.objectContaining({ why: 'wrong' }))
  expect(held.meeting.tenant).toBe(TENANT)
})
