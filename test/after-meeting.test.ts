import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { stepsLeft, seeToSteps } from '@fairgarden/meetings/lib/after-meeting'
import { setAside } from '@fairgarden/meetings/lib/agenda'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { lastDone } from '@fairgarden/meetings/lib/live/holding'
import { onTheTable } from '@fairgarden/meetings/lib/carry-over'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { putMotionRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { draftOf, sayRight } from '@fairgarden/meetings/lib/minutes/keeping'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import { scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import * as reporting from '@fairgarden/meetings/lib/referrals/reporting'
import * as sending from '@fairgarden/meetings/lib/referrals/sending'
import { stillWithThem } from '@fairgarden/meetings/lib/referrals/asked'
import { seeToReferrals } from '@fairgarden/meetings/lib/referrals/telling'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import type { Site } from '@fairgarden/meetings/lib/site'
import { useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'
import { doingAt, inDays, onIt, theOne, toCome } from './helpers/referring'

/** What is passed on from one meeting to another, and to a committee, whatever comes in between, and whatever fails. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/referrals/sending', async (load) => {
  const all = await load<typeof sending>()
  return { ...all, sendToCommittees: vi.fn(all.sendToCommittees) }
})
vi.setConfig({ testTimeout: 30_000 })

const { sayFor, sayTasksFor } = reporting
const its = useMeetings()
const { siteOf, begun, planned, inSession, database, neighbors, now, overAndSent, approving } = its
const { referred, over, held, decided } = doingAt(its)
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(async () => void (await database.pool.query('truncate meetings_referrals')))

const FRAME = { title: 'Cold frame', motion: 'the organization build a cold frame by the shed.', moverName: 'Rosa P.' } as const
const TOOLS = 'committee:tool'
const [SHEARS, LEAVES] = [{ id: 'shears', title: 'sharpening the shears', due: null }, { id: 'leaves', title: 'raking the leaves', due: null }]
const LIKE = { recommends: { what: 'adopt' as const }, report: 'We like it.' }

const referrals = async () => (await database.pool.query('select * from meetings_referrals order by created_at')).rows
const theirReferral = async (): Promise<string> => (await referrals())[0].id
const emails = async (): Promise<{ to: string; subject: string; text: string }[]> => {
  neighbors.kept.length = 0
  await sendEmails(site)
  return neighbors.kept.filter(({ to }) => to === 'delivery').map(({ body }) => ({ to: body!.spec.recipient.account, subject: body!.spec.subject, text: body!.spec.text })).sort((one, other) => one.to.localeCompare(other.to))
}
const told = async () => (await emails()).map(({ to, subject }) => [to, subject])
/** Some days later: whatever waits for its time has come. */
const later = async () => {
  await database.pool.query('update meetings_referrals set next_at = clock_timestamp() where next_at is not null')
  await seeToReferrals(site)
}
/** All of an agenda: what it is about, whether it is on it, and what became of it. */
const agenda = async (code: string) => (await wholeMeeting(TENANT, code))!.items.map(({ kind, title, minutesOf, reporter, state }) => `${kind === 'minutes' ? `the minutes of ${minutesOf}` : (title ?? reporter)}${state === 'on' ? '' : ` (${state})`}`)
/** The members have it for a committee to do, and nobody objects. */
const work = async (tasks = [SHEARS, LEAVES]) => {
  const one = await planned()
  const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks }, 'en')
  await inSession(one)
  await one.press('step', { step: `item:${id}` })
  await one.press('no-objection', { item: id })
  return { one, id }
}
/** They decide on it at that meeting of theirs, which is over then. */
const recommended = async (code: string, says: Record<string, string>) => {
  const meeting = await held(code, dan)
  const { id } = await theOne(code)
  await meeting.press('step', { step: `item:${id}` })
  await meeting.press('recommend', { item: id, mover: 'Eva S.', ...says })
  await decided(meeting)
  await over(meeting)
}
/** The minutes of a committee's meeting are approved at its next one, which is in session. */
const approvedAt = async (code: string, next: Meeting) => {
  const { digest } = (await draftOf(site, code))!
  await sayRight(site, code, dan, 'chair', digest)
  const item = (await now(next.code)).items.find(({ kind, minutesOf }) => kind === 'minutes' && minutesOf === code)!
  await next.press('step', { step: `item:${item.id}` })
  await next.press('approve-minutes', { item: item.id })
}
/** The meeting was ended too soon: it goes on, what was to go to a committee stays with the members after all, and they adopt it. */
const wasAdopted = async (one: Meeting) => {
  const theirs = async () => (await now(one.code)).motions.find(({ kind }) => kind === 'refer')!
  while ((await theirs()).outcome !== null) await one.press('undo', { revision: String((await lastDone(TENANT, one.code))!.revision) })
  await one.press('decide', { motion: (await theirs()).id, adopted: 'no' })
  await decided(one)
  await over(one)
}
/** Something else in the record is put right: that somebody was not there. */
const wasAway = async (code: string, who: string, by = ben) =>
  putRight(site, code, by, { of: 'people', about: null, why: 'They were not there.' }, (record) => ({ ...record, attendees: record.attendees.map((one) => (one.account === who ? { ...one, status: 'absent' as const } : one)) }))
/** How far each thing is, by what an item says. */
const stands = ({ tasks }: { tasks?: readonly { id: string; done?: string | null }[] | null }) => Object.fromEntries((tasks ?? []).map(({ id, done }) => [id, done ?? 'open']))

describe('what a meeting puts right in the record of the one before it', () => {
  it('takes nothing from a committee that a motion sent it to: they have that until a meeting takes it back', async () => {
    const one = await begun(FRAME)
    const theirs = await toCome(site, TOOLS, dan, 12)
    await referred(one, one.ids[0])
    await overAndSent(one)
    const main = (await now(one.code)).motions.find(({ kind }) => kind === 'main')!
    const next = await approving(one.code)
    await expect(next.correct(main.id, { words: FRAME.motion, outcome: 'adopted', method: 'voice', mover: 'Rosa P.' })).rejects.toMatchObject({ why: 'done-there' })
    await next.approve()
    await next.over()
    expect((await now(one.code)).items.find(({ id }) => id === one.ids[0])).toMatchObject({ outcome: 'referred' })
    expect(await onIt(theirs)).toMatchObject([{ title: 'Cold frame' }])
    expect(await referrals()).toMatchObject([{ ended_at: null }])
  })

  it('takes back work that was not adopted after all', async () => {
    const { one } = await work()
    const theirs = await toCome(site, TOOLS, dan, 12)
    await overAndSent(one)
    expect(await onIt(theirs)).toHaveLength(1)
    const [main] = (await now(one.code)).motions
    const next = await approving(one.code)
    await next.correct(main.id, { words: main.words!, outcome: 'lost', method: 'voice', mover: 'Dan W.' })
    await next.approve()
    await next.over()
    expect(await onIt(theirs)).toEqual([])
  })
})

describe('what is taken back from a committee', () => {
  it('stays in the minutes that they approved, and is asked no more all the same', async () => {
    const one = await begun(FRAME)
    const [first, second] = [await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 40)]
    await referred(one, one.ids[0])
    await over(one)
    await recommended(first, { recommends: 'not', report: 'No time.' })
    await approvedAt(first, await held(second, dan))
    const was = (await onIt(first))[0]
    await wasAdopted(one)
    expect((await now(one.code)).items.find(({ id }) => id === one.ids[0])).toMatchObject({ outcome: 'adopted' })
    expect((await onIt(first))[0]).toEqual(was)
    expect(await referrals()).toMatchObject([{ ended_at: expect.any(Date) }])
  })

  it('is told to them once, where they were told of it', async () => {
    const one = await begun(FRAME)
    await toCome(site, TOOLS, dan, 12)
    await referred(one, one.ids[0])
    await over(one)
    await later()
    expect((await told()).map(([to]) => to)).toEqual(['dan', 'eva'])
    await wasAdopted(one)
    await later()
    const news = await emails()
    expect(news.map(({ to, subject }) => [to, subject])).toEqual([['dan', 'Taken back from the Tool Committee: “Cold frame”'], ['eva', 'Taken back from the Tool Committee: “Cold frame”']])
    await later()
    expect(await told()).toEqual([])
  })

  it('is not told where they had not heard of it', async () => {
    const one = await begun(FRAME)
    await referred(one, one.ids[0])
    await over(one)
    await wasAdopted(one)
    await later()
    expect(await told()).toEqual([])
  })

  it('goes on to no meeting of theirs, also not to one that is there already', async () => {
    const one = await begun(FRAME)
    const [first, second] = [await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 40)]
    await referred(one, one.ids[0])
    await over(one)
    const theirs = await held(first, dan)
    await wasAdopted(one)
    // They see that while they are at it.
    expect(await onIt(first)).toMatchObject([{ asks: { isBack: true } }])
    await over(theirs)
    expect([await onIt(second), await onIt(await toCome(site, TOOLS, dan, 60))]).toEqual([[], []])
  })

  it('is nothing that another meeting sent them', async () => {
    const [one, other] = [await begun(FRAME), await begun({ title: 'Hoses', motion: 'the organization buy two hoses.' })]
    const theirs = await toCome(site, TOOLS, dan, 12)
    for (const each of [one, other]) {
      await referred(each, each.ids[0])
      await over(each)
    }
    await wasAdopted(one)
    expect((await onIt(theirs)).map(({ title }) => title)).toEqual(['Hoses'])
    expect((await referrals()).map(({ ended_at }) => ended_at !== null)).toEqual([true, false])
  })
})

