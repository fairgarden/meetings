import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { whenUsed } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/places/_ui/when'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { askedAt, askedFor, fellThrough, meetAt, noteDown, saidNo, saidYes, waitsForBooker } from '@fairgarden/meetings/lib/booking'
import { db } from '@fairgarden/meetings/lib/db'
import { standOf } from '@fairgarden/meetings/lib/delivering'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { calendarEntry } from '@fairgarden/meetings/lib/in-words'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { addPerson, answerFor, changeDetails, changedSince, lookAgainFor, NotDone, refreshRoster, scheduleMeeting, wholeMeeting, type Details, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import type { Opener } from '@fairgarden/meetings/lib/kinds'
import { offeredFor } from '@fairgarden/meetings/lib/notice-times'
import { cancelMeeting, holdingUp, isToGoAgain, missingIn, printAndSend, scheduleNotice, sendNotice, stepsBefore } from '@fairgarden/meetings/lib/notices'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import { addPlace, changePlace, keptAtPlace, placeOf } from '@fairgarden/meetings/lib/places'
import { openersOf, type PlaceSaid, type Where } from '@fairgarden/meetings/lib/placing'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, instantAt, wallAt, weekdayOf, type Regular } from '@fairgarden/meetings/lib/times'
import type { Invitee } from '@fairgarden/meetings/lib/usable'
import { isWaiting, takenBackOf } from '@fairgarden/meetings/lib/waiting-notice'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors, withVera } from './helpers/neighbors'
import { ben, dan, finn, vera } from './helpers/people'

/** Which places a meeting can be at: some are only for the annual meeting, and some can only be opened by one member, who has to be coming then. */

const documents = vi.hoisted(() => ({ regular: null as unknown }))
vi.mock('@fairgarden/meetings/lib/planning-rules', async (own) => ({ ...(await own<typeof import('@fairgarden/meetings/lib/planning-rules')>()), regularDayOf: async () => documents.regular as Regular | null }))

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
const at = (day: string, time = '09:00') => instantAt({ day, time }, ZONE)
const ANY = { mayBook: null }

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: neighbors.urlOf('id'), FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_places, meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  documents.regular = null
  store.clear()
  withVera(neighbors)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => void vi.useRealTimers())
/** The clock of everybody but the database. */
const itIs = (instant: Date) => vi.useFakeTimers({ toFake: ['Date'], now: instant })

const DAN = { account: 'dan', name: 'Dan W.' }
const EVA = { account: 'eva', name: 'Eva S.' }
/** Only Dan can open it, and somebody has to be asked. */
const SHED: PlaceSaid = { ...UNSAID, name: 'The tool shed', openers: [DAN], contactName: 'Rosa Lind' }
const PORCH: PlaceSaid = { ...UNSAID, name: 'Dan’s porch', ours: true, openers: [DAN] }
const HALL: PlaceSaid = { ...UNSAID, name: 'The town hall', usedFor: ['annual'] }
const LIBRARY: PlaceSaid = { ...UNSAID, name: 'The library' }
const add = (said: PlaceSaid) => addPlace(site, said, 'vera')
const place = (id: string): Where => ({ at: 'place', id })

