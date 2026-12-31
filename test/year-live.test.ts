import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { endedWith } from '@fairgarden/meetings/lib/carry-over'
import type { Task } from '@fairgarden/meetings/lib/kinds'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { endingOf } from '@fairgarden/meetings/lib/live/ending'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { isLeft } from '@fairgarden/meetings/lib/decisions/left'
import { decisionsIn } from '@fairgarden/meetings/lib/decisions/reading'
import { db } from '@fairgarden/meetings/lib/db'
import { meetingAt, previousOf, wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import { nextDaysOf, readyFor } from '@fairgarden/meetings/lib/referrals/days'
import { addDays, daysBetween, MONTHS, monthOn, wallAt } from '@fairgarden/meetings/lib/times'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben } from './helpers/people'
import { doingAt, inDays, toCome } from './helpers/referring'
import { documents } from './helpers/season'
import { MEETS, MEMBERS_YEAR } from './helpers/year'

/** What the year brought, as it is decided: all of the work at once, or something of it by itself; and what waits for nobody over the winter. */

vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (...asked: Parameters<typeof import('./helpers/season').answer>) => (await import('./helpers/season')).answer(...asked) }))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const its = useMeetings({ isThisMonth: true })
const { siteOf, planned, inSession, now, acting } = its
const { over, held, decided, put } = doingAt(its)
let site: Site
beforeAll(() => void (site = siteOf()))

/** The month of the calendar that many from now, and its name. */
const monthIn = (add: number) => monthOn(wallAt(new Date(), ZONE).day, add)
const named = (add: number) => MONTHS[Number(monthIn(add).slice(5)) - 1]
const line = (id: string) => MEMBERS_YEAR.find((one) => one.id === id)!
/** They meet this month, and then not for five. */
beforeEach(() => {
  documents['when-the-members-meet'] = { terms: { ...MEETS, months: [named(0), named(5)] } }
  documents.year = (body) => ({
    terms: {
      business:
        body !== 'membership'
          ? []
          : [
              { ...line('photo'), months: [named(0)] },
              { ...line('roof'), months: [named(1)] },
              { ...line('leaves'), months: [named(2)] },
              { ...line('decorations'), months: [named(1)] },
            ],
    },
  })
})

const itsItems = async (code: string): Promise<Item[]> => (await wholeMeeting(TENANT, code))!.items.filter(({ state }) => state === 'on').sort((one, other) => one.position - other.position)
const by = async (code: string, title: string) => (await itsItems(code)).find((one) => one.title === title)!
const screen = async (code: string) => (await screenAt(site, code, (await now(code)).meeting.revision, 'en'))!
const written = async (code: string) => {
  const { parts } = await writtenMinutes((await draftOf(site, code))!.minutes, 'en')
  return new Map(parts.flatMap(({ entries }) => entries.map(({ title, said }) => [title, said.flatMap(({ says, list }) => [says, ...list])] as const)))
}
const taskAt = ({ work }: Item, title: string): Task => work!.flatMap(({ tasks }) => tasks).find((one) => one.title === title)!

