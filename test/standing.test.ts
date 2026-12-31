import { describe, expect, it } from 'vitest'
import type { Does, WaySays } from '@fairgarden/meetings/lib/decisions/kinds'
import { archivedOf, decisionStands, isOpen, type WayStands } from '@fairgarden/meetings/lib/decisions/standing'

/** Where a decision stands that several things carry out, by where each of them does. */

const way = (what: Does['what'], state: WaySays['state'], since?: string): WayStands => ({
  does: { what } as Does,
  state: 'told',
  says: { state, ...(since ? { replaced: { since: `${since}T12:00:00Z` } } : {}) } as WaySays,
  ended: null,
  settled: null,
  further: null,
  replacedOn: since ?? null,
})
const [DONE, IN_FORCE, REPLACED] = [way('service', 'done'), way('setting', 'in-force'), way('setting', 'in-force', '2027-09-01')]
const whole = (...ways: WayStands[]) => ({ nature: 'ways', kind: 'other', told: null, ways }) as const
const archived = (...ways: WayStands[]) => archivedOf({ ...whole(...ways), day: null, byHand: null, approvedOn: '2027-02-08', today: '2027-10-01' })

describe('work for committees', () => {
  const work = (doneOn: string | null) => ({ nature: 'work', kind: 'other', told: null, ways: [], doneOn, day: null, byHand: null, approvedOn: '2027-02-08', today: '2027-10-01' }) as const

  it('is with them until all of it is done, and archived from then on, once the minutes are approved', () => {
    expect([decisionStands(work(null)), archivedOf(work(null))]).toEqual(['with-them', null])
    expect([decisionStands(work('2027-03-01')), archivedOf(work('2027-03-01'))]).toEqual(['done', { because: 'done', on: '2027-03-01' }])
    expect(archivedOf(work('2027-01-20'))).toEqual({ because: 'done', on: '2027-02-08' })
    expect(archivedOf({ ...work('2027-03-01'), approvedOn: null })).toBeNull()
  })
})

describe('minutes that others approve', () => {
  const minutes = (approvedOn: string | null) => ({ nature: 'minutes', kind: 'other', told: null, ways: [], doneOn: approvedOn, day: null, byHand: null, approvedOn, today: '2027-10-01' }) as const

  it('are with them until they approve them, and nothing is ever left of it for whoever kept the meeting', () => {
    expect([decisionStands(minutes(null)), isOpen(decisionStands(minutes(null))), archivedOf(minutes(null))]).toEqual(['handed', false, null])
    expect([decisionStands(minutes('2027-03-01')), archivedOf(minutes('2027-03-01'))]).toEqual(['done', { because: 'done', on: '2027-03-01' }])
  })
})

describe('a decision in two parts', () => {
  it('is as the other part is, where something later took the place of one', () => {
    expect([decisionStands(whole(DONE, REPLACED)), decisionStands(whole(REPLACED, IN_FORCE)), decisionStands(whole(DONE, IN_FORCE, REPLACED))]).toEqual(['done', 'in-force', 'in-force'])
    expect(archived(DONE, REPLACED)).toEqual({ because: 'done', on: '2027-02-08' })
    expect(archived(IN_FORCE, REPLACED)).toEqual({ because: 'in-force', on: '2027-02-08' })
    // Also where nobody was ever told of that one.
    const never: WayStands = { ...way('setting', 'waiting'), says: null, replacedOn: '2027-01-12' }
    expect([decisionStands(whole(never, IN_FORCE)), decisionStands(whole(never, way('service', 'waiting'))), decisionStands(whole(never))]).toEqual(['in-force', 'waiting', 'replaced'])
  })

  it('is replaced where all of it is, since the last of them was', () => {
    expect(decisionStands(whole(REPLACED, way('setting', 'in-force', '2028-01-03')))).toBe('replaced')
    expect(archived(REPLACED, way('setting', 'in-force', '2028-01-03'))).toEqual({ because: 'replaced', on: '2028-01-03' })
  })

  it('is as the part is that somebody has to see to', () => {
    expect(decisionStands(whole(DONE, REPLACED, way('service', 'refused')))).toBe('refused')
    expect(archived(REPLACED, way('service', 'refused'))).toBeNull()
  })
})
