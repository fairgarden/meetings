import { decodeJwt } from 'jose'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, moveLine, type Written } from '@fairgarden/meetings/lib/agenda'
import { fellThrough, saidYes } from '@fairgarden/meetings/lib/booking'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { answerFor, changeDetails, changesOf, NotDone, scheduleMeeting, wholeMeeting, type Details, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting, changeWhen, isToGoAgain, scheduleNotice, sendCorrection, sendItNow, sendNotice, stepsBefore, takeBackNotice, toGoAgain, wasTold } from '@fairgarden/meetings/lib/notices'
import { addPlace, changePlace } from '@fairgarden/meetings/lib/places'
import { NoPrinterError } from '@fairgarden/meetings/lib/pdf'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import type { Where } from '@fairgarden/meetings/lib/placing'
import { isAgendaOpen } from '@fairgarden/meetings/lib/rights'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, instantAt, wallAt } from '@fairgarden/meetings/lib/times'
import { follow, isGoingBack, isWaiting, noticeOf } from '@fairgarden/meetings/lib/waiting-notice'
import { standOf } from '@fairgarden/meetings/lib/delivering'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors, withVera } from './helpers/neighbors'
import { ana, ben, finn, vera } from './helpers/people'

/** A notice that is given a time to go at: with the service that delivers it from the start, as it will be; and taken back once it is not so any more. */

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