describe('one of several things that go to committees', () => {
  const atWork = async () => {
    const one = await planned()
    const { id } = await by(one.code, 'Work for the committees')
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    return { one, id }
  }
  it('is a motion of its own as soon as somebody asks, and the others go without objection', async () => {
    const { one, id } = await atWork()
    expect((await screen(one.code)).up).toMatchObject({ isAtOnce: true, apart: null, work: [{ committee: 'Compost Committee' }, { committee: 'Tool Committee' }] })
    await one.press('by-itself', { item: id, task: taskAt(await by(one.code, 'Work for the committees'), 'Raking the leaves').id })
    const all = await itsItems(one.code)
    const alone = all.find(({ title }) => title === 'Raking the leaves')!
    expect(alone).toMatchObject({ kind: 'motion', work: [{ committee: 'Compost Committee', tasks: [{ title: 'Raking the leaves' }] }], year: { line: 'leaves', as: 'motion' } })
    expect(all.indexOf(alone)).toBeGreaterThan(all.findIndex((other) => other.id === id))
    expect(taskAt(all.find((other) => other.id === id)!, 'Raking the leaves')).toBeUndefined()
    // Everybody reads what becomes of it, for as long as the others are asked for.
    expect((await screen(one.code)).up).toMatchObject({ isAtOnce: true, apart: 'Voted on by itself, right after this: Raking the leaves.' })

    await one.press('no-objection', { item: id })
    expect((await screen(one.code)).up).toMatchObject({ apart: null })
    await put(one, alone.id)
    await decided(one, false)
    await over(one)
    const said = await written(one.code)
    expect(said.get('Work for the committees')).toEqual([expect.stringMatching(/^Without objection, the following was referred: to the Compost Committee, cleaning the shed roof .*; and to the Tool Committee, putting up the decorations/)])
    expect(said.get('Raking the leaves')).toEqual([expect.stringContaining('It was moved that the following be referred to the Compost Committee: raking the leaves')])
    const { rows } = await its.database.pool.query('select name, tasks from meetings_referrals order by name')
    expect(rows.map(({ name, tasks }) => [name, tasks.map(({ title }: Task) => title)])).toEqual([['Compost Committee', ['Cleaning the shed roof']], ['Tool Committee', ['Putting up the decorations']]])
  })
  it('is back with the others where that was a mistake, and stays there as the last one', async () => {
    const { one, id } = await atWork()
    const work = await by(one.code, 'Work for the committees')
    await one.press('by-itself', { item: id, task: taskAt(work, 'Raking the leaves').id })
    await one.press('undo', { revision: String((await now(one.code)).meeting.revision) })
    expect((await by(one.code, 'Work for the committees')).work).toEqual(work.work)
    expect((await itsItems(one.code)).map(({ title }) => title)).not.toContain('Raking the leaves')
  })
  it('can be several, each by itself; and all of it, which is moved as it is', async () => {
    const { one, id } = await atWork()
    const those = ['Raking the leaves', 'Cleaning the shed roof']
    const work = await theWork(one.code)
    await expect(one.press('by-itself', { item: id })).rejects.toMatchObject({ says: { wrong: { task: 'needs-objected' } } })
    await expect(one.press('by-itself', { item: id, task: 'nothing' })).rejects.toMatchObject({ why: 'gone' })
    await one.press('by-itself', { item: id, task: those.map((title) => taskAt(work, title).id) })
    const all = await itsItems(one.code)
    const at = all.findIndex((other) => other.id === id)
    expect(all.slice(at + 1, at + 3).map(({ title }) => title).sort()).toEqual([...those].sort())
    expect(all[at].work).toMatchObject([{ committee: 'Tool Committee' }])
    expect((await screen(one.code)).up!.apart).toMatch(/^Each voted on by itself, right after this: [RC]\w+ the .+ and [RC]\w+ the .+\.$/)
    const { motions } = await one.press('by-itself', { item: id, task: 'all' })
    expect(topOf(motions)).toMatchObject({ item: id, isItems: true })
  })
  const theWork = async (code: string) => (await itsItems(code)).find(({ year }) => year?.line === 'work')!
})

