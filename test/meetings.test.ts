import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addFile, addItem, addSection, changeItem, describeFile, FileNotTaken, moveLine, openFile, putBack, removeFile, removeSection, renameSection, setAside, takeBack, takeUp, type Written } from '@fairgarden/meetings/lib/agenda'
import { LARGEST_FILE } from '@fairgarden/meetings/lib/file-kinds'
import { inSections } from '@fairgarden/meetings/lib/agenda-order'
import { onTheTable } from '@fairgarden/meetings/lib/carry-over'
import { isCode } from '@fairgarden/meetings/lib/code'
import { tableAt } from '@fairgarden/meetings/lib/live/table'
import { addPerson, answerFor, changeDetails, changedSince, changesOf, datesOf, earlierOf, howManyWait, meetingsOver, meetingsToCome, NotDone, previousOf, refreshRoster, removePerson, scheduleMeeting, timeZoneOf, wholeMeeting, type Details, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { db } from '@fairgarden/meetings/lib/db'
import { carryOn } from '@fairgarden/meetings/lib/next-agenda'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import { everFrom } from '@fairgarden/meetings/lib/origins'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import type { Where } from '@fairgarden/meetings/lib/placing'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/** A meeting from when it is scheduled until everybody is told of it, in the database. */

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const today = wallAt(new Date(), ZONE).day
const inDays = (days: number) => addDays(today, days)

vi.mock('@fairgarden/meetings/lib/storage', () => {
  const kept = new Map<string, Buffer>()
  return {
    storage: async () => ({
      upload: async (key: string, content: Buffer) => void kept.set(key, content),
      download: async (key: string) => new Blob([new Uint8Array(kept.get(key)!)]),
      delete: async (key: string) => void kept.delete(key),
      has: (key: string) => kept.has(key),
    }),
  }
})

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  await database.pool.query("insert into meetings_people (tenant, sub, name, member) values ($1, 'ana', 'Ana R.', true), ($1, 'finn', 'Finn L.', true)", [TENANT])
})

