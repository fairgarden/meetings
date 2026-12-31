import { describe, expect, it } from 'vitest'
import { deal, SECONDS, secondsOf } from './parts/how-long'
import { looked } from './parts/looked'
import type { Part } from './parts/ran'

/** How the tests are dealt out on GitHub, and that none is lost by it. */

describe('files dealt out to parts', () => {
  const files = [...Object.keys(SECONDS), ...Array.from({ length: 70 }, (_, nth) => `short-${nth}`)]
  const dealt = (those: readonly string[], parts: number) => deal(those, parts, { called: (one) => one, takes: (one) => secondsOf(one, '') })
  const secondsIn = (part: readonly string[]) => part.reduce((sum, one) => sum + secondsOf(one, ''), 0)

  it.each([1, 3, 4, 7])('are each in one of %i, which have about as much to do', (parts) => {
    const each = dealt(files, parts)
    expect(each).toHaveLength(parts)
    expect(each.flat().sort()).toEqual([...files].sort())
    const all = each.map(secondsIn)
    expect(Math.max(...all) - Math.min(...all)).toBeLessThanOrEqual(5)
  })

  it('are the same in every part, in whatever order they are found', () => {
    expect(dealt([...files].reverse(), 4)).toEqual(dealt(files, 4))
  })

  it('go by the day where one takes longer on it', () => {
    expect([secondsOf('one', 'a day', { one: 10, 'one, a day': 20 }), secondsOf('one', 'another', { one: 10, 'one, a day': 20 })]).toEqual([20, 10])
  })
})

describe('what the parts ran', () => {
  const files = ['one', 'two', 'three', 'four']
  const all = files.map((file) => `${file}, a day`)
  const ran = (part: number, those: readonly string[], seconds = 3): Part => ({ part, of: 2, all, ran: those.map((file) => ({ what: `${file}, a day`, file, day: 'a day', seconds })) })
  const both = (one: readonly string[], two: readonly string[]) => looked([ran(1, one), ran(2, two)], files, {}).wrong

  it('is right where each file ran once', () => {
    expect(both(['one', 'two'], ['three', 'four'])).toEqual([])
  })

  it('is wrong where one ran nowhere, or in two', () => {
    expect(both(['one', 'two'], ['three'])).toEqual(['four, a day: ran in no part', 'four: is a test file that ran nowhere'])
    expect(both(['one', 'two', 'three'], ['three', 'four'])).toEqual(['three, a day: ran in parts 1 and 2'])
  })

  it('is wrong where one ran on one of its days and not on the other', () => {
    const more = [ran(1, ['one', 'two']), ran(2, ['three', 'four'])].map((one) => ({ ...one, all: [...all, 'four, another'] }))
    expect(looked(more, files, {}).wrong).toEqual(['four, another: ran in no part'])
  })

  it('is wrong where there is a file on the disk that no part knows of', () => {
    expect(looked([ran(1, ['one', 'two']), ran(2, ['three', 'four'])], [...files, 'five'], {}).wrong).toEqual(['five: is a test file that ran nowhere'])
  })

  it('is wrong where a part left nothing behind, or one is there twice', () => {
    expect(looked([ran(1, files)], files, {}).wrong).toEqual(['Of 2 parts, there are 1'])
    expect(looked([], files, {}).wrong[0]).toBe('Of 0 parts, there are none')
    expect(looked([ran(1, ['one', 'two']), ran(1, ['three', 'four'])], files, {}).wrong[0]).toBe('Of 2 parts, there are 1, 1')
  })

  it('is wrong where the list of seconds has a file that is gone, and says which takes another time by now', () => {
    const its = [ran(1, ['one', 'two'], 60), ran(2, ['three', 'four'])]
    expect(looked(its, files, { one: 50, five: 20, 'four, a day': 30 })).toEqual({
      wrong: ['five: is in how-long.ts, and is no test file'],
      said: ['two, a day: took 60 s, and counts as 4 in how-long.ts', 'four, a day: took 3 s, and counts as 30 in how-long.ts'],
    })
  })
})
