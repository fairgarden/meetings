import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Offered } from '@fairgarden/meetings/lib/notice-times'
import { instantAt, wallAt } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './helpers/database'
import { organization } from './helpers/organization'

/** When a notice can go: the day that is offered, and what is wrong with another. */

const TENANT = '11th.garden'
const ZONE = 'America/New_York'
useDatabase()
const on = (day: string, time: string, zone = ZONE) => instantAt({ day, time }, zone)

const load = async (env: Record<string, string> = { FG_POLICY_BUNDLE: 'none' }) => {
  vi.resetModules()
  for (const key of Object.keys(process.env)) if (key.startsWith('FG_POLICY_')) delete process.env[key]
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_PROCEDURE_URL: '', FG_MEETINGS_SECRET: 'a test secret' }, env)
  const [times, { resolveSite }] = await Promise.all([import('@fairgarden/meetings/lib/notice-times'), import('@fairgarden/meetings/lib/site')])
  return { ...times, site: resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))! }
}
const MARCH = { body: 'membership', kind: 'regular', startsAt: on('2027-03-23', '18:30'), noticeDays: 10, noticeInDocuments: true } as const

describe('the time that is offered', () => {
  const offered = async (now: Date, meeting: { startsAt: Date; noticeDays: number } = MARCH, had?: Date): Promise<Offered> => (await load()).offeredFor(meeting, ZONE, now, had)

  it('is three days from now in the morning, or the last day if that is sooner', async () => {
    expect(await offered(on('2027-03-01', '15:00'))).toEqual({ at: { day: '2027-03-04', time: '09:00' } })
    expect(await offered(on('2027-03-11', '15:00'))).toEqual({ at: { day: '2027-03-13', time: '09:00' } })
  })

  it('is now on the last day, and after it', async () => {
    expect(await offered(on('2027-03-13', '15:20'))).toEqual({ now: 'last-day', at: { day: '2027-03-13', time: '17:00' } })
    expect(await offered(on('2027-03-14', '08:00'))).toMatchObject({ now: 'late', at: { day: '2027-03-15', time: '09:00' } })
    // The meeting is tomorrow morning: there is only today.
    expect(await offered(on('2027-03-22', '08:00'), { ...MARCH, startsAt: on('2027-03-23', '08:30') })).toMatchObject({ now: 'late', at: { day: '2027-03-22', time: '10:00' } })
  })

  it('is before the meeting, however soon that is', async () => {
    expect(await offered(on('2027-03-23', '16:20'))).toMatchObject({ now: 'late', at: { day: '2027-03-23', time: '18:00' } })
    // The next full hour is after it begins at half past six.
    expect(await offered(on('2027-03-23', '17:10'))).toMatchObject({ now: 'late', at: { day: '2027-03-23', time: '17:50' } })
    expect(await offered(on('2027-03-23', '18:20'))).toMatchObject({ now: 'late', at: { day: '2027-03-23', time: '18:25' } })
    // With no days to keep, it is the last day itself.
    expect(await offered(on('2027-03-23', '18:20'), { ...MARCH, noticeDays: 0 })).toMatchObject({ now: 'last-day', at: { day: '2027-03-23', time: '18:25' } })
  })

  it('is the one that a notice had that was taken back, while that is ahead and in time', async () => {
    const had = on('2027-03-08', '10:30')
    expect(await offered(on('2027-03-05', '15:00'), MARCH, had)).toEqual({ at: { day: '2027-03-08', time: '10:30' }, isAsBefore: true })
    // It has gone by.
    expect(await offered(on('2027-03-08', '10:31'), MARCH, had)).toEqual({ at: { day: '2027-03-11', time: '09:00' } })
    // The meeting is sooner than it was: the last day for its notice is March 6 now.
    expect(await offered(on('2027-03-05', '15:00'), { ...MARCH, startsAt: on('2027-03-16', '18:30') }, had)).toEqual({ at: { day: '2027-03-06', time: '09:00' } })
    // It was late already, and is no later for having been taken back.
    expect(await offered(on('2027-03-14', '08:00'), MARCH, on('2027-03-14', '12:00'))).toEqual({ at: { day: '2027-03-14', time: '12:00' }, isAsBefore: true })
  })

  it('is by the clock where the organization is, though the clocks are changed until then', async () => {
    const { at } = await offered(on('2027-03-12', '15:00'), { startsAt: on('2027-04-06', '18:30'), noticeDays: 10 })
    expect(at).toEqual({ day: '2027-03-15', time: '09:00' })
    // Summer time began on March 14: it is an hour earlier than nine o’clock was before.
    expect(instantAt(at, ZONE).toISOString()).toBe('2027-03-15T13:00:00.000Z')
    expect(on('2027-03-12', '09:00').toISOString()).toBe('2027-03-12T14:00:00.000Z')
    // It is tomorrow already in Auckland, and today where they are.
    expect(await offered(new Date('2027-03-02T02:00:00Z'))).toMatchObject({ at: { day: '2027-03-04' } })
  })
})

