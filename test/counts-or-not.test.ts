import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { toTellOf } from '@fairgarden/meetings/lib/ballots/telling'
import type { Effect } from '@fairgarden/meetings/lib/kinds'
import { byAllMembers, takesNow } from '@fairgarden/meetings/lib/live/comes'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { nowOf, topOf, whyNotNow, type Held } from '@fairgarden/meetings/lib/live/held'
import { showing } from '@fairgarden/meetings/lib/live/showing'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { saidMotion } from '@fairgarden/meetings/lib/minutes/drafting'
import { pastMeetings } from '@fairgarden/meetings/lib/minutes/past'
import { correctionIn } from '@fairgarden/meetings/lib/minutes/saying'
import { suggest, takeIn } from '@fairgarden/meetings/lib/minutes/suggesting'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan } from './helpers/people'

/** What becomes of a vote by real documents: enough voted for it and it doesn't count yet, how somebody is removed from an office, and what an executive committee can fill. See `test/organizations`. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})

const { neighbors, siteOf, acting, planned, plannedOf, inSession, noticed, begun, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (whose = undefined))

const today = () => wallAt(new Date(), ZONE).day
const refusedWith = (error: string) => expect.objectContaining({ says: { error } }) as never
/** An item is up, and seconded. */
const up = async ({ press, ids }: Awaited<ReturnType<typeof begun>>) => {
  await press('step', { step: `item:${ids[0]}` })
  const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
  const held = await press('second', { motion })
  return { motion, held, takes: await takesNow(site, held, topOf(held.motions)!) }
}

describe('members who have made no account yet', () => {
  it('are said to be too many, maybe, with how many it takes without them, where a vote hangs on whether somebody is in good standing', async () => {
    const seen = async (name: string, body: 'membership' | 'board') => {
      whose = name
      return (await (await plannedOf(body, ana, { title: 'The gate', motion: 'the gate be painted.' })).press('open')).meeting.quorumSeen
    }
    const { fewest, voters } = (await seen('usual', 'membership'))!
    expect(fewest).toBeGreaterThan(0)
    expect(fewest).toBeLessThan(voters)
    expect(await seen('board', 'membership')).not.toHaveProperty('fewest')
    // Everybody on the board has an account.
    expect(await seen('usual', 'board')).not.toHaveProperty('fewest')
  })
})

