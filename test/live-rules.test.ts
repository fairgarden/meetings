import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Permission, Question, Statement } from '@fairgarden/meetings/lib/policy'
import type { Site } from '@fairgarden/meetings/lib/site'
import { allowsSmall, asksForNext, asksOf, comesOf, mayChairVote, quorumFor, type Present } from '@fairgarden/meetings/lib/live/rules'

/** What is asked of the documents while a meeting is held: each of these is what one organization's could say. */

type Facts = Record<string, number | boolean>
type Said = Permission | Statement | undefined
let documents: Partial<Record<Question, (facts: Facts) => Said>> = {}
const asked: [Question, Facts][] = []

vi.mock('@fairgarden/meetings/lib/policy', () => ({
  askRules: async (_: Site, question: Question, facts: Facts) => {
    asked.push([question, facts])
    if (!documents[question]) return { answered: false }
    const said = documents[question](facts)
    return said && { answered: true, ...said }
  },
}))

const site = { tenant: '11th.garden' } as Site
const allow = (is: boolean, reason = 'That is not enough.'): Permission => (is ? { allow: true } : { allow: false, reasons: { it: reason } })
const there: Present = { body: 'membership', voters: 20, present: 9, quorum: true }
beforeEach(() => {
  documents = {}
  asked.length = 0
})

describe('a quorum', () => {
  it('is more than half where nothing is said, and what is said where something is', async () => {
    expect(await quorumFor(site, { body: 'membership', voters: 20, officers: 4 })).toEqual({ needed: 11, inDocuments: false })
    documents.quorum = ({ 'members-present': present, 'voting-members': voters }) => allow((present as number) * 3 >= (voters as number))
    expect(await quorumFor(site, { body: 'membership', voters: 20, officers: 4 })).toEqual({ needed: 7, inDocuments: true })
    // The members' rule is not the board's.
    expect(await quorumFor(site, { body: 'board', voters: 5, officers: 4 })).toEqual({ needed: 3, inDocuments: false })
  })

  it('can ask for some of the officers', async () => {
    documents.quorum = ({ 'members-present': present, 'executive-present': some }) => allow((present as number) >= 10 && (some as number) >= 2)
    expect(await quorumFor(site, { body: 'membership', voters: 20, officers: 4 })).toEqual({ needed: 10, officers: 2, inDocuments: true })
    documents['board-quorum'] = ({ present, 'officers-present': some }) => allow((present as number) >= 3 && (some as number) >= 1)
    expect(await quorumFor(site, { body: 'board', voters: 5, officers: 4 })).toEqual({ needed: 3, officers: 1, inDocuments: true })
  })

  it('of a committee is what deciding there takes, where that is about committees', async () => {
    documents.deciding = ({ 'committee-present': present, 'committee-size': size }) => (present === undefined ? { allow: false, missing: ['members-present'] } : allow((present as number) * 2 >= (size as number)))
    expect(await quorumFor(site, { body: 'committee:tool', voters: 6, officers: 0 })).toEqual({ needed: 3, inDocuments: true })
    documents.deciding = () => ({ allow: false, missing: ['members-present'] })
    expect(await quorumFor(site, { body: 'committee:tool', voters: 6, officers: 0 })).toEqual({ needed: 4, inDocuments: false })
  })

  it('is one at the least, and says where the documents could not be read', async () => {
    documents.quorum = () => allow(true)
    expect(await quorumFor(site, { body: 'membership', voters: 20, officers: 4 })).toEqual({ needed: 1, inDocuments: true })
    documents.quorum = () => undefined
    expect(await quorumFor(site, { body: 'membership', voters: 20, officers: 4 })).toEqual({ needed: 11, inDocuments: false, unread: true })
  })
})

