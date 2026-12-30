import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { askedAt, askedFor, fellThrough, meetAt, noteDown, saidNo, saidYes, tryAnother, waitsForBooker, wereTold } from '@fairgarden/meetings/lib/booking'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { calendarEntry, placeInWords, whereOf } from '@fairgarden/meetings/lib/in-words'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { changeDetails, changedSince, changesOf, refreshRoster, scheduleMeeting, wholeMeeting, type Details, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting, missingIn, sendCorrection, sendNotice, stepsBefore } from '@fairgarden/meetings/lib/notices'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import { addPlace, changePlace, keepNoMore, keptAtPlace, movePlace, placeOf, placesOf, placesRights, takeOff } from '@fairgarden/meetings/lib/places'
import { toTell, type PlaceSaid, type Where } from '@fairgarden/meetings/lib/placing'
import type { PlaceKeepers } from '@fairgarden/meetings/lib/planning-rules'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, instantAt, wallAt, weekdayOf, type Regular } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors, withVera } from './helpers/neighbors'
import { ana, ben, dan, finn, vera } from './helpers/people'

/** Where meetings are held: the list, asking for a place, and what each thing that is said there makes of the meeting and of its notice. */

/** What the documents say of it, where a test has them say something. */
const documents = vi.hoisted(() => ({ regular: null as unknown, mayBook: null as boolean | null | undefined, keepers: null as unknown }))
vi.mock('@fairgarden/meetings/lib/planning-rules', async (own) => ({
  ...(await own<typeof import('@fairgarden/meetings/lib/planning-rules')>()),
  regularDayOf: async () => documents.regular as Regular | null,
  mayBook: async () => documents.mayBook,
  placeKeepersOf: async () => documents.keepers as PlaceKeepers | null | undefined,
}))

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
const ANY = { mayBook: null }

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: neighbors.urlOf('id'), FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_places, meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  Object.assign(documents, { regular: null, mayBook: null, keepers: null })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

const LIBRARY: PlaceSaid = { ...UNSAID, name: 'The library', address: '5 Elm Street', door: 'The side door.', wheelchair: 'yes', holds: 40, contactName: 'Rosa Lind', contactPhone: '212-555-0100', contactEmail: 'rooms@library.example', note: 'They lock up at half past nine.' }
const HALL: PlaceSaid = { ...UNSAID, name: 'The church hall' }
const SHED: PlaceSaid = { ...UNSAID, name: 'The tool shed', ours: true, restroom: 'no' }
/** The three of them on the list, in this order. */
const three = async () => {
  const ids = []
  for (const said of [LIBRARY, HALL, SHED]) ids.push(await addPlace(site, said, 'vera'))
  return ids as [string, string, string]
}

const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: { at: 'sought' }, joinUrl: null, timeZone: ZONE }
const schedule = (where: Where, more: Partial<ToSchedule> = {}) => scheduleMeeting(site, ben, { ...MONTHLY, where, ...more })
const at = (id: string): Where => ({ at: 'place', id })
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const is = async (code: string) => {
  const { meeting } = await whole(code)
  return [meeting.placeIs, meeting.place]
}
const change = async (code: string, more: Partial<Details>) => {
  const { chair, secretary, joinUrl, title, purpose } = (await whole(code)).meeting
  await changeDetails(site, code, ben, { title, purpose, at: MONTHLY.at, lasts: 120, joinUrl, chair, secretary, ...more })
}
/** Who is to be told what, but for the reminders of the notice. */
const emails = async () => (await database.pool.query("select sub, about from meetings_emails where about->>'what' like 'place%' and next_at <= now() order by next_at, about->>'what', sub")).rows.map(({ sub, about }) => [about.what, sub, ...(about.why ? [about.why] : [])])
const forget = () => database.pool.query('delete from meetings_emails')
/** Every one of them, as it is sent. */
const sent = async () => {
  neighbors.kept.length = 0
  await sendEmails(site)
  return neighbors.kept.filter(({ path }) => path === 'deliveries').map(({ body }) => ({ account: body!.spec.recipient.account as string, ...(body!.spec as { subject: string; text: string; html: string; category: string }) }))
}