const shed = (name = 'The tool shed'): Where => ({ at: 'new', said: { ...UNSAID, name, ours: true }, isListed: false })
const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: shed(), joinUrl: 'https://call.example.org/garden', timeZone: ZONE }
const DETAILS: Details = { title: null, purpose: null, at: MONTHLY.at, lasts: 120, where: { at: 'other' } as never, joinUrl: MONTHLY.joinUrl, chair: 'ana', secretary: 'ben' }
const HOSES: Written = { kind: 'motion', title: 'Two new hoses', motion: 'the organization buy two hoses.', about: null, mover: 'finn', moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const meet = async (more: Partial<ToSchedule> = {}) => {
  const code = await scheduleMeeting(site, ben, { ...MONTHLY, ...more })
  await addItem(site, code, ben, HOSES)
  return code
}
/** Change some of it, and leave the place as it is. */
const change = async (code: string, more: Partial<Details>, who = ben) => changeDetails(site, code, who, { ...DETAILS, where: { at: 'place', id: (await whole(code)).meeting.placeId! }, ...more })

const printed = async () => new Uint8Array(Buffer.from('%PDF-1.7 the agenda'))
/** Three days from now, whatever the clock says later. */
const GOES = at(inDays(3))
const set = (code: string, goesAt = GOES, who = ben) => scheduleNotice(site, code, who, goesAt, printed)
const sent = (method = 'POST') => neighbors.kept.filter((one) => one.to === 'delivery' && one.method === method && one.path.startsWith('mailings')).map(({ body, path }) => ({ path, ...body?.spec }) as Record<string, any>)
const forget = () => void (neighbors.kept.length = 0)
const there = () => [...neighbors.mailings.values()].at(-1)!
const why = (promise: Promise<unknown>) => promise.then(() => undefined, (error: unknown) => (error instanceof NotDone ? error.why : error))
const steps = async (code: string, letters?: { toMail: number; mailed: number }) => stepsBefore(await whole(code), letters).map(({ what, is }) => `${what} ${is}`)
/** What was written down to be sent, but for what was asked for since. */
const emails = async () => (await database.pool.query("select sub, about, next_at from meetings_emails where about->>'what' <> 'items-asked' order by next_at, sub")).rows.map(({ sub, about, next_at: when }) => [about.what, sub, wallAt(when, ZONE).day])

describe('a notice that is scheduled', () => {
  it('is handed in at once, as it will be, with the time and whose time that is', async () => {
    const code = await meet()
    await set(code)
    const [mailing, ...more] = sent()
    expect(more).toEqual([])
    expect(mailing).toMatchObject({ category: 'Required', sendAt: GOES.toISOString(), timeZone: ZONE, files: [{ contentType: 'application/pdf', content: Buffer.from('%PDF-1.7 the agenda').toString('base64') }] })
    expect(mailing.recipients.map(({ account }: { account: string }) => account).sort()).toEqual(['ana', 'ben', 'cleo', 'dan', 'eva', 'finn'])
    expect(mailing.text).toContain('Two new hoses')
    // Good for as long as delivery may have to show it.
    expect(decodeJwt(mailing.recipients[0].proof).exp! * 1000).toBeGreaterThan(GOES.getTime() + 24 * 60 * 60 * 1000)
    const { meeting, mailings } = await whole(code)
    expect(meeting).toMatchObject({ state: 'planned', noticedAt: null, noticeGoesAt: GOES })
    expect(noticeOf(mailings)).toMatchObject({ name: there().name, sentAt: null, sentTo: 6 })
    expect(isAgendaOpen(meeting, new Date())).toBe(false)
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ by: 'ben', what: 'notice-scheduled', detail: { at: GOES.toISOString(), to: 6 } })
    // What was kept to ask again with is of no more use.
    expect([...store.keys()].filter((key) => key.includes('/asked/'))).toEqual([])
  })

  it('counts as given from when it goes, and not before, whoever looks first', async () => {
    const code = await meet()
    await set(code)
    forget()
    await sendMailings(site)
    expect(sent()).toEqual([])
    itIs(new Date(GOES.getTime() - 1000))
    expect((await whole(code)).meeting.state).toBe('planned')
    itIs(GOES)
    const { meeting, mailings } = await whole(code)
    expect(meeting).toMatchObject({ state: 'noticed', noticedAt: GOES, noticeGoesAt: null })
    expect(noticeOf(mailings)?.sentAt).toEqual(GOES)
    // From then on a change is a correction, and takes nothing back.
    await change(code, { at: { day: inDays(21), time: '18:30' } })
    expect(sent('DELETE')).toEqual([])
    expect((await whole(code)).meeting).toMatchObject({ state: 'noticed', noticedAt: GOES })
    expect(await sendCorrection(site, code, ben)).toBeDefined()
  })

  it('goes once, whoever is quicker', async () => {
    const code = await meet()
    await Promise.all([set(code), set(code, at(inDays(5)), ana)])
    expect(sent()).toHaveLength(1)
    // And nor does it go at once beside that.
    expect(await sendNotice(site, code, ana)).toBeUndefined()
    expect(sent()).toHaveLength(1)
  })

  it('goes without its agenda as a file where nothing can print it', async () => {
    const code = await meet()
    await scheduleNotice(site, code, ben, GOES, async () => Promise.reject(new NoPrinterError('none')))
    expect(sent()[0].files).toBeUndefined()
    expect(isWaiting((await whole(code)).meeting)).toBe(true)
  })

  it('has to be possible first: a place that said yes, and a time before the meeting that is not too far away', async () => {
    withVera(neighbors)
    const hall = await addPlace(site, { ...UNSAID, name: 'The hall' }, 'vera')
    const code = await meet({ where: { at: 'place', id: hall } })
    expect(await why(set(code))).toBe('wrong')
    await saidYes(site, code, vera, hall, {}, { mayBook: null })
    expect(await why(set(code, new Date(Date.now() - 1000)))).toBe('wrong')
    expect(await why(set(code, at(MONTHLY.at.day, '19:00')))).toBe('wrong')
    const later = await meet({ at: { day: inDays(90), time: '18:30' } })
    expect(await why(set(later, at(inDays(41))))).toBe('wrong')
    expect(await why(set(code, GOES, finn))).toBe('not-yours')
    expect(sent()).toEqual([])
    await set(code)
    expect(sent()).toHaveLength(1)
  })
})

