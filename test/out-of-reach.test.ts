import { beforeEach, describe, expect, it, vi } from 'vitest'
import { outOfReachBefore, presentAt } from '@fairgarden/meetings/lib/live/comes'
import { mark, open } from '@fairgarden/meetings/lib/live/doing'
import { nowOf, quorumOf, whyNotNow, type Held } from '@fairgarden/meetings/lib/live/held'
import { quorumFor, type Those } from '@fairgarden/meetings/lib/live/rules'
import { minutesOf } from '@fairgarden/meetings/lib/minutes/drafting'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { notNow } from '@fairgarden/meetings/lib/order/pending'
import type { askRules } from '@fairgarden/meetings/lib/policy'
import type { Site } from '@fairgarden/meetings/lib/site'
import { garden, NOW, person } from './helpers/held'

/** Documents that ask for more than there is: nothing can be decided, whoever comes, and everybody is told so and why. */

type Facts = Record<string, number | string | undefined>
type Words = Record<string, string>
/** What procedure answers of so many who are there: what the count is short of, and what no count can mend. */
let says: ((facts: Facts) => { reasons?: Words; unmet?: Words }) | 'older' | undefined
let asked = 0
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({
  ...(await load<object>()),
  askRules: (async (_, question, facts) => {
    if (question === 'quorum' && says === 'older') return Number((facts as Facts)['members-present']) >= 10 ? { answered: true, allow: true, reasons: {}, missing: [] } : { answered: true, allow: false, reasons: { few: TEN }, missing: [] }
    if (question !== 'enough-there' || says === undefined || says === 'older') return { answered: false }
    asked += 1
    if ((facts as Facts).present === undefined) return { answered: true, allow: false, reasons: {}, missing: ['present'] }
    const { reasons = {}, unmet = {} } = says(facts as Facts)
    return { answered: true, allow: Object.keys(reasons).length === 0, reasons, missing: [], also: { unmet, unsaid: {} } }
  }) as typeof askRules,
}))

const site = { tenant: '11th.garden' } as Site
beforeEach(() => {
  says = undefined
  asked = 0
})

const TEN = 'At least ten members have to be there.'
const GUEST = 'Somebody of the land trust has to be there.'
const SIX: Those = { body: 'membership', voters: 6 }
/** As procedure answers now, and as it did before: what isn't so with everybody there was then for something else than the count to mend. */
const ten = {
  now: ({ present }: Facts) => (Number(present) >= 10 ? {} : { reasons: { 'quorum/few': TEN } }),
  before: ({ present, 'entire-body': all }: Facts) => (Number(present) >= 10 ? {} : Number(all) >= 10 ? { reasons: { 'quorum/few': TEN } } : { unmet: { 'quorum/few': TEN } }),
}

describe('a quorum that asks for more people than there are', () => {
  it.each(Object.entries(ten))('is how many there would have to be, and never a quorum of one, as procedure answers %s', async (_, answers) => {
    says = answers
    expect(await quorumFor(site, SIX)).toEqual({ needed: 10, besides: [TEN], inDocuments: true })
    expect(await quorumFor(site, { ...SIX, voters: 14 })).toEqual({ needed: 10, inDocuments: true })
  })
  it('is the same where each body has a rule of its own, as an older procedure has it', async () => {
    says = 'older'
    expect(await quorumFor(site, SIX)).toEqual({ needed: 10, besides: [TEN], inDocuments: true })
    expect(await quorumFor(site, { ...SIX, voters: 14 })).toEqual({ needed: 10, inDocuments: true })
  })
  it('has nothing that more people would mend, where it asks for something else', async () => {
    says = () => ({ unmet: { 'quorum/guest': GUEST } })
    expect(await quorumFor(site, SIX)).toEqual({ needed: 6, never: true, besides: [GUEST], inDocuments: true })
    says = ({ 'executive-present': some }) => (Number(some) >= 5 ? {} : { reasons: { 'quorum/few': 'At least five of the executive committee.' } })
    expect(await quorumFor(site, { ...SIX, executive: { present: 4, size: 4 } })).toMatchObject({ needed: 6, never: true })
  })
})

