import { describe, expect, it } from 'vitest'
import { itemInWords, namesAt, positionInSentence, yetToApprove, type Around, type Dated } from '@fairgarden/meetings/lib/in-words'

/** What an item is called, and what the group is asked to do, where nobody wrote it. */

type Shown = Parameters<typeof itemInWords>[0]
const BLANK: Shown = { kind: 'motion', title: null, motion: null, mover: null, moverName: null, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null }
const THE_MEMBERS = { title: null, body: 'membership', bodyName: null, kind: 'regular' } as const
const DATES: Around['dates'] = new Map<string, Dated>([
  ['abc234', { at: new Date('2027-01-13T00:00:00Z') }],
  // Two of one day.
  ['bcd345', { at: new Date('2027-02-10T00:00:00Z'), called: THE_MEMBERS }],
  ['cde456', { at: new Date('2027-02-09T15:00:00Z'), called: { ...THE_MEMBERS, title: 'Paths after the flood', kind: 'special' } }],
])
const names = namesAt([{ account: 'eva', name: 'Eva S.' }, { account: 'someone', name: null }, { account: null, name: 'Rosa' }])
const said = (more: Partial<Shown>, body = 'membership', at: Parameters<typeof itemInWords>[2] = {}) =>
  itemInWords({ ...BLANK, ...more }, { locale: 'en', timeZone: 'America/New_York', body, names, dates: DATES }, at)

describe('a position in a sentence', () => {
  it.each([
    ['Treasurer', 'treasurer'],
    ['Vice President', 'vice president'],
    ['Chair of the Tool Committee', 'chair of the Tool Committee'],
    ['Tool Committee Chair', 'Tool Committee Chair'],
  ])('%s', (position, reads) => expect(positionInSentence(position, { locale: 'en' })).toBe(reads))
})

it('says who has yet to approve a draft, and nobody who has', () => {
  const [tool, pond] = [{ from: 'committee:tool', name: 'the Tool Committee', met: false }, { from: 'committee:pond', name: 'the Pond Committee', met: false }]
  expect(yetToApprove({ approvals: [tool, pond] }, 'en')).toEqual({ who: 'the Tool Committee and the Pond Committee', count: 2 })
  expect(yetToApprove({ approvals: [{ ...tool, met: true }, pond] }, 'en')).toEqual({ who: 'the Pond Committee', count: 1 })
  expect(yetToApprove({ approvals: null }, 'en').count).toBe(0)
})

describe('an item in words', () => {
  it('is what somebody moves, and from when it is made what they moved', async () => {
    const locks = { title: 'New locks', motion: 'the organization buy two locks', mover: 'eva' }
    expect(await said(locks)).toEqual({
      title: 'New locks',
      motion: 'Eva S. moves that the organization buy two locks.',
      pieces: ['Eva S. moves that the organization buy two locks.'],
      atMeeting: null,
      notes: [],
      by: 'Eva S.',
      isNamed: true,
      from: 'From Eva S.',
      since: null,
      changes: [],
      otherWords: null,
      tasks: [],
      parts: [],
      policies: [],
    })
    expect((await said(locks, 'membership', { isMade: true })).motion).toBe('Eva S. moved that the organization buy two locks.')
    expect((await said({ ...locks, outcome: 'adopted' })).motion).toBe('Eva S. moved that the organization buy two locks.')
    // Nobody got to it, so nobody moved it.
    for (const outcome of ['unreached', 'passed', 'let-go'] as const) expect((await said({ ...locks, outcome })).motion).toBe('Eva S. moves that the organization buy two locks.')
    expect((await said({ ...locks, fromOutcome: 'passed' })).since).toBe('Passed over at the last meeting')
    // With nobody's name to it.
    expect(await said({ ...locks, mover: null })).toMatchObject({ motion: 'Motion: that the organization buy two locks.', isNamed: false, from: null })
  })

  it('of the minutes has the day they are of, where the meeting was', async () => {
    expect(await said({ kind: 'minutes', minutesOf: 'abc234' })).toMatchObject({ title: 'Minutes of January 12, 2027', motion: 'Motion: that the minutes of January 12, 2027 be approved.', by: null })
    expect(await said({ kind: 'minutes', minutesOf: 'bcd345' })).toMatchObject({ title: 'Minutes of February 9, 2027 (General meeting)', motion: 'Motion: that the minutes of February 9, 2027 (General meeting) be approved.' })
    expect(await said({ kind: 'minutes', minutesOf: 'cde456' })).toMatchObject({ title: 'Minutes of February 9, 2027 (Paths after the flood)' })
    expect((await said({ kind: 'minutes' })).title).not.toMatch(/\d/)
  })

  it('of a report says that it is one, and whose, once, and asks for nothing', async () => {
    expect(await said({ kind: 'report', reporter: 'Tool Committee' })).toMatchObject({ title: 'Report of the Tool Committee', motion: null, by: 'Tool Committee', from: null })
    expect(await said({ kind: 'report', title: 'Repairs', reporter: 'Tool Committee' })).toMatchObject({ title: 'Repairs', motion: null, from: 'Report from Tool Committee' })
    expect(await said({ kind: 'report', title: 'The water is back on' })).toMatchObject({ motion: null, from: 'Report' })
    // One that a member gives, and no officer or committee.
    expect((await said({ kind: 'report', reporter: 'Eva S.' })).title).toBe('Report from Eva S.')
  })

  it('of an election has the position, and nothing to move', async () => {
    expect(await said({ kind: 'election', effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how: 'elected', who: [] } })).toMatchObject({ title: 'Election of the Treasurer', motion: null })
  })

  it('of a change to the documents is adopted by the members, and advised by anybody else', async () => {
    const change = { kind: 'amendment', title: 'Smaller plots' } as const
    expect((await said(change)).motion).toBe('Motion: that the change “Smaller plots” be adopted.')
    expect((await said({ ...change, mover: 'eva' })).motion).toBe('Eva S. moves that the change “Smaller plots” be adopted.')
    expect((await said(change, 'board')).motion).toBe('Motion: that the members be advised to adopt the change “Smaller plots”.')
  })

  it('calls whoever gave no name a member, and says a name on its own', async () => {
    expect((await said({ title: 'Hoses', mover: 'someone' })).by).toBe('A member')
    expect((await said({ title: 'Hoses', moverName: 'Rosa' })).by).toBe('Rosa')
  })

  it('says what became of it last time', async () => {
    const since = async (more: Partial<Shown>) => (await said({ title: 'Hoses', ...more })).since
    expect(await since({ fromOutcome: 'postponed' })).toBe('Put off at the last meeting')
    expect(await since({ fromOutcome: 'referred', fromCommittee: 'Tool Committee' })).toContain('Tool Committee')
  })
})
