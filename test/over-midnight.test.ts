import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { send } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/notice/actions'
import { STAYS, WHOSE } from '@fairgarden/meetings/lib/kept-form'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { STOOD } from '@fairgarden/meetings/lib/notice-times'
import { noticeDueIs } from '@fairgarden/meetings/lib/planned-ahead'
import type { Permission } from '@fairgarden/meetings/lib/policy'
import type { Question } from '@fairgarden/meetings/lib/standards'
import { instantAt } from '@fairgarden/meetings/lib/times'
import { formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'

/** The page that a notice is sent from, open from before midnight on the last day there is for it. */

/** How many days before the documents ask for it. Undefined where they say nothing. */
let asked: number | undefined
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({
  ...(await load<object>()),
  askRules: async (_: unknown, question: Question, { 'notice-days': days }: Record<string, unknown>): Promise<({ answered: boolean } & Partial<Permission>) | undefined> => {
    if (question !== 'notice' || asked === undefined) return { answered: false }
    return Number(days) >= asked ? { answered: true, allow: true } : { answered: true, allow: false, reasons: {} }
  },
}))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))
vi.mock('@fairgarden/meetings/lib/session', async (load) => ({ ...(await load<object>()), currentSession: async () => ({ sub: 'ben', tenant: TENANT }) }))
vi.mock('@fairgarden/meetings/lib/site-request', () => ({ siteOf: async () => its.siteOf() }))
vi.mock('@fairgarden/meetings/lib/afterwards', () => ({ afterwards: () => undefined }))
/** The pages that are drawn anew with an answer. */
const anew = vi.hoisted(() => [] as string[])
vi.mock('next/cache', () => ({ revalidatePath: (path: string) => void anew.push(path) }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/server', () => ({ after: () => undefined }))

const its = useMeetings()
beforeEach(() => {
  asked = 10
  anew.length = 0
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => void vi.useRealTimers())

const on = (day: string, time: string) => instantAt({ day, time }, ZONE)
const itIs = (day: string, time: string) => vi.useFakeTimers({ toFake: ['Date'], now: on(day, time) })
/** A meeting on March 23, so that its last day is March 13. */
const inMarch = async () => {
  const { code } = await its.planned({ title: 'The gate', motion: 'the gate be painted.' })
  await its.database.pool.query("update meetings_meetings set starts_at = $2, ends_at = $3, notice_days = $4, notice_hours = null, notice_in_documents = $5, agenda_closes_at = $2 where code = $1", [code, on('2027-03-23', '18:30'), on('2027-03-23', '20:30'), asked ?? 7, asked !== undefined])
  return code
}
const itsMeeting = async (code: string) => (await wholeMeeting(TENANT, code))!.meeting
/** The form of the page as it is drawn now, to be sent whenever. */
const drawn = async (code: string, says: Record<string, string> = { when: 'now' }) => {
  const stood = noticeDueIs(await itsMeeting(code), ZONE)
  return () => send({ tenant: `host~${TENANT}`, locale: 'en' }, code, {}, formOf({ [WHOSE]: 'ben', [STAYS]: '', [STOOD]: stood, ...says }))
}

describe('a notice that is sent from a page that was open over midnight', () => {
  it('does not go late before whoever sends it is told that it is, once', async () => {
    const code = await inMarch()
    itIs('2027-03-13', '23:58')
    const press = await drawn(code)
    itIs('2027-03-14', '00:02')
    expect(await press()).toMatchObject({ error: 'late-since' })
    expect((await itsMeeting(code)).state).toBe('planned')
    // They have the page as it is now with that, and what they press there is what they mean.
    expect(anew).toEqual([expect.stringContaining(`/${code}/notice`)])
    expect(await (await drawn(code))()).toMatchObject({ done: true })
    expect((await itsMeeting(code)).state).toBe('noticed')
  })

  it('says so too where it was to wait for another day', async () => {
    const code = await inMarch()
    itIs('2027-03-13', '23:58')
    const later = { when: 'day', day: '2027-03-15', time: '09:00' }
    const press = await drawn(code, later)
    // While there is time, that is too late.
    expect(await press()).toMatchObject({ wrong: { day: 'too-late' } })
    itIs('2027-03-14', '00:02')
    expect(await press()).toMatchObject({ error: 'late-since' })
    expect((await itsMeeting(code)).noticeGoesAt).toBeNull()
  })

  it('goes where it is still in time, or was late as they saw it', async () => {
    const [inTime, late] = [await inMarch(), await inMarch()]
    itIs('2027-03-13', '23:57')
    expect(await (await drawn(inTime))()).toMatchObject({ done: true })
    itIs('2027-03-14', '08:00')
    const press = await drawn(late)
    itIs('2027-03-15', '08:00')
    expect(await press()).toMatchObject({ done: true })
  })

  it('goes where it is only later than is usual, which no document asks for', async () => {
    asked = undefined
    const code = await inMarch()
    itIs('2027-03-16', '23:58')
    const press = await drawn(code)
    itIs('2027-03-17', '00:02')
    expect(await press()).toMatchObject({ done: true })
  })
})