describe('the later word', () => {
  it('is what the head marked as done while the members met', async () => {
    const { one } = await work()
    const members = await toCome(site, 'membership', ben, 30)
    await over(one)
    const meeting = await held(members)
    await sayTasksFor(site, dan, await theirReferral(), (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) })))
    await over(meeting)
    expect(stands((await referrals())[0])).toEqual({ shears: inDays(0), leaves: inDays(0) })
  })

  it('is what the meeting heard of one thing, where the head spoke of the other', async () => {
    const { one } = await work()
    const [members, third] = [await toCome(site, 'membership', ben, 30), await toCome(site, 'membership', ben, 60)]
    await over(one)
    const meeting = await held(members)
    const { id: item } = await theOne(members)
    await meeting.press('step', { step: `item:${item}` })
    await meeting.press('tasks', { item, 'done:shears': '', 'says:shears': 'The file is lost.', 'done:leaves': '', 'says:leaves': '' })
    await sayTasksFor(site, dan, await theirReferral(), (tasks) => tasks.map((task) => (task.id === 'leaves' ? { ...task, done: inDays(0) } : task)))
    await over(meeting)
    expect((await theOne(third)).tasks).toMatchObject([{ id: 'shears', done: null, says: 'The file is lost.' }, { id: 'leaves', done: inDays(0) }])
  })

  it('stays where something else in the record of their meeting is put right', async () => {
    const { one } = await work()
    const [theirs, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
    await over(one)
    await over(await held(theirs, dan))
    await sayTasksFor(site, dan, await theirReferral(), (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) })))
    await wasAway(theirs, 'eva', dan)
    expect(stands(await theOne(members))).toEqual({ shears: inDays(0), leaves: inDays(0) })
  })

  it('is the head’s, who wrote the report once more after they decided it', async () => {
    const one = await begun(FRAME)
    const [theirs, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
    await referred(one, one.ids[0])
    await over(one)
    await recommended(theirs, { recommends: 'adopt', report: 'We like it.' })
    await sayFor(site, dan, await theirReferral(), { ...LIKE, report: 'We like it. It costs $80, and not $60.' })
    await wasAway(theirs, 'eva', dan)
    expect(await theOne(members)).toMatchObject({ report: 'We like it. It costs $80, and not $60.' })
  })

  it('is said by their head alone', async () => {
    const { one } = await work()
    const theirs = await toCome(site, TOOLS, dan, 12)
    await over(one)
    const id = await theirReferral()
    for (const who of [eva, finn, ben, ana]) await expect(sayTasksFor(site, who, id, (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) }))), who.sub).rejects.toThrow()
    expect(stands(await theOne(theirs))).toEqual({ shears: 'open', leaves: 'open' })
  })
})