const AROUND = { timeZone: 'America/New_York', dates: new Map(), files: [], next: null, listNames: false } as unknown as Parameters<typeof minutesOf>[1]
const opened = async (from: Held, those = SIX): Promise<Held> => {
  const { needed, ...seen } = await quorumFor(site, those)
  return open(from, { needed, seen: { voters: those.voters, ...seen } })
}
const everybodyCame = (held: Held): Held => held.attendees.filter(({ votes }) => votes).reduce((now, { id }) => mark(now, id, 'here', { by: 'ben', now: NOW }), held)

describe('a meeting that can decide nothing', () => {
  it('says so and why from when it is opened, and as everybody is there; and nothing is decided', async () => {
    says = ten.now
    const held = await opened(garden())
    const why = { needed: 10, voters: 6, because: [TEN] }
    expect(quorumOf(held)).toEqual({ present: 0, needed: 10, enough: false, outOfReach: why })
    const all = everybodyCame(held)
    expect(quorumOf(all)).toEqual({ present: 6, needed: 10, enough: false, outOfReach: why })
    expect(all.meeting.quorumSeen?.had).toBeUndefined()
    expect(notNow('main', nowOf(all, { quorum: quorumOf(all)!, onTable: false }))).toBe('no-quorum')
    // Whoever would move something hears that there is nobody to wait for, and not that more have to come.
    expect(whyNotNow(all, 'main', nowOf(all, { quorum: quorumOf(all)!, onTable: false }))).toBe('never-enough')
    const few = { ...all, meeting: { ...all.meeting, quorum: 4, quorumSeen: null }, attendees: all.attendees.map((one, nth) => ({ ...one, ...(nth < 3 ? {} : { status: 'absent' as const }), markedAt: NOW })) }
    expect(whyNotNow(few, 'main', nowOf(few, { quorum: quorumOf(few)!, onTable: false }))).toBe('no-quorum')
    // Nobody is taken to be there whom there isn't.
    expect(presentAt(held)).toMatchObject({ present: 6, quorum: false })
  })
  it('can, once as many of them have a vote', async () => {
    says = ten.now
    const held = await opened(garden())
    const more = ['h', 'i', 'j', 'k'].map((one) => person(one, one, { account: null, id: one }))
    expect(quorumOf(everybodyCame({ ...held, attendees: [...held.attendees, ...more] }))).toMatchObject({ present: 10, enough: true, outOfReach: null })
  })
  it('is one where nobody can be enough, though everybody is there', async () => {
    says = () => ({ unmet: { 'quorum/guest': GUEST } })
    expect(quorumOf(everybodyCame(await opened(garden())))).toEqual({ present: 6, needed: 6, enough: false, outOfReach: { needed: null, voters: 6, because: [GUEST] } })
  })
  it('has that in its minutes', async () => {
    const read = async (held: Held) => JSON.stringify(await writtenMinutes(minutesOf(held, AROUND), 'en'))
    says = ten.now
    expect(await read(everybodyCame(await opened(garden())))).toContain('That was too few to decide anything: it took 10.')
    says = () => ({ unmet: { 'quorum/guest': GUEST } })
    expect(await read(everybodyCame(await opened(garden())))).toContain('Nothing could be decided, as the organization’s documents ask for something that isn’t so with everybody there either.')
  })
  it('is known while it is planned, by one question where all is well', async () => {
    says = ten.now
    expect(await outOfReachBefore(site, garden())).toEqual({ needed: 10, voters: 6, because: [TEN] })
    says = undefined
    expect(await outOfReachBefore(site, garden())).toBeNull()
    says = ten.now
    // Nobody knows yet who is on it.
    expect(await outOfReachBefore(site, garden({ attendees: [] }))).toBeNull()
  })
})

describe('members who have made no account yet', () => {
  it('are counted among those who could be there, and once where they are written down by name', async () => {
    says = ten.now
    const held = garden({ meeting: { withoutAccount: 4 } })
    expect(await outOfReachBefore(site, held)).toBeNull()
    expect(presentAt(held).voters).toBe(10)
    expect(presentAt({ ...held, attendees: [...held.attendees, person('h', 'Hal', { account: null })] }).voters).toBe(10)
    // Somebody who can't vote is none of them.
    expect(presentAt({ ...held, attendees: [...held.attendees, person('h', 'Hal', { account: null, votes: false })] }).voters).toBe(10)
    expect(presentAt({ ...held, attendees: [...held.attendees, ...['h', 'i', 'j', 'k', 'l'].map((one) => person(one, one, { account: null }))] }).voters).toBe(11)
  })
})
