import { getTableColumns } from 'drizzle-orm'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { lookOver } from '@fairgarden/meetings/lib/ballots/telling'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import { wereElected } from '@fairgarden/meetings/lib/live/electing'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { recordBefore, takeSummary } from '@fairgarden/meetings/lib/live/holding'
import type { InRecord } from '@fairgarden/meetings/lib/live/kinds'
import { ballotsOf, putMotionRight, putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { putIn } from '@fairgarden/meetings/lib/minutes/keeping'
import { COLUMNS, FIELDS, STAYS, type SeenOrFollows } from '@fairgarden/meetings/lib/minutes/what-is-seen'
import { allTogether } from '@fairgarden/meetings/lib/minutes/worked-out'
import { withTimes } from '@fairgarden/meetings/lib/referrals/said'
import * as schema from '@fairgarden/meetings/lib/schema'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { garden, item } from './helpers/held'
import { election, useMeetings, ZONE } from './helpers/meeting'
import { ben, dan } from './helpers/people'
import { putElectionsVoteRight } from './helpers/put-right'

/** What of a record is put right by hand, and what follows from that: the table of `what-is-seen.ts`, gone through. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})

const { neighbors, siteOf, plannedOf, inSession, begun, noticed, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (whose = 'usual'))

const hoses: Filled = {
  from: 'buy',
  words: 'the organization allocate [how much] to the purchase of [what].',
  blanks: [
    { name: 'how much', kind: 'money', canWait: true, is: { money: 80, currency: 'USD' }, waits: null },
    { name: 'what', kind: 'words', canWait: true, is: { words: 'hoses' }, waits: null },
  ],
}
const JOINS = { title: 'Tool Committee', motion: 'Finn L. join the Tool Committee.', mover: 'eva', effect: { what: 'committee', how: 'joined', committee: { id: 'tool', name: 'Tool Committee' }, who: [{ account: 'finn', name: 'Finn L.' }] } } as unknown as Partial<Written>
/** Everything there is a kind of, on one agenda. */
const ALL: Partial<Written>[] = [
  { title: 'Hoses', filled: hoses, mover: 'eva' },
  { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' },
  { title: 'Gate', motion: 'the gate be painted.', mover: 'dan' },
  JOINS,
  { kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes' },
  election({ id: 'secretary', title: 'Secretary' }),
  election({ id: 'director', title: 'Director' }, { sits: ['board'], seats: 2 }),
  election({ id: 'greeter', title: 'Greeter' }),
]
type Its = Awaited<ReturnType<typeof noticed>>

const votes = async (its: Pick<Its, 'press' | 'code'>, on: string, method: 'counted' | 'voice' | 'ballot', count: [string, string] | null, adopted: 'yes' | 'no') => {
  await its.press('step', { step: `item:${on}` })
  const motion = topOf((await its.press('put', { item: on })).motions)!.id
  await its.press('second', { motion }).catch(() => undefined)
  if (method === 'ballot') {
    const { id } = (await its.press('open-ballot', { method: 'paper', motion, 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })).ballots.at(-1)!
    await its.press('count-ballot', { ballot: id, ballots: '6', blank: '0', 'not-counted': '0', 'votes-yes': count![0], 'votes-no': count![1] })
    await its.press('declare-ballot', { ballot: id, adopted })
  } else {
    await its.press('put-to-vote', { motion, method })
    await its.press('decide', { motion, adopted, ...(count ? { for: count[0], against: count[1] } : {}) })
  }
  return motion
}
const elects = async (its: Pick<Its, 'press' | 'code'>, on: string, count: Record<string, number>, seats = 1) => {
  await its.press('step', { step: `item:${on}` })
  await its.press('ask-names', { item: on })
  for (const candidate of Object.keys(count)) await its.press('nominate', { item: on, candidate })
  for (const { id, election: of } of (await now(its.code)).candidates) if (of === on) await its.press('stands', { candidate: id })
  await its.press('close-names', { item: on })
  const all = Object.values(count).reduce((sum, one) => sum + one, 0)
  if (all === 0) return void (await its.press('declare-alone', { item: on }))
  const ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })).ballots.at(-1)!
  await its.press('count-ballot', { ballot: ballot.id, ballots: String(Math.ceil(all / seats)), blank: '0', 'not-counted': '0', ...Object.fromEntries(ballot.choices.map(({ id, name }) => [`votes-${id}`, String(count[name])])) })
  await its.press('declare-ballot', { ballot: ballot.id })
}
/** The meeting with all of them, over, and everybody was sent its minutes. */
const held = async (): Promise<Its & { motions: string[] }> => {
  const today = wallAt(new Date(), ZONE).day
  Object.assign(neighbors.drafts.get('plot-sizes')!, { bylaws: true, heldTo: ['bylaws'], noticedOn: addDays(today, -10), voteFrom: addDays(today, 4) })
  const its = await noticed(...ALL)
  const [buys, benches, gate, joins, plots, secretary, directors, greeter] = its.ids
  const motions = [
    await votes(its, buys, 'counted', ['5', '1'], 'yes'),
    await votes(its, benches, 'ballot', ['4', '2'], 'yes'),
    await votes(its, gate, 'voice', null, 'yes'),
    await votes(its, joins, 'counted', ['3', '3'], 'no'),
    await votes(its, plots, 'counted', ['3', '3'], 'no'),
  ]
  await elects(its, secretary, { 'Dan W.': 4, 'Eva S.': 2 })
  await elects(its, directors, { 'Dan W.': 5, 'Eva S.': 4, 'Finn L.': 3 }, 2)
  await elects(its, greeter, { 'Finn L.': 0 })
  await overAndSent(its)
  return { ...its, motions }
}
const box = (is: Held, on: string, count: Record<string, number>) => {
  const ballot = ballotsOf(is, on).at(-1)!
  return Object.fromEntries(ballot.choices.map(({ id, name }) => [`votes ${ballot.id} ${id}`, String(count[name])]))
}

