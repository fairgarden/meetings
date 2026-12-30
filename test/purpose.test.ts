import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Permission } from '@fairgarden/meetings/lib/policy'
import type { Question } from '@fairgarden/meetings/lib/standards'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { changeDetails, changedSince, scheduleMeeting, wholeMeeting, type Details } from '@fairgarden/meetings/lib/meetings'
import { purposeOf } from '@fairgarden/meetings/lib/kinds'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { sendCorrection, sendNotice, stepsBefore } from '@fairgarden/meetings/lib/notices'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { TENANT } from './helpers/neighbors'
import { useMeetings, ZONE } from './helpers/meeting'
import { ben } from './helpers/people'

/** What a meeting is called for, and what it is called, are part of what everybody was told: another purpose holds once they have a new notice, in time by the documents. */

let documents: Partial<Record<Question, (facts: Record<string, unknown>) => Permission | undefined>> = {}
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({
  ...(await load<object>()),
  askRules: async (_: unknown, question: Question, facts: Record<string, unknown>) => {
    const said = documents[question]?.(facts)
    return said ? { answered: true, ...said } : { answered: false }
  },
}))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const { database, neighbors, siteOf, inSession, acting } = useMeetings()
const [SHED, LOT] = ['To paint the shed.', 'To give back the lot.']
const daysBefore = (least: number) => ({ 'notice-days': days }: Record<string, unknown>): Permission => (Number(days) >= least ? { allow: true } : { allow: false, reasons: {} })
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
beforeEach(() => {
  documents = {}
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
const called = async (day: string) => {
  const code = await scheduleMeeting(siteOf(), ben, { body: 'membership', kind: 'special', title: null, purpose: SHED, at: { day, time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
  await sendNotice(siteOf(), code, ben)
  return code
}
const change = async (code: string, more: Partial<Details>) => {
  const { meeting } = await whole(code)
  const { title, purpose, joinUrl, chair, secretary } = meeting
  await changeDetails(siteOf(), code, ben, { title, purpose, at: wallAt(meeting.startsAt, ZONE), lasts: 120, joinUrl, chair, secretary, ...more })
}

describe('what a special meeting is called for', () => {
  it('is another only once everybody has a new notice', async () => {
    documents.notice = daysBefore(10)
    const code = await called(inDays(20))
    await change(code, { purpose: LOT })
    let { meeting } = await whole(code)
    expect(changedSince(meeting)).toEqual(['purpose'])
    expect(purposeOf(meeting)).toBe(SHED)
    expect(stepsBefore(await whole(code)).map(({ what, is }) => `${what} ${is}`)).toContain('correction to-do')
    // What is sent has the new one, and says that it is new.
    const { text } = await written(siteOf(), await whole(code), 'correction', { before: meeting.told, hasPrinted: false })
    expect([text.includes(LOT), text.includes('in place of “To paint the shed”')]).toEqual([true, true])
    await sendCorrection(siteOf(), code, ben)
    ;({ meeting } = await whole(code))
    expect([changedSince(meeting), purposeOf(meeting)]).toEqual([[], LOT])
  })

  it('is not another any more once it is too late for that by the documents, but on a later day', async () => {
    const code = await called(inDays(20))
    documents.notice = daysBefore(21)
    await expect(change(code, { purpose: LOT })).rejects.toMatchObject({ why: 'purpose-too-late' })
    await change(code, { purpose: LOT, at: { day: inDays(30), time: '18:30' } })
    expect(changedSince((await whole(code)).meeting)).toEqual(['startsAt', 'endsAt', 'purpose'])
    // It was changed in time, and nobody sent it.
    documents.notice = daysBefore(31)
    await expect(sendCorrection(siteOf(), code, ben)).rejects.toMatchObject({ why: 'purpose-too-late' })
    expect(purposeOf((await whole(code)).meeting)).toBe(SHED)
    // The old one is what they have, whatever day it is.
    await change(code, { purpose: SHED })
    await sendCorrection(siteOf(), code, ben)
    expect(changedSince((await whole(code)).meeting)).toEqual([])
  })

  it('has its drafts in the words that were sent in time, and everybody is told once that they are others', async () => {
    const draft = neighbors.drafts.get('plot-sizes')!
    const code = await scheduleMeeting(siteOf(), ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await addItem(siteOf(), code, ben, { kind: 'amendment', title: 'Smaller plots', motion: null, about: null, mover: 'ana', moverName: null, reporter: null, report: null, draft: 'plot-sizes', minutes: null, effect: null })
    await sendNotice(siteOf(), code, ben)
    const its = async () => (await whole(code)).items.find(({ draft: one }) => one !== null)!.sent
    draft.version = 'sha256-two'
    expect(await sendCorrection(siteOf(), code, ben)).toBeDefined()
    expect(await its()).toEqual({ version: 'sha256-two' })
    // Too late for the notice, nobody can have had the next ones in time.
    documents.notice = daysBefore(21)
    draft.version = 'sha256-three'
    expect(await sendCorrection(siteOf(), code, ben)).toBeDefined()
    expect(await its()).toEqual({ version: 'sha256-two', told: { version: 'sha256-three' } })
    expect([await sendCorrection(siteOf(), code, ben), stepsBefore(await whole(code)).find(({ what }) => what === 'correction')?.is]).toEqual([undefined, 'unsent'])
    // Nobody has to have had them, where the documents say so.
    draft.version = 'sha256-four'
    await database.pool.query('update meetings_items set word_for_word = false where draft is not null')
    expect(await sendCorrection(siteOf(), code, ben)).toBeDefined()
    expect(await its()).toEqual({ version: 'sha256-four' })
  })

  it('is what everybody was told, at the meeting and in its minutes, where nobody sent the new one', async () => {
    const code = await called(inDays(20))
    await change(code, { purpose: LOT })
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
    const { doIt } = await import('@fairgarden/meetings/lib/live/deeds')
    const { heldAt } = await import('@fairgarden/meetings/lib/live/holding')
    const { formOf } = await import('./helpers/meeting')
    const press = async (does: string, says: Record<string, string | string[]> = {}) => {
      await doIt({ ...acting(), code, form: formOf({ do: does, ...says }) } as never)
      return (await heldAt(TENANT, code))!
    }
    await inSession({ code, ids: [], press })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    expect((await draftOf(siteOf(), code))!.minutes.purpose).toBe(SHED)
  })

  it('is told by what a meeting is called, too', async () => {
    const code = await called(inDays(20))
    await change(code, { title: 'The shed' })
    expect(changedSince((await whole(code)).meeting)).toEqual(['title'])
    await sendCorrection(siteOf(), code, ben)
    expect(changedSince((await whole(code)).meeting)).toEqual([])
    expect(neighbors.kept.filter(({ to }) => to === 'delivery')).toEqual([])
  })
})

describe('a meeting that is moved after its notice', () => {
  it('is late to be corrected where the documents ask for more days than there are', async () => {
    const code = await called(inDays(20))
    documents.notice = daysBefore(10)
    await change(code, { at: { day: inDays(5), time: '18:30' } })
    const correction = async () => stepsBefore(await whole(code)).find(({ what }) => what === 'correction')?.is
    expect(await correction()).toBe('late')
    await change(code, { at: { day: inDays(12), time: '18:30' } })
    expect(await correction()).toBe('to-do')
  })
})