/** A place that nobody has to be asked for. */
const shed = (name = 'The tool shed'): Where => ({ at: 'new', said: { ...UNSAID, name, ours: true }, isListed: false })
const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: shed(), joinUrl: null, timeZone: ZONE }
const schedule = (more: Partial<ToSchedule> = {}, who = ben) => scheduleMeeting(site, who, { ...MONTHLY, ...more })
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const BLANK: Written = { kind: 'motion', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const motion = (title: string, more: Partial<Written> = {}): Written => ({ ...BLANK, title, motion: `the organization have ${title}.`, ...more })
/** The agenda as it is read: each section with what is in it. */
const read = async (code: string) => {
  const { sections, items } = await whole(code)
  return inSections(sections, items.filter(({ state }) => state === 'on')).map(({ section, items: own }) => [section?.name ?? '', ...own.map(({ title, kind }) => title ?? kind)].join(': '))
}
const ORDER = { mayOrder: null }
const why = (reason: NotDone['why']) => expect.objectContaining({ why: reason })
/** Over and done with, with what became of each of its items by its title. */
const hold = async (code: string, daysAgo: number, outcomes: Record<string, string> = {}) => {
  await database.pool.query("update meetings_meetings set state = 'adjourned', starts_at = now() - $2 * interval '1 day', ends_at = now() - $2 * interval '1 day' + interval '2 hours' where code = $1", [code, daysAgo])
  await database.pool.query("update meetings_items set outcome = 'done' where meeting = $1", [code])
  for (const [title, outcome] of Object.entries(outcomes)) await database.pool.query('update meetings_items set outcome = $3 where meeting = $1 and title = $2', [code, title, outcome])
}

describe('scheduling one', () => {
  it('has everybody the members service knows, and whoever the documents say runs it', async () => {
    const code = await schedule()
    expect(isCode(code)).toBe(true)
    const { meeting, attendees, timeZone } = await whole(code)
    expect(meeting).toMatchObject({ state: 'planned', body: 'membership', bodyName: null, chair: 'ana', secretary: 'ben', noticeDays: 7, noticeInDocuments: false, withoutAccount: 2, previous: null, scheduledBy: 'ben' })
    expect(wallAt(meeting.startsAt, ZONE)).toEqual({ day: inDays(20), time: '18:30' })
    expect((meeting.endsAt.getTime() - meeting.startsAt.getTime()) / 60_000).toBe(120)
    expect(attendees.map(({ name }) => name)).toEqual(['Ana R.', 'Ben O.', 'Cleo M.', 'Dan W.', 'Eva S.', 'Finn L.'])
    expect([timeZone, await timeZoneOf(TENANT)]).toEqual([ZONE, ZONE])
    expect((await changesOf(TENANT, code)).map(({ what, by }) => [what, by])).toEqual([['scheduled', 'ben']])
  })

  it('works where nobody can say who there is: whoever schedules it is there, and has their own part', async () => {
    neighbors.instead = () => ({ status: 503 })
    const { meeting, attendees } = await whole(await schedule({}, ana))
    expect([meeting.chair, meeting.secretary, meeting.rosterAt]).toEqual(['ana', null, null])
    expect(attendees.map(({ account, name }) => [account, name])).toEqual([['ana', 'Ana R.']])
  })

  it('is done once, however often the button is pressed', async () => {
    const codes = await Promise.all([schedule(), schedule(), schedule()])
    expect(new Set(codes).size).toBe(1)
    expect(await schedule({ at: { day: inDays(21), time: '18:30' } })).not.toBe(codes[0])
    // At the same time, and yet another one: nothing that somebody wrote is lost.
    expect(await schedule({ title: 'Spring meeting' })).not.toBe(codes[0])
  })

  it('is for whoever keeps that body, in the time to come, and with a purpose where it is special', async () => {
    await expect(schedule({}, finn)).rejects.toThrow(why('not-yours') as never)
    await expect(schedule({ body: 'board' }, dan)).rejects.toMatchObject({ why: 'not-yours' })
    await expect(schedule({ at: { day: inDays(-1), time: '18:30' } })).rejects.toMatchObject({ why: 'wrong' })
    await expect(schedule({ kind: 'special' })).rejects.toMatchObject({ why: 'wrong' })
    await expect(schedule({ timeZone: 'Nowhere' })).rejects.toMatchObject({ why: 'wrong' })
    expect(await database.pool.query('select 1 from meetings_meetings')).toMatchObject({ rowCount: 0 })
    expect(isCode(await schedule({ body: 'committee:tool' }, dan))).toBe(true)
  })

  it('is at the site’s own time once there is one, whatever a browser says later', async () => {
    await schedule()
    const { meeting } = await whole(await schedule({ at: { day: inDays(30), time: '18:30' }, timeZone: 'Asia/Tokyo' }))
    expect(wallAt(meeting.startsAt, ZONE).time).toBe('18:30')
  })
})

describe('the agenda it begins with', () => {
  it('is from the last one of the same body, with what was read beside what is put off', async () => {
    const first = await schedule()
    await addSection(site, first, ben, 'New business', ORDER)
    const { id } = await addItem(site, first, finn, motion('two new hoses', { mover: 'finn' }))
    await addFile(site, finn, id, { name: 'Hoses.pdf', bytes: Buffer.from('%PDF-1.4\nThey leak.') })
    await addItem(site, first, ben, motion('a seed swap'))
    await hold(first, 10, { 'two new hoses': 'postponed', 'a seed swap': 'adopted' })
    // Another body's is none of this one's.
    await schedule({ body: 'committee:tool', at: { day: inDays(5), time: '18:30' } }, dan)

    const second = await schedule()
    const { meeting, items, files } = await whole(second)
    expect(meeting.previous).toBe(first)
    expect(await read(second)).toEqual([': minutes', 'New business: two new hoses'])
    expect(items.find(({ kind }) => kind === 'minutes')?.minutesOf).toBe(first)
    const hoses = items.find(({ title }) => title === 'two new hoses')!
    expect(hoses).toMatchObject({ mover: 'finn', askedBy: 'finn', fromItem: id, fromOutcome: 'postponed' })
    expect(files.map(({ item, name }) => [item, name])).toEqual([[hoses.id, 'Hoses.pdf']])
  })

  it('is empty for a special one, and the next regular one has its minutes too', async () => {
    const regular = await schedule()
    await addItem(site, regular, ben, motion('benches'))
    await hold(regular, 20, { benches: 'postponed' })
    const special = await schedule({ kind: 'special', purpose: 'To decide about the gate' })
    expect([(await whole(special)).items, (await whole(special)).meeting.previous]).toEqual([[], null])
    await hold(special, 10)
    const next = await whole(await schedule())
    expect([next.meeting.previous, next.items.map(({ kind, minutesOf, title }) => minutesOf ?? title ?? kind)]).toEqual([regular, [regular, special, 'benches']])
  })
})

describe('changing one', () => {
  it('is done one after the other by two at once, each written down', async () => {
    const code = await schedule()
    await Promise.all([addItem(site, code, finn, motion('hoses')), addItem(site, code, eva, motion('benches')), answerFor(site, code, finn, { coming: false, reason: 'Away' }, 'Finn L.'), addSection(site, code, ben, 'Reports', ORDER)])
    const { meeting, items } = await whole(code)
    expect([meeting.revision, items.length, new Set(items.map(({ position }) => position)).size]).toEqual([5, 2, 2])
    expect((await changesOf(TENANT, code)).map(({ revision }) => revision)).toEqual([5, 4, 3, 2, 1])
  })

  it('leaves no trace of what was not done, nor of what changed nothing', async () => {
    const code = await schedule()
    const { id } = await addItem(site, code, finn, motion('hoses'))
    const before = (await whole(code)).meeting.revision
    await expect(changeItem(site, code, eva, id, { title: 'mine' })).rejects.toMatchObject({ why: 'not-yours' })
    await expect(setAside(site, code, finn, id, null, ORDER)).rejects.toMatchObject({ why: 'not-yours' })
    await expect(changeItem(site, code, finn, '00000000-0000-4000-8000-000000000000', {})).rejects.toMatchObject({ why: 'gone' })
    await expect(changeItem(site, 'zzzzz9', finn, id, {})).rejects.toMatchObject({ why: 'gone' })
    await changeItem(site, code, finn, id, { title: 'hoses' })
    expect((await whole(code)).meeting.revision).toBe(before)
  })

  it('of its time moves the day the agenda closes with it, and says which of its facts changed', async () => {
    const code = await schedule()
    const details = async (more: Partial<Details>): Promise<Details> => ({ title: null, purpose: null, at: MONTHLY.at, lasts: 120, where: MONTHLY.where, joinUrl: null, chair: 'ana', secretary: 'ben', ...more })
    await changeDetails(site, code, ben, await details({ at: { day: inDays(27), time: '19:00' }, where: shed('The greenhouse') }))
    expect(wallAt((await whole(code)).meeting.startsAt, ZONE)).toEqual({ day: inDays(27), time: '19:00' })
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ what: 'changed', detail: { which: ['time', 'place'] } })
    // Somebody else runs it, for this one: they are there, or it is not taken.
    await changeDetails(site, code, ana, await details({ at: { day: inDays(27), time: '19:00' }, where: shed('The greenhouse'), chair: 'dan' }))
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ what: 'handed', detail: { part: 'chair', to: 'Dan W.' } })
    await expect(changeDetails(site, code, ben, await details({ secretary: 'nobody' }))).rejects.toMatchObject({ why: 'wrong' })
    await expect(changeDetails(site, code, finn, await details({}))).rejects.toMatchObject({ why: 'not-yours' })
    // Before anybody was told, nothing is other than they were told.
    expect(changedSince((await whole(code)).meeting)).toEqual([])
  })

  it('of who comes is theirs, with why for whoever keeps it', async () => {
    const code = await schedule()
    await answerFor(site, code, finn, { coming: false, reason: 'I am away' }, 'Finn L.')
    const who = async () => (await whole(code)).attendees.find(({ account }) => account === 'finn')
    expect(await who()).toMatchObject({ said: 'cannot', status: 'excused', reason: 'I am away' })
    await answerFor(site, code, finn, { coming: true, reason: 'I am away' }, 'Finn L.')
    expect(await who()).toMatchObject({ said: 'coming', status: 'expected', reason: null })
  })

  it('adds somebody with no account by name, and takes them off again, and nobody else', async () => {
    const code = await schedule()
    await addPerson(site, code, ben, { name: 'Gus', votes: false })
    const { attendees } = await whole(code)
    await removePerson(site, code, ben, attendees.find(({ name }) => name === 'Gus')!.id)
    await removePerson(site, code, ben, attendees.find(({ name }) => name === 'Cleo M.')!.id)
    expect((await whole(code)).attendees.map(({ name }) => name)).toEqual(['Ana R.', 'Ben O.', 'Cleo M.', 'Dan W.', 'Eva S.', 'Finn L.'])
  })
})

