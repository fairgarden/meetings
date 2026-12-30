import { beforeAll, describe, expect, it } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import { addPerson, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import type { Site } from '@fairgarden/meetings/lib/site'
import { atOnce, isServer } from './helpers/database'
import { election, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** Whoever is on the list is found by their name, wherever somebody types it. */

const { database, siteOf, planned, begun, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const wrong = (says: Record<string, string>) => expect.objectContaining({ says: { wrong: says } }) as never

describe('somebody who is written down as being there', () => {
  const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
  const gia = { name: 'Gia B.', votes: 'yes', as: 'here' }
  const called = async (code: string, name: string) => (await now(code)).attendees.filter((one) => one.name === name).length

  it('is asked about where the list has that name, and is there twice only where there are two', async () => {
    const { press, code } = await begun(benches)
    await press('person', gia)
    await expect(press('person', { ...gia, name: 'gia b.' })).rejects.toThrow(wrong({ another: 'same-name' }))
    // One of the members is called that, and was only not found on the list.
    await expect(press('person', { ...gia, name: 'Dan W.' })).rejects.toThrow(NotTaken)
    expect([await called(code, 'Gia B.'), await called(code, 'Dan W.')]).toEqual([1, 1])
    await press('person', { ...gia, another: 'yes' })
    expect(await called(code, 'Gia B.')).toBe(2)
  })
  it.runIf(isServer)('and is there once where it is pressed twice', async () => {
    const { press, code } = await begun(benches)
    const said = await atOnce(database, code, [1, 2].map(() => () => press('person', gia).then(() => 'done', (error: unknown) => (error instanceof NotTaken ? 'asked' : error))))
    expect([said.sort(), await called(code, 'Gia B.')]).toEqual([['asked', 'done'], 1])
  })
  it('before the meeting, and as the record is put right, as at it', async () => {
    const { code } = await planned(benches)
    await expect(addPerson(site, code, ben, { name: 'Dan W.', votes: true })).rejects.toThrow(why('same-name'))
    await addPerson(site, code, ben, { name: 'Dan W.', votes: true, isAnother: true })
    expect((await wholeMeeting(TENANT, code))!.attendees.filter(({ name }) => name === 'Dan W.')).toHaveLength(2)

    const held = await begun(benches)
    await held.press('step', { step: 'adjourn' })
    await held.press('adjourn')
    const there = held.now.attendees.map(({ id }) => id)
    const right = (isAnother?: boolean) => putRight(site, held.code, ben, { of: 'people', about: null, why: 'He came late.' }, (is, doing) => putPeopleRight(is, { there, besides: [{ name: 'Dan W.', votes: true, ...(isAnother ? { isAnother } : {}) }] }, { ...doing, isOfficer: () => false }))
    await expect(right()).rejects.toThrow(why('same-name'))
    await right(true)
    expect(await called(held.code, 'Dan W.')).toBe(2)
  })
})

describe('a name that the tellers write down', () => {
  const secretary = election({ id: 'secretary', title: 'Secretary' })
  const opened = async () => {
    const { ids: [item], press, code } = await begun(secretary)
    await press('step', { step: `item:${item}` })
    await press('ask-names', { item })
    for (const candidate of ['Dan W.', 'Eva S.']) await press('nominate', { item, candidate })
    await press('close-names', { item })
    await press('open-ballot', { method: 'paper', 'teller-1': 'Ana R.', 'teller-2': 'Ben O.' })
    const ballot = (await now(code)).ballots.at(-1)!
    const [dan, eva] = ballot.choices.map(({ id }) => id)
    const count = (says: Record<string, string>) => press('count-ballot', { ballot: ballot.id, ballots: '6', [`votes-${dan}`]: '2', [`votes-${eva}`]: '2', ...says })
    return { press, code, item, ballot, dan, eva, count }
  }

  it('is the candidate who is called that, as it is where somebody votes on their own phone', async () => {
    const { press, code, item, ballot, dan, eva, count } = await opened()
    await count({ 'written-1': 'dan w.', 'written-votes-1': '2' })
    expect((await now(code)).counts.map(({ choice, votes }) => [choice, votes]).sort()).toEqual([[dan, 4], [eva, 2]].sort())
    // It takes four of six.
    await press('declare-ballot', { ballot: ballot.id })
    expect((await now(code)).items.find(({ id }) => id === item)!.outcome).toBe('done')
  })
  it('and can’t have more votes with that than there were ballots', async () => {
    const { count } = await opened()
    await expect(count({ 'written-1': 'Dan W.', 'written-votes-1': '5' })).rejects.toThrow(NotTaken)
  })
})
