import { beforeAll, describe, expect, it, vi } from 'vitest'
import { addFile } from '@fairgarden/meetings/lib/agenda'
import { decisionsIn } from '@fairgarden/meetings/lib/decisions/reading'
import { becameOf } from '@fairgarden/meetings/lib/kinds'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { tieTo, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { putMotionRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { meetingAt, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { cancelMeeting } from '@fairgarden/meetings/lib/notices'
import { readyFor } from '@fairgarden/meetings/lib/referrals/days'
import { sayFor, sayTasksFor } from '@fairgarden/meetings/lib/referrals/reporting'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import type { Site } from '@fairgarden/meetings/lib/site'
import { formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben, dan, eva, finn } from './helpers/people'
import { doingAt, inDays, onIt, theOne, toCome } from './helpers/referring'

/** What the members send to a committee: on that committee's own agenda, and back with what they say. */

vi.mock('@fairgarden/meetings/lib/storage', () => {
  const kept = new Map<string, Buffer>()
  return { storage: async () => ({ upload: async (key: string, content: Buffer) => void kept.set(key, content), download: async (key: string) => new Blob([new Uint8Array(kept.get(key)!)]), delete: async (key: string) => void kept.delete(key), has: () => false }) }
})

const its = useMeetings()
const { siteOf, begun, planned, inSession, database } = its
const { referred, over, held, decided, put } = doingAt(its)
let site: Site
beforeAll(() => void (site = siteOf()))

const FRAME = { title: 'Cold frame', motion: 'the organization build a cold frame by the shed.', about: 'It would give us six more weeks.', moverName: 'Rosa P.' } as const
const PDF = Buffer.from('%PDF-1.7\n%%EOF')
const referrals = async () => (await database.pool.query('select *, by::text from meetings_referrals order by created_at')).rows
const TOOLS = 'committee:tool'

describe('what is sent to a committee', () => {
  it('is on the agenda of its next meeting once the one that sent it is over, with what is asked, and what is read beside it', async () => {
    const one = await planned(FRAME, { title: 'Hoses', motion: 'the organization buy two hoses.' })
    await addFile(site, ben, one.ids[0], { name: 'Drawing.pdf', bytes: PDF })
    const [members, theirs, later] = [await toCome(site, 'membership', ben, 30), await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 40)]
    await inSession(one)
    await referred(one, one.ids[0])
    // Until the meeting is over it can be undone there.
    expect(await onIt(theirs)).toEqual([])
    await over(one)

    const item = await theOne(theirs)
    expect(item).toMatchObject({ kind: 'motion', title: 'Cold frame', motion: FRAME.motion, about: FRAME.about, moverName: 'Rosa P.', mover: null, fromItem: null, fromOutcome: null, fromCommittee: null, asks: { what: 'report', body: 'membership', words: 'look at this, and at what others pay.', by: inDays(30) } })
    const whole = (await wholeMeeting(TENANT, theirs))!
    expect(whole.files.map(({ item, name }) => ({ item, name }))).toEqual([{ item: item.id, name: 'Drawing.pdf' }])
    expect(await onIt(later)).toEqual([])
    // The members have theirs as before, and it is the same thing.
    const back = (await onIt(members)).find(({ title }) => title === 'Cold frame')!
    expect(back).toMatchObject({ fromCommittee: 'Tool Committee', fromOutcome: 'referred', asks: null, referral: item.referral })
  })

  it('is wanted on one of the days that the members meet, each of them once', async () => {
    const { code } = await begun(FRAME)
    await toCome(site, TOOLS, dan, 33)
    for (const [days, time] of [[30, '10:00'], [30, '18:30'], [45, '18:30']] as const) await database.pool.query("update meetings_meetings set starts_at = ($2 || ' ' || $3 || ' America/New_York')::timestamptz where code = $1", [await toCome(site, 'membership', ben, days), inDays(days), time])
    const { meeting } = (await wholeMeeting(TENANT, code))!
    expect((await readyFor(site, meeting, [TOOLS], ZONE)).get(TOOLS)).toEqual({ theirs: inDays(33), ours: [inDays(30), inDays(45)], canBy: inDays(45) })
  })

  it('is on the one that is scheduled next, where they have none', async () => {
    const one = await begun(FRAME)
    await referred(one, one.ids[0])
    await over(one)
    expect(await referrals()).toMatchObject([{ body: TOOLS, name: 'Tool Committee', by: null, ended_at: null }])
    const theirs = await toCome(site, TOOLS, dan, 12)
    expect(await theOne(theirs)).toMatchObject({ title: 'Cold frame', asks: { by: null } })
    // It is on one agenda, and not on each that is scheduled.
    expect(await onIt(await toCome(site, TOOLS, dan, 40))).toEqual([])
    // The day is known once the members' next meeting is.
    await toCome(site, 'membership', ben, 30)
    expect((await theOne(theirs)).asks).toMatchObject({ by: inDays(30) })
  })

  it('goes on to their next one with whatever they didn’t get to, or where theirs is called off', async () => {
    const one = await begun(FRAME)
    await referred(one, one.ids[0])
    await over(one)
    const [first, second] = [await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 40)]
    await cancelMeeting(site, first, dan, null)
    expect(await theOne(second)).toMatchObject({ title: 'Cold frame', asks: { what: 'report' }, referral: (await referrals())[0].id })
  })

  it('is theirs no more where that was undone, which nobody does by writing down something else', async () => {
    const one = await begun(FRAME)
    const theirs = await toCome(site, TOOLS, dan, 12)
    await referred(one, one.ids[0])
    const held = await over(one)
    expect(await onIt(theirs)).toHaveLength(1)
    const main = held.motions.find(({ kind }) => kind === 'main')!
    const outcome = async (is: 'adopted' | 'referred') => putRight(site, one.code, ben, { of: `motion:${main.id}`, about: 'Cold frame', why: 'It was.' }, (now) => ({ ...now, items: now.items.map((item) => ({ ...item, outcome: is })) }))
    // They were sent it by a motion that is still there.
    await expect(putRight(site, one.code, ben, { of: `motion:${main.id}`, about: 'Cold frame', why: 'It was adopted.' }, (now, doing) => putMotionRight(now, main.id, { text: main.words, outcome: 'adopted', count: null, method: 'voice' }, doing))).rejects.toMatchObject({ why: 'done-there' })
    expect(await onIt(theirs)).toHaveLength(1)
    await outcome('adopted')
    expect(await onIt(theirs)).toEqual([])
    expect(await referrals()).toMatchObject([{ next_at: null, ended_at: expect.any(Date) }])
    // And is again where that was wrong.
    await outcome('referred')
    expect(await theOne(theirs)).toMatchObject({ title: 'Cold frame', asks: { what: 'report' } })
    expect(await referrals()).toMatchObject([{ ended_at: null }])
  })
})

/** Sent by the members to the Tool Committee, which meets before them. */
const sent = async () => {
  const one = await begun(FRAME)
  const [theirs, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
  await referred(one, one.ids[0])
  await over(one)
  return { one, theirs, members }
}
const OTHER = 'the organization build a cold frame behind the shed.'
/** They decide it at that meeting of theirs. */
const recommended = async (code: string, says: Record<string, string>) => {
  const meeting = await held(code, dan)
  const { id } = await theOne(code)
  await meeting.press('step', { step: `item:${id}` })
  await meeting.press('recommend', { item: id, mover: 'Eva S.', ...says })
  await decided(meeting)
  return { meeting, id }
}

describe('what a committee says of it', () => {
  it('is what they decided, once their meeting is over: on the members’ item, and before the members as their amendment, which needs no second', async () => {
    const { theirs, members } = await sent()
    const { meeting, id } = await recommended(theirs, { recommends: 'other-words', instead: OTHER, report: 'The shed gives shade in front.' })
    const motion = (await its.now(theirs)).motions.at(-1)!
    expect(motion).toMatchObject({ kind: 'main', outcome: 'adopted', mover: 'eva', words: 'the Tool Committee recommend that “Cold frame” be adopted with other words: “the organization build a cold frame behind the shed.”' })
    // The motion itself is the members' to decide on.
    expect((await its.now(theirs)).items.find((one) => one.id === id)).toMatchObject({ motion: FRAME.motion, recommends: { what: 'other-words', words: OTHER }, outcome: 'done' })
    expect(await theOne(members)).toMatchObject({ recommends: null, report: null })
    await over(meeting)
    expect(await theOne(members)).toMatchObject({ motion: FRAME.motion, recommends: { what: 'other-words', words: OTHER }, report: 'The shed gives shade in front.' })

    const next = await held(members)
    const item = await theOne(members)
    await next.press('step', { step: `item:${item.id}` })
    const { motions } = await next.press('put', { item: item.id })
    expect(motions.map(({ kind, words, fromCommittee, state }) => ({ kind, words, fromCommittee, state }))).toEqual([
      { kind: 'main', words: FRAME.motion, fromCommittee: 'Tool Committee', state: 'pending' },
      { kind: 'amend', words: OTHER, fromCommittee: 'Tool Committee', state: 'pending' },
    ])
    await next.press('put-to-vote', { motion: motions[1].id, method: 'voice' })
    await next.press('decide', { motion: motions[1].id, adopted: 'yes' })
    await next.press('put-to-vote', { motion: motions[0].id, method: 'voice' })
    expect((await next.press('decide', { motion: motions[0].id, adopted: 'yes' })).items.find((one) => one.id === item.id)).toMatchObject({ motion: OTHER, outcome: 'adopted' })
    await over(next)
    expect(await referrals()).toMatchObject([{ ended_at: expect.any(Date) }])
  })

  it('changes nothing by itself: nobody can say there what it does', async () => {
    const { theirs } = await sent()
    await held(theirs, dan)
    const { id } = await theOne(theirs)
    await expect(tieTo({ ...its.acting(dan), code: theirs, form: formOf({}) } as Press, id, () => [])).rejects.toMatchObject({ why: 'not-pending' })
  })

  it('can be written by their head without a meeting, and by nobody else', async () => {
    const { theirs, members } = await sent()
    const [{ id }] = await referrals()
    const says = { recommends: { what: 'not' as const }, report: 'Nobody has the time for it.' }
    await expect(sayFor(site, finn, id, says)).rejects.toMatchObject({ why: 'gone' })
    await expect(sayFor(site, eva, id, says)).rejects.toMatchObject({ why: 'not-yours' })
    await sayFor(site, dan, id, says)
    expect(await theOne(members)).toMatchObject(says)
    // What they decide at their meeting is what they say from then on.
    await over((await recommended(theirs, { recommends: 'adopt', report: '' })).meeting)
    expect(await theOne(members)).toMatchObject({ recommends: { what: 'adopt' }, report: null })
  })

  it('stays theirs where they didn’t get to it, however far away their next meeting is', async () => {
    const { theirs } = await sent()
    const later = await toCome(site, TOOLS, dan, 160)
    await over(await held(theirs, dan))
    expect(await theOne(later)).toMatchObject({ title: 'Cold frame', asks: { what: 'report' }, outcome: null })
  })
  it('stays theirs to look at again where they need more time', async () => {
    const { theirs, members } = await sent()
    const later = await toCome(site, TOOLS, dan, 40)
    await over((await recommended(theirs, { recommends: 'more-time', report: 'We wait for a price.' })).meeting)
    expect(await theOne(members)).toMatchObject({ recommends: { what: 'more-time' }, report: 'We wait for a price.' })
    expect(await theOne(later)).toMatchObject({ title: 'Cold frame', asks: { what: 'report' }, outcome: null })
  })
})

describe('what a committee has said nothing of', () => {
  it('can’t be put as it is, and is before the members by a majority, or goes back for longer', async () => {
    const { members } = await sent()
    await toCome(site, 'membership', ben, 60)
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    await expect(next.press('put', { item })).rejects.toMatchObject({ why: 'is-awaited' })
    const { motions } = await next.press('take-up', { item, mover: 'Dan W.' })
    expect(motions.at(-1)).toMatchObject({ kind: 'discharge-committee', words: 'the meeting take up “Cold frame” without the report of the Tool Committee.', told: true, state: 'pending' })
    await decided(next)
    // It is theirs again, and is put as any other.
    const main = (await its.now(members)).motions.at(-1)!
    expect(main).toMatchObject({ kind: 'main', words: FRAME.motion, state: 'pending' })
    await decided(next)
    await over(next)
    expect(await referrals()).toMatchObject([{ ended_at: expect.any(Date) }])
  })

  it('goes back for longer, and is on their agenda by the new day', async () => {
    const { theirs, members } = await sent()
    const last = await toCome(site, 'membership', ben, 60)
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    await next.press('more-time', { item, mover: 'Dan W.' })
    expect((await decided(next)).items.find(({ id }) => id === item)).toMatchObject({ outcome: 'referred' })
    await over(next)
    expect((await theOne(theirs)).asks).toMatchObject({ by: inDays(60) })
    expect(await onIt(last)).toMatchObject([{ title: 'Cold frame', fromCommittee: 'Tool Committee' }])
  })
})

describe('work for committees', () => {
  const [leaves, roof, shears] = [{ id: 'leaves', title: 'raking the leaves', due: { month: '2027-01' } }, { id: 'roof', title: 'cleaning the shed roof', due: { day: '2027-01-20' } }, { id: 'shears', title: 'sharpening the shears', due: null }]

  it('is one item for all of them, which nobody has to second, and goes to each as nobody objects', async () => {
    const one = await planned()
    const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [shears] }, 'en')
    expect(await addWork(site, one.code, ben, { committee: 'Garden Committee', tasks: [leaves, roof] }, 'en')).toEqual({ id })
    expect(await theOne(one.code)).toMatchObject({ title: 'Work for the committees', mover: null, moverName: null, motion: 'the following be referred: to the Tool Committee, sharpening the shears; and to the Garden Committee, cleaning the shed roof (by January 20) and raking the leaves (in January).' })
    const theirs = await toCome(site, TOOLS, dan, 12)
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    const now = await one.press('no-objection', { item: id })
    expect(now.items.find((item) => item.id === id)).toMatchObject({ outcome: 'adopted' })
    expect(now.motions).toMatchObject([{ kind: 'main', method: 'consent', seconded: false, outcome: 'adopted' }])
    expect(await onIt(theirs)).toEqual([])
    await over(one)

    expect(await referrals()).toMatchObject([
      { what: 'work', name: 'Tool Committee', by: null, tasks: [shears] },
      { what: 'work', name: 'Garden Committee', by: '2027-01-31', tasks: [roof, leaves] },
    ])
    expect(await theOne(theirs)).toMatchObject({ kind: 'motion', title: null, motion: null, tasks: [shears], asks: { what: 'work', body: 'membership' } })
    // Each says how it goes at the members' next one.
    const next = await toCome(site, 'membership', ben, 30)
    expect(await onIt(next)).toMatchObject([
      { kind: 'report', reporter: 'Tool Committee', fromCommittee: 'Tool Committee', tasks: [shears] },
      { kind: 'report', reporter: 'Garden Committee', fromCommittee: 'Garden Committee', tasks: [roof, leaves] },
    ])
  })

  it('is on their agendas until it is done, and on the members’ until they heard so', async () => {
    const one = await planned()
    const stands = async () => (await decisionsIn(site, [(await meetingAt(TENANT, one.code))!], 'en')).map(({ stands, archived }) => [stands, archived])
    const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [shears, leaves] }, 'en')
    const [first, second, members, later] = [await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 40), await toCome(site, 'membership', ben, 30), await toCome(site, 'membership', ben, 60)]
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    await one.press('no-objection', { item: id })
    await over(one)
    expect(await stands()).toEqual([['with-them', null]])

    const meeting = await held(first, dan)
    const { id: theirs } = await theOne(first)
    await meeting.press('step', { step: `item:${theirs}` })
    const today = inDays(0)
    await meeting.press('tasks', { item: theirs, 'done:shears': today, 'says:shears': '', 'done:leaves': '', 'says:leaves': 'We need two more rakes.' })
    await over(meeting)
    const now = [{ ...leaves, done: null, says: 'We need two more rakes.' }, { ...shears, done: today, says: null }]
    expect(await theOne(members)).toMatchObject({ tasks: now })
    expect(await theOne(second)).toMatchObject({ tasks: now, asks: { what: 'work' } })

    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    expect((await screenAt(site, members, (await its.now(members)).meeting.revision, 'en'))!.items.at(-1)).toMatchObject({ outcome: null, isLeft: false })
    await over(next)
    // Not all of it is done: they only heard of it, and do again.
    expect(becameOf(await theOne(members))).toMatchObject({ outcome: 'done', isLeft: true })
    expect((await screenAt(site, members, (await its.now(members)).meeting.revision, 'en'))!.items.at(-1)).toMatchObject({ outcome: 'done', isLeft: true })
    expect(await theOne(later)).toMatchObject({ kind: 'report', tasks: now })
    expect(await stands()).toEqual([['with-them', null]])
    const [{ id: referral }] = await referrals()
    await sayTasksFor(site, dan, referral, (tasks) => tasks.map((task) => ({ ...task, done: task.done ?? today })))
    expect(await onIt(second)).toEqual([])
    expect(await stands()).toEqual([['done', null]])
    expect((await theOne(later)).tasks!.every(({ done }) => done === today)).toBe(true)
    const last = await held(later)
    const { id: again } = await theOne(later)
    await last.press('step', { step: `item:${again}` })
    await over(last)
    expect(becameOf(await theOne(later))).toMatchObject({ outcome: 'done', isLeft: false })
    expect(await referrals()).toMatchObject([{ ended_at: expect.any(Date) }])
    expect(await onIt(await toCome(site, 'membership', ben, 90))).toEqual([])
  })
})

