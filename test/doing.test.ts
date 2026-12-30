import { describe, expect, it } from 'vitest'
import {
  addToAgenda,
  adjourn,
  answerRoll,
  approveAgenda,
  approveMinutes,
  call,
  canBePut,
  correct,
  decide,
  decline,
  goOn,
  goTo,
  handOver,
  join,
  letGo,
  lower,
  make,
  mark,
  moveOnAgenda,
  open,
  openCorrections,
  putItem,
  putToVote,
  raise,
  recorrect,
  say,
  second,
  settle,
  settleBlank,
  stopVote,
  suggest,
  takeOff,
  takeOn,
  turnRound,
  unwrite,
  withdraw,
  write,
  type Doing,
  type Moved,
} from '@fairgarden/meetings/lib/live/doing'
import { calledOf, nowOf, pileOf, quorumOf, rollOf, topOf, wantsSecond, type Held } from '@fairgarden/meetings/lib/live/held'
import { asText, inTurn } from '@fairgarden/meetings/lib/live/rewording'
import { stepsOf } from '@fairgarden/meetings/lib/live/steps'
import { notNow } from '@fairgarden/meetings/lib/order/pending'
import type { Method } from '@fairgarden/meetings/lib/order/votes'
import { garden, hoses, item, NOW } from './helpers/held'

/** What can be done at a meeting, and what comes of it: with no database, no clock, and nobody to ask. */

const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000)
const doing: Doing = { by: 'ben', now: NOW, locale: 'en-US' }
const why = (reason: string) => expect.objectContaining({ why: reason })
/** Open, called to order, with all but Cleo and Gia there. */
const held = (from = garden()): Held => {
  let now = goTo(open(from, { needed: 3, seen: { voters: 6, inDocuments: true } }), 'order', doing)
  for (const who of ['ana', 'ben', 'dan', 'eva', 'finn'] as const) now = mark(now, `person-${who}`, 'here', doing)
  return mark(mark(now, 'person-cleo', 'absent', doing), 'person-gia', 'excused', doing)
}
const its = ({ items }: Held, id: string) => items.find((one) => one.id === id)!
const top = (now: Held) => topOf(now.motions)!
/** Moved, seconded, voted on by voice. */
const passed = (now: Held, adopted = true, method: Method = 'voice'): Held => decide(putToVote(second(now, top(now).id), top(now).id, method), top(now).id, { adopted }, doing)
const move = (now: Held, moved: Moved) => make(now, { mover: 'eva', ...moved }, doing)

