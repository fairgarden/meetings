import { describe, expect, it } from 'vitest'
import { atTheEnd, inLine, inSections, putAfter, stepIn, whatMoved, type Placed } from '@fairgarden/meetings/lib/agenda-order'
import { placeFor } from '@fairgarden/meetings/lib/section-names'

/** The order of an agenda: one line of sections and items. */

const line = (...ids: string[]): Placed[] => ids.map((id, place) => ({ id, position: (place + 1) * 1024 }))
const after = (before: readonly Placed[], moved: readonly Placed[]) => inLine([...before.filter(({ id }) => !moved.some((one) => one.id === id)), ...moved]).map(({ id }) => id)

describe('putting one after another', () => {
  const whole = line('a', 'b', 'c', 'd')

  it('changes that one alone', () => {
    for (const [id, where, order] of [
      ['d', 'a', 'adbc'],
      ['a', 'c', 'bcad'],
      ['a', 'd', 'bcda'],
      ['c', null, 'cabd'],
      ['b', 'a', 'abcd'],
      ['new', 'b', 'abnewcd'],
    ] as const) {
      const moved = putAfter(whole, id, where)!
      expect(moved).toHaveLength(1)
      expect(after(whole, moved).join('')).toBe(order)
    }
  })

  it('is nothing where there is no such place', () => {
    expect(putAfter(whole, 'a', 'gone')).toBeUndefined()
    expect(putAfter(whole, 'a', 'a')).toBeUndefined()
  })

  it('numbers them all anew once there is no room between two', () => {
    let now = line('a', 'b', 'c')
    for (let turn = 0; turn < 200; turn += 1) {
      // Always the last of three, between the other two.
      const [, , last] = inLine(now)
      const moved = putAfter(now, last.id, inLine(now)[0].id)!
      const expected = after(now, moved)
      now = [...now.filter(({ id }) => !moved.some((one) => one.id === id)), ...moved]
      expect(inLine(now).map(({ id }) => id)).toEqual(expected)
      expect(new Set(now.map(({ position }) => position)).size).toBe(3)
    }
  })

  it('at the end is after everything, and alone on an empty one', () => {
    expect([atTheEnd(whole), atTheEnd([])]).toEqual([4 * 1024 + 1024, 1024])
    expect(putAfter([], 'a', null)).toEqual([{ id: 'a', position: 1024 }])
  })
})

describe('one step', () => {
  it('is past the one before or after, and none at either end', () => {
    const whole = line('a', 'b', 'c')
    const moved = (id: string, way: 'up' | 'down') => {
      const where = stepIn(whole, id, way)
      return where === undefined ? undefined : after(whole, putAfter(whole, id, where)!).join('')
    }
    expect([moved('b', 'up'), moved('c', 'up'), moved('a', 'down'), moved('b', 'down')]).toEqual(['bac', 'acb', 'bac', 'acb'])
    expect([moved('a', 'up'), moved('c', 'down'), moved('gone', 'up')]).toEqual([undefined, undefined, undefined])
  })
})

describe('what somebody dragged', () => {
  it('is told from the order before and after', () => {
    expect(whatMoved(['a', 'b', 'c', 'd'], ['a', 'd', 'b', 'c'])).toEqual({ id: 'd', after: 'a' })
    expect(whatMoved(['a', 'b', 'c', 'd'], ['b', 'c', 'd', 'a'])).toEqual({ id: 'a', after: 'd' })
    expect(whatMoved(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual({ id: 'c', after: null })
    expect(whatMoved(['a', 'b'], ['a', 'b'])).toBeUndefined()
    // More than one, which nothing here does.
    expect(whatMoved(['a', 'b', 'c', 'd'], ['d', 'c', 'b', 'a'])).toBeUndefined()
  })
})

describe('sections', () => {
  const sections = [
    { id: 'reports', position: 2048, name: 'Committee reports' },
    { id: 'new', position: 5120, name: 'New business' },
    { id: 'minutes', position: 512, name: 'Approval of the minutes' },
  ]
  const items = [
    { id: 'treasurer', position: 3072 },
    { id: 'welcome', position: 100 },
    { id: 'hoses', position: 4096 },
  ]

  it('have what comes after them, as far as the next', () => {
    expect(inSections(sections, items).map(({ section, items: own }) => [section?.id, own.map(({ id }) => id)])).toEqual([
      [undefined, ['welcome']],
      ['minutes', []],
      ['reports', ['treasurer', 'hoses']],
      ['new', []],
    ])
    expect(inSections([], [])).toEqual([])
  })

  it('say by their names where something new goes', () => {
    expect(placeFor('report', sections, items)).toBe('hoses')
    expect(placeFor('minutes', sections, items)).toBe('minutes')
    expect(placeFor('motion', sections, items)).toBe('new')
    // Without one it goes to the end.
    expect(placeFor('motion', [], items)).toBeUndefined()
  })
})
