import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AskedFor, From, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { aboutOf, type OfMotion } from '@fairgarden/meetings/lib/live/about'
import { comesOf, type Present } from '@fairgarden/meetings/lib/live/rules'
import type { HeldTo } from '@fairgarden/meetings/lib/matters'
import type { Site } from '@fairgarden/meetings/lib/site'
import { ENTIRE } from './helpers/organizations'
import { garden, item } from './helpers/held'

/** What the documents are told of a vote besides how many there were, and what that makes of it. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})
beforeEach(() => void (whose = 'ends'))

const site = { tenant: '11th.garden' } as Site
const ZONE = 'America/New_York'
const YES_NO = [{ value: 'yes', title: 'Yes' }, { value: 'no', title: 'No' }]
const ASKS: AskedFor[] = [
  { name: 'member', kind: 'person', title: 'Who' },
  { name: 'fact.notice-given', kind: 'amount', title: 'How many days before they were told', unit: 'days', optional: true },
  { name: 'fact.offered-hearing', kind: 'one-of', title: 'They could say something first', options: YES_NO, optional: true },
]
/** A motion to end a membership, with what somebody filled in for the members service. */
const ending = (values: Record<string, From>): { held: ReturnType<typeof garden>; motion: OfMotion } => {
  const changes: Tie[] = [{ what: 'service', action: { service: 'members', id: 'end-membership', title: 'End a membership', undo: false, asks: ASKS }, values: { member: { is: 'finn', says: 'Finn L.' }, ...values } }]
  const one = item('end', 1, { changes })
  return { held: garden({ items: [one] }), motion: { kind: 'main', isItems: true, item: 'end', recommends: null, bylaws: false, filled: null, template: null, told: true, words: one.motion, version: null } }
}
const EVERYBODY: Present = { body: 'membership', voters: ENTIRE.membership, present: ENTIRE.membership, executive: { present: ENTIRE.executive, size: ENTIRE.executive }, quorum: true }
const comes = (values: Record<string, From>) => {
  const { held, motion } = ending(values)
  const about = aboutOf(held, motion, ZONE)
  return comesOf(site, EVERYBODY, { kind: 'main', takes: 'majority', told: true, about }, { for: 13, against: 1 })
}

describe('what somebody fills in for the members service, of what the documents ask there', () => {
  it('goes to the documents by their own names: a number as one, and yes and no as what they are', () => {
    const { held, motion } = ending({ 'fact.notice-given': { is: '20', says: '20 days' }, 'fact.offered-hearing': { is: 'no', says: 'No' } })
    expect(aboutOf(held, motion, ZONE)).toEqual({ matters: ['ending-a-membership'], facts: { 'members-told': true, 'all-assets': false, 'notice-given': 20, 'offered-hearing': false } })
  })
  it('leaves out what nobody said, and never puts one in the place of what is known here', () => {
    const { held, motion } = ending({ 'fact.members-told': { is: 'no', says: 'No' } })
    expect(aboutOf(held, motion, ZONE).facts).toEqual({ 'members-told': true, 'all-assets': false })
  })
  it('is what a vote on it counts by: enough voted for it, and it doesn’t while one of those isn’t so', async () => {
    const [unsaid, so, not] = await Promise.all([comes({}), comes({ 'fact.notice-given': { is: 60, says: '60 days' }, 'fact.offered-hearing': { is: 'yes', says: 'Yes' } }), comes({ 'fact.notice-given': { is: 60, says: '60 days' }, 'fact.offered-hearing': { is: 'no', says: 'No' } })])
    expect(unsaid).toMatchObject({ adopted: true, unsaid: expect.any(Array) })
    expect(so).toMatchObject({ adopted: true })
    expect([so?.unmet, so?.unsaid]).toEqual([undefined, undefined])
    expect(not).toMatchObject({ adopted: true, unmet: [expect.any(String)] })
  })
})

describe('that somebody would be removed from what they hold', () => {
  const words = 'Cleo be removed as a director.'
  const noticeOf = ({ told = false, ...more }: Partial<Pick<ReturnType<typeof item>, 'sent'>> & { told?: boolean; noticedAt?: Date | null }) => {
    const held = garden({ meeting: { noticedAt: more.noticedAt === undefined ? new Date('2027-01-02T15:00:00Z') : more.noticedAt }, items: [item('cleo', 1, { motion: words, sent: more.sent ?? null, effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } })] })
    return aboutOf(held, { kind: 'main', isItems: true, item: 'cleo', recommends: null, bylaws: false, filled: null, template: null, told, words, version: null }, ZONE)
  }
  it('is told without the reasons for it: nobody had those where nobody knew of it, and otherwise nobody here can say', () => {
    expect(noticeOf({ sent: { motion: words, filled: null, changes: null } })).toEqual({ matters: ['removing-an-officer'], facts: { 'members-told': true, position: 'director', 'all-assets': false } })
    expect(noticeOf({}).facts['notice-given']).toBe(false)
    // Whoever keeps the meeting said that everybody knew.
    expect(noticeOf({ told: true }).facts).not.toHaveProperty('notice-given')
    // It was on paper, or in other words: who knows what those said?
    expect(noticeOf({ noticedAt: null }).facts).not.toHaveProperty('notice-given')
    expect(noticeOf({ sent: { motion: 'Finn be removed as a director.', filled: null, changes: null } }).facts).not.toHaveProperty('notice-given')
  })
})

describe('a draft of the bylaws', () => {
  const ofDraft = (more: Partial<HeldTo>) => {
    const held = garden({ items: [item('bylaws', 1, { kind: 'amendment', draft: 'bylaws', heldTo: { to: ['bylaws'], ...more } })] })
    return aboutOf(held, { kind: 'main', isItems: true, item: 'bylaws', recommends: null, bylaws: false, filled: null, template: null, told: false, words: null, version: 'a' }, ZONE).couldBeFirst
  }
  it('could be a group’s first ones only where a vote counts from the day that everybody had it', () => {
    expect(ofDraft({ noticedOn: '2027-01-02', voteFrom: '2027-01-02' })).toBe(true)
    expect(ofDraft({ noticedOn: '2027-01-02', voteFrom: '2027-01-16' })).toBeUndefined()
    expect(ofDraft({})).toBeUndefined()
  })
})

describe('words that everybody was sent', () => {
  const sentAt = (noticedAt: string) => {
    const words = 'the organization buy two benches.'
    const held = garden({ meeting: { noticedAt: new Date(noticedAt) }, items: [item('benches', 1, { motion: words, sent: { motion: words, filled: null, changes: null } })] })
    return aboutOf(held, { kind: 'main', isItems: true, item: 'benches', recommends: null, bylaws: false, filled: null, template: null, told: false, words, version: null }, ZONE).facts['members-told']
  }
  it('were told of before the meeting from the day before it, and not on its day', () => {
    // It is on January 12 at 6:30 PM.
    expect(sentAt('2027-01-11T23:00:00Z')).toBe(true)
    expect(sentAt('2027-01-12T14:00:00Z')).toBe(false)
  })
})
