import { describe, expect, it } from 'vitest'
import type { Offered } from '@fairgarden/meetings/lib/ballots/offered'
import type { FromYear } from '@fairgarden/meetings/lib/year/kinds'
import { linesIn, type YearLine } from '@fairgarden/meetings/lib/year/business'
import { isCalledAs, isCalledLike } from '@fairgarden/meetings/lib/year/called'
import { calledIn, monthsAhead, monthsUpTo, planOf, type Around, type OnIt, type Plan, type Wanted } from '@fairgarden/meetings/lib/year/planning'
import { COMPOST_YEAR, EXECUTIVE_YEAR, MEMBERS_YEAR } from './helpers/year'

/** Which line of the year is on which agenda: worked out from what there is, with nothing read or written. */

const NAMES: Record<string, string> = { 'position:treasurer': 'Treasurer', 'committee:tool': 'Tool Committee', 'committee:compost': 'Compost Committee' }
const members = linesIn({ business: MEMBERS_YEAR })
const plan = (more: Partial<Around>): Plan[] => planOf({ lines: members, meetings: [], items: [], offered: new Map(), between: new Map(), handed: new Map(), nameOf: (ref) => NAMES[ref] ?? ref, isOne: (one, other) => one === other, betweenIs: (since) => `What was done since ${since}`, ...more })
const open = (day: string) => ({ code: day, day, isOpen: true })
const held = (day: string) => ({ code: day, day, isOpen: false })
/** What a plan brings, by what it is called. */
const brought = ([one]: Plan[]) => one.bring.map(({ title }) => title)
const workOf = ([one]: Plan[]) => (one.work?.work ?? []).flatMap(({ committee, tasks }) => tasks.map(({ title, due }) => `${committee}: ${title}, ${(due as { month: string }).month}`))
/** An item, as one that was brought is on its agenda. */
const on = (meeting: string, one: Partial<OnIt> & { year?: FromYear | null }): OnIt => ({ id: `${meeting}/${one.title}`, meeting, fromItem: null, goneByItself: false, kind: 'motion', state: 'on', title: null, reporter: null, outcome: null, year: null, work: null, effect: null, isTouched: false, ...one })
const kept = (meeting: string, { kind, title, reporter, effect, year }: Wanted, more: Partial<OnIt> = {}): OnIt => on(meeting, { kind, title, reporter, effect, year, ...more })
const line = (more: Partial<YearLine>): YearLine => ({ routine: 'one', line: 'one', title: 'One', as: 'motion', years: 1, months: ['march'], isMembers: false, isStanding: false, ...more })

describe('the lines of a year', () => {
  it('take what they don’t know as something to talk about, and leave out what has no month', () => {
    expect(linesIn({ business: [{ routine: 'a', id: 'a', title: 'A', as: 'a-dance', months: ['march'] }, { routine: 'b', id: 'b', title: 'B', as: 'motion' }, null, 7] })).toEqual([{ routine: 'a', line: 'a', title: 'A', as: 'discussion', years: 1, months: ['march'], isMembers: false, isStanding: false }])
  })
  it('are none where there is no answer to read', () => {
    expect([linesIn(undefined), linesIn({}), linesIn({ business: 'no' })]).toEqual([[], [], []])
  })
  it('lead only to a page of the service that has the documents', () => {
    const path = (path: string) => linesIn({ business: [{ ...MEMBERS_YEAR[0], policy: { title: 'X', path } }] })[0].policy
    expect([path('/policies/x'), path('//elsewhere.org'), path('https://elsewhere.org')]).toEqual([{ title: 'X', path: '/policies/x' }, undefined, undefined])
  })
})

describe('the months a meeting is for', () => {
  it('are its own, and those since the last one', () => {
    expect([monthsUpTo('2027-03-08', '2026-10-12'), monthsUpTo('2027-04-12', '2027-03-08'), monthsUpTo('2027-04-12', undefined)]).toEqual([['2026-11', '2026-12', '2027-01', '2027-02', '2027-03'], ['2027-04'], ['2027-04']])
  })
  it('and of what is to be done, those until the next one', () => {
    expect([monthsAhead('2026-10-12', '2027-03-08'), monthsAhead('2027-04-12', '2027-05-10'), monthsAhead('2027-04-12', undefined)]).toEqual([['2026-11', '2026-12', '2027-01', '2027-02', '2027-03'], ['2027-05'], ['2027-05']])
  })
})

