import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Meeting } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { heldToOf } from '@fairgarden/meetings/lib/amendments'
import { countsOn, daysItTakes, draftCounts, isInTime, unreachedOn } from '@fairgarden/meetings/lib/when-it-counts'
import { item, NOW } from './helpers/held'

/** From when on a vote on a change to the bylaws counts, by real documents that ask a week for a meeting and fourteen days for that. See `test/organizations`. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, async () => ({ answered: false }) as never) }
})
beforeEach(() => void (whose = 'usual'))

const site = { tenant: '11th.garden' } as Site
const timeZone = 'America/New_York'
/** On January 12, 2027, in the evening. */
const meeting = { tenant: '11th.garden', code: 'k7m2qp', body: 'membership', state: 'planned', startsAt: NOW, noticeDays: 7, noticeInDocuments: true, noticedAt: null } as Meeting
const BYLAWS = { heldTo: { to: ['bylaws' as const] }, kind: 'amendment' as const, title: 'Smaller plots', motion: null }
const on = (day: string) => new Date(`${day}T17:00:00Z`)
const of = async (more: Parameters<typeof item>[2], when: string, its: Partial<Meeting> = {}) => (await countsOn(site, { meeting: { ...meeting, ...its }, timeZone, items: [item('one', 0, more)] }, on(when))).get('one')

describe('how long everybody has to have had the words', () => {
  it('is what the documents say of the bylaws, for whoever’s vote decides about them', async () => {
    expect(await daysItTakes(site, 'membership')).toBe(14)
    whose = 'board'
    expect(await daysItTakes(site, 'membership')).toBe(14)
  })
  it('is nothing, where they say nothing of it', async () => {
    whose = undefined
    expect(await daysItTakes(site, 'membership')).toBe(0)
  })
})

