import { beforeAll, describe, expect, it, vi } from 'vitest'
import { correctElection, correctMotion, correctPeople } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/minutes/correct/[of]/actions'
import { suggestOne } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/_suggested/actions'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { STAYS, WHOSE, type Answer } from '@fairgarden/meetings/lib/kept-form'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { suggestedOn, suggestionsOf, waitingSuggestions } from '@fairgarden/meetings/lib/minutes/suggesting'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, formOf, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What whoever keeps the minutes says of something in them in their own words, beside the boxes: nobody can put that into the record, so the meeting that approves them has it before it. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('next/server', () => ({ after: () => undefined }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', async (load) => ({ ...(await load<object>()), redirect: () => undefined }))
vi.mock('@fairgarden/meetings/lib/afterwards', () => ({ afterwards: () => undefined }))
vi.mock('@fairgarden/meetings/lib/session', async (load) => ({ ...(await load<object>()), currentSession: async () => ({ sub: 'ben', tenant: TENANT }) }))
vi.mock('@fairgarden/meetings/lib/site-request', () => ({ siteOf: async () => all.siteOf() }))

const all = useMeetings()
const { siteOf, begun, overAndSent, approving, now } = all
let site: Site
beforeAll(() => void (site = siteOf()))

const BENCHES: Partial<Written> = { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' }
const place = { tenant: `host~${TENANT}`, locale: 'en' }
const form = (says: Record<string, string | string[]>) => formOf({ [WHOSE]: 'ben', [STAYS]: '', why: '', ...says })
/** Adopted by 5 to 1, somebody elected who stood alone, over, and everybody was sent the minutes. */
const held = async () => {
  const its = await begun(BENCHES, election({ id: 'secretary', title: 'Secretary' }))
  const [benches, secretary] = its.ids
  await its.press('step', { step: `item:${benches}` })
  const motion = topOf((await its.press('put', { item: benches })).motions)!.id
  await its.press('second', { motion })
  await its.press('put-to-vote', { motion, method: 'counted' })
  await its.press('decide', { motion, adopted: 'yes', for: '5', against: '1' })
  await its.press('step', { step: `item:${secretary}` })
  await its.press('ask-names', { item: secretary })
  await its.press('nominate', { item: secretary, candidate: 'Dan W.' })
  await its.press('close-names', { item: secretary })
  await its.press('declare-alone', { item: secretary })
  await overAndSent(its)
  const record = await now(its.code)
  const [dan] = record.candidates
  const there = record.attendees.map(({ id }) => id)
  const as = {
    motion: (says: Record<string, string>): Promise<Answer | undefined> => correctMotion(place, its.code, motion, 'Benches', {}, form({ mover: 'Dan W.', words: BENCHES.motion!, for: '5', against: '1', ...says })),
    election: (says: Record<string, string>): Promise<Answer | undefined> => correctElection(place, its.code, secretary, 'Secretary', {}, form({ elected: dan.id, ...says })),
    people: (says: Record<string, string>): Promise<Answer | undefined> => correctPeople(place, its.code, {}, form({ there, 'besides-votes': 'no', ...says })),
  }
  return { ...its, motion, secretary, as }
}
const there = async (code: string) => (await suggestionsOf(TENANT, [code])).map(({ about, words, right, why, by }) => ({ about, words, right, why, by: by.map(({ account }) => account) }))

describe('what somebody suggests of a count that was put right since everybody was sent the minutes', () => {
  it('has both numbers that are other than everybody was sent, as the meeting can turn down what they were looking at', async () => {
    const its = await held()
    expect(await its.as.motion({ for: '4', against: '2', why: 'Counted wrong.' })).toBeUndefined()
    expect(await suggestOne(place, its.code, its.motion, null, {}, form({ mover: 'Dan W.', words: BENCHES.motion!, for: '4', against: '1' }))).toBeUndefined()
    expect(await there(its.code)).toMatchObject([{ about: its.motion, right: { of: 'motion', count: { for: 4, against: 1 } } }])
  })
})

describe('what whoever keeps the minutes says in their own words beside the boxes', () => {
  it('is before the meeting that approves them, for whatever it is about, and asks for no reason', async () => {
    const its = await held()
    const before = await now(its.code)
    expect(await its.as.motion({ correction: 'It was for the lawn by the gate' })).toBeUndefined()
    expect(await its.as.election({ correction: 'Dan said that he takes it for one year.' })).toBeUndefined()
    expect(await its.as.people({ correction: 'Eva left at eight.' })).toBeUndefined()
    expect(await there(its.code)).toEqual([
      { about: its.motion, words: 'It was for the lawn by the gate.', right: null, why: null, by: ['ben'] },
      { about: its.secretary, words: 'Dan said that he takes it for one year.', right: null, why: null, by: ['ben'] },
      { about: null, words: 'Eva left at eight.', right: null, why: null, by: ['ben'] },
    ])
    // In the record there is nothing other, and it is on the first page as anybody’s would be.
    expect((await now(its.code)).motions).toEqual(before.motions)
    expect(await waitingSuggestions(TENANT, ben)).toMatchObject([{ count: 3 }])
    const { corrections, item, press, code } = await approving(its.code)
    expect((await suggestedOn(siteOf(), (await now(code)).items, 'en')).get(its.code)).toHaveLength(3)
    const [first, ...others] = await corrections()
    expect(first).toMatchObject({ about: its.motion, words: 'It was for the lawn by the gate.', by: [{ account: 'ben' }] })
    for (const { id } of others) await press('settled', { item, which: id, end: 'rejected' })
    await press('settled', { item, which: first.id, end: 'agreed' })
    expect((await press('approve-minutes', { item })).items.find(({ id }) => id === item)!.outcome).toBe('adopted')
  })

  it('goes beside what the boxes put right at once, which has a reason', async () => {
    const its = await held()
    const both = { for: '4', against: '2', correction: 'Finn asked for the count.' }
    expect(await its.as.motion(both)).toMatchObject({ wrong: { why: 'needs-why' } })
    expect([(await now(its.code)).motions[0].for, await there(its.code)]).toEqual([5, []])
    expect(await its.as.motion({ ...both, why: 'It was read wrong.' })).toBeUndefined()
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 4, against: 2 })
    // The reason is for the chair and them alone, so it doesn’t go along with the words.
    expect(await there(its.code)).toEqual([{ about: its.motion, words: 'Finn asked for the count.', right: null, why: null, by: ['ben'] }])
  })

  it('leaves why the boxes are changed to be asked, at once with whatever else is', async () => {
    const its = await held()
    // Somebody of that name was there already, and nobody said that this is another.
    expect(await its.as.people({ besides: 'Dan W.' })).toMatchObject({ wrong: { 'besides-another': 'same-name', why: 'needs-why' } })
    expect(await its.as.people({ besides: 'Dan W.', 'besides-another': 'yes' })).toMatchObject({ wrong: { why: 'needs-why' } })
    expect(await its.as.motion({ for: '', correction: 'Finn asked for the count.' })).toMatchObject({ wrong: { for: 'needs-count', why: 'needs-why' } })
    expect(await there(its.code)).toEqual([])
  })

  it('has to be there where nothing in the boxes is other', async () => {
    const its = await held()
    for (const as of [its.as.motion, its.as.election, its.as.people]) {
      expect(await as({})).toMatchObject({ error: 'nothing-other' })
      expect(await as({ correction: '  ' })).toMatchObject({ error: 'nothing-other' })
    }
    expect(await there(its.code)).toEqual([])
  })

  it('is there once, however often it is sent', async () => {
    const its = await held()
    for (let times = 0; times < 2; times += 1) expect(await its.as.motion({ correction: 'It was for the lawn.' })).toBeUndefined()
    expect(await there(its.code)).toHaveLength(1)
  })
})
