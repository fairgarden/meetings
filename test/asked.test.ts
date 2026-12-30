import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { lastDone } from '@fairgarden/meetings/lib/live/holding'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { askedOf, asTheyHaveIt, isAskedAbout, waitingReferrals } from '@fairgarden/meetings/lib/referrals/asked'
import { giversOf, sentToNobody } from '@fairgarden/meetings/lib/referrals/heads'
import { sayFor, sayTasksFor } from '@fairgarden/meetings/lib/referrals/reporting'
import { seeToReferrals } from '@fairgarden/meetings/lib/referrals/telling'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import { BLANK, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'
import { doingAt, inDays, onIt, theOne, toCome } from './helpers/referring'

vi.mock('@fairgarden/meetings/lib/storage', () => ({ keep: async () => {}, keptAt: async () => Buffer.from('%PDF-1.7'), letGo: async () => {} }))
vi.setConfig({ testTimeout: 30_000 })

/** How a committee hears of what it was sent, and what is there for it until it has answered. */

const its = useMeetings()
const { database, neighbors, siteOf, begun } = its
const { referred, over, held, put } = doingAt(its)

const HOSE = { title: 'A third hose', motion: 'the organization buy a third hose.', mover: 'eva' }
const BENCH = { title: 'A bench', motion: 'the organization buy a bench.', mover: 'finn' }

/** Its time has come, and somebody comes by. */
const later = async () => {
  await database.pool.query('update meetings_referrals set next_at = clock_timestamp() where next_at is not null')
  await seeToReferrals(siteOf())
}
const emails = async (): Promise<{ to: string; subject: string; text: string }[]> => {
  neighbors.kept.length = 0
  await sendEmails(siteOf())
  return neighbors.kept.filter(({ to }) => to === 'delivery').map(({ body }) => ({ to: body!.spec.recipient.account, subject: body!.spec.subject, text: body!.spec.text })).sort((one, other) => one.to.localeCompare(other.to))
}
const told = async () => (await emails()).map(({ to, subject }) => [to, subject])
const waiting = async (who: typeof dan) => (await waitingReferrals(TENANT, who)).map(({ item, why }) => [item.title, why])
const asked = async () => (await database.pool.query<{ id: string; what: string; by: Date | null; waits: string | null; next: number | null }>('select id, what, by, waits, extract(epoch from next_at - now())::float8 / 86400 as next from meetings_referrals as one order by created_at, (select position from meetings_items where id = one.item)')).rows
const people = [...neighbors.people]

beforeEach(async () => {
  await database.pool.query('truncate meetings_referrals')
  neighbors.people = [...people]
})

describe('what a committee was sent', () => {
  it('is in one email to everybody on it, some minutes after the meeting is over, and on their front page', async () => {
    const meeting = await begun(HOSE, BENCH)
    const next = await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0], { words: 'look at this.' })
    await referred(meeting, meeting.ids[1], { words: 'find one that lasts.' })
    await over(meeting)
    await seeToReferrals(siteOf())
    expect(await told()).toEqual([])
    expect(await waiting(eva)).toEqual([['A third hose', 'asked'], ['A bench', 'asked']])
    expect([await waiting(finn), await waiting(ana)]).toEqual([[], []])

    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['dan', 'Sent to the Tool Committee by the members: 2 things'], ['eva', 'Sent to the Tool Committee by the members: 2 things']])
    for (const words of ['“A third hose”', '“A bench”', 'No meeting of the committee is scheduled.', 'and to report on it by']) expect(those[0].text).toContain(words)
    await later()
    expect(await told()).toEqual([])
    expect(await onIt(next)).toHaveLength(2)
  })

  it('has a page of its own, for whoever is on that committee and nobody else', async () => {
    const meeting = await begun(HOSE)
    await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0])
    await over(meeting)
    const [{ id }] = await asked()
    const theirs = await toCome(siteOf(), 'committee:tool', dan, 4)
    const found = (await askedOf(TENANT, eva, id))!
    expect(found).toMatchObject({ item: { title: 'A third hose' }, from: { code: meeting.code }, theirs: { meeting: { code: theirs } }, back: { state: 'planned' } })
    expect(found.names.get('eva')).toBe('Eva S.')
    expect(await askedOf(TENANT, finn, id)).toBeUndefined()
    expect(await askedOf(TENANT, eva, 'nothing')).toBeUndefined()
    // What is beside it is theirs to read, whatever meeting it is of.
    expect(await Promise.all([eva, finn].map((who) => isAskedAbout(TENANT, who, meeting.ids[0])))).toEqual([true, false])
  })

  it('has them recommend it on that page, and not whoever asked', async () => {
    const meeting = await begun(HOSE)
    await referred(meeting, meeting.ids[0])
    await over(meeting)
    const [{ id }] = await asked()
    await sayFor(siteOf(), dan, id, { recommends: { what: 'adopt' }, report: null })
    const { referral, item, from } = (await askedOf(TENANT, eva, id))!
    const { notes } = await itemInWords(asTheyHaveIt(referral, item, from), { locale: 'en', timeZone: 'UTC', dates: new Map(), names: new Map(), body: from.body, bodyName: from.bodyName })
    expect(notes).toContain('The Tool Committee recommends that it be adopted.')
  })

  it('is asked after once, before the day, and not where somebody has answered', async () => {
    const meeting = await begun(HOSE, BENCH)
    const next = await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0])
    await referred(meeting, meeting.ids[1])
    await over(meeting)
    await later()
    await emails()
    const [hose] = await asked()
    // Some days before the notice of the meeting that waits for it can go at the latest.
    expect(hose.next).toBeGreaterThan(10)
    expect(hose.next).toBeLessThan(27)
    await sayFor(siteOf(), dan, hose.id, { recommends: { what: 'adopt' }, report: 'Ours leak.' })
    expect(await waiting(dan)).toEqual([['A bench', 'asked']])
    // The time goes by until its notice is due.
    await database.pool.query("update meetings_referrals set told_at = now() - interval '29 days' where told_at is not null")
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '3 days', ends_at = now() + interval '74 hours' where code = $1", [next])
    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['dan', '“A bench” waits for the report of the Tool Committee']])
    expect(those[0].text).toContain('You can write it without a meeting')
    await later()
    expect(await told()).toEqual([])
  })

  it('is told to whoever ran the meeting where there is no such committee, and to the committee once there is', async () => {
    const meeting = await begun(HOSE)
    await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0], { committee: 'Pond Committee' })
    await over(meeting)
    await later()
    const [mine, ...others] = await emails()
    expect(others).toEqual([])
    expect([mine.to, mine.subject]).toEqual(['ana', 'There is no Pond Committee yet'])
    expect(mine.text).toContain('“A third hose”')
    expect(await waiting(ana)).toEqual([['A third hose', 'nobody']])
    await later()
    expect(await told()).toEqual([])

    // Somebody is on it, and nobody heads it.
    const finns = neighbors.people.find(({ account }) => account === 'finn')!
    neighbors.people = neighbors.people.map((one) => (one === finns ? { ...one, bodies: [...one.bodies, 'committee:pond'] } : one))
    await later()
    expect(await told()).toEqual([['ana', 'Nobody heads the Pond Committee']])
    neighbors.people = neighbors.people.map((one) => (one.account === 'finn' ? { ...one, chairs: ['committee:pond'] } : one))
    await later()
    expect(await told()).toEqual([['finn', 'Sent to the Pond Committee by the members: “A third hose”']])
    expect(await waiting(ana)).toEqual([])
  })

  it('is in one email to whoever ran the meeting, where nobody is there to hear of any of it', async () => {
    const meeting = await begun(HOSE, BENCH)
    await toCome(siteOf(), 'membership', ben, 30)
    for (const id of meeting.ids) await referred(meeting, id, { committee: 'Pond Committee' })
    await over(meeting)
    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['ana', 'There is no Pond Committee yet']])
    expect(those[0].text).toContain('“A third hose” and “A bench”')
    expect(await waiting(ana)).toEqual([['A third hose', 'nobody'], ['A bench', 'nobody']])
  })

  it('says what they are asked to do with each, and not only what it is called', async () => {
    const meeting = await begun(HOSE, BENCH)
    await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0], { words: 'find one that lasts' })
    await referred(meeting, meeting.ids[1])
    await over(meeting)
    await later()
    const [{ text }] = await emails()
    expect(text).toContain('“A third hose”: find one that lasts.')
    expect(text).toContain('“A bench”')
  })

  it('says after once, in one email, that nobody heads them any more as the day comes near', async () => {
    const meeting = await begun(HOSE, BENCH)
    const next = await toCome(siteOf(), 'membership', ben, 30)
    for (const id of meeting.ids) await referred(meeting, id)
    await over(meeting)
    await later()
    await emails()
    neighbors.people = neighbors.people.map((one) => ({ ...one, chairs: one.chairs?.filter((body) => body !== 'committee:tool') }))
    await database.pool.query("update meetings_referrals set told_at = now() - interval '29 days' where told_at is not null")
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '3 days', ends_at = now() + interval '74 hours' where code = $1", [next])
    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['ana', 'Nobody is there to answer for the Tool Committee']])
    expect(those[0].text).toContain('“A third hose” and “A bench”')
    await later()
    expect(await told()).toEqual([])
  })

  it('is theirs no more where the meeting goes on and undoes it', async () => {
    const meeting = await begun(HOSE)
    await toCome(siteOf(), 'membership', ben, 30)
    await referred(meeting, meeting.ids[0])
    await over(meeting)
    await meeting.press('undo', { revision: String((await lastDone(TENANT, meeting.code))!.revision) })
    await later()
    expect([await told(), await waiting(dan)]).toEqual([[], []])
  })
})