describe('where the service that delivers it is away', () => {
  it('it is not scheduled, and nothing is left of it', async () => {
    const code = await meet()
    const before = await emails()
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    expect(await why(set(code))).toBe('not-reached')
    const { meeting, mailings } = await whole(code)
    expect([meeting.noticeGoesAt, meeting.told, isToGoAgain({ meeting, mailings })]).toEqual([null, null, false])
    expect(await emails()).toEqual(before)
    // It may have been taken all the same: that is made sure of before another goes.
    expect(await why(set(code))).toBe('not-reached')
    neighbors.instead = () => undefined
    await set(code)
    expect((await whole(code)).meeting.noticeGoesAt).toEqual(GOES)
    expect([...neighbors.mailings.values()].filter(({ cancelled }) => cancelled.length === 0)).toHaveLength(neighbors.mailings.size - sent('DELETE').length)
  })

  it('and took it, but its answer was lost: it is asked again by the same key, and is one', async () => {
    const code = await meet()
    let lost = 0
    neighbors.loses = ({ to, method }) => to === 'delivery' && method === 'POST' && (lost += 1) === 1
    await set(code)
    expect(sent()).toHaveLength(2)
    expect(new Set(sent().map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1)
    expect((await whole(code)).meeting.noticeGoesAt).toEqual(GOES)
  })

  it('and never says so: it is taken back there as soon as it can be', async () => {
    const code = await meet()
    neighbors.loses = ({ to }) => to === 'delivery'
    expect(await why(set(code))).toBe('not-reached')
    const { name } = there()
    expect((await whole(code)).meeting.noticeGoesAt).toBeNull()
    neighbors.loses = () => false
    await database.pool.query('update meetings_mailings set next_at = now()')
    await sendMailings(site)
    expect(neighbors.mailings.get(name)!.cancelled).toHaveLength(6)
    // Nobody was told that it was scheduled, so there is nothing to schedule again.
    expect(isToGoAgain(await whole(code))).toBe(false)
  })

  it('a no to it is not the same as no answer', async () => {
    const code = await meet()
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 422, body: JSON.stringify({ kind: 'Status', reason: 'Invalid' }) } : undefined)
    expect(await why(set(code))).toBe('turned-away')
    expect((await whole(code)).mailings).toEqual([])
  })
})