describe('what a meeting has by the year', () => {
  it('is what its month brings, with who brings it, and where that is written', () => {
    const money = on('2027-08-09', { kind: 'report', title: 'The treasurer’s report', outcome: 'done', year: { routine: 'money', line: 'money', as: 'report', months: ['2027-08'] } })
    const [{ bring }] = plan({ meetings: [held('2027-08-09'), open('2027-09-13')], items: [money], next: '2027-10-11' })
    expect(bring.map(({ kind, title, reporter, year }) => [kind, title, reporter, year.as, year.from?.name])).toEqual([
      ['report', 'Nominations for the officers', null, 'nominations', undefined],
      ['motion', 'The fall projects', null, 'motion', 'Tool Committee'],
    ])
    expect(bring[1].year).toMatchObject({ routine: 'fall-projects', line: 'fall-projects', months: ['2027-09'], policy: { title: 'The garden’s year', path: '/policies/the-gardens-year' } })
  })
  it('has what nobody met for since the last one, once', () => {
    const every = [line({ title: 'The report', as: 'report', months: ['november', 'february', 'march'] })]
    const [{ bring }] = plan({ lines: every, meetings: [held('2026-10-12'), open('2027-03-08')] })
    expect(bring.map(({ title, year }) => [title, year.months])).toEqual([['The report', ['2026-11', '2027-02', '2027-03']]])
  })
  it('isn’t brought again once it is there, was dealt with, or was carried over', () => {
    const meetings = [held('2027-08-09'), open('2027-09-13'), open('2027-10-11')]
    const [first] = plan({ meetings })
    const items = first.bring.map((one) => kept('2027-09-13', one))
    expect(plan({ meetings, items })[0]).toMatchObject({ bring: [], drop: [] })
    const over = [held('2027-08-09'), held('2027-09-13'), open('2027-09-27')]
    expect(plan({ meetings: over, items })[0].bring).toEqual([])
  })
  it('isn’t put back for a month in which whoever keeps the agenda took it off, and comes again the year after', () => {
    const [{ bring }] = plan({ meetings: [open('2027-03-08')] })
    const items = [kept('2027-03-08', bring[0], { state: 'aside', isTouched: true })]
    expect(brought(plan({ meetings: [open('2027-03-08')], items }))).toEqual([])
    expect(brought(plan({ meetings: [held('2028-02-14'), open('2028-03-13')], items }))).toEqual(['The annual budget'])
  })
  it('changes with the documents, and what somebody changed stays', () => {
    const meetings = [open('2027-03-08')]
    const [{ bring }] = plan({ meetings })
    const items = [kept('2027-03-08', bring[0])]
    const other = members.map((one) => (one.line === 'budget' ? { ...one, title: 'Next year’s budget' } : one))
    expect(plan({ meetings, items, lines: other })[0].change.map(({ to }) => to.title)).toEqual(['Next year’s budget'])
    expect(plan({ meetings, items, lines: [] })[0].drop.map(({ title }) => title)).toEqual(['The annual budget'])
    const touched = [{ ...items[0], isTouched: true }]
    expect(plan({ meetings, items: touched, lines: [] })[0]).toMatchObject({ bring: [], change: [], drop: [] })
    expect(plan({ meetings, items: touched, lines: other })[0]).toMatchObject({ bring: [], change: [], drop: [] })
  })
  it('is another meeting’s where that is held in its month', () => {
    const items = plan({ meetings: [open('2027-10-11')], lines: [line({ title: 'The photo', months: ['september'] })] })
    expect(brought(items)).toEqual([])
    expect(brought(plan({ meetings: [held('2027-08-09'), open('2027-10-11')], lines: [line({ title: 'The photo', months: ['september'] })] }))).toEqual(['The photo'])
  })
  it('comes every two years where the documents say so, by the year it was for', () => {
    const lines = [line({ years: 2 })]
    const [{ bring }] = plan({ lines, meetings: [open('2027-03-08')] })
    // It was for March, and only reached in May.
    const items = [kept('2027-05-10', bring[0], { outcome: 'adopted' })]
    expect(brought(plan({ lines, items, meetings: [held('2027-05-10'), held('2028-02-14'), open('2028-03-13')] }))).toEqual([])
    expect(brought(plan({ lines, items, meetings: [held('2027-05-10'), held('2029-02-12'), open('2029-03-12')] }))).toEqual(['One'])
    // Taken off isn't dealt with.
    const off = [kept('2027-03-08', bring[0], { state: 'aside' })]
    expect(brought(plan({ lines, items: off, meetings: [held('2027-03-08'), held('2028-02-14'), open('2028-03-13')] }))).toEqual(['One'])
  })
})