describe('whether nobody is there to hear of it', () => {
  it('is known as it is sent there, for as long as that is so', async () => {
    const { code, ids } = await its.planned(HOSE, BENCH)
    await addWork(siteOf(), code, ben, { committee: 'Pond Committee', tasks: [{ id: 'a', title: 'draining the pond', due: null, done: null, says: null }] }, 'en')
    await toCome(siteOf(), 'membership', ben, 30)
    const meeting = await held(code)
    await referred(meeting, ids[0], { committee: 'Pond Committee' })
    await referred(meeting, ids[1])
    const now = async () => {
      const { meeting: is, items } = (await wholeMeeting(TENANT, code))!
      return Promise.all(items.map((item) => sentToNobody(siteOf(), is, item)))
    }
    const pond = [{ name: 'Pond Committee', why: 'no-committee' }]
    expect(await now()).toEqual([pond, [], pond])
    await over(meeting)
    expect(await now()).toEqual([pond, [], []])
    // Somebody was told: whoever heads it by now has it.
    await database.pool.query("update meetings_referrals set told_at = now() where body = 'committee:pond'")
    expect(await now()).toEqual([[], [], []])
  })
})

describe('who gives the report of a committee', () => {
  it('is whoever heads it, where the report came from there', async () => {
    const report = (reporter: string, fromCommittee: string | null) => ({ kind: 'report' as const, reporter, fromCommittee, year: null })
    expect([...(await giversOf(siteOf(), [report('Tool Committee', 'Tool Committee'), report('Pond Committee', 'Pond Committee'), report('Treasurer', null)]))]).toEqual([['Tool Committee', 'Dan W.'], ['Pond Committee', null]])
  })
})

describe('work that a committee was sent', () => {
  it('is told as that, and each thing is there until it is done', async () => {
    const meeting = await its.planned()
    await addWork(siteOf(), meeting.code, ben, { committee: 'Tool Committee', tasks: [{ id: 'a', title: 'sharpening the tools', due: { day: inDays(20) }, done: null, says: null }, { id: 'b', title: 'oiling the mower', due: null, done: null, says: null }] }, 'en')
    const { id: item } = await theOne(meeting.code)
    const now = await held(meeting.code)
    await now.press('step', { step: `item:${item}` })
    await now.press('no-objection', { item })
    await over(now)
    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['dan', 'Work for the Tool Committee from the members'], ['eva', 'Work for the Tool Committee from the members']])
    expect(those[0].text).toContain('Oiling the mower')
    const [{ id }] = await asked()
    expect((await waitingReferrals(TENANT, dan)).map(({ referral }) => referral.what)).toEqual(['work'])
    await sayTasksFor(siteOf(), dan, id, (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) })))
    expect(await waitingReferrals(TENANT, dan)).toEqual([])
    await later()
    expect(await told()).toEqual([])
  })
})
