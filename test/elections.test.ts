import { describe, expect, it } from 'vitest'
import { addsUp, canDeclare, comesTo, neededToElect, wayOf, type Tally } from '../lib/order/elections.ts'

const tally = (votes: Record<string, number>, ...out: string[]): Tally[] => Object.entries(votes).map(([id, many]) => ({ id, votes: many, ...(out.includes(id) ? { isOut: true } : {}) }))
const one = { seats: 1, runoff: 'everyone' as const }

describe('one seat, by the book', () => {
  it('takes more than half of the ballots cast', () => {
    expect(neededToElect(10)).toBe(6)
    expect(neededToElect(11)).toBe(6)
    expect(neededToElect(1)).toBe(1)
    expect(comesTo(tally({ ana: 6, ben: 4 }), 10, one)).toEqual({ needed: 6, elected: ['ana'], left: 0, again: [] })
  })
  it('elects nobody who is a vote short, or has half', () => {
    expect(comesTo(tally({ ana: 5, ben: 5 }), 10, one)).toEqual({ needed: 6, elected: [], left: 1, again: ['ana', 'ben'] })
    expect(comesTo(tally({ ana: 5, ben: 4, cleo: 2 }), 11, one)).toMatchObject({ elected: [], again: ['ana', 'ben', 'cleo'] })
  })
  it('keeps everybody on it, also whoever has no vote at all', () => {
    expect(comesTo(tally({ ana: 2, ben: 2, cleo: 0 }), 4, one).again).toEqual(['ana', 'ben', 'cleo'])
  })
  it('has a vote that counts for nobody in how many it takes', () => {
    // Five of nine, with two that can't be read: without those it would have been five of seven.
    expect(comesTo(tally({ ana: 4, ben: 3 }), 9, one)).toMatchObject({ needed: 5, elected: [] })
    expect(comesTo(tally({ ana: 4, ben: 3 }), 7, one)).toMatchObject({ needed: 4, elected: ['ana'] })
  })
  it('elects nobody who may not serve, however many voted for them', () => {
    expect(comesTo(tally({ ana: 6, ben: 4 }, 'ana'), 10, one)).toEqual({ needed: 6, elected: [], left: 1, again: ['ben'] })
  })
  it('elects nobody where every ballot is blank', () => {
    expect(comesTo(tally({ ana: 0, ben: 0 }), 0, one)).toEqual({ needed: 1, elected: [], left: 1, again: ['ana', 'ben'] })
  })
})

describe('several seats', () => {
  it('elects two of three, the most votes first', () => {
    expect(comesTo(tally({ ana: 6, ben: 9, cleo: 5 }), 10, { seats: 2, runoff: 'everyone' })).toEqual({ needed: 6, elected: ['ben', 'ana'], left: 0, again: [] })
  })
  it('elects those with the most where more have it than there are seats', () => {
    expect(comesTo(tally({ ana: 7, ben: 9, cleo: 8 }), 10, { seats: 2, runoff: 'everyone' }).elected).toEqual(['ben', 'cleo'])
  })
  it('votes again for what is left', () => {
    expect(comesTo(tally({ ana: 9, ben: 4, cleo: 5, dan: 1 }), 10, { seats: 2, runoff: 'everyone' })).toEqual({ needed: 6, elected: ['ana'], left: 1, again: ['ben', 'cleo', 'dan'] })
  })
  it('votes again on a tie for the last seat', () => {
    expect(comesTo(tally({ ana: 9, ben: 7, cleo: 7 }), 12, { seats: 2, runoff: 'everyone' })).toEqual({ needed: 7, elected: ['ana'], left: 1, again: ['ben', 'cleo'] })
  })
  it('fills five seats, and leaves two of them where only three have it', () => {
    const votes = { ana: 12, ben: 11, cleo: 10, dan: 9, eva: 8, finn: 7 }
    expect(comesTo(tally(votes), 14, { seats: 5, runoff: 'everyone' })).toMatchObject({ needed: 8, elected: ['ana', 'ben', 'cleo', 'dan', 'eva'], left: 0 })
    expect(comesTo(tally({ ...votes, dan: 7, eva: 7 }), 14, { seats: 5, runoff: 'everyone' })).toMatchObject({ elected: ['ana', 'ben', 'cleo'], left: 2, again: ['dan', 'eva', 'finn'] })
  })
})

