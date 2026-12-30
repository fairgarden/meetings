import { describe, expect, it } from 'vitest'
import { namesIn } from '../lib/order/named.ts'
import { isSmallBoard, MOTIONS, needsSecond, rulesOf, type MotionKind } from '../lib/order/motions.ts'
import { notNow, whatNow } from '../lib/order/pending.ts'
import { chairWouldDecide, isCounted, neededOf, passes, usualMethod, usualQuorum } from '../lib/order/votes.ts'

/** The ranking motions as the book has them, the highest first. */
const RANKED: MotionKind[] = ['fix-time', 'adjourn', 'recess', 'privilege', 'orders-of-the-day', 'table', 'close-debate', 'limit-debate', 'postpone', 'refer', 'amend', 'postpone-indefinitely', 'main']

describe('the table of motions', () => {
  it('has the thirteen ranking motions in their order', () => {
    const ranked = (Object.keys(MOTIONS) as MotionKind[]).filter((kind) => rulesOf(kind).rank !== undefined && rulesOf(kind).class !== 'again')
    expect(ranked.sort((one, other) => rulesOf(other).rank! - rulesOf(one).rank!)).toEqual(RANKED)
  })

  it('takes two-thirds only for what takes something away from the members', () => {
    expect((Object.keys(MOTIONS) as MotionKind[]).filter((kind) => rulesOf(kind).takes === 'two-thirds')).toEqual(['limit-debate', 'close-debate', 'suspend-rules', 'close-nominations'])
  })

  it('needs no second for what one member can ask for alone', () => {
    const alone = (Object.keys(MOTIONS) as MotionKind[]).filter((kind) => !rulesOf(kind).second)
    expect(alone.sort()).toEqual(['divide-assembly', 'inquiry', 'object-to-considering', 'orders-of-the-day', 'point-of-order', 'privilege', 'withdraw'])
  })

  it('needs none on a small board, nor for what a committee brings', () => {
    expect(needsSecond('main', { small: false })).toBe(true)
    expect(needsSecond('main', { small: true })).toBe(false)
    expect(needsSecond('main', { small: false, fromCommittee: true })).toBe(false)
  })

  it('has the simpler rules for a board or a committee of about a dozen, and never for the membership', () => {
    expect(isSmallBoard({ body: 'board', present: 12 })).toBe(true)
    expect(isSmallBoard({ body: 'committee:tools', present: 4 })).toBe(true)
    expect(isSmallBoard({ body: 'board', present: 13 })).toBe(false)
    expect(isSmallBoard({ body: 'membership', present: 5 })).toBe(false)
    expect(isSmallBoard({ body: 'board', present: 5, allowed: false })).toBe(false)
  })
})