describe('a report', () => {
  it('is on the agenda whenever they give it, and the motion can be put', async () => {
    const one = await begun(FRAME)
    const members = await toCome(site, 'membership', ben, 30)
    await referred(one, one.ids[0])
    await over(one)
    await over(await held(members))
    // Nothing is scheduled just now.
    await sayFor(site, dan, await theirReferral(), LIKE)
    const third = await toCome(site, 'membership', ben, 60)
    const item = await theOne(third)
    expect(item).toMatchObject({ title: 'Cold frame', ...LIKE })
    const meeting = await held(third)
    await meeting.press('step', { step: `item:${item.id}` })
    expect((await meeting.press('put', { item: item.id })).motions).toMatchObject([{ kind: 'main', words: FRAME.motion }])
  })

  it('is, where a meeting of theirs after the members’ decides it', async () => {
    const one = await begun(FRAME)
    const [members, theirs] = [await toCome(site, 'membership', ben, 30), await toCome(site, TOOLS, dan, 40)]
    await referred(one, one.ids[0])
    await over(one)
    await over(await held(members))
    await recommended(theirs, { recommends: 'adopt', report: 'We like it.' })
    expect(await theOne(await toCome(site, 'membership', ben, 60))).toMatchObject(LIKE)
  })

  it('is, where the meeting that was to have it is called off', async () => {
    const one = await begun(FRAME)
    const members = await toCome(site, 'membership', ben, 30)
    await referred(one, one.ids[0])
    await over(one)
    await cancelMeeting(site, members, ben, null)
    await sayFor(site, dan, await theirReferral(), LIKE)
    expect(await theOne(await toCome(site, 'membership', ben, 33))).toMatchObject(LIKE)
  })

  it('is, where they say it once more', async () => {
    const one = await begun(FRAME)
    await toCome(site, 'membership', ben, 30)
    await referred(one, one.ids[0])
    await over(one)
    await sayFor(site, dan, await theirReferral(), LIKE)
    const [members] = (await database.pool.query("select code from meetings_meetings where state = 'planned'")).rows
    await sayFor(site, dan, await theirReferral(), { ...LIKE, report: 'We like it!' })
    expect(await theOne(members.code)).toMatchObject({ report: 'We like it!' })
  })

  it('is asked for on a meeting that was scheduled between the vote and the end of the one that sent it', async () => {
    const one = await begun(FRAME)
    await referred(one, one.ids[0])
    const members = await toCome(site, 'membership', ben, 30)
    await over(one)
    expect(await theOne(members)).toMatchObject({ title: 'Cold frame', referral: await theirReferral() })
    await sayFor(site, dan, await theirReferral(), LIKE)
    expect(await theOne(members)).toMatchObject(LIKE)
  })
})