describe('the list', () => {
  it('is in the order they are asked in, and a new one comes last', async () => {
    const [library, hall, shed] = await three()
    const names = async () => (await placesOf(TENANT)).map(({ name }) => name)
    expect(await names()).toEqual(['The library', 'The church hall', 'The tool shed'])
    await movePlace(site, shed, null)
    await movePlace(site, library, hall)
    expect(await names()).toEqual(['The tool shed', 'The church hall', 'The library'])
    await expect(movePlace(site, library, 'nowhere')).rejects.toMatchObject({ why: 'gone' })
  })

  it('lets one go for good where nothing was held there, and else keeps it for the meeting that says it', async () => {
    const [library, hall] = await three()
    const code = await schedule(at(library))
    await takeOff(site, library)
    await takeOff(site, hall)
    expect((await placesOf(TENANT)).map(({ name }) => name)).toEqual(['The tool shed'])
    expect(await is(code)).toEqual(['proposed', 'The library, 5 Elm Street'])
    expect((await database.pool.query('select name from meetings_places order by name')).rows.map(({ name }) => name)).toEqual(['The library', 'The tool shed'])
    // Nobody can plan another there.
    await expect(schedule(at(library), { at: { day: inDays(27), time: '18:30' } })).rejects.toMatchObject({ why: 'wrong' })
    // But the meeting that is there stays, whatever else of it is changed.
    await change(code, { where: at(library), title: 'Winter meeting' })
    expect(await is(code)).toEqual(['proposed', 'The library, 5 Elm Street'])
  })

  it('has a change to one reach the meetings that are to be there', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    await forget()
    await changePlace(site, library, { ...LIBRARY, address: '7 Elm Street' }, 'vera')
    expect(await is(code)).toEqual(['proposed', 'The library, 7 Elm Street'])
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ what: 'changed', by: 'vera', detail: { which: ['place'] } })
    // It is still to be asked, as before.
    expect(await emails()).toEqual([])
    await changePlace(site, library, { ...LIBRARY, ours: true }, 'vera')
    expect(await is(code)).toEqual(['ours', 'The library, 5 Elm Street'])
    await changePlace(site, library, LIBRARY, 'vera')
    expect(await is(code)).toEqual(['proposed', 'The library, 5 Elm Street'])
    expect(await emails()).toEqual([['place-to-book', 'ben', 'changed']])
  })

  it('is for whoever books them to change, for whoever keeps meetings to read, and for nobody else', async () => {
    const roles = { ben: ['Secretary', 'officers'], dan: ['Tool Committee Head'], vera: ['Vice President'], finn: [] }
    const rights = async () => Object.fromEntries(await Promise.all([ben, dan, vera, finn].map(async (who) => [who.sub, await placesRights(site, who, roles[who.sub as keyof typeof roles], 'Show')] as const)))
    const [both, reads, none] = [{ sees: true, books: true }, { sees: true, books: false }, { sees: false, books: false }]
    expect(await rights()).toEqual({ ben: both, dan: both, vera: both, finn: none })
    documents.mayBook = false
    expect(await rights()).toEqual({ ben: reads, dan: reads, vera: none, finn: none })
    documents.mayBook = true
    expect((await rights()).finn).toEqual(both)
    // Nobody is let in on a guess.
    documents.mayBook = undefined
    expect(await rights()).toEqual({ ben: reads, dan: reads, vera: none, finn: none })
  })
})