describe('who is on its list', () => {
  const names = async (code: string) => (await whole(code)).attendees.map(({ name }) => name)
  const old = () => database.pool.query("update meetings_meetings set roster_at = now() - interval '1 hour'")

  it('is looked up again once that is a while ago, and keeps whoever has a part in it', async () => {
    const code = await schedule()
    await answerFor(site, code, eva, { coming: true, reason: null }, null)
    await addPerson(site, code, ben, { name: 'Rosa', votes: false })
    // Dan and Eva left the garden, and Gina joined.
    neighbors.people = [...neighbors.people.filter(({ account }) => account !== 'dan' && account !== 'eva'), { account: 'gina', name: 'Gina T.', roles: [], bodies: ['membership'] }]
    await refreshRoster(site, (await whole(code)).meeting)
    expect(await names(code)).toContain('Dan W.')
    await old()
    await refreshRoster(site, (await whole(code)).meeting)
    expect(await names(code)).toEqual(['Ana R.', 'Ben O.', 'Cleo M.', 'Eva S.', 'Finn L.', 'Gina T.', 'Rosa'])
  })

  it('gives nobody a vote who left, whatever they said before, and gives it back once they are on it again', async () => {
    const code = await schedule()
    await answerFor(site, code, eva, { coming: true, reason: null }, null)
    await addPerson(site, code, ben, { name: 'Rosa', votes: true })
    const all = neighbors.people
    const look = async () => {
      await old()
      await refreshRoster(site, (await whole(code)).meeting)
      const { attendees } = await whole(code)
      return [attendees.filter(({ votes }) => votes).map(({ name }) => name), attendees.find(({ account }) => account === 'eva')]
    }
    neighbors.people = all.filter(({ account }) => account !== 'eva')
    const left = [['Ana R.', 'Ben O.', 'Cleo M.', 'Dan W.', 'Finn L.', 'Rosa'], { said: 'coming', onBody: false, votes: false }]
    expect(await look()).toMatchObject(left)
    // Written down so before there was this, they have none at the next look either.
    await database.pool.query("update meetings_attendees set votes = true where account = 'eva'")
    expect(await look()).toMatchObject(left)
    neighbors.people = all
    expect(await look()).toMatchObject([expect.arrayContaining(['Eva S.', 'Rosa']), { said: 'coming', onBody: true, votes: true }])
  })

  it('stays as it is where nobody can say, and once the meeting has begun', async () => {
    const code = await schedule()
    await old()
    neighbors.instead = () => ({ status: 503 })
    await refreshRoster(site, (await whole(code)).meeting)
    expect(await names(code)).toHaveLength(6)
    neighbors.instead = () => undefined
    neighbors.people = neighbors.people.slice(0, 2)
    await database.pool.query("update meetings_meetings set state = 'inSession'")
    await refreshRoster(site, (await whole(code)).meeting)
    expect(await names(code)).toHaveLength(6)
  })
})

