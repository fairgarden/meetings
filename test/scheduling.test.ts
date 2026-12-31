import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { scheduleMeeting, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { bodiesKept, offerAs, offersFor, type Offers } from '@fairgarden/meetings/lib/scheduling'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'
import { organization } from './helpers/organization'
import { ana, ben, dan, finn } from './helpers/people'

/** What somebody who schedules a meeting is offered: the day the documents have, and when most are free. */

const database = useDatabase()
const neighbors = useNeighbors()
let garden: ReturnType<typeof organization>
let site: Site
const ZONE = 'America/New_York'
/** A Monday morning there. The documents have the second Tuesday at 7 PM, told 10 days before. */
const NOW = new Date('2027-01-04T15:00:00Z')

beforeAll(() => {
  garden = organization((documents) => {
    const bodies = path.join(documents, 'bylaws/committees/bodies/bodies.rego')
    writeFileSync(bodies, readFileSync(bodies, 'utf8').replace('{"id": "executive"}', '{"id": "executive", "meets": {"often": "quarterly", "week": "last", "day": "thursday"}}'))
  })
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret' }, garden.env)
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
afterAll(() => garden.forget())
beforeEach(async () => {
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  await database.pool.query('insert into meetings_settings (tenant, time_zone) values ($1, $2)', [TENANT, ZONE])
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

const FREE: (typeof neighbors)['free'] = { ana: { thursday: [18, 21] }, ben: { thursday: [18, 22], monday: [18, 21] }, eva: { thursday: [17, 21] }, finn: { monday: [17, 20] } }
const those = ({ offers }: Offers) => offers.map((one) => [one.why, offerAs(one), one.noticeBy, one.isLate, ...(one.why === 'free' ? [`${one.free} of ${one.answered}`] : [])])
const NEXT: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: '2099-01-13', time: '19:00' }, lasts: 120, where: { at: 'call' }, joinUrl: null }

it('somebody schedules the meetings of those they keep, the members first', async () => {
  const refs = async (who: typeof ana) => (await bodiesKept(site, who)).map(({ ref }) => ref)
  expect([await refs(ben), await refs(dan), await refs(finn)]).toEqual([['membership', 'board', 'executive'], ['committee:tool'], []])
})

describe('the days it could be', () => {
  it('are the one in the documents, and the first on which many are free', async () => {
    neighbors.free = FREE
    const offered = await offersFor(site, 'membership', NOW)
    expect(those(offered)).toEqual([
      // Late by now: ten days before it was Saturday.
      ['documents', '2027-01-12T19:00', '2027-01-02', true],
      ['free', '2027-01-21T18:00', '2027-01-11', false, '3 of 4'],
    ])
    expect(offered).toMatchObject({ timeZone: ZONE, lasts: 120, notice: { days: 10, inDocuments: true }, last: undefined })
  })

  it('are after the last there was, and none on which they meet already', async () => {
    neighbors.free = FREE
    const code = await scheduleMeeting(site, ben, { ...NEXT, lasts: 60 })
    await database.pool.query("update meetings_meetings set starts_at = '2027-01-12T19:00-05', ends_at = '2027-01-12T20:00-05' where code = $1", [code])
    const other = await scheduleMeeting(site, ben, { ...NEXT, kind: 'special', purpose: 'The empty lot.' })
    await database.pool.query("update meetings_meetings set starts_at = '2027-01-21T18:00-05', ends_at = '2027-01-21T19:00-05' where code = $1", [other])
    const offered = await offersFor(site, 'membership', NOW)
    expect(those(offered).map(([, at]) => at)).toEqual(['2027-02-09T19:00', '2027-01-28T18:00'])
    // The last there is, to begin its place and its call from.
    expect(offered.last?.code).toBe(other)
  })

  it('begin with the one that somebody picked in the year ahead, where the documents have it and nothing is planned for it', async () => {
    const documentsDay = async (on: string) => those(await offersFor(site, 'membership', NOW, on))[0]?.slice(0, 2)
    expect(await documentsDay('2027-04-13')).toEqual(['documents', '2027-04-13T19:00'])
    // No second Tuesday, and one that is over.
    for (const day of ['2027-04-14', '2026-04-14']) expect(await documentsDay(day), day).toEqual(['documents', '2027-01-12T19:00'])
    const code = await scheduleMeeting(site, ben, NEXT)
    await database.pool.query("update meetings_meetings set starts_at = '2027-04-13T19:00-04', ends_at = '2027-04-13T20:00-04' where code = $1", [code])
    expect(await documentsDay('2027-04-13')).toEqual(['documents', '2027-05-11T19:00'])
    // One in between that nobody has planned.
    expect(await documentsDay('2027-02-09')).toEqual(['documents', '2027-02-09T19:00'])
  })

  it('of a body the documents have no day for are only when they are free', async () => {
    const offered = await offersFor(site, 'committee:compost', NOW)
    expect([offered.regular, offered.dayAlone, offered.offers, offered.lasts]).toEqual([null, null, [], 120])
  })

  it('of a committee are its own, where the documents have one', async () => {
    const offered = await offersFor(site, 'committee:tool', NOW)
    expect(those(offered)).toEqual([['documents', '2027-01-04T18:30', null, false]])
    // No document says how early they are told, so nothing is late.
    expect(offered.notice.inDocuments).toBe(false)
    expect(offered.lasts).toBe(60)
    // By another name for the same.
    expect(those(await offersFor(site, 'committee:tools', NOW))).toEqual(those(offered))
  })

  it('are only half of one where the documents have no hour, until there was one to go by', async () => {
    const offered = await offersFor(site, 'executive', NOW)
    expect([offered.dayAlone, offered.offers]).toEqual(['2027-01-28', []])
    const code = await scheduleMeeting(site, ben, { ...NEXT, body: 'executive' })
    // January's was held in February.
    await database.pool.query("update meetings_meetings set starts_at = '2027-02-10T18:15-05', ends_at = '2027-02-10T19:15-05' where code = $1", [code])
    const after = await offersFor(site, 'executive', NOW)
    expect([after.dayAlone, those(after)]).toEqual([null, [['documents', '2027-04-29T18:15', '2027-04-22', false]]])
  })
})

describe('when people are free', () => {
  const week = async () => (await offersFor(site, 'membership', NOW)).week

  it('is how many of them, on each day at each hour', async () => {
    neighbors.free = FREE
    const said = await week()
    if (!('hours' in said)) throw new Error('nothing was said')
    expect([said.of, said.answered, said.hours, said.most]).toEqual([6, 4, ['17:00', '18:00', '19:00', '20:00'], 3])
    expect([said.free('thursday', '18:00'), said.free('monday', '18:00'), said.free('sunday', '18:00')]).toEqual([3, 2, 0])
    expect(neighbors.kept.find(({ path }) => path === 'availabilityreviews')?.body?.spec).toMatchObject({ purpose: 'Meeting', minutes: 120, accounts: ['ana', 'ben', 'cleo', 'dan', 'eva', 'finn'] })
  })

  it('has every hour from the first somebody is free at to the last, and none before or after', async () => {
    neighbors.free = { ana: { saturday: [9, 11] }, ben: { monday: [18, 20] }, eva: { sunday: [12, 14] } }
    const said = await week()
    expect(said).toMatchObject({ hours: ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'], most: 1 })
    expect('free' in said && [said.free('saturday', '09:00'), said.free('saturday', '15:00')]).toEqual([1, 0])
  })

  it('has the half hours where they are all there is', async () => {
    neighbors.free = { ana: { monday: [17.5, 19.5] }, ben: { monday: [17.5, 19.5] }, eva: { monday: [18.5, 20.5] } }
    expect(await week()).toMatchObject({ hours: ['17:30', '18:00', '18:30'], most: 2 })
  })

  it('is not said where that would say who', async () => {
    neighbors.free = { ana: FREE.ana, ben: FREE.ben }
    expect(await week()).toEqual({ why: 'too-few' })
    neighbors.kept.length = 0
    expect((await offersFor(site, 'committee:tool', NOW)).week).toEqual({ why: 'too-few' })
    expect(neighbors.kept.some(({ path }) => path === 'availabilityreviews')).toBe(false)
  })

  it('only helps: the day in the documents is there without it', async () => {
    neighbors.instead = ({ path }) => (path === 'availabilityreviews' ? { status: 500 } : undefined)
    const offered = await offersFor(site, 'membership', NOW)
    expect([offered.week, offered.offers.map(({ why }) => why)]).toEqual([{ why: 'not-asked' }, ['documents']])
  })
})