const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: { at: 'sought' }, joinUrl: null, timeZone: ZONE }
const schedule = async (where: Where, more: Partial<ToSchedule> = {}, who = ben) => {
  const code = await scheduleMeeting(site, who, { ...MONTHLY, where, ...more })
  await addItem(site, code, who, { kind: 'motion', title: 'Two new hoses', motion: 'the organization buy two hoses.', about: null, mover: 'finn', moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null })
  return code
}
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const meeting = async (code: string) => (await whole(code)).meeting
const is = async (code: string) => {
  const { placeIs, place: where, nobodyOpens } = await meeting(code)
  return [placeIs, where, nobodyOpens !== null]
}
const change = async (code: string, more: Partial<Details>, who = ben) => {
  const { chair, secretary, joinUrl, title, purpose, placeId } = await meeting(code)
  await changeDetails(site, code, who, { title, purpose, at: MONTHLY.at, lasts: 120, where: place(placeId!), joinUrl, chair, secretary, ...more })
}
const cannot = (code: string, who: Who) => answerFor(site, code, who, { coming: false, reason: null }, null)
const comes = (code: string, who: Who) => answerFor(site, code, who, { coming: true, reason: null }, null)
const why = (promise: Promise<unknown>) => promise.then(() => undefined, (error: unknown) => (error instanceof NotDone ? error.why : error))
/** What was written down to be sent at once, and to whom. */
const emails = async (like = '%-opens') => (await database.pool.query("select sub, about from meetings_emails where about->>'what' like $1 and next_at <= now() order by about->>'what', sub", [like])).rows.map(({ sub, about }) => `${about.what} ${sub}`)
/** And later, with the day. */
const later = async (like: string) => (await database.pool.query("select sub, about, next_at from meetings_emails where about->>'what' like $1 and next_at > now() order by next_at, about->>'what', sub", [like])).rows.map(({ sub, about, next_at: when }) => `${about.what} ${sub} ${wallAt(when, ZONE).day}`)
const forget = () => database.pool.query('delete from meetings_emails')
/** Every one that is due, as it is sent. */
const sent = async () => {
  neighbors.kept.length = 0
  await sendEmails(site)
  return neighbors.kept.filter(({ path }) => path === 'deliveries').map(({ body }) => ({ account: body!.spec.recipient.account as string, ...(body!.spec as { subject: string; text: string }) }))
}
const DELIVERED = (method = 'POST') => neighbors.kept.filter((one) => one.to === 'delivery' && one.method === method && one.path.startsWith('mailings'))
const GOES = at(inDays(5))
const set = (code: string, goesAt = GOES) => scheduleNotice(site, code, ben, goesAt, async () => new Uint8Array(Buffer.from('%PDF-1.7')))
/** At the shed, which said yes. */
const booked = async (said = SHED, more: Partial<ToSchedule> = {}) => {
  const id = await add(said)
  const code = await schedule(place(id), more)
  if (!said.ours) await saidYes(site, code, vera, id, {}, ANY)
  await forget()
  return { id, code }
}
/** Give everybody the notice, now. */
const give = async (code: string) => printAndSend(site, (await sendNotice(site, code, ben))!, async () => new Uint8Array(Buffer.from('%PDF-1.7')))

describe('a meeting that is scheduled', () => {
  it('is only at a place that is for it, whatever a form still had', async () => {
    const hall = await add(HALL)
    expect(await why(schedule(place(hall)))).toBe('not-for-this')
    expect(await why(schedule(place(hall), { kind: 'special', purpose: 'To buy a shed' }))).toBe('not-for-this')
    expect(await why(schedule(place(hall), { body: 'board' }))).toBe('not-for-this')
    expect((await database.pool.query('select 1 from meetings_meetings')).rowCount).toBe(0)
    expect(await is(await schedule(place(hall), { kind: 'annual' }))).toEqual(['proposed', 'The town hall', false])
  })

  it('is only where somebody gets in: one of those who can open it is on the body that meets', async () => {
    const shed = await add(SHED)
    expect(await why(schedule(place(shed), { body: 'board' }))).toBe('nobody-to-open-it')
    expect(await is(await schedule(place(shed)))).toEqual(['proposed', 'The tool shed', false])
    expect(await is(await schedule(place(shed), { body: 'committee:tool' }, dan))).toEqual(['proposed', 'The tool shed', false])
    await changePlace(site, shed, { ...SHED, openers: [DAN, { account: 'cleo', name: 'Cleo M.' }] }, 'vera')
    expect(await is(await schedule(place(shed), { body: 'board' }))).toEqual(['proposed', 'The tool shed', false])
  })

  it('can be there where nobody could be asked who is invited, and that is looked up before it is booked', async () => {
    const shed = await add(SHED)
    neighbors.instead = ({ to }) => (to === 'members' ? { status: 503 } : undefined)
    const code = await schedule(place(shed), { body: 'board' })
    expect(await is(code)).toEqual(['proposed', 'The tool shed', false])
    neighbors.instead = () => undefined
    expect(await why(saidYes(site, code, vera, shed, {}, ANY))).toBe('nobody-to-open-it')
    expect((await meeting(code)).placeIs).toBe('sought')
    expect(await askedFor(TENANT, code)).toEqual([])
  })

  it('is each looked at for itself: who can open it may be at one and not at the next', async () => {
    const shed = await add(SHED)
    const [first, next] = [await schedule(place(shed)), await schedule(place(shed), { at: { day: inDays(27), time: '18:30' } })]
    for (const code of [first, next]) await saidYes(site, code, vera, shed, {}, ANY)
    await cannot(next, dan)
    expect([await is(first), await is(next)]).toEqual([['booked', 'The tool shed', false], ['booked', 'The tool shed', true]])
  })
})