describe('where a meeting is', () => {
  it('is one of the list, another, somewhere nobody knows yet, or only a call', async () => {
    const [library, , shed] = await three()
    const days = [20, 21, 22, 23, 24, 25].map((day) => ({ at: { day: inDays(day), time: '18:30' } }))
    const codes = [
      await schedule(at(library), days[0]),
      await schedule(at(shed), days[1]),
      await schedule({ at: 'new', said: { ...UNSAID, name: 'Rosa’s porch', address: '11 Orchard Street', ours: true }, isListed: false }, days[2]),
      await schedule({ at: 'new', said: { ...UNSAID, name: 'The school' }, isListed: true }, days[3]),
      await schedule({ at: 'sought' }, days[4]),
      await schedule({ at: 'call' }, days[5]),
    ]
    expect(await Promise.all(codes.map(is))).toEqual([['proposed', 'The library, 5 Elm Street'], ['ours', 'The tool shed'], ['ours', 'Rosa’s porch, 11 Orchard Street'], ['proposed', 'The school'], ['sought', null], [null, null]])
    // Only what was to be kept is on the list.
    expect((await placesOf(TENANT)).map(({ name }) => name)).toEqual(['The library', 'The church hall', 'The tool shed', 'The school'])
    await expect(schedule(at('00000000-0000-4000-8000-000000000000'), { at: { day: inDays(26), time: '18:30' } })).rejects.toMatchObject({ why: 'wrong' })
  })

  it('is the one on the list where somebody types what that is called', async () => {
    const [library] = await three()
    const code = await schedule({ at: 'new', said: { ...UNSAID, name: 'the Library' }, isListed: true })
    expect((await whole(code)).meeting.placeId).toBe(library)
    expect(await placesOf(TENANT)).toHaveLength(3)
  })

  it('says to everybody that it is not booked yet, and nothing of whom to ask', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    const { meeting, at: there } = await whole(code)
    expect(await whereOf(meeting, { locale: 'en' })).toMatch(/The library, 5 Elm Street.? \(not booked yet\)$/)
    expect((await calendarEntry(meeting, { locale: 'en', timeZone: ZONE }, `https://${TENANT}/${code}`)).location).toContain('not booked yet')
    expect(Object.keys(there!).sort()).toEqual(['address', 'door', 'id', 'name', 'ours', 'restroom', 'restroomNote', 'wheelchair'])
    expect(await placeInWords(there!, { locale: 'en' })).toEqual([
      { label: 'How to find it', value: 'The side door.', isText: true },
      { label: 'Wheelchair access', value: 'Yes' },
      // Nobody asked, which is no no.
      { label: 'Restroom', value: "We don’t know yet" },
    ])
    expect((await placeInWords({ door: null, wheelchair: 'no', restroom: 'no', restroomNote: 'At the café next door' }, { locale: 'en' })).map(({ value }) => value)).toEqual(['No', 'None', 'At the café next door'])
    expect((await placeInWords({ door: null, wheelchair: 'yes', restroom: 'accessible', restroomNote: null }, { locale: 'en' })).map(({ value }) => value)).toEqual(['Yes', 'Yes, wheelchair accessible'])
    await saidYes(site, code, ben, library, {}, ANY)
    expect(await whereOf((await whole(code)).meeting, { locale: 'en' })).toBe('The library, 5 Elm Street')
  })
})