describe('the screen', () => {
  const screen = async (code: string) => (await screenAt(site, code, (await its.now(code)).meeting.revision, 'en'))!

  it('has what a committee recommends, with how it would read, until it is moved', async () => {
    const { theirs, members } = await sent()
    await over((await recommended(theirs, { recommends: 'other-words', instead: OTHER, report: '' })).meeting)
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    expect((await screen(members)).up).toMatchObject({ since: 'Sent to the Tool Committee, which recommends it with other words', words: { before: 'That the organization build a cold frame by the shed.', after: 'That the organization build a cold frame behind the shed.' }, work: [] })
    await next.press('put', { item })
    const { up, pile } = await screen(members)
    expect(up!.words).toBeNull()
    expect(pile.at(-1)).toMatchObject({ kind: 'amend', reads: ['The Tool Committee moved to change the words.'], second: 'none' })
  })

  it('has it for as long as the motion itself is before the meeting', async () => {
    const { theirs, members } = await sent()
    await over((await recommended(theirs, { recommends: 'not', report: '' })).meeting)
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    await next.press('put', { item })
    const advised = 'The Tool Committee recommends that it not be adopted.'
    const [{ id: motion }] = (await its.now(members)).motions
    expect((await screen(members)).pile).toMatchObject([{ kind: 'main', state: 'pending', advised }])
    await next.press('put-to-vote', { motion, method: 'hands' })
    expect((await screen(members)).pile).toMatchObject([{ state: 'voting', advised }])
  })

  it('has what each committee is to do, one under another', async () => {
    const one = await planned()
    await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [{ id: 'a', title: 'sharpening the shears', due: null }] }, 'en')
    const { id } = await addWork(site, one.code, ben, { committee: 'Garden Committee', tasks: [{ id: 'b', title: 'raking the leaves', due: { month: '2027-01' } }] }, 'en')
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    expect((await screen(one.code)).up).toMatchObject({ item: { title: 'Work for the committees' }, work: [{ committee: 'Tool Committee', tasks: ['Sharpening the shears'] }, { committee: 'Garden Committee', tasks: ['Raking the leaves, in January'] }] })
  })
})