describe('a meeting that is changed', () => {
  it('is not moved to a place that it can’t be at, and stays where it is with anything else', async () => {
    const [library, hall, shed] = [await add(LIBRARY), await add(HALL), await add(SHED)]
    const code = await schedule(place(library))
    expect(await why(change(code, { where: place(hall) }))).toBe('not-for-this')
    await cannot(code, dan)
    expect(await why(change(code, { where: place(shed) }))).toBe('nobody-to-open-it')
    await comes(code, dan)
    await change(code, { where: place(shed) })
    await saidYes(site, code, vera, shed, {}, ANY)
    await cannot(code, dan)
    await change(code, { title: 'Winter meeting' })
    expect(await is(code)).toEqual(['booked', 'The tool shed', true])
  })
})

describe('the next one in turn', () => {
  it('is the next one that the meeting can be at', async () => {
    const [library] = [await add(LIBRARY), await add(HALL), await add({ ...SHED, openers: [{ account: 'zoe', name: 'Zoe B.' }] })]
    const last = await add({ ...UNSAID, name: 'The café' })
    const code = await schedule(place(library))
    await saidNo(site, code, vera, library, {}, ANY)
    expect(await is(code)).toEqual(['proposed', 'The café', false])
    await forget()
    await saidNo(site, code, vera, last, {}, ANY)
    expect((await meeting(code)).placeIs).toBe('sought')
    // The hall and the shed are still on the list, so it isn't that every one of them said no.
    expect(await emails('place-none')).toEqual(['place-none ben'])
    expect((await sent()).find(({ subject }) => subject.startsWith('No place yet'))!.text).toContain('No place on the list is left to ask.')
  })

  it('can’t be asked, booked, or picked where the meeting can’t be there', async () => {
    const [library, hall, porch] = [await add(LIBRARY), await add(HALL), await add(PORCH)]
    const code = await schedule(place(library))
    expect(await why(askedAt(site, code, vera, hall, {}, ANY))).toBe('not-for-this')
    expect(await why(saidYes(site, code, vera, hall, {}, ANY))).toBe('not-for-this')
    await cannot(code, dan)
    expect(await why(meetAt(site, code, vera, porch, ANY))).toBe('nobody-to-open-it')
    await comes(code, dan)
    await meetAt(site, code, vera, porch, ANY)
    expect(await is(code)).toEqual(['ours', 'Dan’s porch', false])
  })

  it('is proposed without a word where only that is proposed so far, and nobody gets in there any more', async () => {
    const [shed] = [await add(SHED), await add(LIBRARY)]
    const code = await schedule(place(shed))
    await forget()
    await cannot(code, dan)
    expect(await is(code)).toEqual(['proposed', 'The library', false])
    expect([await emails('place%'), await emails()]).toEqual([[], []])
  })
})