describe('whose job it is', () => {
  it('is the vice president’s, who is told of it as a meeting is planned', async () => {
    withVera(neighbors)
    const [library] = await three()
    const code = await schedule(at(library))
    expect((await whole(code)).meeting.bookers).toEqual([{ account: 'vera', title: 'Vice President' }])
    expect(await emails()).toEqual([['place-to-book', 'vera', 'scheduled']])
    expect((await waitsForBooker(TENANT, 'vera')).map(({ meeting, what }) => [meeting.code, what])).toEqual([[code, 'book']])
    expect(await waitsForBooker(TENANT, 'ben')).toEqual([])
    const [{ account, subject, text, category }] = await sent()
    // At once, as anything is that says nothing of a digest.
    expect([account, category]).toEqual(['vera', undefined])
    expect(subject).toMatch(/^Book a place for General meeting on \w+day/)
    expect(text).toContain('The first place to ask is The library.')
    expect(text).toContain(`/${code}/place`)
  })

  it('is the secretary’s where nobody is that, who is not told of what they did themselves', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    expect((await whole(code)).meeting.bookers).toEqual([])
    expect(await emails()).toEqual([])
    expect((await waitsForBooker(TENANT, 'ben')).map(({ what }) => what)).toEqual(['book'])
    await scheduleMeeting(site, ana, { ...MONTHLY, at: { day: inDays(27), time: '18:30' }, where: at(library) })
    expect(await emails()).toEqual([['place-to-book', 'ben', 'scheduled']])
  })

  it('is whose the documents say, and a committee’s head’s for that committee where they say so', async () => {
    withVera(neighbors)
    neighbors.holders.push({ account: 'finn', position: { id: 'host', title: 'Host' } })
    documents.keepers = { positions: ['host'], heads: true }
    const [library] = await three()
    const code = await schedule(at(library))
    expect((await whole(code)).meeting.bookers).toEqual([{ account: 'finn', title: 'Host' }])
    const tools = await scheduleMeeting(site, dan, { ...MONTHLY, body: 'committee:tool', where: at(library) })
    expect((await whole(tools)).meeting.bookers.map(({ account }) => account)).toEqual(['dan'])
    // Whose it is may write it down, though they are no officer and keep nothing.
    await askedAt(site, code, finn, library, {}, ANY)
    await expect(askedAt(site, tools, finn, library, {}, ANY)).rejects.toMatchObject({ why: 'gone' })
  })

  it('goes on with whoever has it next, who is told', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    withVera(neighbors)
    await database.pool.query("update meetings_meetings set roster_at = now() - interval '1 hour'")
    await refreshRoster(site, (await whole(code)).meeting)
    expect((await whole(code)).meeting.bookers.map(({ account }) => account)).toEqual(['vera'])
    expect(await emails()).toEqual([['place-to-book', 'vera', 'scheduled']])
  })

  it('is asked for once more three days before the notice is due, if it is still open by then', async () => {
    withVera(neighbors)
    const [library] = await three()
    const code = await schedule(at(library))
    const { rows } = await database.pool.query("select sub, next_at from meetings_emails where about->>'what' = 'place-due'")
    expect(rows.map(({ sub, next_at: when }) => [sub, wallAt(when, ZONE)])).toEqual([['vera', { day: inDays(20 - 7 - 3), time: '09:00' }]])
    await askedAt(site, code, vera, library, {}, ANY)
    await database.pool.query("delete from meetings_emails where about->>'what' <> 'place-due'")
    await database.pool.query('update meetings_emails set next_at = now()')
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^The notice waits for a place: General meeting/)
    expect(text).toMatch(/The library was asked on \w+ \d+, and nobody has written down an answer\./)
    // Once it is booked there is nothing to say of it any more.
    await database.pool.query(`insert into meetings_emails (tenant, sub, about, preview, next_at, expires_at) values ('${TENANT}', 'vera', '{"what":"place-due","code":"${code}"}', false, now(), now() + interval '1 day')`)
    await saidYes(site, code, vera, library, {}, ANY)
    expect((await sent()).map(({ account, subject: what }) => [account, what.replace(/ on .*/, '')])).toEqual([['ben', 'The library is booked for General meeting']])
  })
})