describe('what a count comes to', () => {
  const main = { kind: 'main', takes: 'majority', told: true } as const

  it('is by the book where nothing is said', async () => {
    expect(await comesOf(site, there, { ...main, count: { for: 5, against: 4 } })).toEqual({ adopted: true, inDocuments: false, because: [] })
    expect(await comesOf(site, there, { ...main, count: { for: 4, against: 4 } })).toMatchObject({ adopted: false })
    expect(await comesOf(site, there, { kind: 'close-debate', takes: 'two-thirds', told: false, count: { for: 5, against: 4 } })).toMatchObject({ adopted: false })
    // Nobody votes on what the chair decides.
    expect(await comesOf(site, there, { kind: 'point-of-order', takes: 'chair', told: false, count: { for: 5, against: 4 } })).toBeUndefined()
  })

  it('is by the documents where they say how the group decides, in their words', async () => {
    documents.deciding = ({ 'votes-for': yes, 'members-present': present }) => allow((yes as number) * 2 > (present as number), 'More than half of those present have to be for it.')
    expect(await comesOf(site, there, { ...main, count: { for: 4, against: 1 } })).toEqual({ adopted: false, inDocuments: true, because: ['More than half of those present have to be for it.'] })
    expect(await comesOf(site, there, { ...main, count: { for: 5, against: 4 } })).toEqual({ adopted: true, inDocuments: true, because: [] })
    // A recess is for the book, and so is what they want to know something for that nobody here does.
    expect(await comesOf(site, there, { kind: 'recess', takes: 'majority', told: false, count: { for: 2, against: 1 } })).toMatchObject({ adopted: true, inDocuments: false })
    documents.deciding = () => ({ allow: false, missing: ['days-discussed'] })
    expect(await comesOf(site, there, { ...main, count: { for: 5, against: 4 } })).toMatchObject({ adopted: true, inDocuments: false })
  })

  it('asks the board’s rules of the board, and those of two-thirds of what takes that', async () => {
    documents['board-decisions'] = ({ present, 'votes-for': yes }) => allow((yes as number) * 2 > (present as number))
    expect(await comesOf(site, { ...there, body: 'board', present: 5 }, { ...main, count: { for: 2, against: 1 } })).toMatchObject({ adopted: false, inDocuments: true })
    documents.supermajority = ({ 'votes-for': yes, 'votes-cast': cast }) => allow((yes as number) * 4 >= (cast as number) * 3)
    expect(await comesOf(site, there, { kind: 'close-debate', takes: 'two-thirds', told: false, count: { for: 6, against: 3 } })).toMatchObject({ adopted: false, inDocuments: true })
  })
})

describe('what a motion takes', () => {
  it('is only said where the documents ask for something else than the book', async () => {
    expect(await asksOf(site, there, 'main')).toEqual({})
    documents.deciding = ({ 'votes-for': yes, 'votes-against': no }) => allow((yes as number) > (no as number))
    expect(await asksOf(site, there, 'main')).toEqual({})
    documents.deciding = ({ 'votes-for': yes, 'votes-cast': cast }) => allow((yes as number) * 3 >= (cast as number) * 2, 'Two-thirds of the votes.')
    expect(await asksOf(site, there, 'main')).toEqual({ takes: 'two-thirds', asks: 'Two-thirds of the votes.' })
    documents.deciding = ({ 'votes-for': yes, 'votes-cast': cast }) => allow((yes as number) * 4 >= (cast as number) * 3, 'Three quarters of the votes.')
    expect(await asksOf(site, there, 'main')).toEqual({ asks: 'Three quarters of the votes.' })
    // With so few there, nobody could adopt anything.
    documents.deciding = ({ 'votes-for': yes, 'voting-members': voters }) => allow((yes as number) * 2 > (voters as number), 'More than half of all members.')
    expect(await asksOf(site, there, 'main')).toEqual({ asks: 'More than half of all members.' })
    expect(await asksOf(site, { ...there, present: 12 }, 'main')).toEqual({})
    asked.length = 0
    expect([await asksOf(site, there, 'recess'), asked]).toEqual([{}, []])
  })
})

it('has what else is asked of a meeting: small boards, the chair’s vote, and what comes next', async () => {
  expect([await allowsSmall(site), await mayChairVote(site, true), await asksForNext(site)]).toEqual([true, true, false])
  documents['rules-of-order'] = () => ({ terms: { book: 'roberts-rules', small: false } })
  documents['chair-votes'] = ({ tied }) => allow(tied as boolean)
  documents['next-agenda'] = () => ({ terms: { 'at-the-meeting': true } })
  expect([await allowsSmall(site), await mayChairVote(site, true), await mayChairVote(site, false), await asksForNext(site)]).toEqual([false, true, false, true])
})