describe('a place that is kept for regular meetings', () => {
  const day = weekdayOf(MONTHLY.at.day)
  it('is only one that is for them, and is kept no more once it is for others', async () => {
    documents.regular = { often: 'weekly', week: null, day, starts: '18:30' }
    const { id, code } = await booked({ ...LIBRARY, usedFor: ['general', 'annual'] })
    const until = inDays(60)
    await noteDown(site, code, vera, id, { saidBy: null, toKnow: null, until }, {}, ANY)
    expect((await keptAtPlace(TENANT, id)).map(({ body }) => body)).toEqual(['membership'])
    expect(await is(await schedule(place(id), { at: { day: inDays(27), time: '18:30' } }))).toEqual(['booked', 'The library', false])
    await changePlace(site, id, { ...LIBRARY, usedFor: ['annual'] }, 'vera')
    expect(await keptAtPlace(TENANT, id)).toEqual([])
    // What is booked stays so.
    expect(await is(code)).toEqual(['booked', 'The library', false])
    expect(await why(noteDown(site, code, vera, id, { saidBy: null, toKnow: null, until }, {}, ANY))).toBe('wrong')
  })

  it('is booked for each date that somebody gets in', async () => {
    documents.regular = { often: 'weekly', week: null, day, starts: '18:30' }
    const { id, code } = await booked()
    await noteDown(site, code, vera, id, { saidBy: null, toKnow: null, until: inDays(60) }, {}, ANY)
    const next = await schedule(place(id), { at: { day: inDays(27), time: '18:30' } })
    expect(await is(next)).toEqual(['booked', 'The tool shed', false])
    await cannot(next, dan)
    expect([(await is(code))[2], (await is(next))[2]]).toEqual([false, true])
  })
})

