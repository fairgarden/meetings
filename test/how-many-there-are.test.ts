import { describe, expect, it, vi } from 'vitest'
import type { About } from '@fairgarden/meetings/lib/live/about'
import { presentAt, thoseBefore, thoseOf } from '@fairgarden/meetings/lib/live/comes'
import { open } from '@fairgarden/meetings/lib/live/doing'
import { comesOf, quorumFor, type Present } from '@fairgarden/meetings/lib/live/rules'
import { garden } from './helpers/held'

/** How many there are of a body, where that is more than those who can vote at its meeting: members with no vote, and a board with empty seats. */

let whose: string
/** What it was told of each question. */
const asked: Record<string, unknown>[] = []
vi.mock('@fairgarden/meetings/lib/policy', async (original) => {
  const real = await original<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  const asking = askingOf(() => whose, real.askRules)
  const askRules: typeof real.askRules = (...all) => {
    asked.push(all[2] as Record<string, unknown>)
    return asking(...all)
  }
  return { ...real, askRules }
})

const site = { tenant: '11th.garden' } as never
const about: About = { matters: ['removing-an-officer'], facts: { 'members-told': true, position: 'director' } }
const removed = (more: Partial<Present>, count: { for: number; against: number }, facts: About['facts'] = {}) =>
  comesOf(site, { body: 'membership', voters: 12, members: 14, present: 10, quorum: true, ...more }, { kind: 'main', takes: 'two-thirds', told: true, about: { ...about, facts: { ...about.facts, ...facts } } }, count)
const MOST = 'More than half of all members have to vote for it.'

describe('a rule that goes by everybody who is a member', () => {
  it('is told how many those are, with those who have no vote', async () => {
    whose = 'removing'
    expect(await removed({}, { for: 7, against: 3 })).toMatchObject({ adopted: false, inDocuments: true, because: [MOST] })
    expect(await removed({}, { for: 8, against: 2 })).toMatchObject({ adopted: true, inDocuments: true, because: [] })
    // Where everybody has a vote, seven of them are enough.
    expect(await removed({ members: 12 }, { for: 7, against: 3 })).toMatchObject({ adopted: true })
  })
  it('says what it wasn’t told, where nobody could ask the members service', async () => {
    whose = 'removing'
    expect(await removed({ members: undefined }, { for: 8, against: 2 })).toMatchObject({ unknown: true, untold: ['all-members'], inDocuments: false })
  })
  it('asks for the reasons by themselves, and not only that everybody knew', async () => {
    whose = 'removing'
    expect((await removed({}, { for: 8, against: 2 }))?.unsaid).toEqual([expect.stringContaining('Everybody has the reasons in writing first.')])
    expect(await removed({}, { for: 8, against: 2 }, { 'notice-given': false })).toMatchObject({ adopted: true, unmet: ['Everybody has the reasons in writing first.'] })
  })
})

describe('who is counted as a member', () => {
  const rows = garden()
  const [one, other, ...others] = rows.attendees
  const its = (more: Partial<(typeof rows)['meeting']>, ...attendees: (typeof rows)['attendees']) => thoseOf({ meeting: { ...rows.meeting, rosterAt: new Date(), ...more }, attendees })
  it('is everybody on the list from the members service, whoever is there without an account, and nobody who left', () => {
    const all = [{ ...one, onBody: true, votes: false }, ...[other, ...others].map((each) => ({ ...each, onBody: true, votes: true }))]
    expect(its({}, ...all)).toMatchObject({ voters: all.length - 1, members: all.length })
    expect(its({ withoutAccount: 3 }, ...all)).toMatchObject({ voters: all.length + 2, members: all.length + 3 })
    // One of those three came, and was written down by name; a guest was too.
    const came = { ...one, id: 'came', account: null, onBody: null, votes: true }
    expect(its({ withoutAccount: 3 }, ...all, came, { ...came, id: 'guest', votes: false })).toMatchObject({ voters: all.length + 2, members: all.length + 3 })
    expect(its({}, ...all, { ...one, id: 'left', account: 'left', onBody: false, votes: false })).toMatchObject({ members: all.length })
    // They are members as anybody is, and can neither vote nor be there.
    expect(its({ suspended: 2 }, ...all)).toMatchObject({ voters: all.length - 1, members: all.length + 2 })
  })
  it('is nobody’s to say where the list was typed in', () => {
    expect(its({ rosterAt: null }, ...rows.attendees)).not.toHaveProperty('members')
    expect(its({ body: 'board' }, ...rows.attendees)).not.toHaveProperty('members')
  })
})

describe('a board with an empty seat', () => {
  const board = (count: number) => {
    const { meeting, attendees } = garden()
    return { meeting: { ...meeting, body: 'board' as const }, attendees: attendees.slice(0, count).map((one) => ({ ...one, votes: true, onBody: true })) }
  }
  it('has as many seats as the documents say, and more than half of those have to be there', async () => {
    whose = 'removing'
    const { those, seen } = await thoseBefore(site, board(4))
    expect([seen.seats, those]).toEqual([5, expect.objectContaining({ voters: 4, seats: 5 })])
    // Of five with two empty seats it takes all three, and of five with three empty ones nothing can be decided.
    expect(await quorumFor(site, (await thoseBefore(site, board(3))).those)).toMatchObject({ needed: 3, inDocuments: true })
    expect(await quorumFor(site, (await thoseBefore(site, board(2))).those)).toMatchObject({ needed: 3, inDocuments: true })
  })
  it('tells the documents how many of its seats somebody has, where that is fewer', async () => {
    whose = 'removing'
    const all = (seats?: number) => ({ body: 'board' as const, voters: 4, present: 3, quorum: true, ...(seats ? { seats } : {}) })
    const facts = async (seats?: number) => {
      asked.length = 0
      await comesOf(site, all(seats), { kind: 'main', takes: 'majority', told: true, about: { matters: ['decision'], facts: {} } }, { for: 3, against: 0 })
      return asked.filter((one) => one['entire-body'] !== undefined).map((one) => [one['entire-body'], one['in-office']])
    }
    expect(await facts(6)).toEqual([[6, 4]])
    // With no empty seat there is nothing to tell apart.
    expect(await facts(4)).toEqual([[4, undefined]])
    expect(await facts()).toEqual([[4, undefined]])
  })
  it('keeps how many those are, for each vote of that meeting', () => {
    const held = { ...garden(), ...board(4) }
    const now = open(held, { needed: 3, seen: { voters: 4, inDocuments: true, seats: 5 } })
    expect(thoseOf(now)).toMatchObject({ voters: 4, seats: 5 })
  })
  it('never has more officers there than people, where nobody has written down who is there', () => {
    const held = { ...garden(), ...board(4) }
    const now = open({ ...held, attendees: held.attendees.map((one) => ({ ...one, positions: ['Chair'], status: 'expected' as const, markedAt: null })) }, { needed: 1, seen: { voters: 4, inDocuments: true } })
    expect(presentAt(now)).toMatchObject({ isUnsure: true, present: 1, officers: 1 })
  })
})