describe('what the documents have in its place', () => {
  it('votes again between the two with the most, and whoever has as many as the second', () => {
    const runoff = 'two-most' as const
    expect(comesTo(tally({ ana: 4, ben: 3, cleo: 2 }), 9, { seats: 1, runoff }).again).toEqual(['ana', 'ben'])
    expect(comesTo(tally({ ana: 4, ben: 2, cleo: 2, dan: 1 }), 9, { seats: 1, runoff }).again).toEqual(['ana', 'ben', 'cleo'])
    expect(comesTo(tally({ ana: 9, ben: 4, cleo: 3, dan: 1 }), 10, { seats: 2, runoff }).again).toEqual(['ben', 'cleo'])
  })
  it('has the most votes win, and only a tie voted on again', () => {
    const runoff = 'tied' as const
    expect(comesTo(tally({ ana: 4, ben: 3, cleo: 2 }), 9, { seats: 1, runoff })).toMatchObject({ elected: ['ana'], left: 0 })
    expect(comesTo(tally({ ana: 4, ben: 4, cleo: 1 }), 9, { seats: 1, runoff })).toMatchObject({ elected: [], again: ['ana', 'ben'] })
    expect(comesTo(tally({ ana: 0, ben: 0 }), 0, { seats: 1, runoff })).toMatchObject({ elected: [], again: ['ana', 'ben'] })
    expect(comesTo(tally({ ana: 5, ben: 3, cleo: 3, dan: 1 }), 9, { seats: 2, runoff })).toMatchObject({ elected: ['ana'], left: 1, again: ['ben', 'cleo'] })
  })
  it('goes by the book in all they leave open', () => {
    expect(wayOf()).toEqual({ seconded: false, runoff: 'everyone', declared: true, method: 'ballot', begins: 'once' })
    expect(wayOf({ method: 'hands', runoff: 'tied' })).toMatchObject({ method: 'hands', runoff: 'tied', declared: true })
  })
  it('holds a ballot for one person where they ask for one, unless they say otherwise', () => {
    expect(wayOf({ method: 'ballot' }).declared).toBe(false)
    expect(wayOf({ method: 'ballot', declared: true }).declared).toBe(true)
    expect(canDeclare(1, 1, wayOf())).toBe(true)
    expect(canDeclare(2, 3, wayOf())).toBe(true)
    expect(canDeclare(2, 1, wayOf())).toBe(false)
    expect(canDeclare(0, 1, wayOf())).toBe(false)
    expect(canDeclare(1, 1, wayOf({ declared: false }))).toBe(false)
  })
})

describe('what tellers write down', () => {
  it('adds up', () => {
    expect(addsUp({ ballots: 12, blank: 1, notCounted: 1, votes: [6, 4], seats: 1 })).toBeUndefined()
    expect(addsUp({ ballots: 12, blank: 1, notCounted: 1, votes: [6, 5], seats: 1 })).toBe('too-many')
    expect(addsUp({ ballots: 12, blank: 1, notCounted: 1, votes: [6, 3], seats: 1 })).toBe('too-few')
    expect(addsUp({ ballots: 2, blank: 3, notCounted: 0, votes: [], seats: 1 })).toBe('too-many')
  })
  it('lets somebody mark fewer names than there are seats, and nobody one name twice', () => {
    expect(addsUp({ ballots: 10, blank: 0, notCounted: 0, votes: [9, 4, 2], seats: 2 })).toBeUndefined()
    expect(addsUp({ ballots: 10, blank: 0, notCounted: 0, votes: [11, 4], seats: 2 })).toBe('too-many')
    expect(addsUp({ ballots: 10, blank: 0, notCounted: 0, votes: [5, 4], seats: 2 })).toBe('too-few')
  })
})