describe('from when people come in', () => {
  it('opens once, and is called to order with the first step after that', () => {
    const opened = open(garden(), { needed: 3, seen: { voters: 6, inDocuments: true } })
    expect(opened.meeting).toMatchObject({ state: 'gathering', step: 'welcome', quorum: 3, startedAt: null })
    expect(open(opened, { needed: 9, seen: { voters: 1, inDocuments: false } })).toBe(opened)
    expect(goTo(opened, 'order', doing).meeting).toMatchObject({ state: 'inSession', step: 'order', startedAt: NOW })
    expect(() => goTo(garden(), 'order', doing)).toThrow(why('too-early') as never)
    expect(() => goTo(opened, 'item:nothing', doing)).toThrow(why('gone') as never)
    expect(stepsOf(opened)).toEqual(['welcome', 'order', 'agenda', 'roll', 'item:minutes', 'section:reports', 'item:money', 'section:new', 'item:benches', 'item:hoses', 'adjourn'])
  })

  it('calls the roll one by one, takes what somebody says themselves for no more than that, and knows when enough are there', () => {
    let now = goTo(open(garden(), { needed: 3, seen: { voters: 6, inDocuments: true } }), 'roll', doing)
    expect(calledOf(now)?.name).toBe('Ana R.')
    expect(quorumOf(now)).toEqual({ present: 0, needed: 3, enough: null })
    now = join(now, 'eva', 'online')
    expect(now.attendees.find(({ account }) => account === 'eva')).toMatchObject({ said: 'online', status: 'expected' })
    expect(quorumOf(now)?.present).toBe(0)
    now = mark(now, 'person-ana', 'here', doing)
    expect(calledOf(now)?.name).toBe('Ben O.')
    // Out of turn, and then on with the next.
    now = call(now, 'person-eva')
    expect(calledOf(now)?.name).toBe('Eva S.')
    now = mark(now, 'person-eva', 'online', doing)
    expect(calledOf(now)?.name).toBe('Ben O.')
    // Somebody with no vote is not one of them.
    now = mark(now, 'person-gia', 'here', doing)
    expect([quorumOf(now), now.meeting.quorumSeen?.had]).toEqual([{ present: 2, needed: 3, enough: null }, undefined])
    now = mark(now, 'person-ben', 'here', doing)
    expect([quorumOf(now), now.meeting.quorumSeen?.had]).toEqual([{ present: 3, needed: 3, enough: true }, true])
    for (const who of ['cleo', 'dan', 'finn']) now = mark(now, `person-${who}`, 'absent', doing)
    now = mark(now, 'person-eva', 'left', doing)
    expect([quorumOf(now), now.meeting.quorumSeen?.had]).toEqual([{ present: 2, needed: 3, enough: false }, true])
  })

  it('asks for some of the officers where the documents do', () => {
    const isOfficer = ({ positions }: { positions: readonly string[] }) => positions.length > 0
    let now = open(garden(), { needed: 2, seen: { voters: 6, officers: 1, inDocuments: true } })
    for (const who of ['cleo', 'dan', 'eva']) now = mark(now, `person-${who}`, 'here', { ...doing, isOfficer })
    expect([quorumOf(now, isOfficer)?.enough, now.meeting.quorumSeen?.had]).toEqual([null, undefined])
    now = mark(now, 'person-ana', 'here', { ...doing, isOfficer })
    expect([quorumOf(now, isOfficer)?.enough, now.meeting.quorumSeen?.had]).toEqual([true, true])
  })

  it('has its agenda approved, with what came late on it, in another order, and without what is not for today', () => {
    let now = goTo(open(garden({ items: [item('one', 1), item('two', 2), item('late', 3, { state: 'asked' })] }), { needed: 1, seen: { voters: 6, inDocuments: false } }), 'agenda', doing)
    now = takeOn(now, 'late')
    now = addToAgenda(now, { kind: 'motion', title: 'more', motion: 'the organization have more.' }, undefined, doing).held
    expect(stepsOf(now).filter((step) => step.startsWith('item:'))).toEqual(['item:one', 'item:two', 'item:late', expect.stringMatching(/^item:/)])
    now = moveOnAgenda(now, 'late', null)
    now = takeOff(now, 'two')
    now = approveAgenda(now, doing)
    expect(stepsOf(now).slice(4, 6)).toEqual(['item:late', 'item:one'])
    expect([its(now, 'two').state, now.meeting.agendaApprovedAt]).toEqual(['aside', NOW])
    expect(() => takeOn(now, 'one')).toThrow(why('gone') as never)
    expect(() => takeOff(goTo(now, 'item:one', doing), 'one')).toThrow(why('still-pending') as never)
  })

  it('approves the minutes, as they are or as corrected, with no vote on it', () => {
    let now = goTo(held(), 'item:minutes', doing)
    now = correct(now, 'minutes', { about: null, words: 'Eva S. was there.' })
    expect(() => approveMinutes(now, 'minutes')).toThrow(why('corrections-open') as never)
    now = approveMinutes(settle(now, 'minutes', its(now, 'minutes').corrections[0].id, 'agreed'), 'minutes')
    expect(its(now, 'minutes')).toMatchObject({ outcome: 'adopted', corrections: [{ about: null, words: 'Eva S. was there.', end: 'agreed' }] })
    expect(now.motions).toEqual([])
    expect(() => approveMinutes(now, 'benches')).toThrow(why('gone') as never)
  })

  it('settles each correction by itself', () => {
    let now = goTo(held(), 'item:minutes', doing)
    for (const words of ['Eva S. was there.', 'It was $85.', 'The gate is painted green.']) now = correct(now, 'minutes', { about: null, words })
    const [eva, amount, gate] = its(now, 'minutes').corrections.map(({ id }) => id)
    now = settle(now, 'minutes', eva, 'agreed')
    // In other words than it was said it is another thing to agree to.
    now = settle(recorrect(now, 'minutes', eva, { words: 'Eva S. came at 7:20.' }), 'minutes', amount, 'voted')
    expect(openCorrections(its(now, 'minutes')).map(({ id }) => id)).toEqual([eva, gate])
    now = settle(settle(recorrect(now, 'minutes', eva, { words: 'Eva S. came at 7:30.' }), 'minutes', eva, 'voted'), 'minutes', gate, 'rejected')
    expect(its(approveMinutes(now, 'minutes'), 'minutes').corrections).toEqual([
      { id: eva, about: null, words: 'Eva S. came at 7:30.', wordsFirst: 'Eva S. was there.', end: 'voted' },
      { id: amount, about: null, words: 'It was $85.', end: 'voted' },
      { id: gate, about: null, words: 'The gate is painted green.', end: 'rejected' },
    ])
    expect(openCorrections(its(settle(now, 'minutes', gate, null), 'minutes'))).toEqual([{ id: gate, about: null, words: 'The gate is painted green.' }])
    expect(() => settle(now, 'minutes', 'nobody', 'agreed')).toThrow(why('gone') as never)
  })

  it('knows of each motion which template it is from, also once it reads otherwise', () => {
    let now = putItem(goTo(held(), 'item:hoses', doing), 'hoses', {}, doing)
    expect(top(now).template).toBe('buy')
    now = say(now, top(now).id, { words: 'the organization fix the old hoses.', filled: null })
    now = passed(now)
    expect(now.motions.at(-1)).toMatchObject({ template: 'buy', filled: null, wordsAdopted: 'the organization fix the old hoses.' })
  })

  it('writes down that a report was heard as the meeting goes on, and not as it goes back', () => {
    const now = goTo(held(), 'item:money', doing)
    expect(its(goTo(now, 'section:reports', doing), 'money').outcome).toBeNull()
    expect(its(goTo(now, 'item:benches', doing), 'money').outcome).toBe('done')
    expect(() => putItem(now, 'money', {}, doing)).toThrow(why('gone') as never)
  })

  it('ends with what it did not get to for the next one, and nobody’s hand up', () => {
    let now = putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)
    now = raise(now, 'dan', 'speak', doing)
    now = say(now, top(now).id, { words: 'the organization have two benches.' })
    now = adjourn(now, { now: at(90) })
    expect(now.meeting).toMatchObject({ state: 'adjourned', step: 'closed', adjournedAt: at(90), over: null })
    expect([its(now, 'benches').outcome, its(now, 'benches').motion, its(now, 'hoses').outcome]).toEqual(['unreached', 'the organization have two benches.', 'unreached'])
    expect([now.hands, pileOf(now.motions)]).toEqual([[], []])
    expect(() => goTo(now, 'agenda', doing)).toThrow(why('over') as never)
  })

  it('has what it went past with nothing decided as that, for the next one, or lets it go', () => {
    let now = goTo(held(), 'adjourn', doing)
    now = letGo(now, 'hoses', true)
    expect(its(now, 'hoses').outcome).toBe('let-go')
    now = letGo(letGo(now, 'hoses', false), 'benches', true)
    const over = adjourn(now, doing)
    expect(['benches', 'hoses'].map((id) => its(over, id).outcome)).toEqual(['let-go', 'passed'])
    // Minutes are to be approved, and a report is given at every meeting.
    expect(() => letGo(now, 'minutes', true)).toThrow(why('gone') as never)
    expect(() => letGo(now, 'money', true)).toThrow(why('gone') as never)
    expect(() => letGo(over, 'hoses', true)).toThrow(why('over') as never)
  })

  it('takes up what it let go, where somebody moves it after all, and lets go of nothing that was decided', () => {
    const now = putItem(goTo(letGo(held(), 'benches', true), 'item:benches', doing), 'benches', {}, doing)
    expect([its(now, 'benches').outcome, top(now).item]).toEqual([null, 'benches'])
    expect(() => letGo(now, 'benches', true)).toThrow(why('still-pending') as never)
    expect(() => letGo(passed(now), 'benches', true)).toThrow(why('not-pending') as never)
  })

  it('is handed to somebody else who is there', () => {
    expect(handOver(held(), 'chair', 'dan').meeting.chair).toBe('dan')
    expect(() => handOver(held(), 'chair', 'nobody')).toThrow(why('gone') as never)
  })
})

