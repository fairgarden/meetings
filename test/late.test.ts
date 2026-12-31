import { beforeEach, describe, expect, it, vi } from 'vitest'
import { changeDetails } from '@fairgarden/meetings/lib/meetings'
import { lateFor } from '@fairgarden/meetings/lib/joined-since'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { sendNotice, stepsBefore } from '@fairgarden/meetings/lib/notices'
import { offeredFor } from '@fairgarden/meetings/lib/notice-times'
import { noticeDueIs, noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import type { Permission } from '@fairgarden/meetings/lib/policy'
import type { Question } from '@fairgarden/meetings/lib/standards'
import { noticeFor } from '@fairgarden/meetings/lib/planning-rules'
import { instantAt, wallAt } from '@fairgarden/meetings/lib/times'
import { TENANT } from './helpers/neighbors'
import { useMeetings, ZONE } from './helpers/meeting'
import { ben } from './helpers/people'

/** What is late: by the documents, and by the hour where they say it so; and never by what is usual alone. */

/** What the documents say by now: nothing, or a rule of theirs, or that they can't be read. */
let documents: Partial<Record<Question, (facts: Record<string, unknown>) => Permission | undefined>> = {}
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({
  ...(await load<object>()),
  askRules: async (_: unknown, question: Question, facts: Record<string, unknown>) => {
    if (!documents[question]) return { answered: false }
    const said = documents[question](facts)
    return said && { answered: true, ...said }
  },
}))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const { database, planned, acting, siteOf } = useMeetings()
beforeEach(() => {
  documents = {}
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
const daysBefore = (least: number) => ({ 'notice-days': days }: Record<string, unknown>): Permission => (Number(days) >= least ? { allow: true } : { allow: false, reasons: {} })

const on = (day: string, time: string) => instantAt({ day, time }, ZONE)
/** A meeting on March 23 at 6:30 PM, with what the documents say of its notice. */
const inMarch = async (says: { days: number; hours?: number; inDocuments: boolean }) => {
  const { code } = await planned()
  await database.pool.query('update meetings_meetings set starts_at = $2, ends_at = $3, notice_days = $4, notice_hours = $5, notice_in_documents = $6 where code = $1', [code, on('2027-03-23', '18:30'), on('2027-03-23', '20:30'), says.days, says.hours ?? null, says.inDocuments])
  return (await wholeMeeting(TENANT, code))!
}
const lateAt = (whole: Awaited<ReturnType<typeof inMarch>>, now: Date) => stepsBefore(whole, undefined, now).filter(({ is }) => is === 'late').map(({ what }) => what)

describe('the notice of a meeting', () => {
  it('is late for nobody where no document says how early it goes', async () => {
    const whole = await inMarch({ days: 7, inDocuments: false })
    const after = on('2027-03-20', '12:00')
    expect(lateAt(whole, after)).toEqual([])
    expect([noticeDueIs(whole.meeting, ZONE, on('2027-03-16', '12:00')), noticeDueIs(whole.meeting, ZONE, after)]).toEqual(['ahead', 'past-usual'])
  })

  it('is late the day after its last one, where the documents say it by the day', async () => {
    const whole = await inMarch({ days: 10, inDocuments: true })
    expect(lateAt(whole, on('2027-03-13', '23:30'))).toEqual([])
    expect(lateAt(whole, on('2027-03-14', '00:30'))).toEqual(['notice'])
  })

  it('is late after its hour, where they say it by the hour', async () => {
    const whole = await inMarch({ days: 2, hours: 48, inDocuments: true })
    const { meeting } = whole
    expect(noticeDueOn(meeting, ZONE)).toBe('2027-03-21')
    expect(lateAt(whole, on('2027-03-21', '18:29'))).toEqual([])
    expect(lateAt(whole, on('2027-03-21', '18:31'))).toEqual(['notice'])
    // The same for one that went to somebody who joined.
    expect([lateFor(meeting, { sentAt: on('2027-03-21', '18:00'), goesAt: null }, ZONE), lateFor(meeting, { sentAt: on('2027-03-21', '19:00'), goesAt: null }, ZONE)]).toEqual([null, '2027-03-21'])
    // A day and a half is not two days: it is by its hour, on the day after.
    expect(noticeDueOn({ ...meeting, noticeHours: 36 }, ZONE)).toBe('2027-03-22')
  })

  it('is offered no time that is too late by the hour', async () => {
    const { meeting } = await inMarch({ days: 2, hours: 48, inDocuments: true })
    expect(offeredFor(meeting, ZONE, on('2027-03-21', '15:20'))).toEqual({ now: 'last-day', at: { day: '2027-03-21', time: '17:00' } })
    expect(offeredFor(meeting, ZONE, on('2027-03-21', '17:20'))).toEqual({ now: 'last-day', at: { day: '2027-03-21', time: '18:30' } })
    expect(offeredFor(meeting, ZONE, on('2027-03-21', '18:40'))).toMatchObject({ now: 'late' })
    const early = { ...meeting, startsAt: on('2027-03-23', '08:00') }
    expect(offeredFor(early, ZONE, on('2027-03-20', '15:00'))).toEqual({ at: { day: '2027-03-21', time: '08:00' } })
    expect(wallAt(meeting.startsAt, ZONE).day).toBe('2027-03-23')
  })
})

describe('how early it is to go', () => {
  const saidOf = async (code: string) => {
    const { noticeDays, noticeHours, noticeInDocuments } = (await wholeMeeting(TENANT, code))!.meeting
    return [noticeDays, noticeHours, noticeInDocuments]
  }
  const move = async (code: string, day: string) => {
    const { meeting } = (await wholeMeeting(TENANT, code))!
    const { title, purpose, joinUrl, chair, secretary } = meeting
    await changeDetails(siteOf(), code, ben, { title, purpose, at: { day, time: '18:30' }, lasts: 120, joinUrl, chair, secretary })
  }

  it('is asked of the documents again for each notice, as they may have changed', async () => {
    const { code } = await planned()
    expect(await saidOf(code)).toEqual([7, null, false])
    documents.notice = daysBefore(10)
    await sendNotice(siteOf(), code, ben)
    expect(await saidOf(code)).toEqual([10, null, true])
    documents.notice = daysBefore(14)
    await move(code, '2099-03-23')
    expect(await saidOf(code)).toEqual([14, null, true])
  })

  it('is by the hour for the board, where the documents say it so', async () => {
    documents['board-notice'] = ({ 'notice-hours': hours }) => (Number(hours) >= 36 ? { allow: true } : { allow: false, reasons: {} })
    expect(await noticeFor(siteOf(), 'board', 'regular')).toEqual({ days: 2, hours: 36, inDocuments: true })
    documents['board-notice'] = () => ({ allow: true })
    expect(await noticeFor(siteOf(), 'board', 'regular')).toEqual({ days: 0, hours: 0, inDocuments: true })
  })

  it('stays as it is where they can’t be read', async () => {
    documents.notice = daysBefore(10)
    const { code } = await planned()
    documents.notice = () => undefined
    await sendNotice(siteOf(), code, ben)
    expect(await saidOf(code)).toEqual([10, null, true])
  })
})