describe('a change to the bylaws that everybody was sent ten days before, where they ask for fourteen', () => {
  const DRAFT = { kind: 'amendment' as const, title: 'Smaller plots', draft: 'plot-sizes' }
  const tooLate = async () => {
    whose = 'usual'
    Object.assign(neighbors.drafts.get('plot-sizes')!, { bylaws: true, heldTo: ['bylaws'], noticedOn: addDays(today(), -10), voteFrom: addDays(today(), 4) })
    const one = await noticed(DRAFT)
    return { ...one, ...(await up(one)) }
  }

  it('says so before the vote, with how many it takes, and lets them vote', async () => {
    const { takes, held, motion, press, code } = await tooLate()
    const there = held.attendees.length
    expect(takes).toMatchObject({ needs: { votes: Math.ceil((there * 2) / 3), of: there, unmet: [expect.stringContaining('14')] }, mustCount: true })
    await press('put-to-vote', { motion, method: 'counted' })
    const { pile } = await showing(site, await now(code), 'en')
    expect(pile.at(-1)).toMatchObject({ needs: { of: there }, unmet: [expect.stringContaining('14')] })
  })

  it('has the votes and doesn’t count: it is neither adopted nor lost, and comes up again', async () => {
    const { motion, press, code, ids, held } = await tooLate()
    const all = held.attendees.length
    await press('put-to-vote', { motion, method: 'counted' })
    // As many against it as for it is no two-thirds, whatever else there is.
    await expect(press('decide', { motion, adopted: 'yes', for: String(all / 2), against: String(all / 2) })).rejects.toThrow(NotTaken)
    const after = await press('decide', { motion, adopted: 'yes', for: String(all - 1), against: '1' })
    expect(after.motions[0]).toMatchObject({ outcome: 'not-yet', state: 'decided', for: all - 1, against: 1, takingPart: all, unmet: [expect.stringContaining('14')] })
    expect(after.items.find(({ id }) => id === ids[0])!.outcome).toBe('not-yet')
    expect((await showing(site, after, 'en')).over).toMatchObject({ what: 'result', motion: { outcome: 'not-yet', unmet: [expect.stringContaining('14')] } })
    // Procedure is told how they voted, and makes the same of it. Two of the members have made no account yet.
    await tellVotes(site, code)
    expect(neighbors.kept.filter(({ to, path }) => to === 'procedure' && path.endsWith('/votes')).at(-1)!.body!.spec).toMatchObject({ inFavor: all - 1, against: 1, abstained: 0, entitled: all + 2 })
    expect((await now(code)).motions[0].procedure).toMatchObject({ isTold: true, ready: false, missing: [expect.stringContaining('counts from')] })
    // Nothing is to be done about it, and it is in the minutes as what it is.
    expect(saidMotion(after, after.motions[0])).toMatchObject({ end: { outcome: 'not-yet', unmet: [expect.stringContaining('14')] } })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    const next = await planned()
    expect((await now(next.code)).items.find(({ draft }) => draft === 'plot-sizes')).toMatchObject({ outcome: null, state: 'on' })
  })

  it('can be reconsidered at the same meeting, and is among what was decided there', async () => {
    const { motion, press, code, held } = await tooLate()
    const all = String(held.attendees.length)
    await press('put-to-vote', { motion, method: 'counted' })
    const voted = await press('decide', { motion, adopted: 'yes', for: all, against: '0' })
    expect(whyNotNow(voted, 'reconsider', nowOf(voted))).toBeUndefined()
    const { id: again } = topOf((await makeIt({ ...acting(), code, form: new FormData() } as Press, { kind: 'reconsider', on: motion })).motions)!
    await press('second', { motion: again })
    await press('put-to-vote', { motion: again, method: 'voice' })
    const back = await press('decide', { motion: again, adopted: 'yes' })
    expect(topOf(back.motions)).toMatchObject({ id: motion, state: 'pending', outcome: null, unmet: null })
    await press('put-to-vote', { motion, method: 'counted' })
    await press('decide', { motion, adopted: 'yes', for: all, against: '0' })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    expect((await pastMeetings(site, ben)).find(({ meeting }) => meeting.code === code)!.decided).toMatchObject([{ title: 'Smaller plots', outcome: 'not-yet' }])
  })

  it('is the same by ballot, which can’t be declared adopted', async () => {
    const { press, code, held } = await tooLate()
    const all = held.attendees.length
    const { ballots } = await press('open-ballot', { method: 'paper', 'teller-1': 'Dan W.', 'teller-2': 'Eva S.' })
    const { id } = ballots.at(-1)!
    await press('count-ballot', { ballot: id, ballots: String(all), blank: '', 'not-counted': '', 'votes-yes': String(all - 1), 'votes-no': '1' })
    await expect(press('declare-ballot', { ballot: id, adopted: 'no' })).rejects.toThrow(refusedWith('differs-not-yet'))
    const { motions } = await press('declare-ballot', { ballot: id, adopted: 'yes' })
    expect(motions[0]).toMatchObject({ outcome: 'not-yet', for: all - 1, against: 1, takingPart: all, unmet: [expect.stringContaining('14')] })
    expect((await now(code)).items[0].outcome).toBe('not-yet')
  })

  it('counts no day at all where not everybody was told of it in the end, and says why as procedure does', async () => {
    whose = 'usual'
    const draft = neighbors.drafts.get('plot-sizes')!
    // It had a day once, in time: until the vote that did without the notice was taken back.
    Object.assign(draft, { bylaws: true, heldTo: ['bylaws'], noticedOn: addDays(today(), -20), voteFrom: addDays(today(), -6) })
    const one = await noticed(DRAFT)
    expect((await now(one.code)).items[0].heldTo).toMatchObject({ noticedOn: addDays(today(), -20) })
    const untold = 'Everyone who votes has to be told of it another way: the email about it could not be sent.'
    Object.assign(draft, { noticedOn: undefined, voteFrom: undefined, untold })
    const { takes, held, motion } = await up(one)
    expect(takes!.needs.unmet).toEqual([expect.stringContaining('14')])
    expect(held.items[0].heldTo).toEqual({ to: ['bylaws'], isTelling: true })
    await one.press('put-to-vote', { motion, method: 'counted' })
    const { motions } = await one.press('decide', { motion, adopted: 'yes', for: String(held.attendees.length), against: '0' })
    expect(motions[0]).toMatchObject({ outcome: 'not-yet' })
    await tellVotes(site, one.code)
    expect((await now(one.code)).motions[0].procedure).toMatchObject({ isTold: true, ready: false, missing: [untold] })
  })

  it('is adopted where everybody had it in time', async () => {
    const { motion, press, held, code } = await tooLate()
    const draft = neighbors.drafts.get('plot-sizes')!
    Object.assign(draft, { noticedOn: addDays(today(), -20), voteFrom: addDays(today(), -6) })
    await press('put-to-vote', { motion, method: 'counted' })
    const { motions } = await press('decide', { motion, adopted: 'yes', for: String(held.attendees.length), against: '0' })
    expect(motions[0]).toMatchObject({ outcome: 'adopted', unmet: null })
    expect((await now(code)).items[0].outcome).toBe('adopted')
  })
})