describe('hands, and what members write', () => {
  it('are up in the order they were raised, once each, and down as somebody is called on or leaves', () => {
    let now = raise(raise(raise(held(), 'eva', 'speak', doing), 'dan', 'speak', { now: at(1) }), 'eva', 'speak', { now: at(2) })
    expect(now.hands.map(({ account }) => account)).toEqual(['eva', 'dan'])
    now = lower(now, 'eva', 'speak')
    now = mark(now, 'person-dan', 'left', doing)
    expect(now.hands).toEqual([])
  })

  it('has a written motion wait for the secretary, and go on the floor as it was written', () => {
    let now = goTo(held(), 'item:benches', doing)
    now = write(now, { kind: 'main', title: 'Buy two hoses', filled: hoses(), mover: 'eva' }, doing)
    const [written] = now.motions
    expect([written.state, now.hands]).toEqual(['written', [expect.objectContaining({ account: 'eva', kind: 'motion' })]])
    expect(pileOf(now.motions)).toEqual([])
    now = make(now, { ...written }, doing, { written })
    expect([now.motions.length, top(now)]).toEqual([1, expect.objectContaining({ id: written.id, state: 'pending', mover: 'eva', filled: hoses() })])
    expect([now.hands, now.meeting.step]).toEqual([[], `item:${top(now).item}`])
  })

  it('is only for whoever has a vote, five at a time, and theirs to take back', () => {
    const now = held()
    expect(() => write(now, { kind: 'main', words: 'we go home', mover: 'gia' }, doing)).toThrow(why('no-vote') as never)
    let many = now
    for (let nth = 0; nth < 5; nth += 1) many = write(many, { kind: 'main', words: `the organization do ${nth}`, mover: 'eva' }, doing)
    expect(() => write(many, { kind: 'main', words: 'one more', mover: 'eva' }, doing)).toThrow(why('too-far') as never)
    const [first] = many.motions
    expect(() => unwrite(many, first.id, 'dan')).toThrow(why('gone') as never)
    many = unwrite(many, first.id, 'eva')
    expect([many.motions.length, many.hands.length]).toEqual([4, 1])
    for (const { id } of many.motions) many = decline(many, id, 'something-pending')
    // The last one takes the hand with it, and each says why.
    expect([many.hands, many.motions.map(({ state, why }) => [state, why])]).toEqual([[], Array(4).fill(['declined', 'something-pending'])])
  })
})

