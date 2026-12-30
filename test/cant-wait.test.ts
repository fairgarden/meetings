import { beforeEach, describe, expect, it, vi } from 'vitest'
import { cancel } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/change/actions'
import { correct, takeItBack, tryIt } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/notice/actions'
import { doAllThatIsDue } from '@fairgarden/meetings/lib/afterwards'
import { STAYS, WHOSE } from '@fairgarden/meetings/lib/kept-form'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { scheduleNotice, sendNotice } from '@fairgarden/meetings/lib/notices'
import { keepAt } from '@fairgarden/meetings/lib/outbox'
import { addDays, instantAt, wallAt } from '@fairgarden/meetings/lib/times'
import { formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What is of no use by the time that somebody comes by, while the service that delivers it is away: whoever brought it about goes on with it, after their answer. */

/** The time that goes by while something waits, and nothing here waits for. */
const time = vi.hoisted(() => ({ gone: 0, goes: async (_: number) => undefined as void }))
vi.mock('node:timers/promises', async (load) => ({
  ...(await load<object>()),
  setTimeout: async (ms: number, _: unknown, { signal }: { signal?: AbortSignal } = {}) => {
    time.gone += ms
    await time.goes(ms)
    signal?.throwIfAborted()
  },
}))
/** What is left for after an answer. */
const later = vi.hoisted(() => [] as (() => unknown)[])
vi.mock('next/server', () => ({ after: (does: () => unknown) => void later.push(does) }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', async (load) => ({ ...(await load<object>()), redirect: () => undefined }))
vi.mock('@fairgarden/meetings/lib/agenda-print', () => ({ wholePrint: async () => new Uint8Array(Buffer.from('%PDF-1.7')) }))
vi.mock('@fairgarden/meetings/lib/storage', () => {
  const store = new Map<string, Buffer>()
  return { storage: async () => ({ upload: async (key: string, content: Buffer) => void store.set(key, content), download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]), delete: async (key: string) => void store.delete(key) }) }
})
vi.mock('@fairgarden/meetings/lib/session', async (load) => ({ ...(await load<object>()), currentSession: async () => ({ sub: 'ben', tenant: TENANT }) }))
vi.mock('@fairgarden/meetings/lib/site-request', () => ({ siteOf: async () => its.siteOf() }))

const its = useMeetings()
const real = performance.now.bind(performance)
/** When that service was asked for what is meant here, in seconds from when somebody pressed the button. */
let asked: number[]
/** For how long it is away from then. */
let away: number
const isMeant = (method: string, path: string) => method === 'DELETE' || (method === 'POST' && path.startsWith('mailings'))
beforeEach(() => {
  ;[asked, away, time.gone] = [[], 0, 0]
  later.length = 0
  vi.spyOn(performance, 'now').mockImplementation(() => real() + time.gone)
  for (const what of ['warn', 'error'] as const) vi.spyOn(console, what).mockImplementation(() => undefined)
  // Each row is as much nearer to its time. One that somebody held on to meanwhile could not be changed here.
  time.goes = async (ms) => void (await its.database.pool.query("update meetings_mailings set next_at = next_at - $1 * interval '1 millisecond', expires_at = expires_at - $1 * interval '1 millisecond'", [ms]))
  its.neighbors.instead = ({ to, method, path }) => {
    if (to !== 'delivery') return undefined
    if (isMeant(method, path)) asked.push(Math.round(time.gone / 1000))
    return time.gone < away * 1000 ? { status: 503 } : undefined
  }
})

/** What was left for after the answer, and all that this leaves in turn. */
const afterThat = async () => {
  while (later.length > 0) await Promise.all(later.splice(0).map((does) => does()))
}
const taken = () => its.neighbors.kept.filter(({ to, method, path }) => to === 'delivery' && method === 'POST' && path.startsWith('mailings')).map(({ body }) => body!.spec as { subject: string; recipients: unknown[] })
const rows = async (code: string) => (await its.database.pool.query('select what, sent_at, taken_back_at, next_at from meetings_mailings where meeting = $1 order by written_at, nth', [code])).rows
const place = { tenant: `host~${TENANT}`, locale: 'en' }
const form = (says: Record<string, string> = {}) => formOf({ [WHOSE]: 'ben', [STAYS]: '', ...says })
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
/** From here on it is counted, and that service is away for so many seconds. */
const isAway = (seconds: number) => {
  ;[asked, away, time.gone] = [[], seconds, 0]
  its.neighbors.kept.length = 0
  later.length = 0
}

/** A meeting that everybody has the notice of. */
const told = async () => {
  const { code } = await its.planned({ title: 'The gate', motion: 'the gate be painted.' })
  await sendNotice(its.siteOf(), code, ben)
  await its.database.pool.query("update meetings_mailings set next_at = now() where meeting = $1", [code])
  await sendMailings(its.siteOf())
  expect(taken()).toHaveLength(1)
  return code
}
/** One whose notice waits for its day. */
const waiting = async () => {
  const { code } = await its.planned({ title: 'The gate', motion: 'the gate be painted.' })
  await its.database.pool.query("update meetings_meetings set starts_at = $2, ends_at = $3 where code = $1", [code, instantAt({ day: inDays(20), time: '18:30' }, ZONE), instantAt({ day: inDays(20), time: '20:30' }, ZONE)])
  await scheduleNotice(its.siteOf(), code, ben, instantAt({ day: inDays(3), time: '09:00' }, ZONE), async () => new Uint8Array(Buffer.from('%PDF-1.7')))
  return code
}
const isMoved = (code: string) => its.database.pool.query("update meetings_meetings set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour' where code = $1", [code])

/** Each of what can't wait: what brings it about, and whether it is done. */
const EACH = [
  { what: 'that a meeting is called off', from: told, press: (code: string) => cancel(place, code, {}, form({ because: 'The hall is flooded.' })), isDone: async () => taken().length === 1 && taken()[0].recipients.length === 6, first: [0] },
  {
    what: 'what has changed',
    from: async () => {
      const code = await told()
      await isMoved(code)
      return code
    },
    press: (code: string) => correct(place, code, {}, form()),
    isDone: async () => taken().length === 1 && taken()[0].recipients.length === 6,
    first: [0],
  },
  // Whoever takes it back asks for that once as well, before they have their answer.
  { what: 'a notice that is not to go', from: waiting, press: (code: string) => takeItBack(place, code, 'notice', {}, form()), isDone: async (code: string) => [...its.neighbors.mailings.values()].at(-1)!.cancelled.length === 6 && (await rows(code)).every(({ next_at: next }) => next === null), first: [0, 0] },
]

describe.each(EACH)('$what', ({ from, press, isDone, first }) => {
  it('is seen to once that service is back, though nobody comes by', async () => {
    const code = await from()
    isAway(40)
    expect(await press(code)).not.toMatchObject({ error: expect.anything() })
    // They have their answer, and waited for none of it.
    expect([time.gone, asked.length]).toEqual([0, first.length - 1])
    await afterThat()
    expect(asked).toEqual([...first, 2, 32, 92])
    expect(await isDone(code)).toBe(true)
  })

  it('is done at once where that service answers, and nothing is tried again', async () => {
    const code = await from()
    isAway(0)
    await press(code)
    await afterThat()
    expect([asked, time.gone]).toEqual([[0], 0])
    expect(await isDone(code)).toBe(true)
  })

  it('is left to the schedule after four minutes, which has it go once', async () => {
    const code = await from()
    isAway(1000)
    await press(code)
    await afterThat()
    expect(asked).toEqual([...first, 2, 32, 92, 212])
    expect(await isDone(code)).toBe(false)
    isAway(0)
    await its.database.pool.query('update meetings_mailings set next_at = now() where next_at is not null')
    await doAllThatIsDue(its.siteOf())
    expect([asked, time.gone, later]).toEqual([[0], 0, []])
    expect(await isDone(code)).toBe(true)
  })

  it('goes once where somebody else has it go in between', async () => {
    const code = await from()
    isAway(20)
    const { goes } = time
    time.goes = async (ms) => {
      await goes(ms)
      if (time.gone < 20_000 || asked.length > first.length + 1) return
      await its.database.pool.query('update meetings_mailings set next_at = now() where next_at is not null')
      await doAllThatIsDue(its.siteOf())
    }
    await press(code)
    await afterThat()
    expect(asked).toEqual([...first, 2, 32])
    expect(await isDone(code)).toBe(true)
  })

  it('is over as the meeting begins', async () => {
    const code = await from()
    isAway(1000)
    await press(code)
    await its.database.pool.query("update meetings_mailings set expires_at = now() + interval '50 seconds' where next_at is not null")
    await afterThat()
    expect(asked).toEqual([...first, 2, 32])
  })
})

describe('what somebody tries again', () => {
  it('is gone on with as well, and what is only for later is not', async () => {
    const code = await told()
    isAway(1000)
    await cancel(place, code, {}, form({ because: 'The hall is flooded.' }))
    await afterThat()
    isAway(20)
    expect(await tryIt(place, code, {}, form())).toMatchObject({ done: true })
    expect(asked).toEqual([0])
    await afterThat()
    expect(asked).toEqual([0, 30])
    expect(taken()).toHaveLength(1)
  })

  it('goes on for no notice that is late by itself: that has a page that says so, and the schedule', async () => {
    const { code } = await its.planned({ title: 'The gate', motion: 'the gate be painted.' })
    await sendNotice(its.siteOf(), code, ben)
    await its.database.pool.query('update meetings_mailings set next_at = now()')
    isAway(1000)
    expect(await sendMailings(its.siteOf())).toBe(true)
    await tryIt(place, code, {}, form())
    await afterThat()
    expect(time.gone).toBeLessThan(10_000)
    expect((await wholeMeeting(TENANT, code))!.mailings).toMatchObject([{ what: 'notice', sentAt: null }])
  })
})

it('a server that is being stopped is not kept up by it', async () => {
  const other = () => undefined
  process.on('SIGTERM', other)
  const before = process.listenerCount('SIGTERM')
  let tries = 0
  time.goes = async () => void (process.listeners('SIGTERM').at(-1) as () => void)()
  await keepAt({ untilNext: async () => 5, send: async () => void (tries += 1) })
  expect([tries, process.listenerCount('SIGTERM')]).toEqual([0, before])
  process.off('SIGTERM', other)
})