describe('a meeting that is put in between', () => {
  it('has its minutes on the next one, and what both carried over is there once', async () => {
    const one = await begun(FRAME)
    await over(one)
    const last = await toCome(site, 'membership', ben, 30)
    const between = await toCome(site, 'membership', ben, 10)
    const FIRST = `the minutes of ${one.code}`
    // It can be the one that approves them, and that decides it.
    for (const code of [between, last]) expect(await agenda(code)).toEqual([FIRST, 'Cold frame'])
    await over(await held(between))
    expect(await agenda(last)).toEqual([FIRST, `the minutes of ${between}`, 'Cold frame'])
    const third = await toCome(site, 'membership', ben, 50)
    await over(await held(last))
    expect(await agenda(third)).toEqual([FIRST, `the minutes of ${between}`, `the minutes of ${last}`, 'Cold frame'])
  })

  it('has it dealt with for the one after it', async () => {
    const one = await begun(FRAME)
    await over(one)
    const last = await toCome(site, 'membership', ben, 30)
    const between = await toCome(site, 'membership', ben, 10)
    const meeting = await held(between)
    const { id: item } = await theOne(between)
    await meeting.press('step', { step: `item:${item}` })
    await meeting.press('put', { item })
    await decided(meeting)
    await over(meeting)
    expect(await onIt(last)).toEqual([])
    // It is theirs again where that was wrong.
    const main = (await now(between)).motions.at(-1)!
    await putRight(site, between, ben, { of: `motion:${main.id}`, about: 'Cold frame', why: 'It was put off.' }, (record) => ({ ...record, items: record.items.map((other) => (other.id === item ? { ...other, outcome: 'postponed' as const } : other)) }))
    expect(await onIt(last)).toMatchObject([{ title: 'Cold frame', fromOutcome: 'postponed' }])
  })

  it('has it dealt with for all that are after it, and not only for the next', async () => {
    const one = await begun(FRAME)
    await over(one)
    const [last, soon, between] = [await toCome(site, 'membership', ben, 50), await toCome(site, 'membership', ben, 30), await toCome(site, 'membership', ben, 10)]
    const meeting = await held(between)
    const { id: item } = await theOne(between)
    await meeting.press('step', { step: `item:${item}` })
    await meeting.press('put', { item })
    await decided(meeting)
    await over(meeting)
    expect([await onIt(soon), await onIt(last)]).toEqual([[], []])
  })

  it('can be a special one, which has nothing but what it is for', async () => {
    const one = await begun(FRAME)
    await over(one)
    const last = await toCome(site, 'membership', ben, 30)
    const special = await scheduleMeeting(site, ben, { body: 'membership', kind: 'special', title: null, purpose: 'To paint the shed.', at: { day: inDays(10), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/a', timeZone: ZONE })
    expect(await agenda(special)).not.toContain('Cold frame')
    await over(await held(special))
    expect(await agenda(last)).toEqual([`the minutes of ${one.code}`, `the minutes of ${special}`, 'Cold frame'])
  })

  it('can be there instead of one that was called off', async () => {
    const one = await begun(FRAME)
    await over(one)
    const off = await toCome(site, 'membership', ben, 20)
    await cancelMeeting(site, off, ben, null)
    const early = await toCome(site, 'membership', ben, 15)
    expect(await agenda(early)).toEqual([`the minutes of ${one.code}`, 'Cold frame'])
    const next = await toCome(site, 'membership', ben, 50)
    expect(await agenda(next)).toEqual([`the minutes of ${early}`])
    await over(await held(early))
    expect(await agenda(next)).toEqual([`the minutes of ${one.code}`, `the minutes of ${early}`, 'Cold frame'])
  })

  it('leaves what lies on its table to the one after it', async () => {
    const one = await begun(FRAME)
    await over(one)
    const last = await toCome(site, 'membership', ben, 30)
    const between = await toCome(site, 'membership', ben, 10)
    const meeting = await held(between)
    const { id: item } = await theOne(between)
    await database.pool.query("update meetings_items set outcome = 'tabled' where id = $1", [item])
    await over(meeting)
    const { previous } = (await wholeMeeting(TENANT, last))!.meeting
    expect(previous).toBe(between)
    const { meeting: was, items } = (await wholeMeeting(TENANT, between))!
    expect(onTheTable({ ...was, sections: [], items }).map(({ title }) => title)).toEqual(['Cold frame'])
  })
})

describe('work for a committee', () => {
  it('is one committee’s, by whatever name somebody wrote it, and is passed on with all the rest', async () => {
    const one = await planned(FRAME)
    const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [SHEARS] }, 'en')
    await addWork(site, one.code, ben, { committee: 'The Tools Committee', tasks: [LEAVES] }, 'en')
    expect((await wholeMeeting(TENANT, one.code))!.items.find((item) => item.id === id)!.work).toMatchObject([{ committee: 'Tool Committee', tasks: [SHEARS, LEAVES] }])
    const [theirs, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    await one.press('no-objection', { item: id })
    await over(one)
    expect(await theOne(theirs)).toMatchObject({ tasks: [SHEARS, LEAVES] })
    expect(await agenda(members)).toEqual([`the minutes of ${one.code}`, 'Cold frame', 'Tool Committee'])
  })

  it('is on no other agenda of the members once they let it go, and stays the committee’s', async () => {
    const { one } = await work()
    const [members, theirs] = [await toCome(site, 'membership', ben, 30), await toCome(site, TOOLS, dan, 40)]
    await over(one)
    const meeting = await held(members)
    const { id: item } = await theOne(members)
    await meeting.press('step', { step: `item:${item}` })
    await meeting.press('let-go', { item, is: 'yes' })
    await over(meeting)
    expect(await onIt(await toCome(site, 'membership', ben, 60))).toEqual([])
    expect(await theOne(theirs)).toMatchObject({ asks: { what: 'work' } })
    expect(await referrals()).toMatchObject([{ ended_at: null }])
  })

  it('stays the committee’s where it is set aside on the members’ agenda, which says so', async () => {
    const { one } = await work()
    const members = await toCome(site, 'membership', ben, 30)
    await over(one)
    const item = await theOne(members)
    await setAside(site, members, ben, item.id, 'We heard of it.', { mayOrder: null })
    const { items } = (await wholeMeeting(TENANT, members))!
    expect(await stillWithThem(TENANT, items)).toEqual(new Set([item.id]))
    expect(await theOne(await toCome(site, TOOLS, dan, 12))).toMatchObject({ asks: { what: 'work' } })
    await sayTasksFor(site, dan, await theirReferral(), (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) })))
    expect(await stillWithThem(TENANT, (await wholeMeeting(TENANT, members))!.items)).toEqual(new Set())
  })
})

