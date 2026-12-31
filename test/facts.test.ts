import { describe, expect, it } from 'vitest'
import type { Ballot, Candidate, Election, Held, HeldMotion } from '@fairgarden/meetings/lib/live/held'
import type { InRecord } from '@fairgarden/meetings/lib/live/kinds'
import { allSaid, asSaid, isIn, type SaidRight } from '@fairgarden/meetings/lib/minutes/in-record'
import { rightInWords } from '@fairgarden/meetings/lib/minutes/right-words'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { garden, NOW, person } from './helpers/held'

/** Two corrections contradict each other where they say something else of the same fact, whichever fact that is: together they are refused, and the record has at most one of them. */

const doing = { by: 'ben', now: NOW, locale: 'en' }
const motion = (id: string, more: Partial<HeldMotion>): HeldMotion =>
  ({ id, item: 'benches', nth: 1, kind: 'main', state: 'decided', words: 'the organization have two benches.', filled: null, mover: 'dan', moverName: null, outcome: 'lost', unmet: null, method: 'counted', for: 2, against: 4, abstained: null, wordsVotedOn: null, wordsAdopted: null, ...more }) as HeldMotion
const rows = garden()
/** One motion that was counted, one by roll call, one of which nobody wrote down how, and one by voice; a ballot on two people, with somebody written in; and somebody who stood alone. */
const HELD: Held = {
  ...rows,
  meeting: { ...rows.meeting, state: 'adjourned', suspended: 0 },
  attendees: [...rows.attendees.map((one) => ({ ...one, status: 'here' as const, markedAt: NOW })), person('zed', 'Zed Z.', { status: 'absent', markedAt: NOW })],
  motions: [motion('counted', {}), motion('called', { nth: 2, method: 'roll-call' }), motion('heard', { nth: 3, method: null, for: null, against: null }), motion('by voice', { nth: 4, method: 'voice', for: null, against: null })],
  votes: [
    { motion: 'called', person: 'person-ana', answer: 'yes' },
    { motion: 'called', person: 'person-dan', answer: 'no' },
  ],
  elections: ['voted', 'alone'].map((id) => ({ id, position: { id, title: id }, seats: 1, state: 'over' }) as unknown as Election),
  candidates: ['dan', 'eva'].flatMap((account) => ['voted', 'alone'].map((election) => ({ id: `${election}-${account}`, election, account, name: account, stands: 'yes', round: null, how: null, takes: null }) as unknown as Candidate)),
  ballots: [{ id: 'slips', election: 'voted', motion: null, method: 'paper', state: 'declared', round: 1, seats: 1, voters: 7, cast: 6, needed: 4, choices: ['dan', 'eva'].map((account) => ({ id: account, name: account, candidate: `voted-${account}` })) } as unknown as Ballot],
  counts: [
    { ballot: 'slips', choice: 'dan', name: null, votes: 3 },
    { ballot: 'slips', choice: 'eva', name: null, votes: 1 },
    { ballot: 'slips', choice: 'written', name: 'Gia B.', votes: 2 },
  ],
}
const people = (more: Partial<Extract<InRecord, { of: 'people' }>>): SaidRight => ({ about: null, right: { of: 'people', here: [], gone: [], besides: [], ...more } })
const of = (about: string, right: Omit<Extract<InRecord, { of: 'motion' }>, 'of'>): SaidRight => ({ about, right: { of: 'motion', ...right } })
const ofElection = (about: string, right: Omit<Extract<InRecord, { of: 'election' }>, 'of'>): SaidRight => ({ about, right: { of: 'election', ...right } })