describe('a change while it waits', () => {
  it('takes it back where it says something else than is so, and it is due like any other again', async () => {
    const code = await meet()
    const due = await emails()
    await set(code)
    expect(await emails()).toEqual([])
    const { name } = there()
    await change(code, { at: { day: MONTHLY.at.day, time: '19:00' } })
    expect(sent('DELETE').map(({ path }) => path)).toEqual([`mailings/${name}`])
    expect(neighbors.mailings.get(name)!.cancelled).toHaveLength(6)
    const { meeting, mailings } = await whole(code)
    expect(meeting).toMatchObject({ state: 'planned', noticeGoesAt: null, told: null })
    expect(isToGoAgain({ meeting, mailings })).toBe(true)
    expect(await toGoAgain(TENANT, [meeting])).toEqual(new Set([code]))
    expect((await steps(code))[0]).toBe('again to-do')
    expect(await emails()).toEqual(due)
    await set(code)
    expect(sent().at(-1)).toMatchObject({ sendAt: GOES.toISOString() })
    expect(isToGoAgain(await whole(code))).toBe(false)
    expect((await whole(code)).mailings.filter(({ what }) => what === 'notice')).toHaveLength(2)
  })

  it('leaves it alone where it says nothing of that', async () => {
    const code = await meet()
    await set(code)
    await change(code, { chair: null })
    await answerFor(site, code, finn, { coming: false, reason: 'I work late.' }, 'Finn L.')
    // A member’s own is for the meeting to take up, as after the notice.
    await addItem(site, code, finn, { ...HOSES, title: 'A seed swap' })
    const { meeting, items } = await whole(code)
    expect(isWaiting(meeting)).toBe(true)
    expect(items.map(({ state }) => state)).toEqual(['on', 'asked'])
    expect(sent('DELETE')).toEqual([])
  })

  it('is one of the agenda too, by whoever puts that in order', async () => {
    const code = await meet()
    const { id: second } = await addItem(site, code, ben, { ...HOSES, title: 'A seed swap' })
    await set(code)
    await moveLine(site, code, ana, { id: second, after: null }, { mayOrder: null })
    expect((await whole(code)).meeting.noticeGoesAt).toBeNull()
    expect(sent('DELETE')).toHaveLength(1)
    // Whoever sends it is told, as it was somebody else.
    expect((await emails()).filter(([what]) => what === 'notice-taken-back')).toEqual([['notice-taken-back', 'ben', inDays(0)]])
    await database.pool.query("delete from meetings_emails where about->>'what' <> 'notice-taken-back'")
    forget()
    await sendEmails(site)
    const [{ body }] = neighbors.kept.filter(({ path }) => path === 'deliveries')
    expect(body!.spec.subject).toMatch(/^Schedule the notice again: General meeting on /)
    expect(body!.spec.text).toContain(`${SITE_URL}/${code}/notice`)
  })

  it('tells whoever was mailed a letter what is different, in the next one', async () => {
    neighbors.byLetter = ['cleo', 'dan', 'eva', 'finn']
    const code = await meet()
    await set(code)
    expect((await standOf(site, there().name)).letters).toEqual({ toMail: 4, mailed: 0 })
    neighbors.mail(there().name, 1)
    await change(code, { at: { day: inDays(21), time: '19:00' }, title: 'The January meeting' })
    expect((await whole(code)).mailings[0].lettersMailed).toBe(1)
    forget()
    await set(code)
    const [{ text }] = sent()
    expect(text).toContain('If you got a letter about this meeting before, use this notice instead.')
    expect(text).toMatch(/What is different: it is now on \w+day, \w+ \d+ at 7:00.PM, not \w+day, \w+ \d+ at 6:30.PM; it is now called “The January meeting”, not “General meeting”\./)
  })

  it('says nothing of that where nobody had one', async () => {
    neighbors.byLetter = ['cleo']
    const code = await meet()
    await set(code)
    await change(code, { title: 'The January meeting' })
    forget()
    await set(code)
    expect(sent()[0].text).not.toMatch(/letter|different/)
  })

  it('stays where delivery is away, and it is taken back there once that is back', async () => {
    const code = await meet()
    await set(code)
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    await change(code, { at: { day: inDays(21), time: '18:30' } })
    const { meeting, mailings } = await whole(code)
    expect([meeting.noticeGoesAt, wallAt(meeting.startsAt, ZONE).day, isGoingBack(mailings)]).toEqual([null, inDays(21), true])
    // Two would go: so none does until then.
    expect(await why(set(code))).toBe('not-reached')
    expect(await why(sendNotice(site, code, ben))).toBe('not-reached')
    neighbors.instead = () => undefined
    await database.pool.query('update meetings_mailings set next_at = now()')
    await sendMailings(site)
    expect(there().cancelled).toHaveLength(6)
    expect(isGoingBack((await whole(code)).mailings)).toBe(false)
  })

  it('is still to be taken back where delivery says no: only where it has none is there nothing to do', async () => {
    const code = await meet()
    await set(code)
    const no = (status: number, reason: string) => ({ status, body: JSON.stringify({ kind: 'Status', reason }) })
    neighbors.instead = ({ method }) => (method === 'DELETE' ? no(403, 'Forbidden') : undefined)
    await change(code, { at: { day: inDays(21), time: '18:30' } })
    expect(isGoingBack((await whole(code)).mailings)).toBe(true)
    expect(await why(set(code))).toBe('not-reached')
    neighbors.instead = ({ method }) => (method === 'DELETE' ? no(404, 'NotFound') : undefined)
    await set(code)
    expect((await whole(code)).mailings.flatMap(({ what, takenBackAt }) => (what === 'notice' ? [takenBackAt !== null] : []))).toEqual([true, false])
  })

  it('comes too late where it went meanwhile: everybody was told, and can be told what changed', async () => {
    const code = await meet()
    await set(code)
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    await change(code, { at: { day: inDays(21), time: '18:30' } })
    itIs(new Date(GOES.getTime() + 60_000))
    neighbors.instead = () => undefined
    await database.pool.query('update meetings_mailings set next_at = now()')
    await sendMailings(site)
    expect((await whole(code)).meeting).toMatchObject({ state: 'noticed', noticedAt: GOES })
    forget()
    await sendCorrection(site, code, ben)
    await database.pool.query("update meetings_mailings set next_at = now() where what = 'correction'")
    await sendMailings(site)
    expect(sent()[0].text).toContain('What is different: it is now on ')
  })
})