describe('the minutes', () => {
  /** What they say after the opening, a paragraph each, with today's date as a word. */
  const minutes = async (code: string) => {
    const { minutes: made } = (await draftOf(site, code))!
    const { parts } = await writtenMinutes(made, 'en')
    const day = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'long', day: 'numeric' }).format(new Date())
    return parts.flatMap(({ entries }) => entries.map(({ title, said }) => [title, ...said.flatMap(({ says, end, more, list }) => [[says, end?.says, ...more].filter(Boolean).join(' '), ...list])].map((one) => one.replaceAll(day, 'TODAY'))))
  }

  it('have what a committee recommends, with what it was sent, and what it said at the meeting that has it back', async () => {
    const { theirs, members } = await sent()
    await over((await recommended(theirs, { recommends: 'other-words', instead: OTHER, report: 'The shed gives shade in front.' })).meeting)
    expect(await minutes(theirs)).toEqual([
      [
        'Cold frame',
        'The committee was sent this by the members, at their meeting on TODAY:',
        'Rosa P. moved that the organization build a cold frame by the shed.',
        'Eva S. moved that the Tool Committee recommend that “Cold frame” be adopted with other words: “the organization build a cold frame behind the shed.” Adopted.',
      ],
    ])
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    const { motions } = await next.press('put', { item })
    for (const { id: motion } of [...motions].reverse()) {
      await next.press('put-to-vote', { motion, method: 'voice' })
      await next.press('decide', { motion, adopted: 'yes' })
    }
    await over(next)
    expect((await minutes(members)).at(-1)).toEqual([
      'Cold frame',
      'The Tool Committee recommended it with other words: “the organization build a cold frame behind the shed.” The report is attached.',
      'Rosa P. moved that the organization build a cold frame behind the shed. Adopted as amended.',
    ])
  })

  it('have that a committee was given longer, and that something was taken up without its report', async () => {
    const { members } = await sent()
    const last = await toCome(site, 'membership', ben, 60)
    const next = await held(members)
    const { id: item } = await theOne(members)
    await next.press('step', { step: `item:${item}` })
    await next.press('more-time', { item, mover: 'Dan W.' })
    await decided(next)
    await over(next)
    expect((await minutes(members)).at(-1)).toEqual(['Cold frame', 'Dan W. moved to give the Tool Committee more time for it. Adopted.'])

    const after = await held(last)
    const { id: again } = await theOne(last)
    await after.press('step', { step: `item:${again}` })
    await after.press('take-up', { item: again, mover: 'Dan W.' })
    await decided(after)
    await decided(after)
    await over(after)
    expect((await minutes(last)).at(-1)).toEqual(['Cold frame', 'Dan W. moved that the meeting take up “Cold frame” without the report of the Tool Committee. Adopted.', 'Rosa P. moved that the organization build a cold frame by the shed. Adopted.'])
  })

  it('have work as it went without objection, and how it stood', async () => {
    const one = await planned()
    const [shears, leaves] = [{ id: 'shears', title: 'sharpening the shears', due: null }, { id: 'leaves', title: 'raking the leaves', due: { month: '2027-01' } }]
    const { id } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [shears, leaves] }, 'en')
    await addWork(site, one.code, ben, { committee: 'Garden Committee', tasks: [{ id: 'roof', title: 'cleaning the shed roof', due: null }] }, 'en')
    const [first, members] = [await toCome(site, TOOLS, dan, 12), await toCome(site, 'membership', ben, 30)]
    await inSession(one)
    await one.press('step', { step: `item:${id}` })
    await one.press('no-objection', { item: id })
    await over(one)
    expect(await minutes(one.code)).toEqual([['Work for the committees', 'Without objection, the following was referred: to the Tool Committee, raking the leaves (in January) and sharpening the shears; and to the Garden Committee, cleaning the shed roof.']])

    const meeting = await held(first, dan)
    const { id: theirs } = await theOne(first)
    await meeting.press('step', { step: `item:${theirs}` })
    await meeting.press('tasks', { item: theirs, 'done:shears': '', 'says:shears': '', 'done:leaves': '', 'says:leaves': 'We need two more rakes.' })
    await over(meeting)
    expect(await minutes(first)).toEqual([['Work from the members', 'This is how the work stood.', 'Raking the leaves, in January: We need two more rakes.', 'Sharpening the shears']])
    const next = await held(members)
    const [{ id: item }] = await onIt(members)
    await next.press('step', { step: `item:${item}` })
    await over(next)
    expect((await minutes(members)).find(([title]) => title === 'How the work of the Tool Committee stands')).toEqual(['How the work of the Tool Committee stands', 'This is how the work stood.', 'Raking the leaves, in January: We need two more rakes.', 'Sharpening the shears'])
  })
})