describe('a draft of the bylaws on an agenda', () => {
  it('says until when everybody has to have it, as long as nobody has', async () => {
    // The meeting's own notice is early enough ten days before, and this isn't.
    expect(await of(BYLAWS, '2026-12-28')).toEqual({ is: 'by', day: '2026-12-29', days: 14, isDraft: true })
    expect(await of(BYLAWS, '2026-12-29')).toMatchObject({ is: 'by' })
    expect(await of(BYLAWS, '2026-12-30')).toEqual({ is: 'late', day: '2026-12-29', days: 14, isDraft: true })
    expect(await of({ ...BYLAWS, state: 'waits' }, '2027-01-02')).toMatchObject({ is: 'late' })
  })
  it('goes by what procedure says, once they have it', async () => {
    const had = (noticedOn: string, voteFrom?: string) => of({ ...BYLAWS, heldTo: { to: ['bylaws'], noticedOn, ...(voteFrom ? { voteFrom } : {}) } }, '2027-01-04', { state: 'noticed', noticedAt: on('2027-01-02') })
    expect(await had('2026-12-29', '2027-01-12')).toBeUndefined()
    expect(await had('2027-01-02', '2027-01-16')).toEqual({ is: 'from', day: '2027-01-16', days: 14, isDraft: true })
    // The first bylaws take no notice, and any day does.
    expect(await had('2027-01-02')).toBeUndefined()
  })
  it('says that not everybody has been told yet, for as long as that is so, and never that it is yet to be sent for review, or too late', async () => {
    const TELLING = { ...BYLAWS, heldTo: { to: ['bylaws' as const], isTelling: true as const } }
    const [early, late] = [await of(TELLING, '2026-12-29'), await of(TELLING, '2026-12-30')]
    expect(early).toEqual({ is: 'telling', day: '2026-12-29', days: 14, isDraft: true })
    // They can all have been told by then, though it is only known later.
    expect(late).toEqual({ is: 'telling-late', day: '2026-12-29', days: 14, isDraft: true })
    expect([early!, late!].map(isInTime)).toEqual([true, false])
    expect(await of({ ...BYLAWS, heldTo: { to: ['bylaws'], noticedOn: '2026-12-28', voteFrom: '2027-01-11' } }, '2027-01-02')).toBeUndefined()
    // Procedure waits for it, and the documents can't be read here.
    whose = undefined
    expect(await of(TELLING, '2026-12-29')).toMatchObject({ is: 'telling', days: 0 })
  })
  it('is being told of from when it is up for review until there is a day, as procedure has it', () => {
    const is = (state: 'open' | 'review' | 'approved', more: object = {}) => heldToOf({ state, heldTo: ['bylaws'], ...more })
    expect(is('review')).toEqual({ to: ['bylaws'], isTelling: true })
    expect([is('open'), is('approved')]).toEqual([{ to: ['bylaws'] }, { to: ['bylaws'] }])
    expect(is('review', { noticedOn: '2026-12-28', voteFrom: '2027-01-11', unreached: 2 })).toEqual({ to: ['bylaws'], noticedOn: '2026-12-28', voteFrom: '2027-01-11', unreached: 2 })
    // Nobody was left out.
    expect(is('review', { noticedOn: '2026-12-28', unreached: 0 })).toEqual({ to: ['bylaws'], noticedOn: '2026-12-28' })
    expect(is('review', { heldTo: null })).toBeNull()
  })
  it('says how many members the notice didn’t get to, whatever it is held to, as long as their vote decides about it', async () => {
    const those = (unreached: number | undefined, its: Partial<Meeting> = {}, more: Parameters<typeof item>[2] = {}) => unreachedOn(site, { meeting: { ...meeting, ...its }, items: [item('one', 0, { ...BYLAWS, heldTo: { to: ['decision'], noticedOn: '2026-12-28', ...(unreached === undefined ? {} : { unreached }) }, ...more })] })
    expect([...(await those(2))]).toEqual([['one', 2]])
    for (const none of [await those(undefined), await those(0), await those(2, { body: 'board' }), await those(2, { state: 'adjourned' }), await those(2, {}, { outcome: 'withdrawn' })]) expect(none.size).toBe(0)
  })
  it('says nothing where there is nothing to say', async () => {
    expect(await of({ ...BYLAWS, heldTo: { to: ['decision', 'again'] } }, '2027-01-04')).toBeUndefined()
    // One from before procedure said so, one that is over, one that was set aside, and what a board only thinks of it.
    expect(await of({ ...BYLAWS, heldTo: null }, '2027-01-04')).toBeUndefined()
    expect(await of({ ...BYLAWS, outcome: 'withdrawn' }, '2027-01-04')).toBeUndefined()
    expect(await of({ ...BYLAWS, state: 'aside' }, '2027-01-04')).toBeUndefined()
    expect(await of(BYLAWS, '2027-01-04', { body: 'board' })).toBeUndefined()
    expect(await of(BYLAWS, '2027-01-14', { state: 'adjourned' })).toBeUndefined()
    whose = undefined
    expect(await of(BYLAWS, '2027-01-04')).toBeUndefined()
  })
  it('says the same of one that is about to go on it', async () => {
    expect(await draftCounts(site, meeting, timeZone, { to: ['bylaws'] }, on('2027-01-02'))).toMatchObject({ is: 'late', day: '2026-12-29' })
    expect(await draftCounts(site, meeting, timeZone, null, on('2027-01-02'))).toBeNull()
  })
})

describe('a motion that changes the bylaws, whose words are in the notice of the meeting', () => {
  const MOTION = { bylaws: true, motion: 'the organization have smaller plots.' }
  const sent = { motion: MOTION.motion, filled: null, changes: null }
  it('says until when that has to go', async () => {
    expect(await of(MOTION, '2026-12-20')).toEqual({ is: 'by', day: '2026-12-29', days: 14, isDraft: false })
    expect(await of(MOTION, '2027-01-02')).toMatchObject({ is: 'late' })
    // Where the meeting's own notice is as early as that, there is nothing to say.
    expect(await of(MOTION, '2026-12-20', { noticeDays: 14 })).toBeUndefined()
  })
  it('counts from fourteen days after it went', async () => {
    expect(await of({ ...MOTION, sent }, '2027-01-04', { state: 'noticed', noticedAt: on('2027-01-02') })).toEqual({ is: 'from', day: '2027-01-16', days: 14, isDraft: false })
    expect(await of({ ...MOTION, sent }, '2027-01-04', { state: 'noticed', noticedAt: on('2026-12-28') })).toBeUndefined()
    // In other words by now, nobody has these.
    expect(await of({ ...MOTION, sent: { ...sent, motion: 'the organization have larger plots.' } }, '2027-01-04', { state: 'noticed', noticedAt: on('2026-12-28') })).toMatchObject({ is: 'late' })
  })
  it('is nothing for one that changes something else', async () => {
    expect(await of({ motion: MOTION.motion }, '2027-01-02')).toBeUndefined()
  })
})