describe('something to do every few years', () => {
  it('goes to a committee in those years alone, also where a meeting before didn’t get to it', () => {
    const lines = [line({ as: 'task', title: 'Painting the shed', years: 3, months: ['april'], to: 'committee:tool' })]
    const sent = plan({ lines, meetings: [open('2027-03-08')], next: '2027-04-12' })[0].work!.work
    const at = (outcome: OnIt['outcome']) => [on('2027-03-08', { work: sent, outcome, year: { routine: '', line: 'work', months: [], as: 'task' } })]
    const next = (day: string, outcome: OnIt['outcome'] = 'adopted') => workOf(plan({ lines, items: at(outcome), meetings: [held('2027-03-08'), open(day)], next: `${day.slice(0, 5)}04-20` }))
    expect([next('2028-03-13'), next('2030-03-11'), next('2028-03-13', 'unreached')]).toEqual([[], ['Tool Committee: Painting the shed, 2030-04'], ['Tool Committee: Painting the shed, 2028-04']])
  })
})

describe('what somebody put there already', () => {
  const meetings = [open('2027-03-08')]
  it('is the same where it is called the same, whatever kind it is', () => {
    const draft = on('2027-03-08', { kind: 'amendment', title: 'Annual budget' })
    const [one] = plan({ meetings, items: [draft] })
    expect([one.tie.map(({ id }) => id), one.bring]).toEqual([[draft.id], []])
  })
  it('is asked about where it could be', () => {
    const items = [on('2027-03-08', { title: 'Budget for 2027' })]
    const [{ bring, tie }] = plan({ meetings, items })
    expect([tie, bring[0].year.like]).toEqual([[], items[0].id])
    // They said that it is another.
    const there = kept('2027-03-08', { ...bring[0], year: { ...bring[0].year, like: undefined, not: [items[0].id] } })
    expect(plan({ meetings, items: [...items, there] })[0].change[0].to.year.like).toBeUndefined()
  })
  it('goes by the words that tell something', () => {
    expect([isCalledAs('The Annual budget', 'annual budget'), isCalledAs('Budget', 'annual budget'), isCalledLike('Budget for 2027', 'The annual budget'), isCalledLike('Fall project: the pond', 'The fall projects'), isCalledLike('The treasurer’s report', 'The secretary’s report'), isCalledLike('A planting day in the spring', 'The spring projects')]).toEqual([true, false, true, true, false, false])
  })
})

describe('an election', () => {
  const meetings = [open('2027-10-11')]
  const up = (...titles: string[]): Offered[] => titles.map((title) => ({ position: { id: title.toLowerCase(), title, on: ['officers'], count: 1 }, ends: [], empty: 1 }) as unknown as Offered)
  it('is one for each position that is up', () => {
    const [{ bring }] = plan({ meetings, offered: new Map([['2027-10-11', up('President', 'Treasurer')]]) })
    expect(bring.filter(({ kind }) => kind === 'election').map((one) => [one.title, calledIn(one), one.year.position])).toEqual([[null, 'President', 'president'], [null, 'Treasurer', 'treasurer']])
  })
  it('is the one that is there', () => {
    const [{ bring: [president] }] = plan({ meetings, offered: new Map([['2027-10-11', up('President')]]), lines: members.filter(({ as }) => as === 'election') })
    const theirs = { ...kept('2027-10-11', president), year: null }
    const [{ bring, tie }] = plan({ meetings, items: [theirs], offered: new Map([['2027-10-11', up('President', 'Treasurer')]]), lines: members.filter(({ as }) => as === 'election') })
    expect([bring.map(calledIn), tie.map(({ id }) => id)]).toEqual([['Treasurer'], [theirs.id]])
  })
  it('stays as it is while nobody can tell who is up, and is something to talk about where there is none yet', () => {
    const lines = members.filter(({ as }) => as === 'election')
    const [{ bring: [president] }] = plan({ meetings, lines, offered: new Map([['2027-10-11', up('President')]]) })
    expect(plan({ meetings, lines, items: [kept('2027-10-11', president)] })[0]).toMatchObject({ bring: [], drop: [] })
    expect(plan({ meetings, lines })[0].bring.map(({ kind, title }) => [kind, title])).toEqual([['report', 'The election of the officers']])
  })
})