describe('what can be moved now', () => {
  it('has a main motion only with nothing pending', () => {
    expect(notNow('main', { pending: [] })).toBeUndefined()
    expect(notNow('main', { pending: ['main'] })).toBe('something-pending')
  })

  it('lets each ranking motion be made over every lower one, and none over a higher', () => {
    const above = RANKED.filter((kind) => kind !== 'amend' && kind !== 'main' && kind !== 'postpone-indefinitely')
    for (const kind of above)
      for (const pending of above.filter((each) => each !== kind)) expect([kind, pending, notNow(kind, { pending: ['main', pending] })]).toEqual([kind, pending, rulesOf(kind).rank! > rulesOf(pending).rank! ? undefined : 'outranked'])
  })

  it('lets a motion be amended, and the amendment, and not that one', () => {
    expect(notNow('amend', { pending: ['main'] })).toBeUndefined()
    expect(notNow('amend', { pending: ['main', 'amend'] })).toBeUndefined()
    expect(notNow('amend', { pending: ['main', 'amend', 'amend'] })).toBe('not-amendable')
    expect(notNow('amend', { pending: [] })).toBe('nothing-pending')
  })

  it('amends what is on top where that can be, however high it is', () => {
    expect(notNow('amend', { pending: ['main', 'refer'] })).toBeUndefined()
    expect(notNow('amend', { pending: ['main', 'recess'] })).toBeUndefined()
    expect(notNow('amend', { pending: ['main', 'table'] })).toBe('not-amendable')
    expect(notNow('amend', { pending: ['main', 'close-debate'] })).toBe('not-amendable')
  })

  it('still lets the main motion be made better while it is proposed to drop it', () => {
    expect(notNow('amend', { pending: ['main', 'postpone-indefinitely'] })).toBeUndefined()
    expect(notNow('postpone-indefinitely', { pending: ['main', 'amend'] })).toBe('main-only')
  })

  it('leaves nothing but the table once debate is closed, and what can’t wait', () => {
    const now = { pending: ['main'] as const, closed: true }
    for (const kind of ['amend', 'refer', 'postpone', 'limit-debate', 'postpone-indefinitely'] as const) expect(notNow(kind, now)).toBe('debate-closed')
    for (const kind of ['table', 'recess', 'adjourn', 'point-of-order'] as const) expect(notNow(kind, now)).toBeUndefined()
  })

  it('has an objection only before anybody has spoken', () => {
    expect(notNow('object-to-considering', { pending: ['main'] })).toBeUndefined()
    expect(notNow('object-to-considering', { pending: ['main'], debated: true })).toBe('too-late')
    expect(notNow('object-to-considering', { pending: ['main', 'amend'] })).toBe('main-only')
  })

  it('has an appeal right after a ruling, and what can be done with one', () => {
    expect(notNow('appeal', { pending: ['main'] })).toBe('no-ruling')
    expect(notNow('appeal', { pending: ['main'], ruled: true })).toBeUndefined()
    expect(notNow('close-debate', { pending: ['main', 'close-debate', 'appeal'] })).toBeUndefined()
    expect(notNow('postpone-indefinitely', { pending: ['main', 'appeal'] })).toBe('main-only')
    expect(notNow('adjourn', { pending: ['main', 'fix-time', 'appeal'] })).toBe('outranked')
    expect(notNow('refer', { pending: ['main', 'suspend-rules'] })).toBe('outranked')
  })

  it('does with a change to something adopted all that it does with a main motion', () => {
    for (const kind of ['amend', 'refer', 'postpone', 'postpone-indefinitely', 'table'] as const) expect(notNow(kind, { pending: ['rescind'] })).toBeUndefined()
    expect(notNow('rescind', { pending: ['main'] })).toBe('something-pending')
  })

  it('brings back only what there is', () => {
    expect(notNow('take-from-table', { pending: [] })).toBe('nothing-tabled')
    expect(notNow('take-from-table', { pending: [], tabled: true })).toBeUndefined()
    expect(notNow('reconsider', { pending: [] })).toBe('nothing-decided')
    expect(notNow('reconsider', { pending: ['main'], decided: true })).toBe('taken-up-later')
    expect(notNow('reconsider', { pending: [], decided: true })).toBeUndefined()
  })

  it('leaves a meeting without a quorum only what it can do', () => {
    const possible = whatNow({ pending: [], quorum: false }).filter(({ why }) => !why).map(({ kind }) => kind)
    expect(possible.sort()).toEqual(['adjourn', 'fix-time', 'inquiry', 'point-of-order', 'recess'])
  })

  it('lists what can be moved first, and everything once', () => {
    const all = whatNow({ pending: ['main'] })
    expect(new Set(all.map(({ kind }) => kind)).size).toBe(Object.keys(MOTIONS).length)
    const firstNot = all.findIndex(({ why }) => why)
    expect(all.slice(firstNot).every(({ why }) => why)).toBe(true)
    expect(all.slice(0, firstNot).map(({ kind }) => kind)).toEqual(expect.arrayContaining(['amend', 'refer', 'postpone', 'table', 'recess', 'adjourn']))
  })
})