describe('asking', () => {
  it('waits, goes on to the next where they say no, and is over with a yes', async () => {
    withVera(neighbors)
    const [library, hall] = await three()
    const code = await schedule(at(library))
    await forget()
    await askedAt(site, code, vera, library, {}, ANY)
    expect((await askedFor(TENANT, code)).map(({ place, state, askedBy }) => [place, state, askedBy])).toEqual([[library, 'asked', 'vera']])
    // Asked twice, it is since the first time.
    await askedAt(site, code, ben, library, {}, ANY)
    expect((await askedFor(TENANT, code))[0].askedBy).toBe('vera')
    expect(missingIn(await whole(code))).toContain('place')
    await expect(sendNotice(site, code, ben)).rejects.toMatchObject({ why: 'wrong' })
    await saidNo(site, code, vera, library, {}, ANY)
    expect(await is(code)).toEqual(['proposed', 'The church hall'])
    await saidYes(site, code, vera, hall, {}, ANY)
    expect(await is(code)).toEqual(['booked', 'The church hall'])
    expect((await askedFor(TENANT, code)).find(({ place }) => place === hall)).toMatchObject({ state: 'booked', answeredBy: 'vera' })
    expect(await emails()).toEqual([['place-booked', 'ben']])
    expect((await changesOf(TENANT, code)).map(({ what }) => what)).toEqual(['place-booked', 'place-refused', 'place-asked', 'scheduled'])
    expect(missingIn(await whole(code))).not.toContain('place')
    const [{ text }] = await sent()
    expect(text).toContain('The notice can go out.')
    await sendNotice(site, code, ben)
    expect((await whole(code)).meeting).toMatchObject({ state: 'noticed', told: { place: 'The church hall' } })
  })

  it('is said to have come to nothing once every one of them has said no', async () => {
    withVera(neighbors)
    const [library, hall, shed] = await three()
    const code = await schedule(at(library))
    await forget()
    await saidNo(site, code, vera, library, {}, ANY)
    await saidNo(site, code, vera, hall, {}, ANY)
    // The shed is there still, and is only ever chosen by somebody.
    expect(await is(code)).toEqual(['sought', null])
    expect(await emails()).toEqual([])
    await takeOff(site, shed)
    await saidYes(site, code, vera, hall, {}, ANY)
    await fellThrough(site, code, vera, hall, ANY)
    await saidNo(site, code, vera, hall, {}, ANY)
    await forget()
    await tryAnother(site, code, vera, { ...UNSAID, name: 'The school' }, false, ANY)
    expect(await is(code)).toEqual(['proposed', 'The school'])
    await saidNo(site, code, vera, (await whole(code)).meeting.placeId!, {}, ANY)
    expect(await is(code)).toEqual(['sought', null])
    expect(await emails()).toEqual([['place-none', 'ben']])
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^No place yet for General meeting/)
    expect(text).toContain('No place on the list is left to ask.')
    await expect(sendNotice(site, code, ben)).rejects.toMatchObject({ why: 'wrong' })
  })

  it('needs nobody’s yes where a place needs no booking', async () => {
    withVera(neighbors)
    const [library, hall, shed] = await three()
    const code = await schedule(at(library))
    await expect(meetAt(site, code, vera, hall, ANY)).rejects.toMatchObject({ why: 'wrong' })
    await meetAt(site, code, vera, shed, ANY)
    expect(await is(code)).toEqual(['ours', 'The tool shed'])
    await expect(askedAt(site, code, vera, library, {}, ANY)).rejects.toMatchObject({ why: 'wrong' })
    expect(stepsBefore(await whole(code)).map(({ what }) => what)).not.toContain('place')
  })

  it('keeps with the place what was learned of it on the way, and forgets nothing for a question left open', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    await askedAt(site, code, ben, library, { restroom: 'accessible', restroomNote: 'Ask for the key' }, ANY)
    expect(await placeOf(TENANT, library)).toMatchObject({ wheelchair: 'yes', restroom: 'accessible', restroomNote: 'Ask for the key' })
    await saidYes(site, code, ben, library, {}, ANY)
    expect((await whole(code)).at).toMatchObject({ restroom: 'accessible' })
  })

  it('has only one yes where two ring up different places at once', async () => {
    withVera(neighbors)
    const [library, hall] = await three()
    const code = await schedule(at(library))
    const both = await Promise.allSettled([saidYes(site, code, vera, library, {}, ANY), saidYes(site, code, ben, hall, {}, ANY)])
    expect(both.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(both.find(({ status }) => status === 'rejected')).toMatchObject({ reason: { why: 'booked' } })
    expect((await askedFor(TENANT, code)).filter(({ state }) => state === 'booked')).toHaveLength(1)
  })

  it('is for whoever may by the documents, and for nobody else', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    await expect(saidYes(site, code, finn, library, {}, ANY)).rejects.toMatchObject({ why: 'not-yours' })
    await expect(saidYes(site, code, ben, library, {}, { mayBook: false })).rejects.toMatchObject({ why: 'not-yours' })
    await saidYes(site, code, finn, library, {}, { mayBook: true })
    expect(await is(code)).toEqual(['booked', 'The library, 5 Elm Street'])
  })
})