describe('nobody who can open a booked place is coming', () => {
  it('leaves it booked, tells whoever books and the secretary at once, and holds the notice up', async () => {
    const { id, code } = await booked()
    await cannot(code, dan)
    expect(await is(code)).toEqual(['booked', 'The tool shed', true])
    expect(await emails()).toEqual(['nobody-opens ben', 'nobody-opens vera'])
    const all = await whole(code)
    expect(holdingUp(missingIn(all))).toEqual(['opens'])
    expect(stepsBefore(all).map(({ what, is: how }) => `${what} ${how}`).slice(0, 2)).toEqual(['opens to-do', 'agenda to-do'])
    await expect(sendNotice(site, code, ben)).rejects.toBeDefined()
    expect(await why(set(code))).toBe('wrong')
    expect((await waitsForBooker(TENANT, 'vera')).map(({ what, place: called }) => [what, called])).toEqual([['opens', 'The tool shed']])
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^Nobody who can open the tool shed is coming on \w+ \d+$/)
    expect(text).toMatch(/The notice can’t go out until this is settled\.\s+The last day for the notice is \w+day, /)
    expect(text).toContain(`/${code}/place`)
    // By nobody's name.
    expect(text).not.toMatch(/Dan/)
    expect(await openersOf(await db(), TENANT, id)).toEqual([DAN])
  })

  it('is told once more the day before the last one for the notice, in the place of the reminder of that', async () => {
    const { code } = await booked()
    const { noticeDays } = await meeting(code)
    const last = addDays(MONTHLY.at.day, -noticeDays)
    await cannot(code, dan)
    const before = [`nobody-opens-due ben ${addDays(last, -1)}`, `nobody-opens-due vera ${addDays(last, -1)}`]
    expect(await later('nobody-opens-due')).toEqual(before)
    // Ana, who runs it, has the usual one; Ben is told why.
    expect(await later('notice-due')).toEqual([`notice-due ana ${addDays(last, -3)}`, `notice-due ben ${addDays(last, -3)}`, `notice-due ana ${addDays(last, -1)}`])
    await database.pool.query("update meetings_emails set next_at = now() where about->>'what' in ('nobody-opens-due', 'notice-due')")
    const all = await sent()
    expect(all.find(({ subject }) => subject === 'The notice has to go out tomorrow, and nobody who can open the tool shed is coming')?.text).toContain("If somebody else who is coming can open it by now")
    expect(all.find(({ account, subject }) => account === 'ana' && !subject.startsWith('Nobody'))?.text).toContain('Nobody who can open the tool shed is coming, and the notice waits for that.')
    await comes(code, dan)
    expect(await later('nobody-opens-due')).toEqual([])
  })

  it('is as if it had not been once they come after all, for whoever was not told yet; and those who were are told', async () => {
    const { code } = await booked()
    await cannot(code, dan)
    await comes(code, dan)
    expect(await is(code)).toEqual(['booked', 'The tool shed', false])
    expect(await emails()).toEqual([])
    await cannot(code, dan)
    await sent()
    await comes(code, dan)
    expect(await emails()).toEqual(['somebody-opens ben', 'somebody-opens vera'])
    const all = await sent()
    expect(all.map(({ subject }) => subject)).toEqual([expect.stringMatching(/^Somebody who can open the tool shed is coming on .+ after all$/), expect.anything()])
    expect(all.find(({ account }) => account === 'ben')!.text).toContain(`/${code}/notice`)
    expect(all.find(({ account }) => account === 'vera')!.text).toContain(`/${code}/place`)
  })

  it('is settled by somebody else who can open it now, or by another place', async () => {
    const [library, first] = [await add(LIBRARY), await booked()]
    await cannot(first.code, dan)
    // Finn has the key now. Whoever says so has it on their page.
    await sent()
    await changePlace(site, first.id, { ...SHED, openers: [DAN, { account: 'finn', name: 'Finn L.' }] }, 'vera')
    expect(await is(first.code)).toEqual(['booked', 'The tool shed', false])
    expect(await emails()).toEqual(['somebody-opens ben'])
    await cannot(first.code, finn)
    expect((await is(first.code))[2]).toBe(true)
    await fellThrough(site, first.code, vera, first.id, ANY)
    expect(await is(first.code)).toEqual(['proposed', 'The library', false])
    expect(await later('nobody-opens-due')).toEqual([])
    expect(await placeOf(TENANT, library)).toMatchObject({ openers: [], usedFor: [] })
  })

  it('is one that needs no booking too, which can be left for the next, and picked again', async () => {
    const [porch] = [await add(PORCH), await add(LIBRARY)]
    const code = await schedule(place(porch))
    expect(await is(code)).toEqual(['ours', 'Dan’s porch', false])
    await forget()
    await cannot(code, dan)
    expect(await is(code)).toEqual(['ours', 'Dan’s porch', true])
    expect(await emails()).toEqual(['nobody-opens ben', 'nobody-opens vera'])
    await fellThrough(site, code, vera, porch, ANY)
    expect(await is(code)).toEqual(['proposed', 'The library', false])
    expect((await askedFor(TENANT, code)).map(({ place: which, state }) => [which, state])).toEqual([[porch, 'lost']])
    expect(await why(meetAt(site, code, vera, porch, ANY))).toBe('nobody-to-open-it')
    await comes(code, dan)
    await meetAt(site, code, vera, porch, ANY)
    expect(await is(code)).toEqual(['ours', 'Dan’s porch', false])
    expect(await askedFor(TENANT, code)).toEqual([])
  })

  it('is no matter for a meeting that is called off', async () => {
    const { code } = await booked()
    await cannot(code, dan)
    await cancelMeeting(site, code, ben, null)
    expect((await is(code))[2]).toBe(false)
    expect([await emails(), await later('nobody-opens-due')]).toEqual([[], []])
  })
})