/** What of each table is other, by its columns. */
const changedIn = (was: Held, is: Held): Map<string, Set<string>> => {
  const { counts, votes: rolls, meeting, ...tables } = recordBefore(was, is)
  const all = new Map(Object.entries(tables).map(([table, rows]) => [table, new Set(Object.values(rows as Record<string, object | null>).flatMap((row) => Object.keys(row ?? {})))]))
  for (const [table, rows] of [['counts', counts], ['votes', rolls]] as const) all.set(table, new Set(Object.keys(rows ?? {}).length > 0 ? [NAMES[table]] : []))
  return all.set('meeting', new Set(Object.keys(meeting ?? {})))
}
/** Of what everybody answered at the roll, there is one column that can be other. */
const NAMES = { counts: 'votes', votes: 'answer' } as const
const seen = new Map<string, Set<string>>()
const note = (was: Held, is: Held) => {
  for (const [table, columns] of changedIn(was, is)) {
    expect([...columns].filter((one) => !Object.hasOwn(COLUMNS[table as keyof typeof COLUMNS], one)), table).toEqual([])
    seen.set(table, new Set([...(seen.get(table) ?? []), ...columns]))
  }
}

describe('a correction changes what somebody saw, and what follows from that', () => {
  it.each(['membership', 'executive'] as const)('and nothing else, as the minutes are approved by the %s', async (body) => {
    const its = await held()
    const before = await now(its.code)
    const [buys, benches, gate, joins, plots] = its.motions
    const [, , , , , secretary, directors, greeter] = its.ids
    const { correct, approve, over } = await approving(its.code, body)
    const words = 'the organization allocate $85 to the purchase of hoses.'
    await correct(buys, { mover: 'Dan W.', words, for: '2', against: '4' })
    await correct(benches, { mover: 'Dan W.', words: 'the organization have two benches.', for: '2', against: '4' })
    await correct(gate, { mover: 'Hal D.', words: 'the gates be painted.', outcome: 'withdrawn' })
    await correct(joins, { mover: 'Eva S.', words: 'Finn L. join the Tool Committee.', for: '4', against: '2' })
    await correct(plots, { mover: '', for: '6', against: '0' })
    await correct(secretary, box(before, secretary, { 'Dan W.': 2, 'Eva S.': 3 }))
    await correct(directors, box(before, directors, { 'Dan W.': 5, 'Eva S.': 2, 'Finn L.': 5 }))
    await correct(greeter, { elected: [] })
    const there = before.attendees.filter((one) => wasThere(one) && one.name !== 'Cleo M.').map(({ id }) => id)
    await correct('people', { there, besides: 'Hal D.', 'besides-votes': 'no' })
    await approve()
    const after = await now(its.code)
    note(before, after)
    // By the votes, whatever came of it before.
    expect(after.motions.map(({ outcome }) => outcome)).toEqual(['lost', 'lost', 'withdrawn', 'adopted', 'not-yet'])
    expect(its.ids.slice(0, 5).map((id) => after.items.find((one) => one.id === id)!.outcome)).toEqual(['lost', 'lost', 'withdrawn', 'adopted', 'not-yet'])
    const names = (on: string) => wereElected(after, on).map(({ name }) => name).sort()
    expect([names(secretary), names(directors), names(greeter)]).toEqual([['Eva S.'], ['Dan W.', 'Finn L.'], []])
    // How many took part in a vote was counted as they voted.
    expect(after.motions.map(({ takingPart }) => takingPart)).toEqual(before.motions.map(({ takingPart }) => takingPart))
    // What id and Members are told is of the record as it is by now.
    await over()
    const told = (await lookOver(site, its.code)).all.map(({ spec }) => spec)
    expect(told.filter(({ what }) => what === 'position')).toMatchObject([{ takesOffice: [{ account: 'eva' }] }, { takesOffice: expect.arrayContaining([expect.objectContaining({ account: 'dan' }), expect.objectContaining({ account: 'finn' })]) }])
    expect(told.filter(({ what }) => what !== 'position')).toMatchObject([{ joined: [{ account: { account: 'finn' } }] }])
  })

  it('also of what a committee decided by itself, and whom it elected', async () => {
    whose = undefined
    const head = election({ id: 'tool-head', title: 'Tool Committee Head' }, { sits: ['committee:tool'] })
    const its = await inSession(await plannedOf('committee:tool', dan, head))
    await elects(its, its.ids[0], { 'Dan W.': 2, 'Eva S.': 0 })
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    const before = await now(its.code)
    const right = (count: Record<string, number>) => putElectionsVoteRight(site, its.code, dan, { election: its.ids[0], about: 'It', why: 'It was counted wrong.' }, (record) => ({ votes: Object.fromEntries(Object.entries(box(record, its.ids[0], count)).map(([name, many]) => [name.slice('votes '.length), Number(many)])) }))
    await right({ 'Dan W.': 1, 'Eva S.': 1 })
    const tied = await now(its.code)
    note(before, tied)
    expect(wereElected(tied, its.ids[0])).toEqual([])
    await right({ 'Dan W.': 0, 'Eva S.': 2 })
    expect(wereElected(await now(its.code), its.ids[0]).map(({ name }) => name)).toEqual(['Eva S.'])
  })

  it('also of what each answered as the roll was called, and of what the minutes say besides', async () => {
    const its = await begun({ title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' })
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
    await its.press('second', { motion })
    const { attendees } = await its.press('put-to-vote', { motion, method: 'roll-call' })
    const rowOf = (name: string) => attendees.find((one) => one.name === name)!.id
    for (const [name, as] of [['Ana R.', 'yes'], ['Ben O.', 'yes'], ['Dan W.', 'yes'], ['Eva S.', 'no']]) await its.press('answer', { motion, person: rowOf(name), as })
    await its.press('decide', { motion, adopted: 'yes' })
    await overAndSent(its)
    const before = await now(its.code)
    await takeSummary(site, its.code, ben, its.ids[0], { from: '', to: 'They stand by the gate.' })
    await putIn(site, its.code, ben, motion, false)
    const { correct, approve } = await approving(its.code)
    await correct(motion, { mover: 'Dan W.', words: 'the organization have two benches.', [`answer:${rowOf('Ana R.')}`]: 'no', [`answer:${rowOf('Dan W.')}`]: 'abstain', suspended: '1' })
    await approve()
    const after = await now(its.code)
    note(before, after)
    expect(after.motions[0]).toMatchObject({ for: 1, against: 2, abstained: 1, outcome: 'lost' })
  })

  it('also of how they voted, where nobody wrote that down, and of what a committee would say', () => {
    const was = garden({ meeting: { state: 'adjourned' }, items: [item('roof', 1, { referral: 'r', recommends: { what: 'adopt' }, report: 'We like it.', outcome: 'done' })] })
    const row = { tenant: was.meeting.tenant, meeting: was.meeting.code, id: 'm', nth: 1, kind: 'main', item: 'roof', isItems: true, on: null, title: null, words: 'it be adopted.', filled: null, wordsFirst: null, wordsAdopted: 'it be adopted.', wordsVotedOn: null, mover: 'dan', moverName: null, method: null, for: null, against: null, abstained: null, takingPart: null, outcome: 'adopted', unmet: null, state: 'decided', recommends: { what: 'adopt', report: 'We like it.' } } as unknown as Held['motions'][number]
    const record = { ...was, motions: [row] }
    const lost = putMotionRight(record, 'm', { text: 'it be adopted.', outcome: 'lost', count: null, method: 'voice' }, { locale: 'en' })
    note(record, { ...lost, items: withTimes(record.items, lost.items, new Date()) })
    note(record, putMotionRight(record, 'm', { text: 'it be adopted as it is.', outcome: 'adopted', count: null, method: 'voice' }, { locale: 'en' }))
    note(record, putPeopleRight(record, { there: [record.attendees[0].id], besides: [] }, { by: 'ana', now: new Date() }))
  })

  it('and every column of the table is one that a correction can change', () => {
    const all = Object.entries(COLUMNS).flatMap(([table, columns]) => Object.keys(columns).map((one) => `${table}.${one}`))
    expect(all.filter((one) => !seen.get(one.split('.')[0])?.has(one.split('.')[1]))).toEqual([])
  })

  it('and every other column that there is stays: one that is new is in one of the two lists', () => {
    const TABLES = { meeting: schema.meetings, items: schema.items, motions: schema.motions, elections: schema.elections, candidates: schema.candidates, ballots: schema.ballots, attendees: schema.attendees, votes: schema.votes, counts: schema.ballotCounts } as const satisfies Record<keyof typeof COLUMNS, unknown>
    for (const [name, table] of Object.entries(TABLES)) {
      const of = name as keyof typeof TABLES
      expect([...Object.keys(COLUMNS[of]), ...STAYS[of]].sort(), name).toEqual(Object.keys(getTableColumns(table)).sort())
    }
  })
})

/** What somebody would say by hand of each field that follows from something: a field that is new has to be here. */
type Following = { [Of in keyof typeof FIELDS]: { [Field in keyof (typeof FIELDS)[Of]]: (typeof FIELDS)[Of][Field] extends 'seen' ? never : `${Of & string}.${Field & string}` }[keyof (typeof FIELDS)[Of]] }[keyof typeof FIELDS]

describe('what follows from what somebody saw', () => {
  it('goes into the record by itself for nobody: neither what came of something, nor who was elected', async () => {
    const its = await held()
    const record = await now(its.code)
    const [buys, , , , plots] = its.motions
    const secretary = its.ids[5]
    const [other, has] = ['Eva S.', 'Dan W.'].map((called) => record.candidates.find(({ election: of, name }) => of === secretary && name === called)!.id)
    const byHand: Record<Following, [string, InRecord][]> = {
      'motion.outcome': [[buys, { of: 'motion', outcome: 'lost' }], [buys, { of: 'motion', outcome: 'withdrawn' }], [plots, { of: 'motion', outcome: 'adopted' }]],
      'election.elected': [[secretary, { of: 'election', elected: { [other]: true } }], [secretary, { of: 'election', elected: { [other]: true, [has]: false } }], [secretary, { of: 'election', elected: { [has]: false } }]],
    }
    const following = Object.entries(FIELDS).flatMap(([of, fields]) => Object.entries(fields as Record<string, SeenOrFollows>).flatMap(([field, is]) => (is === 'seen' ? [] : [`${of}.${field}`])))
    expect(Object.keys(byHand).sort()).toEqual(following.sort())
    for (const [field, those] of Object.entries(byHand)) for (const [about, right] of those) await expect(allTogether(site, its.code, [{ id: 'one', about, words: 'It was otherwise.', right, end: 'agreed' }], { by: 'ben', now: new Date(), locale: 'en' }), `${field} ${JSON.stringify(right)}`).rejects.toMatchObject({ why: 'came-otherwise' })
    // Kept as one was before, with what came of its count: the count is what holds.
    const { worked } = await allTogether(site, its.code, [{ id: 'one', about: buys, words: 'It was otherwise.', right: { of: 'motion', count: { for: 2, against: 4 }, outcome: 'adopted' }, end: 'agreed' }], { by: 'ben', now: new Date(), locale: 'en' })
    expect(worked.things).toMatchObject([{ about: buys, right: { count: { for: 2, against: 4 }, outcome: 'lost' } }])
  })
})