describe('a motion', () => {
  it('from the agenda is made by whoever it is there, and becomes what the item became', () => {
    let now = putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)
    expect(top(now)).toMatchObject({ kind: 'main', words: 'the organization have benches.', mover: 'dan', told: true, isItems: true, item: 'benches' })
    expect(wantsSecond(top(now), false)).toBe(true)
    expect(() => goTo(now, 'item:hoses', doing)).toThrow(why('still-pending') as never)
    now = passed(now)
    expect([its(now, 'benches').outcome, now.motions[0]]).toEqual(['adopted', expect.objectContaining({ state: 'decided', outcome: 'adopted', method: 'voice', for: null, against: null })])
    expect(now.meeting.over).toEqual({ what: 'result', motion: now.motions[0].id, until: new Date(NOW.getTime() + 12_000).toISOString() })
    // Nothing is over the next step.
    expect(goTo(now, 'item:hoses', doing).meeting.over).toBeNull()
  })

  it('that comes up at the meeting is an item from then on, after what it came out of', () => {
    let now = move(goTo(held(), 'item:money', doing), { kind: 'main', title: 'Thank the Treasurer', words: 'the organization thank the Treasurer.' })
    const first = top(now).item!
    expect(its(now, 'money').outcome).toBe('done')
    now = move(passed(now), { kind: 'main', title: 'Print it', words: 'the organization print the report.' })
    const other = top(now).item!
    expect(stepsOf(now)).toEqual(['welcome', 'order', 'agenda', 'roll', 'item:minutes', 'section:reports', 'item:money', `item:${first}`, `item:${other}`, 'section:new', 'item:benches', 'item:hoses', 'adjourn'])
    expect([its(now, first).under, its(now, other).under]).toEqual(['money', 'money'])
    now = passed(now, false)
    expect([its(now, first).outcome, its(now, other).outcome]).toEqual(['adopted', 'lost'])
  })

  it('needs no second on a small board, where a committee brings it, or where it was before the last meeting already', () => {
    const now = putItem(held(garden({ items: [item('benches', 1, { fromOutcome: 'referred', fromCommittee: 'Tool Committee' })] })), 'benches', {}, doing)
    expect([wantsSecond(top(now), false), top(now).fromCommittee]).toEqual([false, 'Tool Committee'])
    expect(wantsSecond({ kind: 'main', seconded: false, fromCommittee: null }, true)).toBe(false)
    expect(top(putItem(held(garden({ items: [item('benches', 1, { fromOutcome: 'postponed' })] })), 'benches', {}, doing)).seconded).toBe(true)
  })

  it('is taken back with all that is on it, or for want of a second', () => {
    let now = putItem(held(), 'benches', {}, doing)
    now = move(now, { kind: 'amend', words: 'the organization have three benches.' })
    now = withdraw(now, now.motions[0].id, doing)
    expect([now.motions.map(({ state }) => state), its(now, 'benches').outcome]).toEqual([['withdrawn', 'withdrawn'], 'withdrawn'])
    now = move(now, { kind: 'main', words: 'the organization go home.' })
    now = withdraw(now, top(now).id, doing, { unseconded: true })
    expect(now.motions.at(-1)).toMatchObject({ state: 'withdrawn', why: 'no-second', ruling: null })
    // It can be moved once more, by somebody who finds a second.
    now = putItem(now, 'benches', {}, doing)
    now = withdraw(now, top(now).id, doing, { unseconded: true })
    expect([its(now, 'benches').outcome, canBePut(its(now, 'benches'))]).toEqual(['unseconded', true])
  })

  it('that is out of order is not taken up, and it is said why', () => {
    const now = putItem(held(), 'benches', {}, doing)
    expect(() => move(now, { kind: 'main', words: 'we go home' })).toThrow(why('not-now:something-pending') as never)
    expect(() => move(held(), { kind: 'postpone' })).toThrow(why('not-now:nothing-pending') as never)
    expect(() => move(move(now, { kind: 'recess', lasts: 5 }), { kind: 'refer' })).toThrow(why('not-now:outranked') as never)
    expect(() => second(now, 'nothing')).toThrow(why('gone') as never)
    // With too few there: a recess, and not the next thing on the agenda.
    let few = held()
    for (const who of ['dan', 'eva', 'finn']) few = mark(few, `person-${who}`, 'left', doing)
    expect(() => putItem(few, 'benches', {}, doing)).toThrow(why('not-now:no-quorum') as never)
    expect(top(move(few, { kind: 'recess', lasts: 10 })).kind).toBe('recess')
  })
})