describe('the reminder', () => {
  /** Told, and wanted in two days: the reminder was due yesterday, whatever time it is now. */
  const almostDue = async () => {
    const one = await begun(FRAME)
    await referred(one, one.ids[0])
    await over(one)
    await later()
    await emails()
    await database.pool.query("update meetings_referrals set by = $1, told_at = now() - interval '9 days', next_at = now()", [inDays(2)])
  }

  it('goes to their head, once', async () => {
    await almostDue()
    await later()
    const [mine, ...others] = await emails()
    expect([mine.to, others]).toEqual(['dan', []])
    await database.pool.query('update meetings_referrals set next_at = clock_timestamp()')
    await seeToReferrals(site)
    expect(await told()).toEqual([])
  })

  it('goes to whoever ran the meeting where nobody heads them by now', async () => {
    await almostDue()
    await database.pool.query("update meetings_referrals set body = 'committee:nobodys'")
    await later()
    const [mine, ...others] = await emails()
    expect([mine.to, others]).toEqual(['ana', []])
    expect(mine.text).toContain('nobody')
    await later()
    expect(await told()).toEqual([])
  })
})

describe('what follows a meeting', () => {
  const failing = vi.mocked(sending.sendToCommittees)
  /** Some hours later. */
  const tried = async () => {
    await database.pool.query('update meetings_steps set next_at = clock_timestamp()')
    await seeToSteps(site)
  }
  const waits = async () => (await database.pool.query("select step, attempts, next_at > now() + interval '9 minutes' as later from meetings_steps order by step")).rows

  it('is all done but for what fails, which is tried again by itself, later and later', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const one = await begun(FRAME, { title: 'Hoses', motion: 'the organization buy two hoses.' })
    const [theirs, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
    await referred(one, one.ids[0])
    failing.mockRejectedValue(new Error('no service'))
    expect((await over(one)).meeting.state).toBe('adjourned')
    // The next one has what was left, and the committee nothing yet.
    expect(await agenda(members)).toEqual([`the minutes of ${one.code}`, 'Cold frame', 'Hoses'])
    expect(await onIt(theirs)).toEqual([])
    expect(await waits()).toEqual([{ step: 'committees', attempts: 1, later: true }])
    // Nobody tries before its time.
    failing.mockClear()
    await seeToSteps(site)
    expect(failing).not.toHaveBeenCalled()

    for (let nth = 2; nth < 6; nth++) await tried()
    expect(await stepsLeft(TENANT, one.code)).toEqual(['committees'])
    expect((await told()).filter(([, subject]) => subject.includes('not been done'))).toEqual([])
    await tried()
    const news = await emails()
    expect(news.map(({ to }) => to)).toEqual(['ana', 'ben'])
    await tried()
    expect(await told()).toEqual([])

    failing.mockReset()
    failing.mockImplementation((await vi.importActual<typeof sending>('@fairgarden/meetings/lib/referrals/sending')).sendToCommittees)
    await tried()
    expect(await waits()).toEqual([])
    expect(await onIt(theirs)).toMatchObject([{ title: 'Cold frame' }])
    quiet.mockRestore()
  })

  it('is done once more as a meeting ends that was ended too soon', async () => {
    const one = await begun(FRAME)
    const members = await toCome(site, 'membership', ben, 30)
    await referred(one, one.ids[0])
    failing.mockRejectedValueOnce(new Error('no service'))
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await over(one)
    quiet.mockRestore()
    const { revision } = (await lastDone(TENANT, one.code))!
    await one.press('undo', { revision: String(revision) })
    await tried()
    expect([await waits(), await referrals()]).toEqual([[], []])
    await over(one)
    expect(await referrals()).toHaveLength(1)
    expect(await agenda(members)).toEqual([`the minutes of ${one.code}`, 'Cold frame'])
  })
})
