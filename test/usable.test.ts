import { describe, expect, it } from 'vitest'
import type { MeetingKind, PlaceUse } from '@fairgarden/meetings/lib/kinds'
import { canBe, isFor, opensIt, toInvite, usable, whyNotComing, type Invited, type Invitee } from '@fairgarden/meetings/lib/usable'

/** Whether a meeting can be at a place: by what the place is for, and by who has the key. */

const ANYWHERE = { usedFor: [], openers: [] }
const NOBODY: Invited = { people: [], isKnown: true }
const DAN = { account: 'dan', name: 'Dan W.' }
const EVA = { account: 'eva', name: 'Eva S.' }
const one = (account: string | null, more: Partial<Invitee> = {}): Invitee => ({ account, status: 'expected', said: null, onBody: true, ...more })
const invited = (...people: Invitee[]): Invited => ({ people, isKnown: true })
const GENERAL = { kind: 'regular' as MeetingKind, body: 'membership' }

describe('what a place is for', () => {
  const MEETINGS: [name: string, meeting: { kind: MeetingKind; body: string }, uses: PlaceUse[]][] = [
    ['a general meeting', GENERAL, ['general']],
    ['the annual meeting', { kind: 'annual', body: 'membership' }, ['annual']],
    ['a special meeting of the members', { kind: 'special', body: 'membership' }, ['special']],
    ["the board’s", { kind: 'regular', body: 'board' }, ['board']],
    ['a special one of the board', { kind: 'special', body: 'board' }, ['special', 'board']],
    ["the executive committee’s", { kind: 'regular', body: 'executive' }, ['executive']],
    ["a committee’s", { kind: 'regular', body: 'committee:tool' }, ['committees', 'committee:tool']],
    ['a special one of a committee', { kind: 'special', body: 'committee:tool' }, ['special', 'committees', 'committee:tool']],
  ]
  const USES: PlaceUse[] = ['general', 'annual', 'special', 'board', 'executive', 'committees', 'committee:tool', 'committee:compost']

  it.each(MEETINGS)('says for %s which places it can be at', (_, meeting, uses) => {
    expect(USES.filter((use) => isFor({ usedFor: [use] }, meeting))).toEqual(USES.filter((use) => uses.includes(use)))
    expect(isFor({ usedFor: [] }, meeting)).toBe(true)
  })

  it('takes a place that is for several for each of them', () => {
    expect(isFor({ usedFor: ['annual', 'general'] }, GENERAL)).toBe(true)
    expect(isFor({ usedFor: ['annual', 'board'] }, GENERAL)).toBe(false)
  })

  it('knows a committee by the id it had when that was written down', () => {
    expect(isFor({ usedFor: ['committee:tools'] }, { kind: 'regular', body: 'committee:tool' })).toBe(true)
  })

  it('comes before who opens it', () => {
    expect(usable({ usedFor: ['annual'], openers: [DAN] }, GENERAL, invited(one('dan')))).toBe('not-for-this')
    expect(usable({ usedFor: ['general'], openers: [DAN] }, GENERAL, invited(one('ana')))).toBe('nobody-to-open-it')
  })
})

describe('who can open it', () => {
  const at = (openers: (typeof DAN)[], who: Invited) => usable({ usedFor: [], openers }, GENERAL, who)

  it('is no matter where anybody can', () => {
    expect(usable(ANYWHERE, GENERAL, NOBODY)).toBe('yes')
    expect(usable(ANYWHERE, GENERAL, { people: [], isKnown: false })).toBe('yes')
  })

  it.each<[why: string, dan: Invitee | undefined, is: string]>([
    ['is invited', one('dan'), 'yes'],
    ['says that they come', one('dan', { said: 'coming' }), 'yes'],
    ['is there already', one('dan', { said: 'here', status: 'here' }), 'yes'],
    ['is a guest, with an account', one('dan', { onBody: null }), 'yes'],
    ["isn’t invited", undefined, 'nobody-to-open-it'],
    ["says that they can’t come", one('dan', { said: 'cannot' }), 'nobody-to-open-it'],
    ['is excused', one('dan', { status: 'excused' }), 'nobody-to-open-it'],
    ['is on the body no more, and only had said something', one('dan', { said: 'coming', onBody: false }), 'nobody-to-open-it'],
  ])('is one person, who %s', (_, dan, is) => {
    expect(at([DAN], invited(one('ana'), one(null), ...(dan ? [dan] : [])))).toBe(is)
  })

  it('is one of two, and one who comes is enough', () => {
    expect(at([DAN, EVA], invited(one('dan', { said: 'cannot' }), one('eva')))).toBe('yes')
    expect(at([DAN, EVA], invited(one('dan', { said: 'cannot' })))).toBe('nobody-to-open-it')
  })

  it('rules nothing out where nobody could be asked who is invited', () => {
    const unknown = (...people: Invitee[]): Invited => ({ people, isKnown: false })
    expect(at([DAN], unknown(one('ana')))).toBe('not-checked')
    expect(canBe('not-checked')).toBe(true)
    // But whoever is on it is known.
    expect(at([DAN], unknown(one('dan')))).toBe('yes')
    expect(at([DAN], unknown(one('dan', { said: 'cannot' })))).toBe('nobody-to-open-it')
    expect(at([DAN, EVA], unknown(one('dan', { said: 'cannot' })))).toBe('not-checked')
  })

  it('goes by who is on the body for a meeting that is not scheduled yet', () => {
    expect(at([DAN], toInvite({ people: [{ account: 'dan' }] }, 'ben'))).toBe('yes')
    expect(at([DAN], toInvite({ people: [{ account: 'ben' }] }, 'ben'))).toBe('nobody-to-open-it')
    expect(at([DAN], toInvite(undefined, 'ben'))).toBe('not-checked')
    expect(at([DAN], toInvite(undefined, 'dan'))).toBe('yes')
  })

  it('says of each why they don’t', () => {
    const those = invited(one('dan', { said: 'cannot' }), one('eva', { said: 'coming', onBody: false }))
    expect([DAN, EVA, { account: 'finn', name: null }].map((opener) => whyNotComing(opener, those))).toEqual(['cannot', 'left', 'not-invited'])
  })

  it('is told to those people alone, and whether it is up to one of them', () => {
    const those = invited(one('dan'), one('eva', { said: 'cannot' }), one('finn'))
    expect(opensIt({ openers: [DAN] }, 'dan', those)).toEqual({ alone: true })
    expect(opensIt({ openers: [DAN, EVA] }, 'dan', those)).toEqual({ alone: false })
    // They have said so.
    expect(opensIt({ openers: [DAN, EVA] }, 'eva', those)).toBeUndefined()
    expect(opensIt({ openers: [DAN] }, 'finn', those)).toBeUndefined()
    expect(opensIt({ openers: [] }, 'dan', those)).toBeUndefined()
  })
})