describe('while the notice is scheduled', () => {
  it('is taken back at once with who can open it, and the booking stays; with letters, no more are to be mailed', async () => {
    neighbors.byLetter = ['cleo', 'finn']
    const { code } = await booked()
    await set(code)
    neighbors.mail([...neighbors.mailings.keys()].at(-1)!, 1)
    await cannot(code, dan)
    expect(await is(code)).toEqual(['booked', 'The tool shed', true])
    const all = await whole(code)
    expect([isWaiting(all.meeting), isToGoAgain(all), takenBackOf(all.mailings).map(({ lettersMailed }) => lettersMailed)]).toEqual([false, true, [1]])
    expect(DELIVERED('DELETE')).toHaveLength(1)
    // In one email, and not in two.
    expect([await emails(), await emails('notice-taken-back')]).toEqual([['nobody-opens ben', 'nobody-opens vera'], []])
    const [{ text }] = await sent()
    expect(text).toMatch(/The notice was to go out .+\. It was taken back, since nobody would get in\. If there are letters of it, don’t mail any more until this is settled\./)
    expect(text).toMatch(/The last day for the notice is /)
  })

  it('is scheduled again for the time it had, and says that nothing is different', async () => {
    neighbors.byLetter = ['cleo']
    const { code } = await booked()
    await set(code)
    neighbors.mail([...neighbors.mailings.keys()].at(-1)!, 1)
    await cannot(code, dan)
    await comes(code, dan)
    const all = await whole(code)
    const had = takenBackOf(all.mailings).at(-1)!.goesAt
    expect(offeredFor(all.meeting, ZONE, new Date(), had)).toEqual({ at: wallAt(GOES, ZONE), isAsBefore: true })
    expect(stepsBefore(all)[0]).toEqual({ what: 'again', is: 'to-do' })
    await set(code)
    const { text } = DELIVERED().at(-1)!.body!.spec
    expect(text).not.toMatch(/instead|different/i)
    expect((await standOf(site, [...neighbors.mailings.keys()].at(-1)!)).letters).toEqual({ toMail: 1, mailed: 0 })
  })

  it('says what is different where another place was found', async () => {
    neighbors.byLetter = ['cleo']
    const [{ id, code }, library] = [await booked(), await add(LIBRARY)]
    await set(code)
    neighbors.mail([...neighbors.mailings.keys()].at(-1)!, 1)
    await cannot(code, dan)
    await fellThrough(site, code, vera, id, ANY)
    await saidYes(site, code, vera, library, {}, ANY)
    await set(code)
    expect(DELIVERED().at(-1)!.body!.spec.text).toContain('it is now at The library, not The tool shed')
  })

  it('is taken back where they leave the body, as soon as the members service says so', async () => {
    const { code } = await booked()
    // They had said that they come, so what they said stays on the list.
    await comes(code, dan)
    await set(code)
    neighbors.people = neighbors.people.filter(({ account }) => account !== 'dan')
    await lookAgainFor(site, 'finn')
    expect((await is(code))[2]).toBe(false)
    await lookAgainFor(site, 'dan')
    const all = await whole(code)
    expect(all.attendees.find(({ account }) => account === 'dan')).toMatchObject({ said: 'coming', onBody: false })
    expect([(await is(code))[2], isWaiting(all.meeting)]).toEqual([true, false])
    // As a guest they are there all the same.
    await comes(code, dan)
    expect((await is(code))[2]).toBe(false)
  })

  it('is noticed by whoever looks next, too, once that is old', async () => {
    const { code } = await booked()
    neighbors.people = neighbors.people.filter(({ account }) => account !== 'dan')
    await refreshRoster(site, await meeting(code))
    expect((await is(code))[2]).toBe(false)
    await database.pool.query("update meetings_meetings set roster_at = now() - interval '1 hour'")
    await refreshRoster(site, await meeting(code))
    expect((await is(code))[2]).toBe(true)
    expect(await emails()).toEqual(['nobody-opens ben', 'nobody-opens vera'])
  })

  it('does not go where that is only found as it is to go', async () => {
    const { code } = await booked()
    neighbors.people = neighbors.people.filter(({ account }) => account !== 'dan')
    expect(await why(set(code))).toBe('wrong')
    expect((await is(code))[2]).toBe(true)
  })
})