describe('somebody is removed from an office', () => {
  const removal: Partial<Written> = { title: 'The treasurer', motion: 'Cleo be removed as treasurer.', mover: 'dan', effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how: 'removed', who: ['cleo'] } }

  it('by what the documents or the book ask of that, and not by a voice vote of whoever is there', async () => {
    for (const name of [undefined, 'usual']) {
      whose = name
      const one = await begun(removal)
      const { motion } = await up(one)
      await expect(one.press('put-to-vote', { motion, method: 'voice' })).rejects.toThrow(refusedWith('must-count'))
      const all = (await one.press('put-to-vote', { motion, method: 'counted' })).attendees.length
      const half = Math.floor(all / 2)
      // More for it than against it, which is not two-thirds, nor more than half of everybody.
      await expect(one.press('decide', { motion, adopted: 'yes', for: String(half), against: String(half - 1) })).rejects.toThrow(refusedWith('differs-lost'))
      const after = await one.press('decide', { motion, adopted: 'no', for: String(half), against: String(half - 1) })
      expect(toTellOf(after, { heldOn: today(), holders: neighbors.holders as never, terms: {}, told: [] })).toEqual([])
    }
  })
})

describe('a rule that goes by how many members there are in all', () => {
  const removal: Partial<Written> = { title: 'A director', motion: 'Cleo be removed as a director.', mover: 'dan', effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } }
  const goesByOf = ({ motions, ...held }: Held) => byAllMembers(site, { motions, ...held }, topOf(motions) ?? motions[0])
  const counted = async (its: Partial<Written>) => {
    const one = await begun(its)
    const { motion, held } = await up(one)
    await one.press('put-to-vote', { motion, method: 'counted' })
    return { ...one, motion, all: held.attendees.length + held.meeting.withoutAccount, goesBy: async () => goesByOf(await now(one.code)) }
  }

  it('has whoever keeps the meeting say how many are suspended, as Members doesn’t, and counts them', async () => {
    whose = 'removing'
    const { press, motion, all, goesBy, code } = await counted(removal)
    expect(await goesBy()).toEqual({ members: all, suspended: null })
    const enough = { motion, for: String(Math.floor(all / 2) + 1), against: '0' }
    await expect(press('decide', { ...enough, adopted: 'no' })).rejects.toThrow(refusedWith('differs-adopted'))
    await expect(press('suspended', { motion, suspended: 'two' })).rejects.toThrow(expect.objectContaining({ says: { wrong: { suspended: 'needs-count' } } }) as never)
    const takes = async () => (await showing(site, await now(code), 'en')).pile.at(-1)?.needs?.votes
    expect(await takes()).toBe(Math.floor(all / 2) + 1)
    await press('suspended', { motion, suspended: '2' })
    expect(await goesBy()).toEqual({ members: all + 2, suspended: 2 })
    // The room reads how many it takes, and that is another number now.
    expect(await takes()).toBe(Math.floor((all + 2) / 2) + 1)
    await expect(press('decide', { ...enough, adopted: 'yes' })).rejects.toThrow(refusedWith('differs-lost'))
    // So many that somebody most likely mistyped: they say so once more, of that very number.
    const many = `You wrote 9,999. That is more than the ${all} members this page counts.`
    const asks = (says: string) => expect.objectContaining({ says: { wrong: { 'suspended-sure': says } } }) as never
    await expect(press('suspended', { motion, suspended: '9999' })).rejects.toEqual(asks(many))
    await expect(press('suspended', { motion, suspended: '99', 'suspended-sure': many })).rejects.toEqual(asks(many.replace('9,999', '99')))
    expect(await goesBy()).toEqual({ members: all + 2, suspended: 2 })
    await press('suspended', { motion, suspended: '9999', 'suspended-sure': many })
    expect(await goesBy()).toEqual({ members: all + 9999, suspended: 9999 })
    // As many as there are besides can well be.
    await press('suspended', { motion, suspended: String(all) })
    expect(await goesBy()).toEqual({ members: 2 * all, suspended: all })
    // That it is nobody is an answer too: it is kept, and nobody is asked again.
    await press('suspended', { motion, suspended: '0' })
    expect(await goesBy()).toEqual({ members: all, suspended: 0 })
    expect((await press('decide', { ...enough, adopted: 'yes' })).motions[0]).toMatchObject({ outcome: 'adopted' })
  })

  it('has as many as Members says, where it does', async () => {
    whose = 'removing'
    neighbors.suspended = 2
    const { press, motion, all, goesBy } = await counted(removal)
    expect(await goesBy()).toEqual({ members: all + 2, suspended: 2 })
    await expect(press('decide', { motion, for: String(Math.floor(all / 2) + 1), against: '0', adopted: 'yes' })).rejects.toThrow(refusedWith('differs-lost'))
  })

  it('can have gone by another number than it was, which is put right as anything else is once the meeting is over', async () => {
    whose = 'removing'
    const its = await counted(removal)
    const { press, motion, all, code } = its
    await press('suspended', { motion, suspended: '0' })
    const inFavor = Math.floor(all / 2) + 1
    await press('decide', { motion, for: String(inFavor), against: '0', adopted: 'yes' })
    await overAndSent(its)
    const is = async () => (({ meeting: { suspended }, motions: [one] }) => [suspended, one.outcome])(await now(code))
    // The page asks for it where a rule goes by it, and has that number.
    expect(await goesByOf(await now(code))).toEqual({ members: all, suspended: 0 })
    const { mover, words } = { mover: 'Dan W.', words: removal.motion! }
    const boxes = (suspended: string, more: Record<string, string> = {}) => formOf({ mover, words, for: String(inFavor), against: '0', suspended, ...more })
    const says = async (form: FormData) => correctionIn(acting(dan), form, await now(code), motion)
    await expect(says(boxes('two'))).rejects.toEqual(expect.objectContaining({ says: { wrong: { suspended: 'needs-number' } } }))
    await expect(says(boxes('0'))).rejects.toEqual(expect.objectContaining({ why: 'nothing-other' }))
    const comes = await says(boxes('2')).catch((error: { says?: { wrong?: Record<string, string> } }) => error.says?.wrong?.comes)
    expect(comes).toMatch(/lost, and not adopted/)
    const said = await says(boxes('2', { comes: String(comes) }))
    expect(said).toMatchObject({ words: '2 members were suspended, and not 0.', right: { of: 'motion', suspended: 2 } })
    expect(said.right).not.toHaveProperty('outcome')
    // A slip of the finger is asked about here too.
    await expect(says(boxes('9999'))).rejects.toEqual(expect.objectContaining({ says: { wrong: { comes: expect.stringContaining('You wrote 9,999.') } } }))
    await takeIn(site, ben, code, await suggest(site, dan, code, { ...said, why: null }))
    expect(await is()).toEqual([2, 'lost'])
    // The next meeting has it from Eva that it was one: by that it was lost as well.
    const { correct, approve, corrections } = await approving(code)
    const [since] = await corrections()
    expect(since).toMatchObject({ words: '2 members were suspended, and not 0.' })
    await correct(motion, { mover, words, for: String(inFavor), against: '0', suspended: '1' })
    // They can't both be right.
    await expect(approve()).rejects.toEqual(expect.objectContaining({ why: 'corrections-clash' }))
    expect(await is()).toEqual([2, 'lost'])
  })

  it('is asked of no other vote', async () => {
    const benches: Partial<Written> = { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' }
    for (whose of ['removing', 'usual', undefined]) expect(await (await counted(benches)).goesBy()).toBeNull()
  })
})