describe('what is wrong with a time', () => {
  /** As an organization has it whose members are told ten days before, and whose board two days: 48 hours. */
  const documents = (folder: string) => {
    mkdirSync(path.join(folder, 'soon'))
    writeFileSync(
      path.join(folder, 'soon', 'soon.rego'),
      `# METADATA
# title: "A rule"
package handbook["maple-street-community-garden"].policies["soon"]

import rego.v1

# METADATA
# title: "A rule"
# description: "What it says."
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/board-notice"
decision := {"allow": allow, "missing": []}

default allow := false

allow if input.facts["notice-hours"] >= 48
`
    )
  }
  let garden: ReturnType<typeof organization>
  beforeAll(() => {
    garden = organization(documents)
  })
  afterAll(() => garden.forget())
  const NOW = on('2027-03-01', '15:00')
  const wrong = async (goesAt: Date, { now = NOW, ...meeting }: { now?: Date; body?: string; startsAt?: Date; noticeDays?: number; noticeInDocuments?: boolean } = {}, env: Record<string, string> = garden.env) => {
    const { whyNotAt, site } = await load(env)
    return whyNotAt(site, { ...MARCH, ...meeting }, goesAt, ZONE, now)
  }

  it('is that it is over, that the meeting has begun, or that it is too far away', async () => {
    expect(await wrong(on('2027-02-28', '09:00'))).toEqual({ day: 'is-past' })
    expect(await wrong(on('2027-03-01', '09:00'))).toEqual({ time: 'is-past' })
    expect(await wrong(on('2027-03-23', '19:00'))).toEqual({ time: 'after-it' })
    expect(await wrong(on('2027-03-24', '09:00'))).toEqual({ day: 'after-it' })
    expect(await wrong(on('2027-04-11', '09:00'), { startsAt: on('2027-06-01', '18:30') })).toEqual({ day: 'too-far' })
  })

  it('is that it is too late for the documents, by the day it goes and not by today', async () => {
    expect(await wrong(on('2027-03-13', '23:00'))).toBeUndefined()
    expect(await wrong(on('2027-03-14', '09:00'))).toEqual({ day: 'too-late' })
    // It is late already: any day is as good.
    expect(await wrong(on('2027-03-15', '09:00'), { now: on('2027-03-14', '15:00') })).toBeUndefined()
  })

  it('is asked by the hour of the board', async () => {
    const board = { body: 'board', noticeDays: 2 }
    expect(await wrong(on('2027-03-21', '18:00'), board)).toBeUndefined()
    expect(await wrong(on('2027-03-21', '19:00'), board)).toEqual({ time: 'too-late-hour' })
    expect(await wrong(on('2027-03-22', '09:00'), board)).toEqual({ day: 'too-late' })
  })

  it('is none of the documents’ where they say nothing', async () => {
    const usual = { noticeDays: 7, noticeInDocuments: false }
    expect(await wrong(on('2027-03-22', '09:00'), usual, { FG_POLICY_BUNDLE: 'none' })).toBeUndefined()
    // By what was written down with the meeting, for a committee that says how early.
    expect(await wrong(on('2027-03-22', '09:00'), { body: 'committee:tool', noticeDays: 3 }, { FG_POLICY_BUNDLE: 'none' })).toEqual({ day: 'too-late' })
  })

  it('and it says what day it is where the organization is', () => {
    expect(wallAt(on('2027-03-13', '23:30'), ZONE).day).toBe('2027-03-13')
  })
})