describe('what an adopted motion does', () => {
  const up = () => putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)

  it('changes the words of the one under it, and keeps how that was', () => {
    let now = passed(move(up(), { kind: 'amend', words: 'the organization have three benches.' }))
    expect(top(now)).toMatchObject({ kind: 'main', state: 'pending', words: 'the organization have three benches.', wordsFirst: 'the organization have benches.' })
    // A second one: how it was at first is still how it was at first.
    now = passed(move(now, { kind: 'amend', words: 'the organization have four benches.' }))
    expect(top(now)).toMatchObject({ words: 'the organization have four benches.', wordsFirst: 'the organization have benches.' })
    // An amendment of an amendment changes that one, and it is that one that is voted on next.
    now = passed(move(move(now, { kind: 'amend', words: 'the organization have five benches.' }), { kind: 'amend', words: 'the organization have six benches.' }))
    expect([top(now).kind, top(now).words]).toEqual(['amend', 'the organization have six benches.'])
    now = passed(now)
    expect([top(now).kind, top(now).words]).toEqual(['main', 'the organization have six benches.'])
    // One that is lost changes nothing.
    expect(top(passed(move(now, { kind: 'amend', words: 'the organization have none.' }), false)).words).toBe('the organization have six benches.')
  })

  it('has the item read as what was voted on, by whoever moved it, and never put again but by a motion', () => {
    let now = passed(move(putItem(goTo(held(), 'item:benches', doing), 'benches', { mover: 'finn', moverName: null }, doing), { kind: 'amend', words: 'the organization have three benches.' }))
    now = passed(now)
    expect(its(now, 'benches')).toMatchObject({ outcome: 'adopted', motion: 'the organization have three benches.', mover: 'finn', moverName: null })
    expect(() => putItem(now, 'benches', {}, doing)).toThrow(why('not-pending') as never)
    // One that was taken back can be moved again, by anybody.
    const again = up()
    now = withdraw(again, top(again).id, doing)
    expect(top(putItem(now, 'benches', { mover: 'eva', moverName: null }, doing))).toMatchObject({ mover: 'eva', state: 'pending' })
  })

  it('leaves an amount known as one where its words are still there', () => {
    let now = putItem(goTo(held(), 'item:hoses', doing), 'hoses', {}, doing)
    now = say(now, top(now).id, { filled: hoses({ 'how much': { money: 90, currency: 'USD' } }) })
    expect(asText(top(now), 'en-US')).toBe('the organization allocate $90 to the purchase of two hoses.')
    now = passed(move(now, { kind: 'amend', words: 'the organization allocate $90 to the purchase of two long hoses.' }))
    expect(asText(top(now), 'en-US')).toBe('the organization allocate $90 to the purchase of two long hoses.')
    expect(top(now).filled?.blanks.find(({ name }) => name === 'how much')?.is).toEqual({ money: 90, currency: 'USD' })
  })

  it.each([
    ['refer', { committee: 'Tool Committee' }, 'referred'],
    ['postpone', { until: 'next' }, 'postponed'],
    ['postpone-indefinitely', {}, 'dropped'],
    ['table', {}, 'tabled'],
  ] as const)('%s takes everything from the floor with it, with the words that were amended', (kind, more, outcome) => {
    let now = passed(move(up(), { kind: 'amend', words: 'the organization have three benches.' }))
    now = passed(move(now, { kind, ...more }))
    expect(pileOf(now.motions)).toEqual([])
    expect(its(now, 'benches')).toMatchObject({ outcome, motion: 'the organization have three benches.', ...(kind === 'refer' ? { fromCommittee: 'Tool Committee' } : {}) })
    expect(now.motions[0]).toMatchObject({ state: 'decided', outcome })
  })

  it('has one that was put off until later today be there still, and one on the table taken up again, as each was left', () => {
    const first = up()
    let now = passed(move(passed(move(second(first, top(first).id), { kind: 'amend', words: 'the organization have three benches.' })), { kind: 'postpone', until: 'later' }))
    expect(its(now, 'benches').outcome).toBeNull()
    now = putItem(goTo(now, 'item:hoses', doing), 'benches', {}, doing)
    expect([top(now).words, top(now).seconded, now.meeting.step]).toEqual(['the organization have three benches.', true, 'item:benches'])
    now = passed(move(now, { kind: 'table' }))
    expect(nowOf(now).tabled).toBe(true)
    // It is for the group to have it back, and not for whoever keeps the meeting.
    expect(() => putItem(now, 'benches', {}, doing)).toThrow(why('not-pending') as never)
    now = passed(move(now, { kind: 'take-from-table', item: 'benches' }))
    expect([top(now).words, its(now, 'benches').outcome]).toEqual(['the organization have three benches.', null])
  })

  it('stops the debate, holds a recess and comes back, and ends the meeting', () => {
    let now = passed(move(up(), { kind: 'close-debate' }), true, 'standing')
    expect(top(now)).toMatchObject({ kind: 'main', isClosed: true })
    expect(() => move(now, { kind: 'amend', words: 'x' })).toThrow(why('not-now:debate-closed') as never)
    now = passed(move(now, { kind: 'recess', lasts: 10 }))
    expect(now.meeting.over).toEqual({ what: 'recess', until: at(10).toISOString() })
    expect(goOn(now).meeting).toMatchObject({ over: null, step: 'item:benches' })
    now = passed(move(goOn(now), { kind: 'adjourn' }))
    expect([now.meeting.state, its(now, 'benches').outcome]).toEqual(['adjourned', 'unreached'])
    expect(now.motions.filter(({ kind }) => kind === 'adjourn')[0]).toMatchObject({ outcome: 'adopted' })
  })

  it('takes something up again that was decided', () => {
    let now = passed(up(), false)
    const [lost] = now.motions
    now = goTo(now, 'item:hoses', doing)
    now = passed(move(now, { kind: 'reconsider', on: lost.id }))
    expect([now.meeting.step, its(now, 'benches').outcome, top(now)]).toEqual(['item:benches', null, expect.objectContaining({ id: lost.id, state: 'pending', outcome: null, method: null })])
    now = passed(now)
    expect(its(now, 'benches').outcome).toBe('adopted')
  })

  it('does nothing where the meeting would rather take it up than object, and else drops it', () => {
    const moved = move(up(), { kind: 'object-to-considering' })
    const now = putToVote(moved, top(moved).id, 'standing')
    expect(top(decide(now, top(now).id, { adopted: true }, doing)).kind).toBe('main')
    expect(its(decide(now, top(now).id, { adopted: false }, doing), 'benches').outcome).toBe('dropped')
  })

  it('has the chair rule on a point of order, and somebody appeal from that right after', () => {
    let now = move(up(), { kind: 'point-of-order' })
    now = decide(now, top(now).id, { adopted: true, ruling: 'The motion was made with nobody to second it.' }, doing)
    expect(now.motions.at(-1)).toMatchObject({ outcome: 'adopted', ruling: 'The motion was made with nobody to second it.', method: null })
    expect(notNow('appeal', nowOf(now))).toBeUndefined()
    now = passed(move(now, { kind: 'appeal' }))
    expect(notNow('appeal', nowOf(now))).toBe('no-ruling')
    expect(top(now).kind).toBe('main')
  })
})