describe('its place', () => {
  const HALL = { ...UNSAID, name: 'The hall', address: '22 Orchard Street' }
  const atTheHall = async () => {
    withVera(neighbors)
    const hall = await addPlace(site, HALL, 'vera')
    const code = await meet({ where: { at: 'place', id: hall } })
    await saidYes(site, code, vera, hall, {}, { mayBook: null })
    await set(code)
    return { code, hall }
  }

  it('falls through, and the notice doesn’t go; the secretary is told of both at once', async () => {
    const { code, hall } = await atTheHall()
    await database.pool.query('delete from meetings_emails')
    await fellThrough(site, code, vera, hall, { mayBook: null })
    expect((await whole(code)).meeting.noticeGoesAt).toBeNull()
    expect(there().cancelled).toHaveLength(there().to.length)
    expect((await emails()).filter(([, sub]) => sub === 'ben').map(([what]) => what)).toEqual(expect.arrayContaining(['place-lost']))
    expect((await emails()).map(([what]) => what)).not.toContain('notice-taken-back')
    forget()
    await database.pool.query("delete from meetings_emails where about->>'what' <> 'place-lost'")
    await sendEmails(site)
    expect(neighbors.kept.at(-1)!.body!.spec.text).toMatch(/The notice was to go out \w+day, .+, and was taken back\./)
    // And it can't be scheduled again until another place has said yes.
    expect(await why(set(code))).toBe('wrong')
  })

  it('is called something else, and the notice is taken back; how the door is found is nothing it says', async () => {
    const { code, hall } = await atTheHall()
    await changePlace(site, hall, { ...HALL, note: 'Ask for Rosa.', holds: 40 }, 'vera')
    expect(isWaiting((await whole(code)).meeting)).toBe(true)
    await changePlace(site, hall, { ...HALL, address: '24 Orchard Street' }, 'vera')
    expect(isWaiting((await whole(code)).meeting)).toBe(false)
    expect(there().cancelled.length).toBeGreaterThan(0)
  })
})

