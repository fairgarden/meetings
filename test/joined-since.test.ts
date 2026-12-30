import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { addItem, type Written } from '@fairgarden/meetings/lib/agenda'
import { catchUp, lateFor, notOn } from '@fairgarden/meetings/lib/joined-since'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { changeDetails, changesOf, refreshRoster, scheduleMeeting, wholeMeeting, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting, changeWhen, scheduleNotice, sendCorrection, sendItNow, sendNotice, sendToJoined, takeBackNotice } from '@fairgarden/meetings/lib/notices'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, instantAt, wallAt } from '@fairgarden/meetings/lib/times'
import { isWaiting } from '@fairgarden/meetings/lib/waiting-notice'
import type { Person } from '../e2e/neighbors'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'
import { ben } from './helpers/people'

/** Somebody who joins once the notice of a meeting is on its way: theirs goes beside it, or is sent by hand once that went; and nobody has two. */

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
const at = (day: string, time = '09:00') => instantAt({ day, time }, ZONE)

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails, meetings_places cascade')
  store.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => void vi.useRealTimers())
/** The clock of everybody but the database. */
const itIs = (instant: Date) => vi.useFakeTimers({ toFake: ['Date'], now: instant })

const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: { at: 'new', said: { ...UNSAID, name: 'The tool shed', ours: true }, isListed: false }, joinUrl: 'https://call.example.org/garden', timeZone: ZONE }
const HOSES: Written = { kind: 'motion', title: 'Two new hoses', motion: 'the organization buy two hoses.', about: null, mover: 'finn', moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const meet = async () => {
  const code = await scheduleMeeting(site, ben, MONTHLY)
  await addItem(site, code, ben, HOSES)
  return code
}
const printed = async () => new Uint8Array(Buffer.from('%PDF-1.7 the agenda'))
const GOES = at(inDays(3))
const set = (code: string) => scheduleNotice(site, code, ben, GOES, printed)
/** What delivery was asked for: who is in each, by the first of what they are called there. */
const asked = (method = 'POST') => neighbors.kept.filter((one) => one.to === 'delivery' && one.method === method && one.path.startsWith('mailings'))
const those = () => asked().map(({ body }) => body!.spec as Record<string, any>)
const whom = () => those().map(({ recipients }) => recipients.map(({ account }: { account: string }) => account).sort())
const forget = () => void (neighbors.kept.length = 0)

const GIA: Person = { account: 'gia', name: 'Gia P.', roles: [], bodies: ['membership'] }
const HUGO: Person = { account: 'hugo', name: 'Hugo B.', roles: [], bodies: ['membership'] }
const joins = (...people: Person[]) => void (neighbors.people = [...neighbors.people, ...people.filter(({ account }) => !neighbors.people.some((one) => one.account === account))])
const leaves = (sub: string) => void (neighbors.people = neighbors.people.filter(({ account }) => account !== sub))
/** The list was looked up a while ago, and somebody comes by. */
const looks = async (code: string) => {
  await database.pool.query("update meetings_meetings set roster_at = now() - interval '1 hour'")
  await refreshRoster(site, (await whole(code)).meeting)
}
/** Whatever there is to do about them, whenever it is due; but for the reminder of the day before. */
const later = async () => {
  await database.pool.query('update meetings_mailings set next_at = now() where next_at is not null and what <> \'reminder\'')
  await sendMailings(site)
}

describe('somebody who joins while the notice waits', () => {
  it('has one of their own at the same time, with the same words and the same agenda', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    const [first, besides, ...more] = those()
    expect(more).toEqual([])
    expect(whom()[1]).toEqual(['gia'])
    for (const what of ['subject', 'html', 'text', 'sendAt', 'files', 'category', 'timeZone']) expect(besides[what], what).toEqual(first[what])
    expect(besides.idempotencyKey).not.toBe(first.idempotencyKey)
    // It is the same notice for whoever keeps the meeting, and nothing was taken back.
    expect(isWaiting((await whole(code)).meeting)).toBe(true)
    expect(asked('DELETE')).toEqual([])
    expect(notOn(await whole(code))).toEqual([])
  })

  it('is handed in once, however often and by however many the list is looked up', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    await looks(code)
    await Promise.all([catchUp(site, code), catchUp(site, code)])
    leaves('gia')
    await looks(code)
    joins(GIA, HUGO)
    await looks(code)
    // Left and joined again, Gia still has the one.
    expect(whom().slice(1)).toEqual([['gia'], ['hugo']])
    expect(new Set(those().map(({ idempotencyKey }) => idempotencyKey)).size).toBe(3)
  })

  it('still has it once they left again, like anybody else', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    leaves('gia')
    leaves('dan')
    await looks(code)
    expect(asked('DELETE')).toEqual([])
    itIs(GOES)
    expect((await whole(code)).mailings.filter(({ sentAt }) => sentAt).map(({ whom: to }) => to?.length)).toEqual([6, 1])
  })

  it('has it taken back with the notice, and is in the next one with everybody else', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    await takeBackNotice(site, code, ben)
    await later()
    expect(asked('DELETE')).toHaveLength(2)
    forget()
    await set(code)
    expect(whom()).toEqual([['ana', 'ben', 'cleo', 'dan', 'eva', 'finn', 'gia']])
    await looks(code)
    expect(whom()).toHaveLength(1)
  })

  it('has it when the notice goes at another time, or now', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    const other = at(inDays(4))
    await changeWhen(site, code, ben, other)
    expect(asked('PATCH').map(({ body }) => (body!.spec as { sendAt: string }).sendAt)).toEqual([other.toISOString(), other.toISOString()])
    await sendItNow(site, code, ben)
    expect(asked('PATCH')).toHaveLength(4)
    await later()
    expect((await whole(code)).mailings.flatMap(({ what, sentAt }) => (what === 'reminder' ? [] : [[what, sentAt !== null]]))).toEqual([['notice', true], ['notice-besides', true]])
  })

  it('has it all the same where delivery did not answer at first', async () => {
    neighbors.mailings.clear()
    const code = await meet()
    await set(code)
    joins(GIA)
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    await looks(code)
    // The notice waits as it did, and whoever keeps the meeting sees who is still without.
    expect(notOn(await whole(code)).map(({ account }) => account)).toEqual(['gia'])
    expect(isWaiting((await whole(code)).meeting)).toBe(true)
    await later()
    neighbors.instead = () => undefined
    forget()
    await later()
    // Theirs is there once, whatever was tried.
    const waiting = [...neighbors.mailings.values()].filter(({ to, cancelled }) => to.includes('gia') && cancelled.length === 0)
    expect(waiting.map(({ to }) => to)).toEqual([['gia']])
    expect(notOn(await whole(code))).toEqual([])
  })

  it('is told that it is cancelled only where the notice went', async () => {
    const code = await meet()
    await set(code)
    joins(GIA)
    await looks(code)
    await cancelMeeting(site, code, ben, null)
    await later()
    expect(asked('DELETE')).toHaveLength(2)
    expect(whom()).toHaveLength(2)
  })
})

