import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, changeItem, setAside } from '@fairgarden/meetings/lib/agenda'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { scheduleMeeting, wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { bringYear } from '@fairgarden/meetings/lib/year/bringing'
import { TENANT } from './helpers/neighbors'
import { BLANK, useMeetings, ZONE } from './helpers/meeting'
import { ana, ben, dan } from './helpers/people'
import { documents, mondayOf, monthOf, theGardensYear, wasHeld } from './helpers/season'
import { MEMBERS_YEAR } from './helpers/year'

/** What the year brings, on the agendas that are there. */

vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (...asked: Parameters<typeof import('./helpers/season').answer>) => (await import('./helpers/season')).answer(...asked) }))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const { database, siteOf } = useMeetings()
beforeEach(() => {
  documents.year = theGardensYear
  documents['order-of-business'] = { terms: { order: ['Minutes', 'Reports', 'Unfinished business', 'New business'] } }
})

const schedule = (day: string, { body = 'membership', by = ben, kind = 'regular' as 'regular' | 'special' }: { body?: BodyRef; by?: Who; kind?: 'regular' | 'special' } = {}) =>
  scheduleMeeting(siteOf(), by, { body, kind, title: null, purpose: kind === 'special' ? 'The fence' : null, at: { day, time: '18:30' }, lasts: 60, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
const itsItems = async (code: string): Promise<Item[]> => {
  const whole = (await wholeMeeting(TENANT, code))!
  return [...whole.items].sort((one, other) => one.position - other.position)
}
/** What is on an agenda by the year, in its order. */
const byYear = async (code: string) => (await itsItems(code)).filter(({ year, state }) => year && state === 'on')
const titles = async (code: string) => (await byYear(code)).map(({ title }) => title)
const named = async (code: string, title: string) => (await itsItems(code)).find((one) => one.title === title)!
const did = async (code: string, what: string) => (await database.pool.query('select by, detail from meetings_changes where meeting = $1 and what = $2 order by revision', [code, what])).rows
const emails = async () => (await database.pool.query("select sub, next_at, about from meetings_emails where about->>'what' = 'year-asks' order by sub")).rows

describe('an agenda that is begun', () => {
  it('has what the year brings to its month, and what goes to committees at the end of new business', async () => {
    const code = await schedule(mondayOf(3))
    expect(await titles(code)).toEqual(['The annual budget', 'Work for the Compost Committee'])
    const [budget, work] = await byYear(code)
    expect(budget).toMatchObject({ kind: 'motion', motion: 'the annual budget be adopted as presented.', mover: null, year: { from: { ref: 'position:treasurer', name: 'Treasurer' }, months: [monthOf(3)], policy: { title: 'The garden’s year' } } })
    // Nobody was asked before to do what is for March.
    expect(work.work).toMatchObject([{ committee: 'Compost Committee', tasks: [{ title: 'Ordering the plants', due: { month: monthOf(3) } }, { title: 'Cleaning the shed', due: { month: monthOf(4) } }] }])
    expect(await did(code, 'year-brought')).toEqual([{ by: '', detail: { titles: ['The annual budget', 'Ordering the plants', 'Cleaning the shed'] } }])
  })
  it('puts a report where the reports are, and something that is asked for later before the work', async () => {
    const code = await schedule(mondayOf(5))
    const { id } = await addItem(siteOf(), code, ben, { ...BLANK, title: 'The gate', motion: 'the gate be painted' })
    const whole = (await wholeMeeting(TENANT, code))!
    const line = [...whole.sections.map(({ name, position }) => ({ name, position })), ...whole.items.map(({ title, id, position }) => ({ name: title ?? id, position }))].sort((one, other) => one.position - other.position).map(({ name }) => name)
    expect(line).toEqual(['Minutes', 'Reports', 'The treasurer’s report', 'Unfinished business', 'New business', 'The gate', 'Work for the Compost Committee'])
    expect(whole.items.some((one) => one.id === id)).toBe(true)
  })
  it('is as it always was where the documents can’t be read, say nothing, or it is a special one', async () => {
    documents.year = () => undefined
    expect(await titles(await schedule(mondayOf(3)))).toEqual([])
    documents.year = () => null
    expect(await titles(await schedule(mondayOf(4)))).toEqual([])
    documents.year = theGardensYear
    expect(await titles(await schedule(mondayOf(5), { kind: 'special' }))).toEqual([])
  })
})

describe('an agenda that is opened again', () => {
  it('has each thing once, also when two open it at the same moment', async () => {
    documents.year = () => null
    const code = await schedule(mondayOf(3))
    documents.year = theGardensYear
    await Promise.all([bringYear(siteOf(), 'membership'), bringYear(siteOf(), 'membership'), bringYear(siteOf(), 'membership')])
    expect(await titles(code)).toEqual(['The annual budget', 'Work for the Compost Committee'])
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
  })
  it('goes with the documents until everybody is told of it, and no longer', async () => {
    const code = await schedule(mondayOf(3))
    documents.year = () => ({ terms: { business: MEMBERS_YEAR.map((one) => (one.id === 'budget' ? { ...one, title: 'Next year’s budget' } : one)).filter(({ id }) => id !== 'shed' && id !== 'plant-order') } })
    expect(await bringYear(siteOf(), 'membership')).toBe(true)
    expect(await titles(code)).toEqual(['Next year’s budget'])
    await sendNotice(siteOf(), code, ben)
    documents.year = theGardensYear
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    expect(await titles(code)).toEqual(['Next year’s budget'])
  })
  it('keeps what somebody made of it, and what they took off', async () => {
    const code = await schedule(mondayOf(3))
    const [budget] = await byYear(code)
    await changeItem(siteOf(), code, ben, budget.id, { title: 'The budget, once more' })
    documents.year = () => ({ terms: { business: [] } })
    await bringYear(siteOf(), 'membership')
    expect(await titles(code)).toEqual(['The budget, once more'])
    documents.year = theGardensYear
    await setAside(siteOf(), code, ben, budget.id, 'It was adopted last week', { mayOrder: null })
    await bringYear(siteOf(), 'membership')
    expect(await titles(code)).toEqual(['Work for the Compost Committee'])
  })
  it('has the plan of the one before it: another that is put between takes what is for its month', async () => {
    const april = await schedule(mondayOf(4))
    // Without one before it, it has its own month alone.
    expect(await titles(april)).not.toContain('The annual budget')
    const march = await schedule(mondayOf(3))
    expect(await titles(march)).toEqual(['The annual budget', 'Work for the Compost Committee'])
    expect((await named(april, 'Work for the Compost Committee')).work).toMatchObject([{ tasks: [{ title: 'Planting the beds' }] }])
  })
  it('ties what somebody put there under the same name', async () => {
    documents.year = () => null
    const code = await schedule(mondayOf(3))
    const { id } = await addItem(siteOf(), code, ben, { ...BLANK, title: 'Annual budget', motion: 'the budget be adopted' })
    documents.year = theGardensYear
    await bringYear(siteOf(), 'membership')
    expect((await byYear(code)).map((one) => [one.id === id, one.title, one.year!.line])).toEqual([[true, 'Annual budget', 'budget'], [false, 'Work for the Compost Committee', 'work']])
  })
})

describe('a motion without words', () => {
  it('has whoever brings it told in time, once', async () => {
    const code = await schedule(mondayOf(4))
    expect(await emails()).toMatchObject([{ sub: 'dan', about: { what: 'year-asks', code } }])
    expect((await named(code, 'The spring projects')).year).toMatchObject({ whom: ['dan'] })
    await bringYear(siteOf(), 'membership')
    expect(await emails()).toHaveLength(1)
  })
  it('is something to talk about once everybody is told of the meeting, and nobody is told to write it any more', async () => {
    const code = await schedule(mondayOf(4))
    await sendNotice(siteOf(), code, ben)
    const those = await byYear(code)
    expect(those.map(({ title, kind }) => [title, kind])).toEqual([['The spring planting', 'report'], ['The spring projects', 'report'], ['Work for the Compost Committee', 'motion']])
    expect(await emails()).toEqual([])
  })
  it('is theirs to write, and a motion with that', async () => {
    const code = await schedule(mondayOf(4))
    const { id } = await named(code, 'The spring projects')
    await changeItem(siteOf(), code, dan, id, { motion: 'the group build two benches', mover: 'dan' })
    await sendNotice(siteOf(), code, ben)
    expect(await named(code, 'The spring projects')).toMatchObject({ kind: 'motion', motion: 'the group build two benches' })
  })
})

describe('after a long time without a meeting', () => {
  it('the members have what the executive committee did for them', async () => {
    const [october, winter] = [await schedule(mondayOf(10)), await schedule(mondayOf(2, 1), { body: 'executive', by: ana })]
    expect(await titles(winter)).toEqual(['The treasurer’s report'])
    await wasHeld(database.pool, october)
    await wasHeld(database.pool, winter)
    const march = await schedule(mondayOf(3, 1))
    const [first] = await byYear(march)
    expect(first).toMatchObject({ kind: 'report', title: 'What the executive committee did since October', year: { as: 'between', did: [{ title: 'The treasurer’s report', day: mondayOf(2, 1), meeting: winter }] } })
  })
  it('the last one before it has somebody else approve its minutes, and all the work of the winter', async () => {
    const october = await schedule(mondayOf(10))
    const those = await byYear(october)
    expect(those.at(-1)).toMatchObject({ kind: 'motion', title: 'The minutes of this meeting', motion: 'the executive committee approve the minutes of this meeting', year: { as: 'minutes', to: 'executive' } })
    expect(those.find(({ work }) => work)!.work!.flatMap(({ tasks }) => tasks.map(({ title }) => title))).toEqual(['Bringing the potted plants in', 'Cleaning the shed roof', 'Raking the leaves', 'Trimming back the grapevines', 'Ordering the plants', 'Putting up the decorations'])
  })
})
