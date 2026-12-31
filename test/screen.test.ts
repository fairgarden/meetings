import { describe, expect, it } from 'vitest'
import { adjourn, bringNext, correct, decide, goTo, join, letThrough, make, mark, open, putItem, putToVote, raise, say, second, settle, settleBlank, show, suggest, touchesBylaws, write, type Doing, type Moved } from '@fairgarden/meetings/lib/live/doing'
import { close, openOnMotion } from '@fairgarden/meetings/lib/live/balloting'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { rowText } from '@fairgarden/design/content/text-diff'
import { aloudInWords, screenOf, writtenInWords } from '@fairgarden/meetings/lib/live/screen'
import { amendedRows, atOnce, atOnceWithCount, changeOf, changePages, crowdOfAgenda, crowdOfWork, lettersOf, linesBesideWork, minutesPages, namesAt, oneByOne, pagesOf, saysMore, turnedTo } from '@fairgarden/meetings/lib/live/screen-pages'
import { screenAnswered, screenIn, type Pieces, type Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { MOTION_KINDS } from '@fairgarden/meetings/lib/order/motions'
import { changesAt } from '../e2e/changes'
import { garden, hoses, item, NOW } from './helpers/held'

/** What is on the screen in the room, from the rows alone, and what is not. */

const doing: Doing = { by: 'ben', now: NOW, locale: 'en-US' }
const held = (from = garden()): Held => {
  let now = goTo(open(from, { needed: 3, seen: { voters: 6, inDocuments: true } }), 'order', doing)
  for (const who of ['ana', 'ben', 'dan', 'eva', 'finn'] as const) now = mark(now, `person-${who}`, 'here', doing)
  return now
}
const screen = (from: Held, more: Partial<Parameters<typeof screenOf>[1]> = {}): Promise<Screen> =>
  screenOf(from, { locale: 'en', timeZone: 'America/New_York', dates: new Map([['before', { at: new Date('2026-12-08T23:30:00Z') }]]), files: [], decided: null, change: undefined, address: 'garden.example.org/meetings/k7m2qp', next: null, now: NOW, ...more })
const top = (now: Held) => topOf(now.motions)!
const move = (now: Held, moved: Moved) => make(now, { mover: 'eva', ...moved }, doing)
const passed = (now: Held, adopted = true): Held => decide(putToVote(now, top(now).id, 'voice'), top(now).id, { adopted }, doing)
const said = (pieces: Pieces) => pieces.map((piece) => (typeof piece === 'string' ? piece : `[${piece.name}]`)).join('')

describe('what is on it', () => {
  it('has who is there, how many it takes, and the agenda, as it is counted through', async () => {
    const now = await screen(goTo(held(), 'roll', doing))
    expect(now).toMatchObject({ meeting: 'k7m2qp', name: 'General meeting', who: 'Members', state: 'inSession', step: 'roll', chair: 'Ana R.', secretary: 'Ben O.', quorum: { present: 5, needed: 3, enough: true, officers: null, inDocuments: true } })
    expect(now.roll.map(({ name, status, isCalled }) => [name, status, isCalled])).toEqual([
      ['Ana R.', 'here', false],
      ['Ben O.', 'here', false],
      ['Cleo M.', 'waiting', true],
      ['Dan W.', 'here', false],
      ['Eva S.', 'here', false],
      ['Finn L.', 'here', false],
      ['Gia B.', 'waiting', false],
    ])
    expect(now.items.map(({ number, section, title }) => [number, section, title])).toEqual([
      [1, null, 'Minutes of December 8, 2026'],
      [2, 'Reports', 'Report of the Treasurer'],
      [3, 'New business', 'benches'],
      [4, 'New business', 'hoses'],
    ])
  })

  it('has the report of a committee given by its head, and not by whoever has a position that is called like it', async () => {
    const now = held()
    const from: Held = { ...now, items: now.items.map((one) => (one.kind === 'report' ? { ...one, reporter: 'Tool Committee' } : one)), attendees: now.attendees.map((one) => (one.account === 'finn' ? { ...one, positions: ['Tool Committee'] } : one)) }
    const byWhom = async (givers?: ReadonlyMap<string, string | null>) => (await screen(from, { givers })).items[1].by
    expect(await byWhom(new Map([['Tool Committee', 'Dan W.']]))).toBe('Dan W.')
    // Nobody can say who heads it: what it is called says whose it is.
    expect(await byWhom(new Map([['Tool Committee', null]]))).toBeNull()
    expect(await byWhom()).toBe('Finn L.')
  })

  it('has a motion in the past from when it is made, with what it takes and whether it waits for a second', async () => {
    let now = goTo(held(), 'item:benches', doing)
    expect(said((await screen(now)).up!.reads!)).toBe('Dan W. moves that the organization have benches.')
    now = putItem(now, 'benches', {}, doing)
    const [motion] = (await screen(now)).pile
    expect([said(motion.reads), motion.second, motion.takes, motion.told, motion.state]).toEqual(['Dan W. moved that the organization have benches.', 'waits', 'majority', true, 'pending'])
    expect((await screen(second(now, top(now).id))).pile[0].second).toBe('seconded')
  })

  it.each([
    [{ kind: 'refer', committee: 'Tool Committee' }, 'Eva S. moved to send “benches” to the Tool Committee.'],
    [{ kind: 'refer' }, 'Eva S. moved to send “benches” to a committee.'],
    [{ kind: 'postpone', until: 'next' }, 'Eva S. moved to put “benches” off until the next meeting.'],
    [{ kind: 'postpone', until: 'later' }, 'Eva S. moved to put “benches” off until later in this meeting.'],
    [{ kind: 'recess', lasts: 10 }, 'Eva S. moved to take a break of 10 minutes.'],
    [{ kind: 'adjourn', mover: null }, 'It was moved to end the meeting.'],
    [{ kind: 'point-of-order' }, 'Eva S. said that a rule is not kept.'],
    [{ kind: 'amend' }, 'Eva S. moved to change the words.'],
  ] as [Moved, string][])('says of %j: %s', async (moved, reads) => {
    const { pile } = await screen(move(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing), moved))
    expect([pile.length, said(pile[1].reads)]).toEqual([2, reads])
  })

  it('has one that somebody wrote on their phone for later in the words it has on the screen', async () => {
    const now = write(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing), { kind: 'refer', committee: 'Tool Committee', words: 'find ones that last', mover: 'eva' }, doing)
    const written = await writtenInWords(now, now.motions.at(-1)!, { locale: 'en', timeZone: 'America/New_York', dates: new Map(), names: new Map([['eva', 'Eva S.']]), body: 'membership' })
    expect([said(written.reads), written.says]).toEqual(['Eva S. moved to send “benches” to the Tool Committee.', 'Find ones that last.'])
    const on = (await screen(move(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing), { kind: 'refer', committee: 'Tool Committee', words: 'find ones that last' }))).pile[1]
    expect([on.reads, on.says]).toEqual([written.reads, written.says])
  })

  it('has an amendment as what it changes, and what was amended as it was made', async () => {
    let now = move(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing), { kind: 'amend', words: 'the organization have three benches.' })
    // Each a sentence of its own, under who moved it.
    const words = { before: 'That the organization have benches.', after: 'That the organization have three benches.' }
    expect((await screen(now)).pile[1].words).toEqual(words)
    now = passed(now)
    const { pile, over } = await screen(now)
    expect([pile[0].words, over]).toEqual([words, expect.objectContaining({ what: 'result', motion: expect.objectContaining({ kind: 'amend', outcome: 'adopted', words: { before: words.after, after: words.after } }) })])
  })

  it('has a line for a blank, and what was said for it, the largest first', async () => {
    let now = putItem(goTo(held(), 'item:hoses', doing), 'hoses', {}, doing)
    const { id } = top(now)
    for (const [money, by] of [[60, 'Eva S.'], [90, null]] as const) now = suggest(now, id, 'how much', { money, currency: 'USD' }, by)
    now = settleBlank(now, id, top(now).suggested[1].id, false, doing)
    const [motion] = (await screen(now)).pile
    expect([said(motion.reads), motion.blank]).toEqual([
      'Dan W. moved that the organization allocate [how much] to the purchase of two hoses.',
      { name: 'how much', said: [{ says: '$90', by: null, isLost: true }, { says: '$60', by: 'Eva S.', isLost: false }] },
    ])
    now = say(now, id, { filled: hoses({ 'how much': { money: 60, currency: 'USD' } }) })
    expect((await screen(now)).pile[0]).toMatchObject({ reads: ['Dan W. moved that the organization allocate $60 to the purchase of two hoses.'], blank: null })
  })

  it('has a vote by name as it goes round', async () => {
    let now = putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)
    now = putToVote(now, top(now).id, 'roll-call')
    now = { ...now, votes: [{ motion: top(now).id, person: 'person-ben', answer: 'yes' }] }
    expect((await screen(now)).pile[0]).toMatchObject({ state: 'voting', count: { for: 1, against: 0, abstained: 0 }, roll: { calling: 'Dan W.', left: 4, answers: [{ name: 'Ben O.', answer: 'yes' }, { name: 'Dan W.', answer: null }, expect.anything(), expect.anything(), { name: 'Ana R.', answer: null }] } })
  })

  it('has the minutes as what was decided and put right, and of a change to the documents what is other', async () => {
    const decided = [{ id: 'one', reads: 'Dan W. moved that the organization buy a gate.' }]
    const now = correct(goTo(held(), 'item:minutes', doing), 'minutes', { about: 'one', words: 'It was a door.' })
    expect((await screen(now, { decided })).up).toMatchObject({ reads: null, decided, corrections: [{ about: 'one', words: 'It was a door.' }], isChange: false })
    const amendment = held(garden({ items: [item('plots', 1, { kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes' })] }))
    const change = { texts: [{ title: 'Plots', before: 'A plot is 10 feet long.', after: 'A plot is 8 feet long.' }], version: 'sha256-one', effectiveOn: null }
    const at = goTo(amendment, 'item:plots', doing)
    const segments = [['equal', 'A plot is '], ['deleted', '10'], ['inserted', '8'], ['equal', ' feet long.']].map(([type, text]) => ({ type, text }))
    expect((await screen(at, { change })).up).toMatchObject({ isChange: true, change: [{ title: 'Plots', rows: [{ type: 'changed', segments }] }], isAsSent: false, reads: ['Dan W. moves that the change “Smaller plots” be adopted.'] })
    expect((await screen(at)).up).toMatchObject({ isChange: true, change: null, isAsSent: false })
  })

  it('has a change to the documents as it is moved, and whether those are the words that everybody was sent', async () => {
    const plots = item('plots', 1, { kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes', sent: { version: 'sha256-one' } })
    const up = goTo(held(garden({ items: [plots] })), 'item:plots', { ...doing, version: 'sha256-one' })
    const now = putItem(up, 'plots', {}, doing)
    const change = { texts: [{ title: 'Plots', before: 'A plot is 10 feet long.', after: 'A plot is 8 feet long.' }], version: 'sha256-one', effectiveOn: null }
    const asSent = await screen(now, { change })
    expect([asSent.pile[0].isChange, asSent.up!.isAsSent, asSent.address]).toEqual([true, true, 'garden.example.org/meetings/k7m2qp'])
    const says = async (version: string | null, read: string) => {
      const { isAsSent, isOtherwise } = (await screen(goTo(up, 'item:plots', { ...doing, version }), { change: { ...change, version: read } })).up!
      return [isAsSent, isOtherwise]
    }
    expect([await says('sha256-one', 'sha256-one'), await says('sha256-two', 'sha256-two')]).toEqual([[true, false], [false, true]])
    // What was read before it was up says nothing, and neither does it where procedure says nothing.
    expect([await says('sha256-two', 'sha256-one'), await says(null, 'sha256-one')]).toEqual([[false, false], [false, false]])
    expect((await screen(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing))).pile[0]).toMatchObject({ isChange: false, isAsSent: false })
  })

  it('has a ballot as it is open: how many have voted, of how many, and once it is closed not what they came to', async () => {
    const made = move(goTo(held(), 'item:benches', doing), { kind: 'main', words: 'the organization buy two benches.' })
    const moved = second(made, top(made).id)
    const open = openOnMotion(moved, top(moved).id, { method: 'passed', words: 'the organization buy two benches.', digest: 'sha256-of-it' }, doing)
    const [{ id }] = open.ballots
    const voted: Held = { ...open, turns: ['ana', 'dan'].map((who) => ({ tenant: 'garden', ballot: id, person: `person-${who}`, how: 'passed' as const })) }
    expect((await screen(voted)).ballot).toEqual({ method: 'passed', isOpen: true, round: 1, what: expect.any(String), isElection: false, seats: 1, names: [], voted: 2, of: 5 })
    const over = close(voted, id, doing)
    const counted: Held = { ...over, counts: [['yes', 1], ['no', 1]].map(([choice, votes]) => ({ tenant: 'garden', ballot: id, choice: choice as string, name: null, votes: votes as number })) }
    expect((await screen(counted)).ballot).toMatchObject({ isOpen: false, voted: 2, of: 5 })
    expect(await screen(counted)).toEqual(await screen(over))
  })
  it('says what the meeting went past with nothing decided, and only that', async () => {
    const passed = async (at: Held) => (await screen(at)).items.filter(({ isPassed }) => isPassed).map(({ title }) => title)
    const now = goTo(held(), 'item:benches', doing)
    expect(await passed(now)).toEqual(['Minutes of December 8, 2026', 'Report of the Treasurer'])
    expect(await passed(goTo(now, 'adjourn', doing))).toEqual(['Minutes of December 8, 2026', 'Report of the Treasurer', 'benches', 'hoses'])
    expect(await passed(goTo(now, 'agenda', doing))).toEqual([])
  })

  it('has what the minutes are corrected by, and nothing that the meeting would not have', async () => {
    const decided = [{ id: 'one', reads: 'Dan W. moved that the organization buy a gate.' }]
    let now = goTo(held(), 'item:minutes', doing)
    for (const words of ['It was a door.', 'It was $90.']) now = correct(now, 'minutes', { about: 'one', words })
    const [door, amount] = now.items.find(({ id }) => id === 'minutes')!.corrections
    now = settle(settle(now, 'minutes', door.id, 'agreed'), 'minutes', amount.id, 'rejected')
    const up = (await screen(now, { decided })).up!
    expect(up.corrections.map(({ words, end }) => [words, end])).toEqual([['It was a door.', 'agreed'], ['It was $90.', 'rejected']])
    expect(minutesPages(up)).toEqual([[{ decided: decided[0].reads, id: 'one' }, { correction: 'It was a door.', about: 'one' }]])
  })

  it('says why a change to the bylaws is not voted on today, what became of it, or why it is all the same', async () => {
    const own = move(goTo(held(), 'item:benches', doing), { kind: 'main', words: 'the bylaws let somebody vote after one month.' })
    const { id } = top(own)
    const moved = touchesBylaws(own, id, true)
    expect((await screen(moved)).pile[0]).toMatchObject({ notSent: 'bylaws', letThrough: null })
    expect(await screen(bringNext(moved, id, doing))).toMatchObject({ pile: [], over: { what: 'result', motion: { outcome: 'postponed', ruling: null, why: 'bylaws' } } })
    expect((await screen(letThrough(moved, id, 'It was read out twice.'))).pile[0]).toMatchObject({ notSent: null, letThrough: 'It was read out twice.' })
  })

  it('has a break, what comes next, and that it is over', async () => {
    expect((await screen(passed(move(held(), { kind: 'recess', lasts: 10 })))).over).toEqual({ what: 'recess', until: '2027-01-12T23:40:00.000Z' })
    const now = await screen(adjourn(held(), { now: new Date('2027-01-13T01:12:00Z') }), { next: { startsAt: new Date('2027-02-09T23:30:00Z'), place: 'The library' } })
    expect(now).toMatchObject({ state: 'adjourned', step: 'closed', adjournedAt: '2027-01-13T01:12:00.000Z', next: { startsAt: '2027-02-09T23:30:00.000Z', place: 'The library' } })
  })

  it('is what whoever gets it from the API, or from a window, looks at before drawing it, for this meeting alone', async () => {
    const now = await screen(passed(putItem(goTo(held(), 'item:benches', doing), 'benches', {}, doing)))
    const sent = JSON.parse(JSON.stringify(now))
    expect(screenIn(sent, 'k7m2qp')).toEqual(now)
    expect(screenIn(sent, 'zzzzzz')).toBeUndefined()
    expect(screenIn({ ...sent, pile: [{ id: 'x' }] }, 'k7m2qp')).toBeUndefined()
    const { meeting, ...status } = sent
    expect(screenAnswered({ kind: 'Screen', metadata: { name: meeting }, status }, 'k7m2qp')).toEqual(now)
    expect(screenAnswered({ kind: 'Status', code: 404 }, 'k7m2qp')).toBeUndefined()
  })
})

describe('what is not on it', () => {
  /** Everything there could be to give away. */
  const full = async (): Promise<string> => {
    let now = goTo(held(garden({ items: [item('benches', 1, { notes: 'SECRET-NOTES', asideNote: 'SECRET-ASIDE', about: 'SECRET-WHY' }), item('gone', 2, { state: 'aside', title: 'SECRET-SET-ASIDE' }), item('back', 3, { state: 'withdrawn', title: 'SECRET-WITHDRAWN' })] })), 'item:benches', doing)
    now = { ...now, attendees: now.attendees.map((one) => (one.account === 'cleo' ? { ...one, status: 'excused', reason: 'SECRET-REASON' } : one)) }
    now = join(now, 'gia', 'online')
    now = write(now, { kind: 'main', title: 'SECRET-TITLE', words: 'SECRET-WORDS', mover: 'dan' }, doing)
    now = write(now, { kind: 'postpone', words: 'SECRET-OTHER', mover: 'finn' }, doing)
    return JSON.stringify(await screen(raise(now, 'eva', 'speak', doing)))
  }

  it.each([
    ['the secretary’s notes', 'SECRET-NOTES'],
    ['what somebody was told as something was set aside', 'SECRET-ASIDE'],
    ['why somebody is not there', 'SECRET-REASON'],
    ['what was set aside', 'SECRET-SET-ASIDE'],
    ['what was taken back', 'SECRET-WITHDRAWN'],
    ['what a motion that nobody has read is called', 'SECRET-TITLE'],
    ['what it says', 'SECRET-WORDS'],
    ['any other of those', 'SECRET-OTHER'],
    ['which kind that is', 'postpone'],
    ['anybody’s account', '"cleo"'],
    ['whoever’s it is by account', '"dan"'],
  ])('%s', async (_, secret) => {
    expect(await full()).not.toContain(secret)
  })

  it('that somebody says they are there, before their name was called', async () => {
    const now = JSON.parse(await full()) as Screen
    expect(now.roll.find(({ name }) => name === 'Gia B.')).toEqual({ name: 'Gia B.', status: 'waiting', votes: false, isCalled: false })
  })

  it('that somebody has a motion is, and no more', async () => {
    expect((JSON.parse(await full()) as Screen).hands).toEqual([{ name: 'Dan W.', kind: 'motion' }, { name: 'Finn L.', kind: 'motion' }, { name: 'Eva S.', kind: 'speak' }])
  })
})

describe('who waits to be called on', () => {
  it('is there once, in the order they raised a hand, with a motion where they have one', async () => {
    let now = raise(held(), 'dan', 'speak', doing)
    now = write(raise(now, 'eva', 'speak', doing), { kind: 'main', words: 'the organization buy a bell', mover: 'dan' }, doing)
    expect((await screen(now)).hands).toEqual([{ name: 'Dan W.', kind: 'motion' }, { name: 'Eva S.', kind: 'speak' }])
  })

  it('has not moved yet what they wrote', async () => {
    const now = write(goTo(held(), 'item:benches', doing), { kind: 'main', words: 'the organization buy a bell', mover: 'dan' }, doing)
    const around = { locale: 'en' as const, timeZone: 'America/New_York', names: new Map([['dan', 'Dan W.']]), dates: new Map(), body: 'membership' }
    expect(said((await writtenInWords(now, now.motions.at(-1)!, around)).reads)).toBe('Dan W. moves that the organization buy a bell.')
  })
})

describe('what somebody says to make what they wrote', () => {
  const around = { locale: 'en' as const, timeZone: 'America/New_York', names: new Map([['dan', 'Dan W.']]), dates: new Map(), body: 'membership' }
  const aloud = (now: Held, moved: Moved) => {
    const is = write(now, { ...moved, mover: 'dan' }, doing)
    return aloudInWords(is, is.motions.at(-1)!, around)
  }

  it('is a sentence of their own, whatever it is', async () => {
    const now = move(goTo(held(), 'item:benches', doing), { kind: 'main', words: 'the organization buy two benches.' })
    for (const kind of MOTION_KINDS) {
      if (kind === 'main') continue
      const says = await aloud(now, { kind, words: kind === 'amend' ? 'the organization buy three benches.' : null })
      expect(says, kind).toMatch(/^(?:I (?:move to|ask|object to|have a) |Point of order: )/)
      expect(says, kind).not.toMatch(/Dan W\.|somebody|moved/i)
    }
    expect(await aloud(now, { kind: 'amend', words: 'the organization buy three benches.' })).toBe('I move to change “two benches” to “three benches”.')
    expect(await aloud(now, { kind: 'amend', words: 'the organization buy two oak benches.' })).toBe('I move to add “oak” after “the organization buy two”.')
    expect(await aloud(now, { kind: 'postpone', until: 'next' })).toBe('I move to put it off until the next meeting.')
    expect(await aloud(now, { kind: 'point-of-order', words: 'nobody seconded it' })).toBe('Point of order: a rule is not kept. Nobody seconded it.')
  })

  it('has all of the motion where nothing is before the meeting to change', async () => {
    expect(await aloud(goTo(held(), 'item:benches', doing), { kind: 'amend', words: 'the organization buy three benches.' })).toBe('I move to change the words so that they are: “the organization buy three benches.”')
  })
})

describe('what a motion is called', () => {
  it.each([
    ['The bylaws let somebody vote once they have been…', 'Dan W. moved that the bylaws let somebody vote once they have been a member for one month.', false],
    ['New hoses', 'Dan W. moved that the organization allocate $60 to the purchase of two hoses.', true],
    [null, 'Dan W. moved that the organization buy a bell.', false],
  ])('%s', (title, words, more) => {
    expect(saysMore(title, words)).toBe(more)
  })
})

describe('a long list of names', () => {
  const names = Array.from({ length: 100 }, (_, nth) => nth)
  it('has the part with whoever is called now, and the last once everybody was', () => {
    expect([0, 33, 34, 99, -1].map((called) => namesAt(names, called, 45)).map(({ names: those, page, pages }) => [those[0], those.at(-1), page, pages])).toEqual([
      [0, 33, 0, 3],
      [0, 33, 0, 3],
      [34, 67, 1, 3],
      [68, 99, 2, 3],
      [68, 99, 2, 3],
    ])
  })
  it('is whole where there is room for all of them', () => {
    expect([namesAt(names, 99, Infinity), namesAt([], -1, 45)]).toEqual([{ names, page: 0, pages: 1 }, { names: [], page: 0, pages: 1 }])
  })
})

describe('work for the committees', () => {
  const [short, long] = ['Raking the leaves, in January', 'Keeping the front path clear of snow, in January and February']
  const work = (...those: string[][]) => crowdOfWork(those.map((tasks) => ({ tasks })))
  it('is as large as it can be with all of it in the room', () => {
    expect([work([short]), work(Array(7).fill(short)), work([short, short], [short, short])]).toEqual(['few', 'few', 'few'])
    expect([work(Array(9).fill(short)), work(Array(4).fill(short), Array(5).fill(short))]).toEqual(['some', 'some'])
    // A long one is two lines, and each committee's name takes room.
    expect([work(Array(9).fill(long)), work([long, long, short, short, short, short, short], [long]), work([short], [short], [short], [short])]).toEqual(['many', 'many', 'many'])
    expect(work(Array(12).fill(long), Array(12).fill(long))).toBe('most')
  })
  it('is smaller by what is said beside it', () => {
    expect(oneByOne(['raking the leaves', 'mending the pump'], 'en')).toBe('raking the leaves and mending the pump')
    expect(oneByOne(['raking the leaves, in January', 'mending the pump'], 'en')).toBe('raking the leaves, in January; mending the pump')
    expect(oneByOne(['raking the leaves, in January'], 'en')).toBe('raking the leaves, in January')
    const nothing = { apart: null, since: null, isAtOnce: false, item: { outcome: null, documents: 0, photos: 0 } }
    const four = 'Voted on by itself, right after this: raking the leaves, in January, keeping the front path clear of snow, in January and February, ordering the plants, in March, and mending the pump, in April.'
    expect(linesBesideWork(nothing)).toBe(0)
    expect(linesBesideWork({ ...nothing, apart: 'Voted on by itself, right after this: raking the leaves.' })).toBeCloseTo(1.6)
    // Three lines of what was taken out, one that it is voted on all at once, and one of what there is to read.
    const beside = linesBesideWork({ ...nothing, apart: four, isAtOnce: true, item: { ...nothing.item, documents: 1 } })
    expect(beside).toBeCloseTo(6.8)
    const tasks = Array(6).fill(short)
    expect([crowdOfWork([{ tasks }]), crowdOfWork([{ tasks }], 1.6), crowdOfWork([{ tasks }], 4), crowdOfWork([{ tasks }], beside)]).toEqual(['few', 'some', 'some', 'many'])
  })
})

describe('an agenda with what waits for it', () => {
  const lines = (count: number) => Array.from({ length: count }, () => ({ title: 'Two benches', section: 'New business', by: null })) as unknown as Screen['items']
  it('is one size, by all of what is there', () => {
    expect(crowdOfAgenda({ items: lines(6), asked: [] })).toBe('few')
    expect(crowdOfAgenda({ items: lines(6), asked: lines(2) })).toBe('some')
    expect(crowdOfAgenda({ items: lines(12), asked: lines(6) })).toBe('many')
    expect(crowdOfAgenda({ items: [], asked: lines(3) })).toBe('few')
  })
})

describe('a change to the documents', () => {
  const long = (nth: number, more = '') => `${nth}. ${'Every plot is kept by the member it was given to. '.repeat(5)}${more}`.trim()
  const read = (rows: Parameters<typeof lettersOf>[0]) => rows.map((row) => (row.type === 'changed' ? row.segments.map(({ type, text }) => (type === 'equal' ? text : type === 'deleted' ? `[-${text}-]` : `[+${text}+]`)).join('') : `${row.type}: ${row.text}`))
  const change = (before: string, after: string) => changeOf([{ title: 'Plots', before, after }])
  const paged = (before: string, after: string) => changePages(change(before, after)).map(({ rows }) => read(rows))
  const near = (before: string, after: string) => atOnce(change(before, after))?.map(({ rows }) => read(rows))

  it.each(Object.keys(changesAt()) as (keyof ReturnType<typeof changesAt>)[])('is there at once as long as there is room for it, and not with one letter more: %s', (kind) => {
    const all = changeOf(changesAt()[kind])
    expect(atOnce(all)).toEqual(all)
    expect(atOnce(changeOf(changesAt(1)[kind]))).toBeNull()
  })

  it('is only what is other in it, each under its heading', () => {
    expect(near('Paths\n\nThey are wide.\n\nWater\n\nIt is on.', 'Paths\n\nThey are wide.\n\nWater\n\nIt is off.')).toEqual([['equal: Water', 'It is [-on-][+off+].']])
    expect(near('One foot.\n\nTwo feet.\n\nThree feet.', 'One yard.\n\nTwo feet.\n\nThree yards.')).toEqual([['One [-foot-][+yard+].', 'Three [-feet-][+yards+].']])
    expect(near('', 'One.\n\nTwo.')).toEqual([['inserted: One.', 'inserted: Two.']])
    expect(change('One.', 'One.')).toEqual([])
  })

  it('has of a paragraph that is too long the sentences that are other, each with those beside it', () => {
    const sentences = Array.from({ length: 12 }, (_, nth) => `Sentence ${nth} says that a plot is kept by one member.`)
    const after = sentences.map((one, nth) => (nth === 1 || nth === 9 ? one.replace('one member', 'two members') : one)).join(' ')
    const those = [
      'Sentence 0 says that a plot is kept by one member. Sentence 1 says that a plot is kept by [-one member-][+two members+]. Sentence 2 says that a plot is kept by one member. … Sentence 8 says that a plot is kept by one member. Sentence 9 says that a plot is kept by [-one member-][+two members+]. Sentence 10 says that a plot is kept by one member. …',
    ]
    expect([near(sentences.join(' '), after), paged(sentences.join(' '), after)]).toEqual([[those], [those]])
  })

  it('is in pages that the secretary turns where it is long, and no more is on one than can be read across a room', () => {
    const text = (more: (nth: number) => string) => Array.from({ length: 20 }, (_, nth) => `Section ${nth}\n\n${long(nth, more(nth))}`).join('\n\n')
    const [before, after] = [text(() => ''), text((nth) => (nth === 2 || nth === 9 || nth === 17 ? 'And by nobody else.' : ''))]
    expect(near(before, after)).toBeUndefined()
    const pages = changePages(change(before, after))
    expect(pages.map(({ rows }) => rows.map((row) => rowText(row).slice(0, 10)))).toEqual([['Section 2', '2. Every p'], ['Section 9', '9. Every p'], ['Section 17', '17. Every ']])
    for (const { rows } of pages) expect(rows[1].type === 'changed' && rows[1].segments.at(-1)).toMatchObject({ type: 'inserted', text: expect.stringContaining('And by nobody else.') })
  })

  it('goes on over as many pages as a long new paragraph takes, each with something of it', () => {
    const sentences = Array.from({ length: 20 }, (_, nth) => `Sentence ${nth} says that a plot is kept by one member.`)
    const pages = changePages(change('Old.', `Old.\n\n${sentences.join(' ')}`))
    expect(pages.length).toBe(3)
    for (const { rows } of pages) expect(lettersOf(rows)).toBeLessThanOrEqual(390)
    expect(pages.map(({ rows }) => rowText(rows[0])).join('')).toMatch(/^Sentence 0 .*…… Sentence .*Sentence 19 says that a plot is kept by one member\.$/)
  })

  it('has what goes and what comes in its place together, also at the end of a sentence', () => {
    const [[line]] = near(`${'A plot is kept by one member. '.repeat(14)}It is given up after one month. It is then free.`, `${'A plot is kept by one member. '.repeat(14)}It is given up after two weeks. It is then free.`)!
    expect(line).toBe('… A plot is kept by one member. It is given up after [-one month-][+two weeks+]. It is then free.')
  })

  it('is at none of its pages before the secretary turns to one, and never past the last', async () => {
    const texts = changesAt(1)['a paragraph that goes']
    const at = async (page?: number, those = texts) => {
      const plots = item('plots', 1, { kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes' })
      const now = goTo(held(garden({ items: [plots] })), 'item:plots', doing)
      return (await screen(page === undefined ? now : show(now, { page }), { change: { texts: those, version: 'sha256-one', effectiveOn: null } })).up!
    }
    const { pages } = pagesOf(await at())
    expect(await Promise.all([undefined, 1, 99].map(async (page) => pagesOf(await at(page)).page))).toEqual([null, 0, pages - 1])
    const up = await at()
    expect([turnedTo(up, null), turnedTo(up, 0), turnedTo(up, 1)]).toEqual([0, 1, 2])
    const short = await at(undefined, changesAt()['two texts'])
    expect([pagesOf(short), turnedTo(short, 0)]).toEqual([{ page: 0, pages: 1 }, 0])
  })

  it('is beside the count where that leaves room for it', () => {
    expect(atOnceWithCount(change('A plot is 100 square feet.', 'A plot is 80 square feet.'))).toHaveLength(1)
    expect(atOnceWithCount(changeOf(changesAt()['two texts']))).toBeNull()
  })

  it('is of a motion all of it, but where that is too long to be read across a room', () => {
    const short = { before: 'the organization have benches.', after: 'the organization have three benches.' }
    expect(read(amendedRows(short))).toEqual(['the organization have [+three +]benches.'])
    const many = { before: 'It is kept by one member. '.repeat(30).trim(), after: `${'It is kept by one member. '.repeat(29)}It is kept by two members.` }
    expect(read(amendedRows(many))).toEqual(['… It is kept by one member. It is kept by [-one member-][+two members+].'])
    expect(lettersOf(amendedRows(many, { isWhole: true }))).toBeGreaterThan(700)
  })
})
