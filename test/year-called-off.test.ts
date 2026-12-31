import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, setAside } from '@fairgarden/meetings/lib/agenda'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { endedWith, type LastMeeting } from '@fairgarden/meetings/lib/carry-over'
import type { Task } from '@fairgarden/meetings/lib/kinds'
import { changeDetails, previousOf, scheduleMeeting, wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import { carryOn } from '@fairgarden/meetings/lib/next-agenda'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { addDays, monthOn, monthsApart, wallAt } from '@fairgarden/meetings/lib/times'
import { bringYear } from '@fairgarden/meetings/lib/year/bringing'
import { agendasBefore, askAllTheSame, takenOffBefore, workLeftBefore, workToAdd } from '@fairgarden/meetings/lib/year/deciding'
import { dueWithoutMeeting } from '@fairgarden/meetings/lib/year/waiting'
import { workLeft } from '@fairgarden/meetings/lib/referrals/over'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import { BLANK, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, eva } from './helpers/people'
import { documents, mondayOf, monthOf, theGardensYear, wasHeld } from './helpers/season'
import { MEMBERS_YEAR } from './helpers/year'

/** The year around a meeting that is called off, moved, or over before it got to everything: nothing of it is lost, and nothing is there twice. */

vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (...asked: Parameters<typeof import('./helpers/season').answer>) => (await import('./helpers/season')).answer(...asked) }))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const { database, siteOf } = useMeetings()
beforeEach(() => {
  documents.year = theGardensYear
  documents['order-of-business'] = { terms: { order: ['Minutes', 'Reports', 'Unfinished business', 'New business'] } }
})