describe('a blank', () => {
  const up = () => putItem(goTo(held(), 'item:hoses', doing), 'hoses', {}, doing)
  const money = (amount: number) => ({ money: amount, currency: 'USD' })

  it('keeps a motion from its vote until it is filled in, one by one, the largest first', () => {
    let now = up()
    const { id } = top(now)
    expect(() => putToVote(now, id, 'voice')).toThrow(why('open-blanks') as never)
    for (const [amount, by] of [[60, 'Eva S.'], [90, 'Dan W.'], [75, null], [90, 'Finn L.']] as const) now = suggest(now, id, 'How much', money(amount), by)
    expect(top(now).suggested).toHaveLength(3)
    expect(inTurn(top(now).suggested, 'how much').map(({ is }) => 'money' in is && is.money)).toEqual([90, 75, 60])
    now = turnRound(now, id, 'how much')
    expect(inTurn(top(now).suggested, 'how much', top(now).turned.includes('how much')).map(({ is }) => 'money' in is && is.money)).toEqual([60, 75, 90])
    now = settleBlank(now, id, top(now).suggested.find(({ by }) => by === 'Eva S.')!.id, false, doing)
    expect(top(now).suggested.filter(({ isLost }) => isLost)).toHaveLength(1)
    now = settleBlank(now, id, top(now).suggested.find(({ by }) => by === null)!.id, true, doing)
    expect([asText(top(now), 'en-US'), top(now).suggested]).toEqual(['the organization allocate $75 to the purchase of two hoses.', []])
    expect(() => suggest(now, id, 'how much', money(80), null)).toThrow(why('gone') as never)
    expect(putToVote(now, id, 'voice').motions[0].state).toBe('voting')
  })

  it('is no document that is missing: that is added, or the motion goes to a committee', () => {
    const now = up()
    const { id } = top(now)
    const filled = { ...hoses({ 'how much': money(90) }), document: { name: 'the project document', file: 'plan', waits: null } }
    expect(() => putToVote(say(now, id, { filled }), id, 'voice')).toThrow(why('needs-document') as never)
    expect(putToVote({ ...say(now, id, { filled }), files: [{ id: 'plan', item: 'hoses' }] }, id, 'voice').motions[0].state).toBe('voting')
  })
})