type Two = readonly [what: string, one: SaidRight, other: SaidRight]
/** The record says neither whether somebody new has a vote, once they are on it, nor whether somebody may serve: only two who say it at once contradict each other. */
const SAID_ONLY: readonly Two[] = [
  ['whether somebody who is added has a vote', people({ besides: [{ name: 'Kim L.', votes: true }] }), people({ besides: [{ name: 'Kim L.', votes: false }] })],
  ['whether somebody who was written in may serve', ofElection('voted', { may: { written: true } }), ofElection('voted', { may: { written: false } })],
]
const IN_RECORD: readonly Two[] = [
  ['who moved it', of('counted', { mover: { mover: 'eva', moverName: null } }), of('counted', { mover: { mover: 'ana', moverName: null } })],
  ['what was moved', of('counted', { text: 'the organization have three benches.' }), of('counted', { text: 'the organization have four benches.' })],
  ['how they voted', of('heard', { method: 'voice' }), of('heard', { method: 'hands' })],
  ['what the chair heard', of('by voice', { outcome: 'adopted' }), of('by voice', { outcome: 'withdrawn' })],
  ['how many were for it', of('counted', { count: { for: 3 } }), of('counted', { count: { for: 1 } })],
  ['how many were against it', of('counted', { count: { against: 3 } }), of('counted', { count: { against: 5 } })],
  ['what somebody answered', of('called', { answers: { 'person-ana': 'no' } }), of('called', { answers: { 'person-ana': 'abstain' } })],
  ['that somebody gave no answer', of('called', { answers: { 'person-dan': null } }), of('called', { answers: { 'person-dan': 'yes' } })],
  ['how many were suspended', of('counted', { suspended: 2 }), of('called', { suspended: 3 })],
  ['how many voted for somebody', ofElection('voted', { votes: { 'slips dan': 2 } }), ofElection('voted', { votes: { 'slips dan': 1 } })],
  ['who was elected', ofElection('alone', { elected: { 'alone-dan': true } }), ofElection('alone', { elected: { 'alone-dan': false } })],
  ['that somebody was there', people({ here: ['person-zed'] }), people({ gone: ['person-zed'] })],
  ['that somebody was not there', people({ gone: ['person-dan'] }), people({ here: ['person-dan'] })],
  ['that somebody who is written in by name was there', people({ besides: [{ name: 'Zed Z.', votes: true, id: 'person-zed' }] }), people({ gone: ['person-zed'] })],
]

describe('two corrections', () => {
  it.each([...IN_RECORD, ...SAID_ONLY])('contradict each other about %s', (_, one, other) => {
    for (const both of [[one, other], [other, one]]) {
      expect(() => allSaid(HELD, both)).toThrow(new NotDone('corrections-clash'))
      // As far as they go together, it is the first that holds.
      expect(allSaid(HELD, both, { asFar: true })).toEqual(allSaid(HELD, [both[0]]))
    }
    for (const same of [one, other]) expect(allSaid(HELD, [same, same])).toMatchObject(same.right.of === 'people' ? {} : allSaid(HELD, [same]))
  })

  it.each(IN_RECORD)('are never both in the record about %s', (_, one, other) => {
    for (const [its, not] of [[one, other], [other, one]]) {
      const is = asSaid(HELD, its, doing)
      expect([isIn(is, its, 'en'), isIn(is, not, 'en')]).toEqual([true, false])
    }
  })

  it.each([...IN_RECORD, ...SAID_ONLY])('never read the same where they contradict each other about %s', async (_, one, other) => {
    const [first, second] = await Promise.all([one, other].map(({ about, right }) => rightInWords(HELD, about, right, 'en')))
    expect(first).not.toBe(second)
  })

  it('say of somebody who is added whether they have a vote, and of nobody else', async () => {
    const says = (right: SaidRight) => rightInWords(HELD, right.about, right.right, 'en')
    expect(await says(people({ here: ['person-zed'], besides: [{ name: 'Kim L.', votes: true }, { name: 'Lou P.', votes: false }, { name: 'Kit O.', votes: false }], gone: ['person-dan'] }))).toBe('Zed Z. was there. Kim L. was there, and has a vote. Lou P. and Kit O. were there, and none of them has a vote. Dan W. was not there.')
    // Whoever is on the list has what is written down there.
    expect(await says(people({ besides: [{ name: 'Zed Z.', votes: false, id: 'person-zed' }] }))).toBe('Zed Z. was there.')
    expect(await says(ofElection('voted', { votes: { 'slips written': 4 }, may: { written: true } }))).toBe('Gia B. had 4 votes, and not 2. Gia B. may serve.')
  })

  it('go together where each is about something of its own', () => {
    const those = [
      of('counted', { count: { for: 3 } }),
      of('counted', { count: { against: 3 } }),
      of('called', { count: { for: 3 } }),
      of('called', { answers: { 'person-ana': 'no' } }),
      of('called', { answers: { 'person-dan': 'yes' } }),
      ofElection('voted', { votes: { 'slips dan': 2 } }),
      ofElection('voted', { votes: { 'slips eva': 2 } }),
      people({ here: ['person-zed'] }),
      people({ gone: ['person-dan'] }),
      people({ besides: [{ name: 'Kim L.', votes: true }] }),
      people({ besides: [{ name: 'Lou P.', votes: false }] }),
    ]
    const { motions, elections, people: who } = allSaid(HELD, those)
    expect([motions.get('counted'), motions.get('called'), elections.get('voted'), who]).toMatchObject([
      { count: { for: 3, against: 3 } },
      { count: { for: 3 }, answers: { 'person-ana': 'no', 'person-dan': 'yes' } },
      { votes: { 'slips dan': 2, 'slips eva': 2 } },
      { here: ['person-zed'], gone: ['person-dan'], besides: [{ name: 'Kim L.' }, { name: 'Lou P.' }] },
    ])
  })
})