describe('what can be done about one that waits', () => {
  it('is to have it go at another time, with the same letters', async () => {
    neighbors.byLetter = ['cleo', 'dan']
    const code = await meet()
    await set(code)
    neighbors.mail(there().name, 1)
    await changeWhen(site, code, ben, at(inDays(5), '10:30'))
    expect(sent('PATCH')).toEqual([{ path: `mailings/${there().name}`, sendAt: at(inDays(5), '10:30').toISOString() }])
    expect((await whole(code)).meeting.noticeGoesAt).toEqual(at(inDays(5), '10:30'))
    expect((await standOf(site, there().name)).letters).toEqual({ toMail: 1, mailed: 1 })
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ what: 'notice-moved' })
    expect(await why(changeWhen(site, code, ben, at(inDays(30))))).toBe('wrong')
    itIs(GOES)
    expect((await whole(code)).meeting.state).toBe('planned')
  })

  it('is to send it now, whether or not every letter is mailed', async () => {
    const code = await meet()
    await set(code)
    await sendItNow(site, code, ben)
    const { meeting, mailings } = await whole(code)
    expect(meeting.state).toBe('noticed')
    expect(noticeOf(mailings)?.sentAt).not.toBeNull()
    expect((await standOf(site, there().name)).sent).toBe(6)
    // A second time there is none that waits.
    expect(await why(sendItNow(site, code, ben))).toBe('moved-on')
  })

  it('is to take it back, for whoever puts the agenda in order as well', async () => {
    const code = await meet()
    await set(code)
    expect(await why(takeBackNotice(site, code, finn))).toBe('not-yours')
    await takeBackNotice(site, code, finn, { mayOrder: true })
    expect((await whole(code)).meeting.noticeGoesAt).toBeNull()
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ by: 'finn', what: 'notice-taken-back' })
    // Again, there is nothing to do.
    await takeBackNotice(site, code, ben)
    expect(sent('DELETE')).toHaveLength(1)
  })

  it('stays undone where delivery can’t be asked', async () => {
    const code = await meet()
    await set(code)
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    expect(await why(changeWhen(site, code, ben, at(inDays(5))))).toBe('not-reached')
    expect(await why(sendItNow(site, code, ben))).toBe('not-reached')
    expect((await whole(code)).meeting).toMatchObject({ state: 'planned', noticeGoesAt: GOES })
  })

  it('may have been done at delivery by somebody who looks after that', async () => {
    const code = await meet()
    await set(code)
    const { name } = there()
    neighbors.mailings.get(name)!.sendAt = at(inDays(4)).getTime()
    const follows = async () => follow(site, noticeOf((await whole(code)).mailings) as never, await standOf(site, name))
    expect(await follows()).toBe(true)
    expect((await whole(code)).meeting.noticeGoesAt).toEqual(at(inDays(4)))
    expect(await follows()).toBe(false)
    neighbors.stop(name)
    expect(await follows()).toBe(true)
    expect(isToGoAgain(await whole(code))).toBe(true)
    expect((await emails()).map(([what]) => what)).toContain('notice-taken-back')
  })

  it('and where they stopped it, it does not count as given once its time has come', async () => {
    const code = await meet()
    await set(code)
    neighbors.stop(there().name)
    itIs(new Date(GOES.getTime() + 60_000))
    await database.pool.query("update meetings_mailings set next_at = now() - interval '1 minute'")
    await sendMailings(site)
    expect((await whole(code)).meeting).toMatchObject({ state: 'planned', noticedAt: null })
  })
})

describe('called off while it waits', () => {
  it('tells nobody, as nobody was told', async () => {
    neighbors.byLetter = ['cleo']
    const code = await meet()
    await set(code)
    expect(wasTold(await whole(code))).toBe(false)
    forget()
    await cancelMeeting(site, code, ben, null)
    await sendMailings(site)
    expect(sent('DELETE')).toHaveLength(1)
    expect(sent()).toEqual([])
  })

  it('tells everybody where somebody was mailed a letter of it', async () => {
    neighbors.byLetter = ['cleo', 'dan']
    const code = await meet()
    await set(code)
    neighbors.mail(there().name, 1)
    forget()
    await cancelMeeting(site, code, ben, 'The hall is closed.')
    await sendMailings(site)
    expect(sent().map(({ subject, recipients }) => [String(subject).split(' ')[0], recipients.length])).toEqual([['Cancelled:', 6]])
    // Once.
    await sendMailings(site)
    expect(sent()).toHaveLength(1)
  })
})

describe('what is left to do', () => {
  it('has the letters as a step of its own, until none is left', async () => {
    const code = await meet()
    await set(code)
    expect(await steps(code, { toMail: 3, mailed: 1 })).toEqual(['agenda done', 'notice set', 'letters to-do', 'print to-do'])
    expect(await steps(code, { toMail: 0, mailed: 4 })).toContain('letters done')
    expect(await steps(code, { toMail: 0, mailed: 0 })).toEqual(['agenda done', 'notice set', 'print to-do'])
    // They were to be mailed by the day it went.
    itIs(at(inDays(4)))
    expect(await steps(code, { toMail: 1, mailed: 3 })).toEqual(['agenda done', 'notice done', 'letters late', 'print to-do'])
  })
})