describe('an executive committee', () => {
  const filled = (who: string, how: 'filled' | 'removed' = 'filled'): Partial<Written> => ({ title: 'A treasurer', motion: `${who} be the treasurer until the next election.`, mover: 'ana', effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how, who: [who] } as Effect })

  it('fills an office where the documents say so, which id is told of as that, and elects and removes nobody', async () => {
    whose = 'usual'
    const one = await inSession(await plannedOf('executive', ben, filled('eva')))
    const { motion } = await up(one)
    await one.press('put-to-vote', { motion, method: 'consent' })
    const after = await one.press('decide', { motion, adopted: 'yes' })
    expect(toTellOf(after, { heldOn: today(), holders: neighbors.holders as never, terms: {}, told: [] })).toMatchObject([{ spec: { position: { id: 'treasurer' }, takesOffice: [{ account: 'eva', how: 'filled' }], leavesOffice: [] } }])
    await expect(plannedOf('executive', ben, filled('cleo', 'removed'))).rejects.toMatchObject({ why: 'not-theirs' })
    await expect(plannedOf('executive', ben, { kind: 'election', title: 'Treasurer', effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how: 'elected', who: [], sits: ['officers'], seats: 1, kind: 'term', from: null, until: null } })).rejects.toMatchObject({ why: 'not-theirs' })
  })

  it('doesn’t where they have the board do it, or somebody move up, or say nothing', async () => {
    whose = 'elect'
    await expect(plannedOf('executive', ben, filled('eva'))).rejects.toMatchObject({ why: 'not-theirs' })
    whose = 'usual'
    const president = filled('eva')
    await expect(plannedOf('executive', ben, { ...president, effect: { ...president.effect, position: { id: 'president', title: 'President' } } as Effect })).rejects.toMatchObject({ why: 'not-theirs' })
    whose = undefined
    await expect(plannedOf('executive', ben, filled('eva'))).rejects.toMatchObject({ why: expect.stringMatching(/not-theirs|not-asked/) })
  })
})

it('has nobody count twice who left once they had voted, nor more than there are', async () => {
  whose = 'usual'
  const one = await begun({ title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' })
  const { motion, held } = await up(one)
  await one.press('put-to-vote', { motion, method: 'roll-call' })
  for (const { id } of held.attendees) await one.press('answer', { motion, person: id, as: 'yes' })
  const [gone] = held.attendees
  await one.press('mark', { person: gone.id, as: 'left' })
  const { motions } = await one.press('decide', { motion, adopted: 'yes' })
  expect(motions[0]).toMatchObject({ outcome: 'adopted', for: held.attendees.length, takingPart: held.attendees.length })
  expect(TENANT).toBe(motions[0].tenant)
})