describe('when something changes', () => {
  const booked = async () => {
    withVera(neighbors)
    const [library, hall, shed] = await three()
    const code = await schedule(at(library))
    await saidYes(site, code, vera, library, {}, ANY)
    await forget()
    return { code, library, hall, shed }
  }

  it('is asked for again at another time, and is booked still where that is taken back', async () => {
    const { code, library } = await booked()
    const moved = { day: inDays(21), time: '18:30' }
    await change(code, { at: moved })
    expect(await is(code)).toEqual(['proposed', 'The library, 5 Elm Street'])
    expect(await emails()).toEqual([['place-to-book', 'vera', 'moved']])
    expect((await sent())[0].text).toContain('what was booked is no more')
    await change(code, {})
    expect(await is(code)).toEqual(['booked', 'The library, 5 Elm Street'])
    // Another length is another booking too.
    await change(code, { lasts: 180 })
    expect(await is(code)).toEqual(['proposed', 'The library, 5 Elm Street'])
    await askedAt(site, code, vera, library, {}, ANY)
    expect((await askedFor(TENANT, code))[0].had).not.toBeNull()
    await saidYes(site, code, vera, library, {}, ANY)
    expect((await askedFor(TENANT, code))[0].had).toBeNull()
  })

  it('has whoever keeps the room free be told that it is cancelled, once', async () => {
    const { code, library, hall } = await booked()
    await cancelMeeting(site, code, ben, 'The hall is closed that week.')
    expect(await emails()).toEqual([['place-to-tell', 'vera']])
    expect((await waitsForBooker(TENANT, 'vera')).map(({ what }) => what)).toEqual(['tell'])
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^Tell the place: General meeting on .* is cancelled$/)
    expect(text).toContain('The library still has it down.')
    await expect(askedAt(site, code, vera, hall, {}, ANY)).rejects.toMatchObject({ why: 'over' })
    await wereTold(site, code, vera, library, ANY)
    expect(await waitsForBooker(TENANT, 'vera')).toEqual([])
    const { meeting } = await whole(code)
    expect(toTell(meeting, await askedFor(TENANT, code))).toEqual([])
    // One nobody was asked for has nobody to tell.
    const other = await schedule(at(library), { at: { day: inDays(27), time: '18:30' } })
    await forget()
    await cancelMeeting(site, other, ben, null)
    expect(await emails()).toEqual([])
  })

  it('has one that fell through after the notice found anew, and the correction wait for that', async () => {
    const { code, library, hall } = await booked()
    await sendNotice(site, code, ben)
    await sendMailings(site)
    await fellThrough(site, code, vera, library, ANY)
    expect(await is(code)).toEqual(['proposed', 'The church hall'])
    expect(changedSince((await whole(code)).meeting)).toEqual(['place'])
    expect(await emails()).toEqual([['place-lost', 'ben']])
    expect((await sent())[0].text).toContain('can send everybody a correction')
    await expect(sendCorrection(site, code, ben)).rejects.toMatchObject({ why: 'wrong' })
    expect(stepsBefore(await whole(code)).filter(({ is: how }) => how !== 'done').map(({ what }) => what)).toContain('place')
    await saidYes(site, code, vera, hall, {}, ANY)
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^The church hall is booked for /)
    expect(text).toContain('The correction can go out.')
    await sendCorrection(site, code, ben)
    expect(changedSince((await whole(code)).meeting)).toEqual([])
  })

  it('is told to whoever books it with the place that fell through, where somebody else wrote that down', async () => {
    const { code, library } = await booked()
    await fellThrough(site, code, ben, library, ANY)
    expect(await emails()).toEqual([['place-to-book', 'vera', 'lost']])
    const [{ subject, text }] = await sent()
    expect(subject).toMatch(/^Find another place for /)
    expect(text).toMatch(/It can’t be at The library after all\.\s+The first place to ask is The church hall\./)
  })

  it('has a place told that it is not needed, where the meeting went elsewhere', async () => {
    const { code, library, hall } = await booked()
    await change(code, { where: at(hall) })
    expect(await emails()).toEqual([['place-to-book', 'vera', 'changed']])
    // It could be the library after all.
    expect((await waitsForBooker(TENANT, 'vera')).map(({ what }) => what)).toEqual(['book'])
    await meetAt(site, code, vera, library, ANY)
    expect(await is(code)).toEqual(['booked', 'The library, 5 Elm Street'])
    await change(code, { where: at(hall) })
    await saidYes(site, code, vera, hall, {}, ANY)
    expect((await waitsForBooker(TENANT, 'vera')).map(({ what }) => what)).toEqual(['tell'])
    await change(code, { where: { at: 'call' } })
    expect(toTell((await whole(code)).meeting, await askedFor(TENANT, code))).toHaveLength(2)
  })
})