describe('somebody who joins once the notice went', () => {
  const went = async () => {
    const code = await meet()
    await sendNotice(site, code, ben)
    await later()
    joins(GIA)
    await looks(code)
    return code
  }

  it('is named to whoever keeps the meeting, and nothing goes by itself', async () => {
    const code = await went()
    expect(whom()).toHaveLength(1)
    expect(notOn(await whole(code)).map(({ name }) => name)).toEqual(['Gia P.'])
  })

  it('is sent it once that is asked for, and once only', async () => {
    const code = await went()
    await sendToJoined(site, code, ben)
    await sendToJoined(site, code, ben)
    expect(whom()).toEqual([['ana', 'ben', 'cleo', 'dan', 'eva', 'finn'], ['gia']])
    expect(those()[1].text).toContain('Two new hoses')
    expect(notOn(await whole(code))).toEqual([])
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ by: 'ben', what: 'notice-besides', detail: { to: 1 } })
  })

  it('needs none where a correction reached them', async () => {
    const code = await went()
    await changeDetails(site, code, ben, { title: null, purpose: null, at: { day: inDays(21), time: '18:30' }, lasts: 120, where: { at: 'place', id: (await whole(code)).meeting.placeId! }, joinUrl: MONTHLY.joinUrl, chair: 'ana', secretary: 'ben' })
    await sendCorrection(site, code, ben)
    await later()
    expect(whom()[1]).toContain('gia')
    expect(notOn(await whole(code))).toEqual([])
  })

  it('makes no late notice of the meeting’s, and is said to be late where the documents have a day for it', async () => {
    const { meeting } = await whole(await went())
    const byDocuments = { ...meeting, noticeInDocuments: true, noticeDays: 10 }
    const due = addDays(wallAt(meeting.startsAt, ZONE).day, -10)
    expect(lateFor(byDocuments, { sentAt: at(due), goesAt: null }, ZONE)).toBeNull()
    expect(lateFor(byDocuments, { sentAt: at(addDays(due, 1)), goesAt: null }, ZONE)).toBe(due)
    expect(lateFor({ ...byDocuments, noticeInDocuments: false }, { sentAt: at(addDays(due, 1)), goesAt: null }, ZONE)).toBeNull()
  })
})

it('names nobody where it is not known whom the notice went to', async () => {
  const code = await meet()
  await sendNotice(site, code, ben)
  await later()
  await database.pool.query('update meetings_mailings set whom = null')
  joins(GIA)
  await looks(code)
  expect(notOn(await whole(code))).toEqual([])
})