describe('a vote', () => {
  const up = () => putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)

  it('is on what is on top, and can be stopped again', () => {
    let now = up()
    const { id } = top(now)
    now = move(now, { kind: 'amend' })
    expect(() => putToVote(now, id, 'voice')).toThrow(why('not-pending') as never)
    expect(() => putToVote(now, top(now).id, 'voice')).toThrow(why('needs-words') as never)
    now = say(now, top(now).id, { words: 'the organization have three benches.' })
    now = putToVote(now, top(now).id, 'voice')
    expect(stopVote(now, top(now).id).motions.at(-1)).toMatchObject({ state: 'pending', method: null })
  })

  it('has a count only where it was counted, and no more than there are people', () => {
    const counting = () => {
      const now = up()
      return putToVote(now, top(now).id, 'counted')
    }
    const now = counting()
    const { id } = top(now)
    expect(() => decide(now, id, { adopted: true }, doing)).toThrow(why('needs-count') as never)
    expect(() => decide(now, id, { adopted: true, count: { for: 5, against: 1 } }, doing)).toThrow(why('too-many-votes') as never)
    expect(decide(now, id, { adopted: true, count: { for: 4, against: 1 } }, doing).motions[0]).toMatchObject({ for: 4, against: 1, abstained: null })
    const aloud = up()
    expect(decide(putToVote(aloud, top(aloud).id, 'voice'), top(aloud).id, { adopted: true, count: { for: 4, against: 1 } }, doing).motions[0]).toMatchObject({ for: null, against: null, method: 'voice' })
  })

  it('by name goes round those who have one, the chair last, and is added up', () => {
    let now = up()
    const { id } = top(now)
    now = putToVote(now, id, 'roll-call')
    expect(rollOf(now).map(({ name }) => name)).toEqual(['Ben O.', 'Dan W.', 'Eva S.', 'Finn L.', 'Ana R.'])
    for (const [who, answer] of [['ben', 'yes'], ['dan', 'yes'], ['eva', 'no'], ['finn', 'abstain']] as const) now = answerRoll(now, id, `person-${who}`, answer)
    now = answerRoll(now, id, 'person-eva', 'yes')
    now = answerRoll(answerRoll(now, id, 'person-ana', 'no'), id, 'person-ana', null)
    expect(() => answerRoll(now, id, 'person-cleo', 'yes')).toThrow(why('gone') as never)
    now = decide(now, id, { adopted: true }, doing)
    expect(now.motions[0]).toMatchObject({ for: 3, against: 0, abstained: 1 })
    expect(() => answerRoll(now, id, 'person-ana', 'yes')).toThrow()
  })
})