describe('kept for the regular meetings', () => {
  const first = inDays(20)
  const day = weekdayOf(first)
  const kept = async (until: string) => {
    documents.regular = { often: 'weekly', week: null, day, starts: '18:30', ends: '20:30' }
    const [library] = await three()
    const code = await schedule(at(library), { at: { day: first, time: '18:30' } })
    await saidYes(site, code, ben, library, {}, ANY)
    await noteDown(site, code, ben, library, { saidBy: 'Rosa', toKnow: 'The code is 4410.', until }, {}, ANY)
    return { code, library }
  }

  it('are booked as they are scheduled, up to that day and not after', async () => {
    const { library } = await kept(addDays(first, 14))
    const next = async (more: Partial<ToSchedule>) => (await is(await schedule(at(library), more)))[0]
    expect(await next({ at: { day: addDays(first, 7), time: '18:30' } })).toBe('booked')
    expect(await next({ at: { day: addDays(first, 14), time: '18:30' } })).toBe('booked')
    expect(await next({ at: { day: addDays(first, 21), time: '18:30' } })).toBe('proposed')
    // Another day or time, a longer one, or a special one was not agreed on.
    expect(await next({ at: { day: addDays(first, 8), time: '18:30' } })).toBe('proposed')
    expect(await next({ at: { day: addDays(first, 7), time: '19:00' } })).toBe('proposed')
    expect(await next({ at: { day: addDays(first, 7), time: '18:30' }, lasts: 180, title: 'A long one' })).toBe('proposed')
    expect(await next({ at: { day: addDays(first, 7), time: '18:30' }, kind: 'special', purpose: 'To decide on the lot.' })).toBe('proposed')
    expect((await is(await scheduleMeeting(site, dan, { ...MONTHLY, body: 'committee:tool', at: { day: addDays(first, 7), time: '18:30' }, where: at(library) })))[0]).toBe('proposed')
  })

  it('are kept to the end of the last day where the garden is, and not where the computer is', async () => {
    const last = addDays(first, 14)
    const { library } = await kept(last)
    const those = async (when: { day: string; time: string }) => {
      vi.useFakeTimers({ toFake: ['Date'], now: instantAt(when, ZONE) })
      return keptAtPlace(TENANT, library).finally(() => vi.useRealTimers())
    }
    // It is the next day by UTC from seven or eight in the evening.
    expect(await those({ day: last, time: '23:30' })).toHaveLength(1)
    expect(await those({ day: addDays(last, 1), time: '00:01' })).toEqual([])
  })

  it('are booked with it where they were planned before, and are not once it is kept no more', async () => {
    documents.regular = { often: 'weekly', week: null, day, starts: '18:30' }
    const [library] = await three()
    const [code, later] = [await schedule(at(library), { at: { day: first, time: '18:30' } }), await schedule(at(library), { at: { day: addDays(first, 7), time: '18:30' } })]
    await saidYes(site, code, ben, library, {}, ANY)
    expect((await is(later))[0]).toBe('proposed')
    await noteDown(site, code, ben, library, { saidBy: null, toKnow: null, until: addDays(first, 60) }, {}, ANY)
    expect((await is(later))[0]).toBe('booked')
    expect((await keptAtPlace(TENANT, library)).map(({ body, until }) => [body, until])).toEqual([['membership', addDays(first, 60)]])
    await keepNoMore(site, library, 'membership')
    expect((await is(await schedule(at(library), { at: { day: addDays(first, 14), time: '18:30' } })))[0]).toBe('proposed')
  })

  it('are only those in the weeks that they were agreed on for', async () => {
    documents.regular = { often: 'twice-a-month', week: 'first-and-third', day: 'monday', starts: '18:30' }
    const [library] = await three()
    // A first Monday, and then a second, a third and the first of the next month.
    const [one, second, third, next] = [['2099-03-02', 0], ['2099-03-02', 7], ['2099-03-02', 14], ['2099-04-06', 0]].map(([from, more]) => ({ at: { day: addDays(from as string, more as number), time: '18:30' } }))
    const code = await schedule(at(library), one)
    await saidYes(site, code, ben, library, {}, ANY)
    await noteDown(site, code, ben, library, { saidBy: null, toKnow: null, until: '2099-12-31' }, {}, ANY)
    const states = []
    for (const when of [second, third, next]) states.push((await is(await schedule(at(library), when)))[0])
    expect(states).toEqual(['proposed', 'booked', 'booked'])
  })

  it('are only those of a body with a regular day, and on that', async () => {
    const [library] = await three()
    const code = await schedule(at(library))
    await saidYes(site, code, ben, library, {}, ANY)
    await expect(noteDown(site, code, ben, library, { saidBy: null, toKnow: null, until: inDays(60) }, {}, ANY)).rejects.toMatchObject({ why: 'wrong' })
    await noteDown(site, code, ben, library, { saidBy: 'Rosa', toKnow: null }, {}, ANY)
    expect((await askedFor(TENANT, code))[0]).toMatchObject({ saidBy: 'Rosa' })
  })
})