describe('before a long time without a meeting', () => {
  const postpone = (one: { code: string }, until: string) => makeIt({ ...acting(ben), code: one.code, form: new FormData() } as Press, { kind: 'postpone', until, mover: 'cleo' })
  it('nothing can be put off until the next one, and later at this one it can', async () => {
    const one = await planned({ title: 'The gate', motion: 'the gate be painted.' })
    await inSession(one)
    await put(one, one.ids[0])
    await expect(postpone(one, 'next')).rejects.toMatchObject({ why: 'next-too-far' })
    await postpone(one, 'later')
    await decided(one)
    expect((await now(one.code)).items.find(({ id }) => id === one.ids[0])).toMatchObject({ outcome: null })
  })
  it('it can be put off where another meeting is planned in between', async () => {
    const one = await planned({ title: 'The gate', motion: 'the gate be painted.' })
    await toCome(site, 'membership', ben, 40)
    await inSession(one)
    await put(one, one.ids[0])
    await postpone(one, 'next')
    await decided(one)
    expect((await now(one.code)).items.find(({ id }) => id === one.ids[0])).toMatchObject({ outcome: 'postponed' })
  })
  it('it can be put off where they meet by then on a regular day that nobody has planned yet, and only a later one is', async () => {
    documents['when-the-members-meet'] = { terms: { ...MEETS, months: [named(0), named(1), named(2), named(5)] } }
    const one = await planned({ title: 'The gate', motion: 'the gate be painted.' })
    await toCome(site, 'membership', ben, 160)
    await inSession(one)
    const { meeting } = await now(one.code)
    // What a committee is sent can be back by then as well.
    const { ours } = (await readyFor(site, meeting, ['committee:tool'], ZONE)).get('committee:tool')!
    expect(ours.map((day) => day.slice(0, 7)).slice(0, 2)).toEqual([monthIn(1), monthIn(2)])
    await put(one, one.ids[0])
    await postpone(one, 'next')
    await decided(one)
    expect((await now(one.code)).items.find(({ id }) => id === one.ids[0])).toMatchObject({ outcome: 'postponed' })
  })
  it('a body that sends nothing meets next on the regular day of this month, as long as that is to come', async () => {
    documents['when-the-members-meet'] = { terms: { ...MEETS, months: [named(1), named(2)] } }
    const one = await planned()
    const { meeting } = await now(one.code)
    const theirs = async (day: string) => (await readyFor(site, meeting, ['membership'], ZONE, new Date(`${monthIn(1)}-${day}T12:00:00Z`))).get('membership')!.theirs!.slice(0, 7)
    expect([await theirs('02'), await theirs('20')]).toEqual([monthIn(1), monthIn(2)])
  })
  it('it can’t where those were called off', async () => {
    documents['when-the-members-meet'] = { terms: { ...MEETS, months: [named(0), named(1), named(5)] } }
    const one = await planned({ title: 'The gate', motion: 'the gate be painted.' })
    const [next] = await nextDaysOf(await db(), site, 'membership', { after: (await now(one.code)).meeting.startsAt, timeZone: ZONE })
    expect(next).toEqual({ code: null, day: expect.stringContaining(monthIn(1)) })
    await cancelMeeting(site, await toCome(site, 'membership', ben, daysBetween(inDays(0), next.day)), ben, null)
    await toCome(site, 'membership', ben, 160)
    await inSession(one)
    await put(one, one.ids[0])
    await expect(postpone(one, 'next')).rejects.toMatchObject({ why: 'next-too-far' })
  })
  it('others approve its minutes: at their next meeting, and with that they are approved', async () => {
    const one = await planned()
    const { id } = await by(one.code, 'The minutes of this meeting')
    await inSession(one)
    await put(one, id)
    await decided(one)
    await over(one)
    // This app does it, so nothing of it is left to anybody else: not before they have a meeting, nor after.
    const stands = async () => {
      const [decision, ...more] = await decisionsIn(site, [(await meetingAt(TENANT, one.code))!], 'en')
      return [decision.stands, decision.handed && [decision.handed.to, decision.handed.on], isLeft(decision), decision.archived?.because, more.length]
    }
    expect(await stands()).toEqual(['handed', ['the executive committee', null], false, undefined, 0])
    const theirs = await toCome(site, 'executive', ana, 14)
    expect(await stands()).toEqual(['handed', ['the executive committee', inDays(14)], false, undefined, 0])
    expect((await itsItems(theirs)).map(({ kind, minutesOf }) => [kind, minutesOf])).toEqual([['minutes', one.code]])
    const after = await toCome(site, 'membership', ben, 40)
    const kinds = async () => (await itsItems(after)).map(({ kind }) => kind)
    expect(await kinds()).not.toContain('minutes')
    const approvedBy = async () => (await its.database.pool.query('select approved_by from meetings_minutes where meeting = $1', [one.code])).rows.map(({ approved_by }) => approved_by)
    const meeting = await held(theirs, ben)
    const [{ id: item }] = await itsItems(theirs)
    await meeting.press('step', { step: `item:${item}` })
    await meeting.press('approve-minutes', { item })
    expect(await approvedBy()).toEqual([theirs])
    expect(await stands()).toEqual(['done', null, false, 'done', 0])
    await over(meeting)
    expect(await kinds()).not.toContain('minutes')
  })
  // The next one in five months, as the documents have it or planned already; and one in between.
  it.each([
    ['as the documents have it', null, true],
    ['that is planned already', 160, true],
    ['that is sooner', 40, false],
  ] as const)('whoever ends it is told before what becomes of each thing that is left, by the next one %s', async (_, days, isFar) => {
    const one = await planned({ title: 'The gate', motion: 'the gate be painted.' }, election({ id: 'director', title: 'Director' }), { kind: 'report', reporter: 'Treasurer' })
    // And something that a committee is at, for the members.
    await its.database.pool.query("insert into meetings_items (tenant, meeting, id, position, kind, title, reporter, from_committee, asked_by, tasks) values ($1, $2, gen_random_uuid(), 900, 'report', null, 'Tool Committee', 'Tool Committee', 'ben', $3)", [TENANT, one.code, JSON.stringify([{ id: 'a', title: 'Sharpening the shears', due: null }])])
    const planAhead = () => toCome(site, 'membership', ben, days ?? 160)
    const soon = days === null ? undefined : await planAhead()
    await inSession(one)
    const { farNext, left } = await endingOf(site, await now(one.code))
    expect(farNext !== undefined).toBe(isFar)
    const called = ({ title, effect, reporter }: Item) => title ?? (effect?.what === 'office' ? effect.position.title : reporter)
    const by = (which: string) => left.filter(({ to }) => to === which).map(({ item }) => called(item)).sort()
    const comes = ['Tool Committee', 'Treasurer']
    const ends = ['Director', 'The gate', 'The group photo', 'Work for the committees']
    expect([by('next'), by('ends'), by('minutes')]).toEqual(isFar ? [comes, ends, ['The minutes of this meeting']] : [[...comes, ...ends].sort(), [], []])

    await over(one)
    const next = soon ?? (await planAhead())
    // The next one has a motion of that kind too, about its own minutes.
    const there = (await itsItems(next)).filter(({ year }) => year?.as !== 'minutes')
    const { meeting } = (await wholeMeeting(TENANT, next))!
    const ended = endedWith(await previousOf(TENANT, meeting), wallAt(meeting.startsAt, ZONE).day)
    for (const { item, to } of left) {
      expect(there.some((other) => called(other) === called(item)), `${called(item)} is on the next agenda`).toBe(to === 'next')
      expect(ended.some(({ id }) => id === item.id), `${called(item)} is offered there`).toBe(to === 'ends')
    }
    expect(there.filter(({ kind }) => kind === 'minutes').map(({ minutesOf }) => minutesOf)).toEqual([one.code])
  })
  it('what there is to talk about is in the minutes as that', async () => {
    const one = await planned()
    const { id } = await by(one.code, 'The group photo')
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    await over(one)
    expect((await written(one.code)).get('The group photo')).toEqual(['It was discussed.'])
  })
})