describe('what committees are to do', () => {
  /** Without what is to be done in the month that the first meeting is in. */
  const lines = members.filter((one) => one.line !== 'plant-order')
  it('goes to them at the last meeting before its month, and before a long time without one, all of it', () => {
    expect(workOf(plan({ lines, meetings: [open('2027-03-08')], next: '2027-04-12' }))).toEqual(['Compost Committee: Cleaning the shed, 2027-04'])
    expect(workOf(plan({ meetings: [open('2026-10-12')], next: '2027-03-08' }))).toEqual([
      'Compost Committee: Bringing the potted plants in, 2026-11',
      'Compost Committee: Cleaning the shed roof, 2026-12',
      'Compost Committee: Raking the leaves, 2027-01',
      'Compost Committee: Trimming back the grapevines, 2027-02',
      'Compost Committee: Ordering the plants, 2027-03',
      'Tool Committee: Putting up the decorations, 2026-11',
    ])
  })
  it('is for its own month as well, where nobody was asked before, and for one that is over only where the meeting was to be sooner', () => {
    const both = ['Compost Committee: Ordering the plants, 2027-03', 'Compost Committee: Cleaning the shed, 2027-04']
    const first = plan({ meetings: [open('2027-03-08')], next: '2027-04-12' })
    expect(workOf(first)).toEqual(both)
    const before = [held('2026-10-12')]
    expect(workOf(plan({ meetings: [...before, open('2027-03-08')], next: '2027-04-12' }))).toEqual(both)
    const there = on('2027-03-08', { work: first[0].work!.work, year: { routine: '', line: 'work', months: [], as: 'task' } })
    const moved = { code: '2027-03-08', day: '2027-05-10', isOpen: true }
    expect(workOf(plan({ meetings: [...before, moved], items: [there], next: '2027-06-14' }))).toEqual([...both, 'Compost Committee: Planting the beds, 2027-05'])
  })
  it('is one thing in several months, and goes again only for those that nobody had', () => {
    const lines = [line({ as: 'task', title: 'Clearing the snow', months: ['december', 'january', 'february'], to: 'committee:tool' })]
    const [{ work }] = plan({ lines, meetings: [open('2026-10-12')], next: '2027-02-08' })
    expect(work!.work).toMatchObject([{ committee: 'Tool Committee', tasks: [{ title: 'Clearing the snow', due: { month: '2027-02', also: ['2026-12', '2027-01'] }, year: { months: ['2026-12', '2027-01', '2027-02'] } }] }])
    const year: FromYear = { routine: '', line: 'work', months: [], as: 'task' }
    const there = on('2026-10-12', { work: work!.work, year })
    const again = { lines, items: [there], meetings: [open('2026-10-12')] }
    expect(plan({ ...again, next: '2027-02-08' })[0].work).toBeUndefined()
    // The next one is sooner by now: it is as long as that is.
    expect(plan({ ...again, next: '2027-01-11' })[0].work!.work).toMatchObject([{ tasks: [{ due: { month: '2027-01', also: ['2026-12'] } }] }])
  })
  it('isn’t sent twice, and what was taken off of it isn’t put back', () => {
    const meetings = [open('2027-03-08')]
    const work = plan({ lines, meetings, next: '2027-04-12' })[0].work!.work
    const year: FromYear = { routine: '', line: 'work', months: [], as: 'task' }
    const there = on('2027-03-08', { work, year })
    expect(plan({ lines, meetings, next: '2027-04-12', items: [there] })[0].work).toBeUndefined()
    const later = { lines, meetings: [held('2027-03-08'), open('2027-03-22')], next: '2027-04-12' }
    expect(plan({ ...later, items: [there] })[0].work).toBeUndefined()
    // One that didn't get to it asked nobody.
    expect(workOf(plan({ ...later, items: [{ ...there, outcome: 'unreached' }] }))).toEqual(['Compost Committee: Cleaning the shed, 2027-04'])
    const off = on('2027-03-08', { work: [], state: 'aside', year: { ...year, off: [{ ...work[0].tasks[0].year!, title: 'Cleaning the shed', why: 'It is done' }] } })
    expect(plan({ lines, meetings, next: '2027-04-12', items: [off] })[0].work).toBeUndefined()
  })
  it('stays with whom somebody gave it to, and goes with what they wrote', () => {
    const meetings = [open('2027-03-08')]
    const [{ work }] = plan({ lines, meetings, next: '2027-04-12' })
    const [task] = work!.work[0].tasks
    const theirs = { id: 'x', title: 'Painting the gate', due: null }
    const year: FromYear = { routine: '', line: 'work', months: [], as: 'task' }
    const moved = on('2027-03-08', { year, work: [{ committee: 'Tool Committee', tasks: [task, theirs] }] })
    expect(plan({ lines, meetings, next: '2027-04-12', items: [moved] })[0].work).toBeUndefined()
    // The documents don't have it any more: what is somebody's stays.
    const asItWas = on('2027-03-08', { year, work: [{ committee: 'Compost Committee', tasks: [task, theirs] }] })
    expect(plan({ meetings, next: '2027-04-12', items: [asItWas], lines: [] })[0].work!.work).toEqual([{ committee: 'Compost Committee', tasks: [theirs] }])
  })
  it('isn’t there twice where somebody typed in the same', () => {
    const meetings = [open('2027-03-08')]
    const typed = on('2027-03-08', { work: [{ committee: 'Compost Committee', tasks: [{ id: 'x', title: 'cleaning the shed', due: { month: '2027-04' } }] }] })
    const { work } = plan({ lines, meetings, next: '2027-04-12', items: [typed] })[0].work!
    expect(work[0].tasks.map(({ id, title, year }) => [id, title, year?.line])).toEqual([['x', 'cleaning the shed', 'shed']])
  })
  it('has nobody where the documents name none', () => {
    const [{ work }] = plan({ meetings: [open('2027-03-08')], next: '2027-04-12', lines: [line({ as: 'task', months: ['april'] })] })
    expect(work!.work).toMatchObject([{ committee: '', tasks: [{ title: 'One' }] }])
  })
  it('is a motion by itself where the documents have words for it', () => {
    const lines = [line({ as: 'task', months: ['april'], to: 'committee:tool', motion: 'the gate be painted green' })]
    const [one] = plan({ meetings: [open('2027-03-08')], next: '2027-04-12', lines })
    expect([one.work, one.bring.map(({ motion, work }) => [motion, work?.[0].committee])]).toEqual([undefined, [['the gate be painted green', 'Tool Committee']]])
  })
  it('is on their own agenda where nobody votes on it, once', () => {
    const lines = linesIn({ business: COMPOST_YEAR })
    const meetings = [open('2027-02-16')]
    const [{ bring }] = plan({ lines, meetings, next: '2027-03-16' })
    expect(bring.map(({ kind, title, year }) => [kind, title, year.as, year.months])).toEqual([['report', 'Asking for the hydrant permit', 'task', ['2027-03']]])
    expect(plan({ lines, meetings, next: '2027-03-16', items: [kept('2027-02-16', bring[0])] })[0]).toMatchObject({ bring: [], drop: [] })
  })
})

describe('what is done while the members don’t meet', () => {
  it('is the executive committee’s, and said to be the members’', () => {
    const [{ bring }] = plan({ lines: linesIn({ business: EXECUTIVE_YEAR }), meetings: [open('2027-02-22')] })
    expect(bring.map(({ kind, title, reporter, year }) => [kind, title, reporter, year.isMembers])).toEqual([['report', 'The treasurer’s report', 'Treasurer', true]])
  })
  it('is one item at their next meeting, and none where there was nothing', () => {
    const did = [{ title: 'The treasurer’s report', day: '2027-02-22', meeting: 'abc' }]
    const meetings = [held('2026-10-12'), open('2027-03-08')]
    const between = (those: typeof did) => new Map([['2027-03-08', { since: '2026-10-12', did: those }]])
    expect(plan({ lines: [], meetings, between: between(did) })[0].bring).toMatchObject([{ kind: 'report', title: 'What was done since 2026-10-12', year: { as: 'between', did } }])
    expect(plan({ lines: [], meetings, between: between([]) })[0].bring).toEqual([])
  })
})