describe('whom to ask, and what else is only for whoever books', () => {
  it('is in nothing that anybody is sent, nor in what was changed', async () => {
    withVera(neighbors)
    const [library, hall] = await three()
    await changePlace(site, hall, { ...HALL, contactName: 'Rosa Lind', contactPhone: '212-555-0100', contactEmail: 'rooms@library.example', note: LIBRARY.note }, 'vera')
    const code = await schedule(at(library))
    const texts: string[] = []
    const take = async () => texts.push(...(await sent()).flatMap(({ subject, text, html }) => [subject, text, html]))
    await take()
    await saidYes(site, code, vera, library, {}, ANY)
    await noteDown(site, code, vera, library, { saidBy: 'Mr. Lindqvist', toKnow: 'The code is 4410.' }, {}, ANY)
    await take()
    await sendNotice(site, code, ben)
    neighbors.kept.length = 0
    await database.pool.query('update meetings_mailings set next_at = now() where sent_at is null')
    await sendMailings(site)
    texts.push(...neighbors.kept.filter(({ path }) => path === 'mailings').map(({ body }) => JSON.stringify(body)))
    await fellThrough(site, code, vera, library, ANY)
    await cancelMeeting(site, code, ben, null)
    await take()
    const { meeting, at: there } = await whole(code)
    texts.push(JSON.stringify([there, meeting, await changesOf(TENANT, code), await calendarEntry(meeting, { locale: 'en', timeZone: ZONE }, `https://${TENANT}/${code}`)]))
    expect(texts.length).toBeGreaterThan(8)
    expect(texts.some((words) => words.includes('The library'))).toBe(true)
    for (const words of texts) for (const secret of ['Rosa Lind', '555-0100', 'rooms@library.example', 'half past nine', 'Lindqvist', '4410']) expect(words).not.toContain(secret)
  })
})