describe('after the notice went out', () => {
  it('is told, and nothing else happens until somebody says that it fell through', async () => {
    const [{ id, code }, library] = [await booked(), await add(LIBRARY)]
    await give(code)
    await forget()
    neighbors.kept.length = 0
    await cannot(code, dan)
    const { meeting: now } = await whole(code)
    expect([now.state, now.placeIs, now.nobodyOpens !== null, changedSince(now).length]).toEqual(['noticed', 'booked', true, 0])
    expect(stepsBefore(await whole(code))[0]).toEqual({ what: 'opens', is: 'to-do' })
    expect((await sent())[0].text).toContain('Everybody has the notice already, and it says that the meeting is there.')
    expect(DELIVERED()).toEqual([])
    await fellThrough(site, code, vera, id, ANY)
    await saidYes(site, code, vera, library, {}, ANY)
    expect(changedSince(await meeting(code))).toEqual(['place'])
  })

  it('has whoever can open it say early that they can’t come, in their reminder alone', async () => {
    const { code } = await booked({ ...SHED, openers: [DAN, EVA] })
    await give(code)
    const reminders = async () => {
      neighbors.kept.length = 0
      await database.pool.query("update meetings_mailings set next_at = now(), sent_at = null, name = null where what = 'reminder'")
      itIs(new Date(at(MONTHLY.at.day, '18:30').getTime() - 24 * 60 * 60 * 1000 + 60_000))
      await sendMailings(site)
      vi.useRealTimers()
      return DELIVERED().map(({ body }) => ({ to: body!.spec.recipients.map(({ account }: { account: string }) => account).sort().join(), text: body!.spec.text as string }))
    }
    const [all, opens, ...more] = await reminders()
    expect(more).toEqual([])
    expect([all.to, opens.to]).toEqual(['ana,ben,cleo,finn,vera', 'dan,eva'])
    expect(all.text).not.toMatch(/open the tool shed/)
    expect(opens.text).toContain('You can open the tool shed.')
    const { rows } = await database.pool.query("select sent_to from meetings_mailings where what = 'reminder'")
    expect(rows).toEqual([{ sent_to: 7 }])
  })
})

describe('why a meeting can’t be at a place', () => {
  it('says each reason once, for everybody it holds for', async () => {
    const FINN = { account: 'finn', name: 'Finn L.' }
    const { whyNot } = await whenUsed(site, [], 'en')
    const why = async (openers: Opener[], people: [string, Partial<Invitee>?][]) => {
      const said = await whyNot({ name: 'The community room', usedFor: [], openers }, 'nobody-to-open-it', { people: people.map(([account, more]) => ({ account, status: 'expected', said: null, onBody: true, ...more })), isKnown: true })
      return (said.props as { reasons: string }).reasons
    }
    const [no, left] = [{ said: 'cannot' }, { onBody: false }] as const
    expect(await why([DAN], [])).toBe("Dan W. isn’t invited")
    expect(await why([DAN, EVA], [])).toBe("Dan W. and Eva S. aren’t invited")
    expect(await why([DAN, EVA], [['dan', no], ['eva', no]])).toBe("Dan W. and Eva S. can’t come")
    expect(await why([DAN, EVA], [['eva', no]])).toBe("Dan W. isn’t invited, and Eva S. can’t come")
    expect(await why([DAN, EVA, FINN], [['eva', no]])).toBe("Dan W. and Finn L. aren’t invited, and Eva S. can’t come")
    expect(await why([DAN, EVA, FINN], [['eva', no], ['finn', left]])).toBe("Dan W. isn’t invited, Eva S. can’t come, and Finn L. doesn’t belong to this group any more")
  })
})

describe('who can open a place', () => {
  it('is not in the notice, the calendar entry, or what a page of the meeting is given for everybody', async () => {
    const { code } = await booked()
    await addPerson(site, code, ben, { name: 'Gus P.', votes: false })
    const all = await whole(code)
    expect(all.at).not.toHaveProperty('openers')
    expect(all.at).not.toHaveProperty('usedFor')
    const entry = await calendarEntry(all.meeting, { locale: 'en', timeZone: ZONE }, `https://${TENANT}/${code}`)
    await give(code)
    const said = [JSON.stringify(entry), ...DELIVERED().map(({ body }) => `${body!.spec.text}${body!.spec.html}`)]
    expect(said).toHaveLength(2)
    for (const text of said) expect(text).not.toMatch(/Dan W|can open|key/)
  })

  it('is called there as the members service has them now', async () => {
    const { id, code } = await booked()
    neighbors.people = neighbors.people.map((one) => (one.account === 'dan' ? { ...one, name: 'Danny W.' } : one))
    await lookAgainFor(site, 'dan')
    expect((await placeOf(TENANT, id))!.openers).toEqual([{ account: 'dan', name: 'Danny W.' }])
    expect((await is(code))[2]).toBe(false)
  })
})
