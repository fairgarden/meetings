import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, type Acting } from '@fairgarden/meetings/lib/acting'
import { PRESSED, STAYS, typedIn, WHOSE, type Answer } from '@fairgarden/meetings/lib/kept-form'
import { answerCount, takeWordsTyped } from '@fairgarden/meetings/lib/live/asked'
import { doIt } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { inTime, orLate } from '@fairgarden/meetings/lib/ui/in-the-room'
import { formOf, useMeetings, type Meeting } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { dan } from './helpers/people'

/** What was pressed, or typed, and nothing seemed to answer. */

/** Who is signed in. */
let sub: string | undefined
vi.mock('@fairgarden/meetings/lib/session', async (original) => ({ ...(await original<object>()), currentSession: async () => (sub ? { sub, tenant: 'garden.test' } : undefined) }))
vi.mock('@fairgarden/meetings/lib/site-request', () => ({ siteOf: async () => its.acting().site }))
vi.mock('@fairgarden/meetings/lib/afterwards', () => ({ afterwards: () => {} }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('next/navigation', async (original) => ({ ...(await original<object>()), redirect: (to: string) => { throw new Error(`to ${to}`) } }))

const its = useMeetings()
beforeEach(() => {
  sub = 'ben'
})
const PLACE = { tenant: `host~${TENANT}`, locale: 'en' }
const GATE = { title: 'The gate', motion: 'the gate be painted.' }

/** Send a form of a meeting's page, as that does: with the number of the press. */
const send = (code: string, says: Record<string, string>, press: string) => act(PLACE, `/${code}/keep`, formOf({ [WHOSE]: sub ?? '', [STAYS]: '', [PRESSED]: press, ...says }), (acting: Acting) => doIt({ ...acting, code, form: formOf(says) }))
const atItem = async (): Promise<Meeting & { item: string }> => {
  const one = await its.begun(GATE)
  await one.press('step', { step: `item:${one.ids[0]}` })
  return { ...one, item: one.ids[0] }
}

describe('a press whose answer was lost', () => {
  it('is not done twice, and is answered as it would have been', async () => {
    const { code, item } = await atItem()
    const [first, second] = [randomUUID(), randomUUID()]
    expect(await send(code, { do: 'put', item }, first)).toMatchObject({ done: true })
    const before = await its.now(code)
    expect(await send(code, { do: 'put', item }, first)).toMatchObject({ done: true })
    expect((await its.now(code)).meeting.revision).toBe(before.meeting.revision)
    expect((await its.now(code)).motions).toHaveLength(1)
    // Pressed anew, it is what it is: before the meeting already.
    expect(await send(code, { do: 'put', item }, second)).toMatchObject({ error: expect.any(String) })
  })
  it('adds nobody twice', async () => {
    const { code } = await atItem()
    const press = randomUUID()
    const many = async () => (await its.now(code)).attendees.filter(({ name }) => name === 'Rosa').length
    for (const one of [press, press]) expect(await send(code, { do: 'person', name: 'Rosa' }, one)).toMatchObject({ done: true })
    expect(await many()).toBe(1)
  })
  it('that did not come through is done as it is pressed again', async () => {
    const { code, item } = await atItem()
    const press = randomUUID()
    const { motions } = await its.now(code)
    expect(motions).toEqual([])
    // It was refused, so nothing was done under its number.
    expect(await send(code, { do: 'second', motion: item }, press)).toMatchObject({ error: expect.any(String) })
    expect(await send(code, { do: 'put', item }, press)).toMatchObject({ done: true })
    expect(topOf((await its.now(code)).motions)).toMatchObject({ item })
  })
  it('does both halves of what takes two, and once', async () => {
    const { code, press, item } = await atItem()
    const motion = topOf((await press('put', { item })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'voice' })
    const { meeting } = await press('decide', { motion, adopted: 'yes' })
    const again = { do: 'again', motion, revision: String(meeting.revision) }
    const number = randomUUID()
    for (const one of [number, number]) expect(await send(code, again, one)).toMatchObject({ done: true })
    expect(topOf((await its.now(code)).motions)).toMatchObject({ id: motion, state: 'voting', method: 'standing' })
  })
  it('says nothing of who it was, and is forgotten after a day', async () => {
    const { code, item } = await atItem()
    const [old, now] = [randomUUID(), randomUUID()]
    await send(code, { do: 'put', item }, old)
    const rows = async () => (await its.database.pool.query('select * from meetings_presses')).rows
    expect(Object.keys((await rows())[0]).sort()).toEqual(['at', 'meeting', 'press', 'tenant'])
    await its.database.pool.query("update meetings_presses set at = now() - interval '25 hours'")
    expect(await send(code, { do: 'second', motion: topOf((await its.now(code)).motions)!.id }, now)).toMatchObject({ done: true })
    expect((await rows()).map(({ press }) => press)).toEqual([now])
  })
  it('is no part of what somebody typed', () => {
    expect(typedIn(formOf({ [WHOSE]: 'ben', [STAYS]: '', [PRESSED]: randomUUID(), $ACTION: 'x', name: 'Rosa' }))).toEqual({ name: ['Rosa'] })
  })
})

describe('what takes too long', () => {
  it('is said after a while, and its answer is taken all the same once it comes', async () => {
    vi.useFakeTimers()
    try {
      const come: string[] = []
      let answer: (is: string) => void = () => {}
      const asked = inTime(new Promise<string>((is) => (answer = is)), () => 'long', (is) => come.push(is))
      await vi.advanceTimersByTimeAsync(11_999)
      const isThere = vi.fn()
      void asked.then(isThere)
      await vi.advanceTimersByTimeAsync(0)
      expect(isThere).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(await asked).toBe('long')
      answer('done')
      await vi.advanceTimersByTimeAsync(0)
      expect(come).toEqual(['done'])
    } finally {
      vi.useRealTimers()
    }
  })
  it('is said at once, and not once the router has its own answer', () => {
    const [before, long, came, next] = [{}, { error: 'long', at: 1 }, { done: true as const, at: 5 }, { error: 'wrong', at: 9 }]
    const said = (answered: Answer, answer: Answer) => orLate<Answer>(answered, { of: 1, before, answer })
    expect(orLate<Answer>(before, undefined)).toBe(before)
    // The form has no answer yet, as what it says of that waits for the router; then it has.
    for (const answered of [before, long]) {
      expect(said(answered, long)).toBe(long)
      expect(said(answered, came)).toBe(came)
    }
    // Another was pressed since.
    expect(said(next, came)).toBe(next)
  })
  it('is no matter where the answer comes in time, or goes on to another page later', async () => {
    const come = vi.fn()
    expect(await inTime(Promise.resolve('done'), () => 'long', come)).toBe('done')
    await expect(inTime(Promise.reject(new Error('to another page')), () => 'long', come)).rejects.toThrow('to another page')
    expect(come).not.toHaveBeenCalled()
  })
})

describe('what is typed, beside the buttons', () => {
  const at = (code: string, rest: string) => `${SITE_URL}/api/v1alpha1/meetings/${code}/${rest}`
  const typed = (code: string, item: string, says: unknown, { words = 'notes', origin = new URL(SITE_URL).origin }: { words?: string; origin?: string } = {}) =>
    takeWordsTyped(new Request(at(code, `items/${item}/${words}`), { method: 'PUT', headers: { host: TENANT, origin }, body: JSON.stringify({ kind: 'Words', spec: says }) }), { tenant: PLACE.tenant, code, item, words })
  it('is the notes, saved with what somebody else wrote', async () => {
    const { code, item } = await atItem()
    const answer = await typed(code, item, { from: '', to: 'Two were for it.' })
    expect([answer.status, await answer.json()]).toMatchObject([200, { kind: 'Words', metadata: { name: item }, status: { text: 'Two were for it.' } }])
    expect((await its.now(code)).items[0].notes).toBe('Two were for it.')
    // The same once more, as its answer was lost.
    expect(await (await typed(code, item, { from: '', to: 'Two were for it.' })).json()).toMatchObject({ status: { text: 'Two were for it.' } })
  })
  it('is only for whoever keeps the meeting, from a page of this site', async () => {
    const { code, item } = await atItem()
    const says = { from: '', to: 'Two were for it.' }
    const status = async (answer: Promise<Response>) => (await answer).status
    expect(await status(typed(code, item, says, { origin: 'https://elsewhere.test' }))).toBe(403)
    expect(await status(typed(code, item, says, { words: 'motion' }))).toBe(404)
    expect(await status(typed(code, item, { to: 3 }))).toBe(400)
    sub = dan.sub
    expect(await status(typed(code, item, says))).toBe(409)
    sub = undefined
    expect(await status(typed(code, item, says))).toBe(401)
    expect((await its.now(code)).items[0].notes).toBeNull()
  })
  it('is what a count comes to, for the same', async () => {
    const { code, press, item } = await atItem()
    const motion = topOf((await press('put', { item })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'counted' })
    const comes = (yes: string, no: string) => answerCount(new Request(`${at(code, `motions/${motion}/counts`)}?for=${yes}&against=${no}`, { headers: { host: TENANT } }), { tenant: PLACE.tenant, code, motion })
    expect(await (await comes('3', '1')).json()).toMatchObject({ kind: 'Count', status: { tooMany: false, comes: { adopted: true } } })
    expect(await (await comes('40', '1')).json()).toMatchObject({ status: { tooMany: true, comes: null } })
    expect((await comes('three', '1')).status).toBe(400)
    sub = dan.sub
    expect((await comes('3', '1')).status).toBe(404)
  })
})