describe('what is on its agenda', () => {
  it('goes in the section for it, waits once the agenda is closed, and is told of once', async () => {
    const code = await schedule()
    for (const name of ['Reports', 'New business']) await addSection(site, code, ben, name, ORDER)
    await addItem(site, code, finn, motion('hoses'))
    await addItem(site, code, eva, { ...BLANK, kind: 'report', reporter: 'Tool Committee' })
    expect(await read(code)).toEqual(['Reports: report', 'New business: hoses'])
    // Both within a few minutes: one email to each of those who keep it.
    expect((await database.pool.query("select sub from meetings_emails where about->>'what' = 'items-asked' order by sub")).rows).toEqual([{ sub: 'ana' }, { sub: 'ben' }])

    await database.pool.query("update meetings_meetings set state = 'noticed', noticed_at = now()")
    expect(await addItem(site, code, finn, motion('benches'))).toMatchObject({ waits: true })
    expect(await howManyWait(TENANT, [code])).toEqual(new Map([[code, 1]]))
    expect(await read(code)).toEqual(['Reports: report', 'New business: hoses'])
  })

  it('is put in order one at a time, with its sections', async () => {
    const code = await schedule()
    for (const title of ['hoses', 'benches', 'a gate']) await addItem(site, code, ben, motion(title))
    await addSection(site, code, ben, 'New business', ORDER)
    const at = async (title: string) => {
      const { items, sections } = await whole(code)
      return (items.find((item) => item.title === title) ?? sections.find(({ name }) => name === title))!.id
    }
    await moveLine(site, code, ana, { id: await at('a gate'), after: null }, ORDER)
    await moveLine(site, code, ana, { id: await at('New business'), after: await at('a gate') }, ORDER)
    expect(await read(code)).toEqual([': a gate', 'New business: hoses: benches'])
    await renameSection(site, code, ben, await at('New business'), 'Tools', ORDER)
    expect(await read(code)).toEqual([': a gate', 'Tools: hoses: benches'])
    await removeSection(site, code, ben, await at('Tools'), ORDER)
    expect(await read(code)).toEqual([': a gate: hoses: benches'])
    await expect(moveLine(site, code, finn, { id: await at('hoses'), after: null }, ORDER)).rejects.toMatchObject({ why: 'not-yours' })
  })

  it('is set aside with a word to whoever asked, put back, and taken back by them alone', async () => {
    const code = await schedule()
    const { id } = await addItem(site, code, finn, motion('hoses'))
    await setAside(site, code, ben, id, 'We have some.', ORDER)
    expect(await read(code)).toEqual([])
    expect((await database.pool.query("select sub, about->>'item' as item from meetings_emails where about->>'what' = 'item-set-aside'")).rows).toEqual([{ sub: 'finn', item: id }])
    await putBack(site, code, ben, id, ORDER)
    expect(await read(code)).toEqual([': hoses'])
    await expect(takeBack(site, code, ben, id)).rejects.toMatchObject({ why: 'not-yours' })
    await takeBack(site, code, finn, id)
    expect(await read(code)).toEqual([])
    await expect(changeItem(site, code, finn, id, { title: 'more hoses' })).rejects.toMatchObject({ why: 'not-yours' })
  })

  it('takes up what lay on the table, once', async () => {
    const first = await schedule()
    const { id } = await addItem(site, first, finn, motion('a gate', { mover: 'finn' }))
    await hold(first, 10, { 'a gate': 'tabled' })
    const code = await schedule()
    expect((await whole(code)).items.map(({ kind }) => kind)).toEqual(['minutes'])
    await takeUp(site, code, ben, id, ORDER)
    await takeUp(site, code, ben, id, ORDER)
    expect((await whole(code)).items.filter(({ fromItem }) => fromItem === id)).toMatchObject([{ title: 'a gate', mover: 'finn', fromOutcome: 'tabled' }])
  })

  describe('lies on the table still', () => {
    /** What whoever puts the agenda in order can take up, and whoever is at the meeting. */
    const lying = async (code: string) => {
      const { meeting, items, timeZone } = await whole(code)
      const those = onTheTable(await previousOf(TENANT, meeting), await everFrom(await db(), TENANT, items), wallAt(meeting.startsAt, timeZone).day).map(({ title }) => title)
      expect((await tableAt(site, { meeting, items })).map(({ title }) => title)).toEqual(those)
      return those
    }
    const off = (code: string) => cancelMeeting(site, code, ben, null)
    const inWeeks = (many: number) => schedule({ at: { day: inDays(20 + 7 * many), time: '18:30' } })
    /** Somebody laid it there at the first of some that are planned for the weeks after. */
    const from = async (...weeks: number[]) => {
      const first = await schedule()
      const { id } = await addItem(site, first, finn, motion('a gate', { mover: 'finn' }))
      const codes: string[] = []
      for (const week of weeks) codes.push(await inWeeks(week))
      await hold(first, 10, { 'a gate': 'tabled' })
      await carryOn(site, first, ben.sub)
      return { id, codes }
    }

    it.each([['the next first', [0, 1]], ['the one after that first', [1, 0]]])('where the next two are called off, planned before or after: %s', async (_, order) => {
      const { id, codes } = await from(1, 2, 3)
      expect(await Promise.all(codes.map(lying))).toEqual([['a gate'], [], []])
      await off(codes[order[0]])
      expect(await lying(codes[order[0] === 0 ? 1 : 2])).toEqual(order[0] === 0 ? ['a gate'] : [])
      await off(codes[order[1]])
      const later = await inWeeks(4)
      expect(await lying(codes[2])).toEqual(['a gate'])
      expect(await lying(later)).toEqual([])
      await takeUp(site, codes[2], ben, id, ORDER)
      expect(await lying(codes[2])).toEqual([])
    })
    it('where the one it was laid there at was planned last', async () => {
      const [later, next] = [await inWeeks(2), await inWeeks(1)]
      await from()
      expect(await Promise.all([next, later].map(lying))).toEqual([['a gate'], []])
      await off(next)
      expect(await lying(later)).toEqual(['a gate'])
    })
    it('but not beside itself, where somebody took it up at one that was called off', async () => {
      const { id, codes: [next, later] } = await from(1, 2)
      await takeUp(site, next, ben, id, ORDER)
      await off(next)
      expect((await whole(later)).items.map(({ title }) => title)).toContain('a gate')
      expect(await lying(later)).toEqual([])
      await expect(takeUp(site, later, ben, id, ORDER)).resolves.toBeUndefined()
      expect((await whole(later)).items.filter(({ title }) => title === 'a gate')).toHaveLength(1)
    })
  })

  it('has changes to the documents, elections and what they change from whoever keeps it alone', async () => {
    const code = await schedule()
    const effect = { what: 'office' as const, position: { id: 'treasurer', title: 'Treasurer' }, how: 'elected' as const, who: [] }
    const amendment: Written = { ...BLANK, kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes' }
    const election: Written = { ...BLANK, kind: 'election', effect }
    for (const written of [amendment, election, motion('a treasurer', { effect: { ...effect, how: 'filled', who: ['cleo'] } })]) await expect(addItem(site, code, finn, written)).rejects.toMatchObject({ why: 'not-yours' })
    for (const written of [amendment, election]) await addItem(site, code, ben, written)
    expect(await read(code)).toEqual([': Smaller plots: election'])
    // Nor does something of theirs become one.
    const { id } = await addItem(site, code, finn, motion('hoses'))
    await expect(changeItem(site, code, finn, id, { effect })).rejects.toMatchObject({ why: 'not-yours' })
    await changeItem(site, code, finn, id, { motion: 'the organization buy three.' })
    expect((await whole(code)).items.find((item) => item.id === id)).toMatchObject({ motion: 'the organization buy three.', effect: null })
  })

  it('names anybody in what it changes, whether they are invited or not', async () => {
    const code = await schedule()
    const effect = (who: string[]) => ({ what: 'office' as const, position: { id: 'treasurer', title: 'Treasurer' }, how: 'filled' as const, who })
    for (const one of ['cleo', 'somebody who is on no list here']) {
      const { id } = await addItem(site, code, ben, motion('a treasurer', { effect: effect([one]) }))
      expect((await whole(code)).items.find((item) => item.id === id)?.effect).toEqual(effect([one]))
    }
  })
})

const RAKES = Buffer.from('%PDF-1.4\nThree are broken.\n%%EOF\n')

describe('what is read beside an item', () => {
  it('is kept with it, and opened by whoever may see it', async () => {
    const code = await schedule({ body: 'committee:tool' }, dan)
    const { id } = await addItem(site, code, eva, motion('a new rake'))
    await addFile(site, eva, id, { name: '../notes\n on rakes.pdf', bytes: RAKES })
    const [file] = (await whole(code)).files
    expect(file).toMatchObject({ name: '.. notes on rakes.pdf', kind: 'document', type: 'application/pdf', size: RAKES.length, addedBy: 'eva' })
    expect((await openFile(site, dan, file.id))?.content).toEqual(RAKES)
    expect(await openFile(site, finn, file.id)).toBeUndefined()
    expect(await openFile(site, dan, '-'.repeat(36))).toBeUndefined()
    // Set aside, it is only for whoever asked and whoever keeps the meeting.
    await database.pool.query("update meetings_items set state = 'aside'")
    expect([await openFile(site, ana, file.id), (await openFile(site, eva, file.id))?.file.id]).toEqual([undefined, file.id])
    await describeFile(site, code, eva, { item: id, id: file.id, caption: 'The rakes', alt: null })
    expect((await changesOf(TENANT, code))[0]).toMatchObject({ what: 'file-described', by: 'eva' })
    await removeFile(site, code, dan, { item: id, id: file.id })
    expect((await whole(code)).files).toEqual([])
  })

  it('is what it is called, no larger than what gets through, and no more than a few', async () => {
    const code = await schedule()
    const { id } = await addItem(site, code, finn, motion('hoses'))
    const add = (name: string, bytes: Uint8Array) => addFile(site, finn, id, { name, bytes })
    await expect(add('hoses.pdf', Buffer.from('<html>'))).rejects.toMatchObject({ why: 'unknown' })
    for (const name of ['hoses.html', 'hoses.txt', 'hoses']) await expect(add(name, Buffer.from('two hoses')), name).rejects.toMatchObject({ why: 'unknown' })
    // What only some have the program for is told apart, to say what to do about it, and by its contents even where its name is another.
    for (const name of ['hoses.docx', 'hoses.odt']) await expect(add(name, Buffer.from('PK')), name).rejects.toMatchObject({ why: 'words' })
    for (const name of ['hoses.XLSX', 'hoses.csv']) await expect(add(name, Buffer.from('PK')), name).rejects.toMatchObject({ why: 'table' })
    await expect(add('hoses.docx.pdf', Buffer.from('PK'))).rejects.toMatchObject({ why: 'unknown' })
    await expect(add('hoses.jpg', Buffer.from('not a photo'))).rejects.toMatchObject({ why: 'unknown' })
    await expect(add('hoses.pdf', Buffer.alloc(LARGEST_FILE + 1))).rejects.toBeInstanceOf(FileNotTaken)
    await expect(addFile(site, eva, id, { name: 'a.pdf', bytes: RAKES })).rejects.toMatchObject({ why: 'not-yours' })
    for (let at = 0; at < 12; at += 1) await add(`${at}.pdf`, RAKES)
    await expect(add('one more.pdf', RAKES)).rejects.toMatchObject({ why: 'too-many' })
    expect((await whole(code)).files).toHaveLength(12)
  })

  it('of a kind that is not taken any more is still opened, goes on to the next meeting, and is taken away', async () => {
    const code = await schedule({ at: { day: inDays(1), time: '18:30' } })
    const { id } = await addItem(site, code, finn, motion('hoses'))
    await addFile(site, finn, id, { name: 'hoses.pdf', bytes: RAKES })
    await database.pool.query("update meetings_files set name = 'hoses.docx', type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'")
    await hold(code, 1, { hoses: 'postponed' })
    const next = await schedule()
    const [file] = (await whole(next)).files
    expect(file).toMatchObject({ name: 'hoses.docx' })
    expect((await openFile(site, eva, file.id))?.content).toEqual(RAKES)
    await removeFile(site, next, ben, { item: file.item, id: file.id })
    expect((await whole(next)).files).toEqual([])
  })
})

describe('the lists', () => {
  it('have the meetings somebody may see: those to come, the next first, and those that are over, the last first', async () => {
    const [far, near, tools, over] = [await schedule({ at: { day: inDays(40), time: '18:30' } }), await schedule(), await schedule({ body: 'committee:tool' }, dan), await schedule({ at: { day: inDays(50), time: '18:30' } })]
    await hold(over, 30)
    const codes = (those: { code: string }[]) => those.map(({ code }) => code)
    expect(codes(await meetingsToCome(TENANT, finn))).toEqual([near, far])
    expect(codes(await meetingsToCome(TENANT, eva)).sort()).toEqual([near, far, tools].sort())
    expect(codes(await meetingsOver(TENANT, finn))).toEqual([over])
    expect(codes(await meetingsToCome('elm.example', ana))).toEqual([])
    expect(codes(await earlierOf(await db(), TENANT, 'membership', new Date(Date.now() + 100 * 86_400_000)))).toEqual([far, near, over])
  })
})

it('knows two meetings of one day by what they are called, whoever meets, and any other by its day alone', async () => {
  const [members, tools, other] = [await schedule({ at: { day: inDays(9), time: '10:00' } }), await schedule({ body: 'committee:tool', title: 'Sharpening', at: { day: inDays(9), time: '18:30' } }, dan), await schedule({ at: { day: inDays(10), time: '10:00' } })]
  const called = async (...codes: string[]) => [...(await datesOf(TENANT, codes))].map(([code, one]) => [code, one.called?.title ?? one.called?.body]).sort()
  expect(await called(members, tools, other)).toEqual([[members, 'membership'], [tools, 'Sharpening'], [other, undefined]].sort())
  expect(await called(members, other)).toEqual([[members, undefined], [other, undefined]].sort())
})

it('is at the address of this site', () => expect(site.url).toBe(SITE_URL))