describe('what a vote comes to', () => {
  it('loses a tie, and leaves out whoever didn’t vote', () => {
    expect(passes('majority', { for: 5, against: 4 })).toBe(true)
    expect(passes('majority', { for: 5, against: 5 })).toBe(false)
    expect(passes('majority', { for: 0, against: 0 })).toBe(false)
    expect(passes('majority', { for: 1, against: 0 })).toBe(true)
  })

  it('has two-thirds at twice as many for as against', () => {
    expect(passes('two-thirds', { for: 6, against: 3 })).toBe(true)
    expect(passes('two-thirds', { for: 7, against: 4 })).toBe(false)
    expect(passes('two-thirds', { for: 0, against: 0 })).toBe(false)
    for (let cast = 1; cast <= 60; cast++) {
      const needed = neededOf('two-thirds', cast)!
      expect(passes('two-thirds', { for: needed, against: cast - needed })).toBe(true)
      if (needed > 1) expect(passes('two-thirds', { for: needed - 1, against: cast - needed + 1 })).toBe(false)
    }
  })

  it('goes back on something by any of the three ways', () => {
    expect(passes('more-if-untold', { for: 5, against: 4 })).toBe(false)
    expect(passes('more-if-untold', { for: 5, against: 4 }, { told: true })).toBe(true)
    expect(passes('more-if-untold', { for: 6, against: 3 })).toBe(true)
    expect(passes('more-if-untold', { for: 8, against: 5 }, { voters: 14 })).toBe(true)
    expect(passes('more-if-untold', { for: 7, against: 5 }, { voters: 14 })).toBe(false)
  })

  it('keeps the chair’s ruling on a tie', () => {
    expect(passes('ruling-stands', { for: 5, against: 5 })).toBe(true)
    expect(passes('ruling-stands', { for: 4, against: 5 })).toBe(false)
  })

  it('takes something up unless two-thirds are against it', () => {
    expect(passes('considered', { for: 3, against: 6 })).toBe(false)
    expect(passes('considered', { for: 4, against: 6 })).toBe(true)
    expect(passes('considered', { for: 0, against: 0 })).toBe(true)
  })

  it('decides nothing by votes that isn’t', () => {
    expect(passes('chair', { for: 5, against: 0 })).toBeUndefined()
    expect(passes('demand', { for: 5, against: 0 })).toBeUndefined()
  })

  it('has the chair vote where that one vote would change it', () => {
    expect(chairWouldDecide('majority', { for: 5, against: 5 })).toBe(true)
    expect(chairWouldDecide('majority', { for: 6, against: 5 })).toBe(true)
    expect(chairWouldDecide('majority', { for: 7, against: 5 })).toBe(false)
    expect(chairWouldDecide('two-thirds', { for: 5, against: 3 })).toBe(true)
    expect(chairWouldDecide('two-thirds', { for: 9, against: 3 })).toBe(false)
  })

  it('counts only where somebody did', () => {
    expect((['consent', 'voice', 'hands', 'standing'] as const).some(isCounted)).toBe(false)
    expect((['counted', 'roll-call', 'ballot'] as const).every(isCounted)).toBe(true)
  })

  it('takes a vote the way it can be told', () => {
    expect(usualMethod('majority', false)).toBe('voice')
    expect(usualMethod('two-thirds', false)).toBe('standing')
    expect(usualMethod('two-thirds', true)).toBe('hands')
  })

  it('takes more than half for a quorum', () => {
    expect([14, 15, 1, 0].map(usualQuorum)).toEqual([8, 8, 1, 1])
  })
})

describe('names in a summary', () => {
  const names = ['Maya O.', 'Will Hart', 'Rose Ann Díaz', "Sinéad O'Brien", '王小明', 'Dr. Li Wei']
  const said = (text: string) => namesIn(text, names).map(({ from, to, people }) => [text.slice(from, to), people])

  it('finds a whole name, and a part of one', () => {
    expect(said('The report by Maya O. was accepted.')).toEqual([['Maya', ['Maya O.']]])
    expect(said('Asked by Will Hart and by Hart again.')).toEqual([
      ['Will Hart', ['Will Hart']],
      ['Hart', ['Will Hart']],
    ])
  })

  it('leaves alone what is only a word', () => {
    expect(said('The committee will plant a rose, and the treasurer will pay.')).toEqual([])
  })

  it('finds one however it is written with an accent, or in what belongs to them', () => {
    expect(said('Diaz’s idea, and Sinead O’Brien’s')).toEqual([
      ['Diaz', ['Rose Ann Díaz']],
      ['Sinead O’Brien', ["Sinéad O'Brien"]],
    ])
  })

  it('finds a name in a text without spaces', () => {
    expect(said('会议听取了王小明的报告。')).toEqual([['王小明', ['王小明']]])
  })

  it('says who it may be, where two have the same', () => {
    expect(namesIn('Ana said so', ['Ana Ruiz', 'Ana Ito'])[0].people).toEqual(['Ana Ruiz', 'Ana Ito'])
  })

  it('finds nothing in positions and committees', () => {
    expect(said('The treasurer and the Tool Committee reported; a member asked for a copy.')).toEqual([])
  })
})
