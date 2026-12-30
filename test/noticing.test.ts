import { describe, expect, it } from 'vitest'
import { daysIn, otherAmounts } from '@fairgarden/meetings/lib/decisions/noticing'

/** What a motion's own words have beside what was chosen for it. */

describe('a day in the words of a motion', () => {
  it('is said with the word before it', () => {
    expect(daysIn('Cleo M. moved that the dues be $30 a year from March 1.', 'en')).toEqual(['from March 1'])
    expect(daysIn('that it be quiet from 9:30 PM on, from March 1, 2027 until Oct. 31.', 'en')).toEqual(['from March 1, 2027', 'until Oct. 31'])
    expect(daysIn('that the shed be open in April', 'en')).toEqual(['in April'])
    expect(daysIn('that it begin on 3/1/2027, and not on 2027-04-01', 'en')).toEqual(['on 3/1/2027', 'on 2027-04-01'])
  })
  it('is none where a word only looks like one', () => {
    for (const words of ['May a guest be here without a member?', 'that somebody may vote after two months', 'that Marcha be thanked for 3 hoses', 'that the ratio be 1/2']) expect(daysIn(words, 'en')).toEqual([])
  })
  it('is found as other languages write it', () => {
    expect(daysIn('que la cuota sea de $30 desde el 1 de marzo', 'es')).toEqual(['de marzo'])
    expect(daysIn('dass der Beitrag vom 1. März an $30 ist', 'de')).toEqual(['vom 1. März'])
    expect(daysIn('会費は3月1日から30ドルとする', 'ja')).toEqual([])
  })
})

describe('an amount in the words of a motion', () => {
  it('is said where it is another than the one that was chosen', () => {
    const words = 'that the dues be $30 a year, and $1,250.50 be set aside'
    expect(otherAmounts(words, 35, 'en')).toEqual(['$30', '$1,250.50'])
    expect(otherAmounts(words, 30, 'en')).toEqual([])
    expect(otherAmounts(words, 1250.5, 'en')).toEqual([])
    expect(otherAmounts('that the dues go up', 35, 'en')).toEqual([])
    // Nobody has chosen one so far.
    expect(otherAmounts(words, null, 'en')).toEqual(['$30', '$1,250.50'])
  })
})