const ORDER = { mayOrder: null }
const AT = { time: '18:30' }
const schedule = (day: string, { body = 'membership', by = ben }: { body?: BodyRef; by?: Who } = {}) =>
  scheduleMeeting(siteOf(), by, { body, kind: 'regular', title: null, purpose: null, at: { day, ...AT }, lasts: 60, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
const off = (code: string, by = ben) => cancelMeeting(siteOf(), code, by, null)
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const move = async (code: string, day: string) => {
  const { meeting } = await whole(code)
  await changeDetails(siteOf(), code, ben, { title: null, purpose: null, at: { day, ...AT }, lasts: 60, joinUrl: meeting.joinUrl, chair: meeting.chair, secretary: meeting.secretary })
}
const look = () => bringYear(siteOf(), 'membership')
/** It was held on its day, and what it left goes to the one after it. */
const hold = async (code: string, isLeft: (one: Item) => boolean = () => false) => {
  for (const { id } of (await whole(code)).items.filter((one) => one.state === 'on' && isLeft(one))) await database.pool.query("update meetings_items set outcome = 'unreached' where id = $1", [id])
  await wasHeld(database.pool, code)
  await carryOn(siteOf(), code, ben.sub)
}
const isWork = ({ work }: Item) => work !== null
/** What is on an agenda, by what it is called; and what goes to committees, each with its month. */
const titles = async (code: string) => (await whole(code)).items.filter(({ state, work, kind }) => state === 'on' && !work && kind !== 'minutes').flatMap(({ title, year }) => (year?.as === 'minutes' || title === null ? [] : [title])).sort()
const tasks = async (code: string) => (await whole(code)).items.filter(({ state }) => state === 'on').flatMap(({ work }) => (work ?? []).flatMap(({ tasks }) => tasks.map(({ title, due }) => `${title} ${(due as { month: string }).month}`))).sort()
/** What committees weren't asked for, as whoever keeps an agenda reads it. */
const late = async (code: string) => {
  const its = await whole(code)
  return workLeftBefore(await agendasBefore(TENANT, its.meeting), its).map(({ day, isOff, those }) => [day, isOff, those.map(({ task: { title, due } }) => `${title}${due ? ` ${(due as { month: string }).month}` : ''}`).sort()])
}
const askLate = async (code: string, title: string) => {
  const its = await whole(code)
  const one = workLeftBefore(await agendasBefore(TENANT, its.meeting), its).flatMap(({ those }) => those).find(({ task }) => task.title === title)!
  await askAllTheSame(siteOf(), code, ben, one.task.id, 'en')
}
const WINTER = [`Bringing the potted plants in ${monthOf(11)}`, `Cleaning the shed roof ${monthOf(12)}`, `Ordering the plants ${monthOf(3, 1)}`, `Putting up the decorations ${monthOf(11)}`, `Raking the leaves ${monthOf(1, 1)}`, `Trimming back the grapevines ${monthOf(2, 1)}`]
/** Of those, what is over by March. */
const OVER = ['Bringing the potted plants in', 'Cleaning the shed roof', 'Putting up the decorations', 'Raking the leaves', 'Trimming back the grapevines']
const OCTOBER = ['The election of the officers', 'The group photo']

it('has only what is over by then in the list of what committees weren’t asked for', () => {
  const task = (id: string, month: string) => ({ id, title: id, due: { month }, what: null }) as unknown as Task
  const last = (state: 'cancelled' | 'adjourned', outcome: Item['outcome'] = null) => ({ day: '2026-11-09', state, items: [{ state: 'on', asks: null, outcome, work: [{ committee: 'tool', tasks: [task('leaves', '2026-11'), task('plants', '2027-03')] }] }] }) as unknown as LastMeeting
  const left = (one: LastMeeting, isLongAgo: boolean) => workLeft([one], { day: '2027-03-08', items: [], isLongAgo: () => isLongAgo }).flatMap(({ those }) => those.map(({ task: { id, due } }) => [id, due]))
  // What somebody took off this agenda has time still, and is in the list of what was taken off.
  expect(left(last('cancelled'), false)).toEqual([['leaves', null]])
  // Of one that was held so long ago that what it left ended with it, it is everything.
  expect(left(last('adjourned', 'unreached'), true)).toEqual([['leaves', null], ['plants', { month: '2027-03' }]])
  expect(left(last('adjourned', 'unreached'), false)).toEqual([])
})

describe('a meeting that is called off', () => {
  it.each([7, -7])('has all of its year at the one that is held in its place, %i days away', async (days) => {
    const october = await schedule(mondayOf(10))
    expect([await titles(october), await tasks(october)]).toEqual([OCTOBER, WINTER])
    await off(october)
    const again = await schedule(addDays(mondayOf(10), days))
    expect([await titles(again), await tasks(again)]).toEqual([OCTOBER, WINTER])
    await hold(again)
    // And nothing of it once more in the spring.
    const march = await schedule(mondayOf(3, 1))
    expect([await titles(march), await tasks(march)]).toEqual([['The annual budget'], [`Cleaning the shed ${monthOf(4, 1)}`]])
  })
  it('has what is late beside one whose notice has gone, for as long as something can be added there', async () => {
    const [october, march] = [await schedule(mondayOf(10)), await schedule(mondayOf(3, 1))]
    await database.pool.query("update meetings_meetings set noticed_at = now(), agenda_closes_at = null, notice_goes_at = now() where code = $1", [march])
    await off(october)
    const toAdd = async (who: Who) => {
      const its = await whole(march)
      return workToAdd(who, await agendasBefore(TENANT, its.meeting), its).flatMap(({ those }) => those.map(({ task: { title } }) => title)).sort()
    }
    expect([await toAdd(ben), await toAdd(eva)]).toEqual([OVER, []])
    // Everybody has the notice, so the meeting is asked about it: about all of it at once.
    const before = (await whole(march)).items.map(({ id }) => id)
    for (const title of ['Raking the leaves', 'Cleaning the shed roof']) await askLate(march, title)
    const added = (await whole(march)).items.filter(({ id }) => !before.includes(id))
    expect(added.map(({ state, work }) => [state, work!.flatMap(({ tasks }) => tasks.map(({ title }) => title)).sort()])).toEqual([['asked', ['Cleaning the shed roof', 'Raking the leaves']]])
    expect(await toAdd(ben)).toHaveLength(OVER.length - 2)
    await database.pool.query("update meetings_meetings set state = 'inSession' where code = $1", [march])
    expect(await toAdd(ben)).toEqual([])
  })
  it('has it at the one that is planned already, at once', async () => {
    const [october, march] = [await schedule(mondayOf(10)), await schedule(mondayOf(3, 1))]
    expect(await tasks(march)).toEqual([`Cleaning the shed ${monthOf(4, 1)}`])
    await off(october)
    expect(await titles(march)).toEqual(['The annual budget', ...OCTOBER])
    // Nobody votes in March on what was for the winter: that is beside it, for somebody to pick from.
    const spring = [`Cleaning the shed ${monthOf(4, 1)}`, `Ordering the plants ${monthOf(3, 1)}`]
    expect([await tasks(march), await late(march)]).toEqual([spring, [[mondayOf(10), true, OVER]]])
    await look()
    expect([await tasks(march), await late(march)]).toEqual([spring, [[mondayOf(10), true, OVER]]])
    // One in between has what is for its month, and for the ones up to the next.
    const again = await schedule(addDays(mondayOf(10), 14))
    expect([await titles(again), await tasks(again)]).toEqual([OCTOBER, WINTER])
    expect([await titles(march), await tasks(march)]).toEqual([['The annual budget'], [`Cleaning the shed ${monthOf(4, 1)}`]])
  })
  it('leaves it to whoever keeps the next one which of what is over is worth asking for all the same', async () => {
    const [october, march] = [await schedule(mondayOf(10)), await schedule(mondayOf(3, 1))]
    await off(october)
    const { motion } = (await whole(march)).items.find(isWork)!
    expect(motion).not.toMatch(/leaves|roof/)
    await askLate(march, 'Cleaning the shed roof')
    const asked = async () => (await whole(march)).items.filter(isWork).map(({ state, motion, work }) => [state, motion, work!.flatMap(({ tasks }) => tasks.map(({ title, due }) => [title, due]))])
    // With no month, as its own is over; and the page has it no more.
    const now = [['on', expect.stringContaining('cleaning the shed roof'), expect.arrayContaining([['Cleaning the shed roof', null]])]]
    expect(await asked()).toEqual(now)
    expect(await late(march)).toEqual([[mondayOf(10), true, OVER.filter((one) => one !== 'Cleaning the shed roof')]])
    await look()
    expect(await asked()).toEqual(now)
    // Two who press it at once have it once.
    await askLate(march, 'Raking the leaves')
    await expect(askAllTheSame(siteOf(), march, ben, `leaves/leaves/${monthOf(1, 1)}`, 'en')).resolves.toBeUndefined()
    expect((await asked())[0][2]).toHaveLength(4)
    // They left the rest out, and nobody is asked again.
    await hold(march)
    const april = await schedule(mondayOf(4, 1))
    expect([await tasks(april), await late(april)]).toEqual([[`Planting the beds ${monthOf(5, 1)}`], []])
  })
  it('has it once where two were called off after each other, with what somebody changed or put there', async () => {
    const [october, march] = [await schedule(mondayOf(10)), await schedule(mondayOf(3, 1))]
    await addWork(siteOf(), october, ben, { committee: 'Pond Committee', tasks: [{ id: 'pump', title: 'Mending the pump', due: { month: monthOf(11) } }, { id: 'heat', title: 'Looking after the heating', due: { month: monthOf(3, 1), also: [monthOf(11), monthOf(12)] } }] }, 'en')
    await off(october)
    const again = await schedule(addDays(mondayOf(10), 14))
    await off(again)
    expect(await late(march)).toEqual([[addDays(mondayOf(10), 14), true, ['Mending the pump', ...OVER].sort()]])
    // Of several months, those that are still to come are asked for.
    expect(await tasks(march)).toEqual([`Cleaning the shed ${monthOf(4, 1)}`, `Looking after the heating ${monthOf(3, 1)}`, `Ordering the plants ${monthOf(3, 1)}`])
    expect((await whole(march)).items.find(isWork)!.work!.flatMap(({ tasks }) => tasks).find(({ id }) => id === 'heat')!.due).toEqual({ month: monthOf(3, 1) })
  })
  it('has what the one after it doesn’t have by itself, where nobody meets in its month', async () => {
    documents.year = () => ({ terms: { business: [...MEMBERS_YEAR, { ...MEMBERS_YEAR.find(({ id }) => id === 'leaves')!, routine: 'beds', id: 'beds', title: 'Covering the beds', months: ['october'] }] } })
    const september = await schedule(mondayOf(9))
    expect(await tasks(september)).toEqual([`Covering the beds ${monthOf(10)}`])
    await off(september)
    const october = await schedule(mondayOf(10))
    expect(await titles(october)).toEqual(['Nominations for the officers', 'The election of the officers', 'The fall projects', 'The group photo'])
    expect(await tasks(october)).toEqual([...WINTER, `Covering the beds ${monthOf(10)}`].sort())
    expect(await late(october)).toEqual([])
  })
  it.each([7, -7])('is the same of what the executive committee does for the members, %i days away', async (days) => {
    const day = addDays(mondayOf(11), 14)
    const november = await schedule(day, { body: 'executive', by: ana })
    expect(await titles(november)).toEqual(['The treasurer’s report'])
    await off(november, ana)
    expect(await titles(await schedule(addDays(day, days), { body: 'executive', by: ana }))).toEqual(['The treasurer’s report'])
  })
  it('keeps what somebody wrote, also at one that is held sooner', async () => {
    const april = await schedule(mondayOf(4))
    const { id } = (await whole(april)).items.find(({ title }) => title === 'The spring projects')!
    await database.pool.query("update meetings_items set motion = 'the pond be dug' where id = $1", [id])
    await addItem(siteOf(), april, ben, { ...BLANK, title: 'The gate', motion: 'the gate be painted.' })
    await off(april)
    const again = await schedule(addDays(mondayOf(4), -7))
    expect(await titles(again)).toEqual(['The gate', 'The spring planting', 'The spring projects'])
    expect((await whole(again)).items.find(({ title }) => title === 'The spring projects')).toMatchObject({ motion: 'the pond be dug', fromItem: id })
    await hold(again)
    expect(await titles(await schedule(mondayOf(5)))).toEqual(['The treasurer’s report'])
  })
  it('goes to one that is planned before it, where there is none after it for a long time', async () => {
    const [sooner, october] = [await schedule(addDays(mondayOf(10), -7)), await schedule(mondayOf(10))]
    expect(await tasks(sooner)).toEqual([])
    await addItem(siteOf(), october, ben, { ...BLANK, title: 'The gate', motion: 'the gate be painted.' })
    await off(october)
    expect([await titles(sooner), await tasks(sooner)]).toEqual([['The election of the officers', 'The gate', 'The group photo'], WINTER])
  })
  describe('leaves the next one its own work, whatever the one that stands in for it dealt with', () => {
    const [EARLIER, LATER] = [[`Cleaning the shed ${monthOf(4)}`, `Ordering the plants ${monthOf(3)}`], `Planting the beds ${monthOf(5)}`]
    const GATE = { committee: 'Pond Committee', tasks: [{ id: 'gate', title: 'Mending the gate', due: { month: monthOf(5) } }] }
    const PUMP = { committee: 'Pond Committee', tasks: [{ id: 'pump', title: 'Mending the pump', due: { month: monthOf(6) } }] }
    /** March 8 is called off and held on the 22nd, with April planned all along. */
    const both = async () => {
      const [march, april] = [await schedule(mondayOf(3)), await schedule(mondayOf(4))]
      await addWork(siteOf(), march, ben, PUMP, 'en')
      await off(march)
      return { april, again: await schedule(addDays(mondayOf(3), 14)) }
    }
    const works = async (code: string) => (await whole(code)).items.filter(isWork).map(({ state, work }) => [state, work!.flatMap(({ tasks }) => tasks.map(({ title }) => title)).sort()])

    it('also what somebody put there, and nothing twice', async () => {
      const { april, again } = await both()
      await addWork(siteOf(), april, ben, GATE, 'en')
      expect(await tasks(again)).toEqual([...EARLIER, `Mending the pump ${monthOf(6)}`].sort())
      await hold(again)
      // It is the one that was there, and what committees were asked for by now is in it no more.
      expect(await works(april)).toEqual([['on', ['Mending the gate', 'Planting the beds']]])
      expect((await whole(april)).items.find(isWork)!.motion).not.toMatch(/pump|shed/)
      await look()
      expect(await tasks(april)).toEqual([`Mending the gate ${monthOf(5)}`, LATER])
      await hold(april)
      expect(await tasks(await schedule(mondayOf(5)))).toEqual([])
    })
    it('also where everybody was told what is on it', async () => {
      const { april, again } = await both()
      await addWork(siteOf(), april, ben, GATE, 'en')
      await database.pool.query("update meetings_meetings set state = 'noticed', noticed_at = now() where code = $1", [april])
      await hold(again)
      expect(await works(april)).toEqual([['on', ['Mending the gate', 'Planting the beds']]])
    })
    it('and brings it what that didn’t get to', async () => {
      const { april, again } = await both()
      await addWork(siteOf(), april, ben, GATE, 'en')
      await hold(again, isWork)
      await look()
      expect(await tasks(april)).toEqual([...EARLIER, `Mending the gate ${monthOf(5)}`, `Mending the pump ${monthOf(6)}`, LATER].sort())
      expect((await works(april)).filter(([state]) => state === 'on')).toHaveLength(1)
    })
    it('and is through with an item of which all was dealt with', async () => {
      documents.year = (body) => (body === 'membership' ? { terms: { business: [] } } : null)
      const { april, again } = await both()
      expect(await works(april)).toEqual([['on', ['Mending the pump']]])
      await hold(again)
      expect(await works(april)).toEqual([['aside', ['Mending the pump']]])
    })
  })
  it('leaves off what somebody took off there', async () => {
    const october = await schedule(mondayOf(10))
    const its = (await whole(october)).items
    await setAside(siteOf(), october, ben, its.find(({ title }) => title === 'The group photo')!.id, 'We have one.', ORDER)
    await setAside(siteOf(), october, ben, its.find(isWork)!.id, null, ORDER)
    await off(october)
    const again = await schedule(addDays(mondayOf(10), 7))
    expect([await titles(again), await tasks(again)]).toEqual([['The election of the officers'], []])
    // Whoever prepares that one reads what, and why.
    const [{ day, those }, ...more] = takenOffBefore(await agendasBefore(TENANT, (await whole(again)).meeting))
    expect([day, those.map(({ title, why }) => [title, why]).slice(0, 2), those.length, more]).toEqual([mondayOf(10), [['The group photo', 'We have one.'], ['Bringing the potted plants in', null]], 1 + WINTER.length, []])
  })
})

/** The members are to ask for the leaves in the next month, and the documents name no regular day. Gives today. */
const leavesNextMonth = () => {
  const now = wallAt(new Date(), ZONE).day
  const next = new Date(`${monthOn(now, 1)}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }).toLowerCase()
  documents['when-the-members-meet'] = null
  documents.year = (body) => (body === 'membership' ? { terms: { business: [{ ...MEMBERS_YEAR.find(({ id }) => id === 'leaves')!, months: [next] }] } } : null)
  return now
}
/** What whoever chairs the members' meetings reads that committees weren't asked for. */
const ofMembers = async () => (await dueWithoutMeeting(siteOf(), { ...ben, seats: { ...ben.seats, chairs: ['membership'] } }, ZONE)).filter(({ isWork }) => isWork)

describe('what a meeting didn’t get to', () => {
  it('is still to be done, and goes to the committees at the next one', async () => {
    const april = await schedule(mondayOf(4))
    await hold(april, isWork)
    const [may, both] = [await schedule(mondayOf(5)), [`Cleaning the shed ${monthOf(4)}`, `Planting the beds ${monthOf(5)}`]]
    expect(await tasks(may)).toEqual(both)
    await look()
    expect(await tasks(may)).toEqual(both)
    // And at the one after, however late it is by then.
    await hold(may, isWork)
    const june = await schedule(mondayOf(6))
    expect(await tasks(june)).toEqual(both)
    await hold(june)
    expect(await tasks(await schedule(mondayOf(7)))).toEqual([])
  })
  it('before a long time without one, is on the first page of whoever heads them, and what is not over at the next one', async () => {
    const october = await schedule(mondayOf(10))
    await hold(october, isWork)
    const march = await schedule(mondayOf(3, 1))
    expect(await tasks(march)).toEqual([`Cleaning the shed ${monthOf(4, 1)}`, `Ordering the plants ${monthOf(3, 1)}`])
    const last = await previousOf(TENANT, (await whole(march)).meeting)
    expect(endedWith(last, mondayOf(3, 1)).filter(({ work }) => work)).toHaveLength(1)
    // Each of those can be asked for by itself, and what is on the agenda isn't among them.
    expect(await late(march)).toEqual([[mondayOf(10), false, OVER]])
  })
  it('is told as long as nobody was asked to do it, and there is no meeting for that', async () => {
    const now = leavesNextMonth()
    const code = await schedule(mondayOf(6))
    const isOver = async (outcome: string) => {
      await database.pool.query("update meetings_meetings set starts_at = now() - interval '40 days', ends_at = now() - interval '40 days' + interval '1 hour', state = 'adjourned', started_at = now() - interval '40 days', adjourned_at = now() - interval '40 days' where code = $1", [code])
      await database.pool.query('update meetings_items set outcome = $2 where meeting = $1', [code, outcome])
    }
    const year = { routine: 'leaves', line: 'leaves', months: [monthOn(now, 1)], said: { title: 'Raking the leaves', committee: 'Compost Committee' } }
    await addItem(siteOf(), code, ben, { ...BLANK, title: 'Work', motion: 'the leaves be raked' })
    await database.pool.query("update meetings_items set work = $2, year = $3 where meeting = $1 and title = 'Work'", [code, JSON.stringify([{ committee: 'Compost Committee', tasks: [{ id: 'a', title: 'Raking the leaves', due: { month: monthOn(now, 1) }, year }] }]), JSON.stringify({ routine: '', line: 'work', months: [], as: 'task' })])
    await isOver('adopted')
    expect(await ofMembers()).toEqual([])
    await isOver('unreached')
    expect(await ofMembers()).toMatchObject([{ body: 'membership', month: monthOn(now, 1), titles: ['Raking the leaves'], isToDo: false, isLate: false }])
    await schedule(addDays(now, 3))
    expect(await ofMembers()).toEqual([])
  })
  it('is told where the meeting that had it is called off, and the next one is after its month', async () => {
    const now = leavesNextMonth()
    const [soon, later] = [await schedule(addDays(now, 3)), await schedule(addDays(now, 130))]
    expect(await ofMembers()).toEqual([])
    await off(soon)
    expect([await tasks(later), await late(later)]).toEqual([[], [[addDays(now, 3), true, ['Raking the leaves']]]])
    expect(await ofMembers()).toMatchObject([{ body: 'membership', month: monthOn(now, 1), titles: ['Raking the leaves'], isToDo: false, isLate: false }])
  })
})

describe('a meeting that is moved', () => {
  it('has what the last one didn’t get to, where that isn’t a long time before it any more', async () => {
    const [august, december] = [await schedule(mondayOf(8)), await schedule(mondayOf(12))]
    await hold(august, ({ title }) => title === 'The treasurer’s report')
    expect(await titles(december)).not.toContain('The treasurer’s report')
    await move(december, mondayOf(11))
    expect((await titles(december)).filter((title) => title === 'The treasurer’s report')).toHaveLength(1)
  })
  it('has what is to be done in the month that it is in by now, where nobody was asked before', async () => {
    const october = await schedule(mondayOf(10))
    await move(october, `${monthOf(11)}-01`)
    await look()
    expect([await titles(october), await tasks(october)]).toEqual([OCTOBER, WINTER])
  })
})

it('has at the next one what the documents name only once the notice of its month went out', async () => {
  documents.year = () => null
  const march = await schedule(mondayOf(3))
  await hold(march)
  documents.year = theGardensYear
  const april = await schedule(mondayOf(4))
  expect(await titles(april)).toEqual(['The annual budget', 'The spring planting', 'The spring projects'])
})

/** The same numbers after each other from a number, so that a year that goes wrong can be had again. */
const chanceFrom = (seed: number) => {
  let now = seed
  const next = () => (now = (now * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  return { next, pick: <T,>(those: readonly T[]): T => those[Math.floor(next() * those.length)] }
}
const MANY = Number(process.env.FG_MEETINGS_TEST_MANY ?? 12)

describe('years at random, with meetings called off, moved both ways, and over too soon', () => {
  it.each(Array.from({ length: MANY }, (_, nth) => nth + 1))('has each thing once: %i', { timeout: 120_000 }, async (seed) => {
    const { next, pick } = chanceFrom(seed * 7919)
    const log: string[] = []
    const open: { code: string; day: string }[] = []
    let last = '0000'
    const isFree = (day: string) => day > last && !open.some((one) => one.day === day) && day >= mondayOf(1).slice(0, 4)
    const inOrder = () => open.sort((one, other) => one.day.localeCompare(other.day))
    const heldNext = async () => {
      const [one] = inOrder()
      await look()
      const kind = pick(['all', 'all', 'some', 'no work'] as const)
      log.push(`hold ${one.day}, ${kind}`)
      await hold(one.code, (item) => item.kind !== 'minutes' && item.year?.as !== 'minutes' && (kind === 'some' ? next() < 0.4 : kind === 'no work' && isWork(item)))
      open.shift()
      last = one.day
    }
    const act = async () => {
      const what = pick(['schedule', 'schedule', 'schedule', 'call off', 'move', 'hold', 'write', 'take off', 'look'] as const)
      if (what === 'schedule') {
        const month = 1 + Math.floor(next() * 15)
        const day = addDays(mondayOf(((month - 1) % 12) + 1, month > 12 ? 1 : 0), pick([0, 0, 0, 7, 14, -7]))
        if (!isFree(day)) return
        log.push(`schedule ${day}`)
        open.push({ code: await schedule(day), day })
      } else if (open.length === 0) return
      else if (what === 'call off') {
        const one = pick(open)
        log.push(`call off ${one.day}`)
        await off(one.code)
        open.splice(open.indexOf(one), 1)
      } else if (what === 'move') {
        const one = pick(open)
        const day = addDays(one.day, pick([7, 14, 28, 35, -7, -28]))
        if (!isFree(day)) return
        log.push(`move ${one.day} to ${day}`)
        await move(one.code, day)
        one.day = day
      } else if (what === 'hold') await heldNext()
      else if (what === 'write' || what === 'take off') {
        const one = pick(open)
        const those = (await whole(one.code)).items.filter((item) => item.state === 'on' && item.year?.said && item.year.line !== 'minutes')
        if (those.length === 0) return
        const item = pick(those)
        log.push(`${what} ${item.title ?? item.year!.position} of ${one.day}`)
        if (what === 'write') await database.pool.query("update meetings_items set about = 'As we talked about it.' where id = $1", [item.id])
        else await setAside(siteOf(), one.code, ben, item.id, null, ORDER)
      } else await look()
    }
    for (let nth = 0; nth < 22; nth += 1) await act()
    if (last === '0000' && open.length === 0) open.push({ code: await schedule(mondayOf(6)), day: mondayOf(6) })
    while (open.length > 0) await heldNext()
    // Whatever is left has two more to come up at.
    for (let more = 1; more <= 2; more += 1) {
      const code = await schedule(addDays(`${monthOn(last, 1)}-08`, 0))
      last = `${monthOn(last, 1)}-08`
      await hold(code)
    }
    expect(await wrongIn(), log.join('\n')).toEqual([])
    expect(await look()).toBe(false)
  })

  interface Row extends Item {
    was: string
    day: string
  }
  /** What of the year is on no agenda, or on more than one, among the months that the members met in. */
  const wrongIn = async (): Promise<string[]> => {
    const { rows } = await database.pool.query<{ i: Item & { from_item: string | null; gone_by_itself: boolean }; was: string; day: string }>(`select to_jsonb(i) as i, m.state as was, to_char(coalesce(m.started_at, m.starts_at) at time zone '${ZONE}', 'YYYY-MM-DD') as day from meetings_items i join meetings_meetings m on m.tenant = i.tenant and m.code = i.meeting order by m.starts_at`)
    const all = rows.map(({ i, was, day }): Row => ({ ...i, fromItem: i.from_item, goneByItself: i.gone_by_itself, was, day }))
    const held = [...new Set(all.filter(({ was }) => was === 'adjourned').map(({ day }) => day))]
    const [first, end] = [held[0].slice(0, 7), held.at(-1)!.slice(0, 7)]
    const isOff = ({ state, goneByItself }: Item) => state === 'aside' && !goneByItself
    const wrong: string[] = []
    for (const line of MEMBERS_YEAR)
      for (let nth = 0; monthOn(`${first}-01`, nth) <= end; nth += 1) {
        const month = monthOn(`${first}-01`, nth)
        if (!line.months.includes(new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }).toLowerCase())) continue
        const isIt = (turn?: { routine: string; line: string; months: string[] } | null) => turn?.routine === line.routine && turn.line === line.id && turn.months.includes(month)
        const has = (one: Row) => isIt(one.year) || one.work?.some(({ tasks }) => tasks.some(({ year }) => isIt(year)))
        const those = all.filter(has)
        const taken = all.filter((one) => (has(one) && isOff(one)) || one.year?.off?.some(isIt))
        const done = those.filter(({ was, state, outcome }) => was === 'adjourned' && state === 'on' && outcome === 'done')
        // By Robert's Rules it ended there, and whoever keeps the next agenda has it in a list: see `endedWith`.
        const ended = those.filter((one) => one.was === 'adjourned' && one.outcome === 'unreached' && one.state === 'on' && !those.some(({ fromItem }) => fromItem === one.id) && (held.find((day) => day > one.day) === undefined || monthsApart(one.day, held.find((day) => day > one.day)!) > 3))
        // By the next one its month was over, and whoever keeps that agenda has it in a list: see `workLeft`.
        const isLate = line.as === 'task' && those.some((one) => one.was === 'cancelled' && one.state === 'on' && (held.find((day) => day > one.day) ?? '9999').slice(0, 7) > month)
        // Nobody met in time to ask for it, and it was on no agenda: it is on the first page of whoever heads them.
        const before = held.filter((day) => day.slice(0, 7) < month).at(-1)
        const isNobodys = line.as === 'task' && those.length === 0 && !held.some((day) => day.slice(0, 7) === month) && before !== undefined
        const isElection = line.as === 'election'
        const many = isElection ? Math.min(1, done.length) : done.length
        const isRight = many === 1 || (many === 0 && (taken.length + ended.length > 0 || isLate)) || isNobodys
        if (!isRight) wrong.push(`${line.id} ${month}: ${many} times, ${JSON.stringify(those.map(({ day, was, state, outcome, fromItem }) => [day, was, state, outcome, fromItem !== null]))}`)
      }
    return wrong
  }
})
