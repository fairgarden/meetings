import { beforeAll, describe, expect, it, vi } from 'vitest'
import { answerFrom, nominateFrom, sayFrom, takeFrom } from '@fairgarden/meetings/lib/ballots/nominating'
import { askedOf, standingIn } from '@fairgarden/meetings/lib/ballots/asked'
import { lookOver, notMembersOf, sendTellings, tellingsOf, toBeTold } from '@fairgarden/meetings/lib/ballots/telling'
import type { ToldSpec } from '@fairgarden/meetings/lib/ballots/told'
import { db } from '@fairgarden/meetings/lib/db'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, undo, lastDone } from '@fairgarden/meetings/lib/live/holding'
import { decidedAt } from '@fairgarden/meetings/lib/live/showing'
import { scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { HOLDERS } from '../e2e/neighbors'
import { election, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/** What a meeting changed about who does what, as the other services are told of it: a position by contract F, a committee by contract I. */

const { database, neighbors, siteOf, acting, begun, planned, inSession } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const secretary = election({ id: 'secretary', title: 'Secretary' })
const directors = election({ id: 'director', title: 'Director' }, { sits: ['board'], seats: 2 })
const committee = (how: 'created' | 'joined' | 'left', called: { id?: string; name: string }, ...who: string[]) => ({ title: called.name, motion: `the ${called.name} be as we want it.`, mover: 'dan', effect: { what: 'committee' as const, how, committee: called, who } })
const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const TODAY = () => wallAt(new Date(), ZONE).day
const now = async (code: string) => (await heldAt(TENANT, code))!
const sent = () => neighbors.kept.filter(({ path }) => /results$/.test(path)).map(({ body }) => body!.spec)

/** Everybody who was nominated is elected, or whoever has the votes, with nobody but these standing. */
const elects = async ({ press }: Pick<Meeting, 'press'>, id: string, ...names: string[]): Promise<Held> => {
  await press('step', { step: `item:${id}` })
  await press('ask-names', { item: id })
  for (const candidate of names) await press('nominate', { item: id, candidate })
  await press('close-names', { item: id })
  return press('declare-alone', { item: id })
}
const adopts = async ({ press }: Pick<Meeting, 'press'>, id: string): Promise<Held> => {
  await press('step', { step: `item:${id}` })
  const { motions } = await press('put', { item: id })
  const motion = motions.at(-1)!.id
  await press('second', { motion })
  await press('put-to-vote', { motion, method: 'voice' })
  return press('decide', { motion, adopted: 'yes' })
}
const over = async ({ press }: Pick<Meeting, 'press'>) => {
  await press('step', { step: 'adjourn' })
  await press('adjourn')
}
/** Whoever keeps the meeting has looked it over, and has it told. */
const tells = async ({ code, press }: Pick<Meeting, 'code' | 'press'>) => {
  await press('tell', { seen: (await lookOver(site, code)).digest })
  await sendTellings(site)
}
/** What was written to anybody of an election: a meeting that is planned writes to others of other things. */
const asked = async () => (await database.pool.query("select sub, about from meetings_emails where about->>'what' = 'nominated'")).rows
const again = async () => {
  await database.pool.query("update meetings_tellings set next_at = now() where next_at is not null")
  await sendTellings(site)
}

describe('what a meeting decided', () => {
  it('is told once the meeting is over and somebody has looked it over, and by nobody else', async () => {
    const its = await begun(secretary, committee('joined', { id: 'tool', name: 'Tool Committee' }, 'finn'), { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' })
    await elects(its, its.ids[0], 'Dan W.')
    await adopts(its, its.ids[1])
    await adopts(its, its.ids[2])
    await expect(its.press('tell', { seen: (await lookOver(site, its.code)).digest })).rejects.toThrow(why('too-early'))
    await over(its)
    expect(await tellingsOf(TENANT, its.code)).toEqual([])
    // On the screen, as the next meeting has the minutes of this one before it.
    expect((await decidedAt(site, its.code, 'en')).map(({ reads }) => reads)).toEqual(['Secretary: Dan W. was elected.', expect.stringContaining('Dan W. moved that'), 'Dan W. moved that the organization have two benches.'])
    const { all, isUnread } = await lookOver(site, its.code)
    // Ben’s own term is over by it, as there is one secretary; and the benches are nobody else’s business.
    expect([isUnread, all.map(({ spec }) => spec)]).toEqual([
      false,
      [
        { what: 'position', position: { id: 'secretary', title: 'Secretary' }, takesOffice: [{ account: 'dan', name: 'Dan W.', how: 'elected', from: TODAY(), until: null }], leavesOffice: [{ account: 'ben', name: 'Ben O.', how: 'term-over' }] },
        { what: 'committee', committee: { id: 'tool', name: 'Tool Committee' }, created: false, joined: [{ account: 'finn', name: 'Finn L.' }], left: [] },
      ],
    ])
    for (const who of [dan, eva, finn]) await expect(its.press('tell', { seen: (await lookOver(site, its.code)).digest }, who)).rejects.toThrow(why('not-yours'))
    await expect(its.press('tell', { seen: 'what was there before' })).rejects.toThrow(why('moved-on'))
    await tells(its)
    const meeting = { body: 'membership', name: expect.stringContaining('meeting'), heldOn: TODAY(), url: `${SITE_URL}/${its.code}/minutes` }
    expect(sent()).toEqual([
      { uid: its.ids[0], revision: 1, position: { id: 'secretary', title: 'Secretary' }, meeting, takesOffice: [{ account: 'dan', how: 'Elected', from: TODAY(), until: null }], leavesOffice: [{ account: 'ben', how: 'TermOver' }] },
      { uid: its.ids[1], revision: 1, meeting, committee: { id: 'tool', name: 'Tool Committee' }, joined: ['finn'], left: [] },
    ])
    expect((await tellingsOf(TENANT, its.code)).map(({ state, toldAt }) => [state, toldAt !== null])).toEqual([['told', true], ['told', true]])
    expect(neighbors.holders.filter(({ position }) => position.id === 'secretary').map(({ account }) => account)).toEqual(['dan'])
    // Told again it is nothing new.
    await tells(its)
    await sendTellings(site)
    expect(sent()).toHaveLength(2)
    expect((await lookOver(site, its.code)).all.map(({ isOther }) => isOther)).toEqual([false, false])
  })

  it('goes again as all of it should have been, with a higher number, once it is put right, and is taken back where nothing is left of it', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    await tells(its)
    // It was not him: that the meeting was over is taken back, and that he was elected.
    for (const what of ['adjourned', 'step', 'elected'] as const) {
      const last = (await lastDone(TENANT, its.code))!
      expect(last.what).toBe(what)
      await undo(site, its.code, ben, last.revision)
    }
    await its.press('ask-names', { item: its.ids[0] })
    await its.press('stand-down', { candidate: (await now(its.code)).candidates[0].id })
    await its.press('nominate', { item: its.ids[0], candidate: 'Eva S.' })
    await its.press('close-names', { item: its.ids[0] })
    await its.press('declare-alone', { item: its.ids[0] })
    await over(its)
    // Whose term it ended is known from what was told first: Dan has it by now, and Ben has it no more.
    expect((await lookOver(site, its.code)).all).toEqual([expect.objectContaining({ isOther: false, spec: expect.objectContaining({ takesOffice: [expect.objectContaining({ account: 'eva' })], leavesOffice: [expect.objectContaining({ account: 'ben' })] }) })])
    await sendTellings(site)
    expect(sent().map(({ revision, takesOffice, leavesOffice }) => [revision, takesOffice[0]?.account, leavesOffice[0]?.account])).toEqual([[1, 'dan', 'ben'], [2, 'eva', 'ben']])
    expect(neighbors.holders.filter(({ position }) => position.id === 'secretary').map(({ account }) => account)).toEqual(['eva'])

    for (const _ of ['adjourned', 'step', 'elected']) await undo(site, its.code, ben, (await lastDone(TENANT, its.code))!.revision)
    await over(its)
    await sendTellings(site)
    expect(sent().at(-1)).toMatchObject({ revision: 3, takesOffice: [], leavesOffice: [] })
    expect(neighbors.holders.filter(({ position }) => position.id === 'secretary').map(({ account }) => account)).toEqual(['ben'])
  })

  it('ends a term again where whoever was elected says no, and then takes it after all', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    await tells(its)
    const candidate = (await now(its.code)).candidates[0].id
    for (const takes of ['no', 'yes']) {
      await its.press('takes-it', { candidate, takes })
      await tells(its)
    }
    expect(sent().map(({ revision, takesOffice, leavesOffice }) => [revision, takesOffice.map(({ account }: { account: string }) => account), leavesOffice.map(({ account }: { account: string }) => account)])).toEqual([[1, ['dan'], ['ben']], [2, [], []], [3, ['dan'], ['ben']]])
    // Whose term it was is nobody’s business but ours.
    expect(Object.keys(sent()[1]).sort()).toEqual(['leavesOffice', 'meeting', 'position', 'revision', 'takesOffice', 'uid'])
    expect(neighbors.holders.filter(({ position }) => position.id === 'secretary').map(({ account }) => account)).toEqual(['dan'])
  })

  it('waits while that service can’t be reached, and is not told twice where its answer never came', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    neighbors.instead = ({ path }) => (path === 'electionresults' ? { status: 503 } : undefined)
    await tells(its)
    expect((await tellingsOf(TENANT, its.code))[0]).toMatchObject({ state: 'waiting', attempts: 2, nextAt: expect.any(Date) })
    neighbors.instead = () => undefined
    // It did it, and nobody here heard that it had.
    neighbors.loses = ({ path }) => path === 'electionresults'
    await again()
    expect((await tellingsOf(TENANT, its.code))[0]).toMatchObject({ state: 'waiting', attempts: 3 })
    neighbors.loses = () => false
    await again()
    expect([(await tellingsOf(TENANT, its.code))[0].state, sent().map(({ revision }) => revision), neighbors.holders.filter(({ position }) => position.id === 'secretary').length]).toEqual(['told', [1, 1], 1])
  })

  it('is not taken where somebody has no account there, and is tried once more as it is', async () => {
    const its = await begun(secretary)
    await its.press('person', { name: 'Hugo B.', votes: 'yes', as: 'here' })
    await database.pool.query("update meetings_attendees set account = 'hugo' where name = 'Hugo B.'")
    await elects(its, its.ids[0], 'Hugo B.')
    await over(its)
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await tells(its)
    expect((await tellingsOf(TENANT, its.code))[0]).toMatchObject({ state: 'refused', problem: 'AccountNotHere', nextAt: null })
    // What is logged of it is nobody’s name.
    expect(JSON.stringify(said.mock.calls)).not.toMatch(/hugo/i)
    said.mockRestore()
    expect(toBeTold(await lookOver(site, its.code))).toHaveLength(1)
    neighbors.people = [...neighbors.people, { account: 'hugo', name: 'Hugo B.', roles: [], bodies: ['membership'] }]
    await tells(its)
    expect((await tellingsOf(TENANT, its.code))[0]).toMatchObject({ state: 'told', revision: 2, problem: null })
  })

  it('waits for an account of whoever is known only by name, and finds it once a member is called that', async () => {
    const its = await begun(secretary, directors)
    for (const name of ['Hugo B.', 'Grace T.']) await its.press('person', { name, votes: 'yes', as: 'here' })
    await elects(its, its.ids[0], 'Hugo B.')
    await elects(its, its.ids[1], 'Grace T.', 'Finn L.')
    await over(its)
    // One seat, and nobody follows yet: Ben goes on. Of the two directors one can be told.
    expect(toBeTold(await lookOver(site, its.code)).map(({ id }) => id)).toEqual([its.ids[1]])
    await tells(its)
    expect(sent()).toEqual([expect.objectContaining({ uid: its.ids[1], takesOffice: [expect.objectContaining({ account: 'finn' })], leavesOffice: [] })])
    neighbors.people = [...neighbors.people, { account: 'hugo', name: 'Hugo B.', roles: [], bodies: ['membership'] }, { account: 'grace', name: 'grace t.', roles: [], bodies: ['membership'] }]
    await tells(its)
    expect(sent().slice(1).map(({ uid, revision, takesOffice }) => [uid, revision, takesOffice.map(({ account }: { account: string }) => account)]).sort()).toEqual([[its.ids[0], 1, ['hugo']], [its.ids[1], 2, ['grace', 'finn']]].sort())
  })

  it('has a new committee, and who is not on it as they are no members there', async () => {
    const its = await begun(committee('created', { name: 'Compost Committee' }, 'eva', 'finn'), committee('left', { id: 'tool', name: 'Tool Committee' }, 'eva'))
    for (const id of its.ids) await adopts(its, id)
    await over(its)
    neighbors.people = neighbors.people.filter(({ account }) => account !== 'finn')
    await tells(its)
    expect(sent()).toEqual([expect.objectContaining({ committee: { name: 'Compost Committee' }, created: true, joined: ['eva', 'finn'], left: [] }), expect.objectContaining({ committee: { id: 'tool', name: 'Tool Committee' }, joined: [], left: ['eva'] })])
    expect(sent()[1]).not.toHaveProperty('created')
    const [created] = (await tellingsOf(TENANT, its.code)).filter(({ id }) => id === its.ids[0])
    expect([created.state, notMembersOf(created)]).toEqual(['told', ['finn']])
    expect(neighbors.people.find(({ account }) => account === 'eva')!.bodies).toEqual(['membership', 'committee:compost'])
    expect(created.message).toBeNull()
  })

  it('has what Members says about it though it was taken: that nobody is left who can let people in', async () => {
    const its = await begun(committee('left', { id: 'tool', name: 'Tool Committee' }, 'eva'))
    await adopts(its, its.ids[0])
    await over(its)
    neighbors.does.leavesNobody = true
    await tells(its)
    neighbors.does.leavesNobody = false
    const [told] = await tellingsOf(TENANT, its.code)
    expect([told.state, told.message]).toEqual(['told', 'Nobody can let new members in now. Give somebody a position in the id service.'])
  })

  it('has who gave a position up, which nobody votes on, and who fills it', async () => {
    const [gone, filled] = [{ what: 'office' as const, position: { id: 'treasurer', title: 'Treasurer' }, how: 'resigned' as const, who: ['cleo'] }, { what: 'office' as const, position: { id: 'treasurer', title: 'Treasurer' }, how: 'filled' as const, who: ['eva'], until: '2027-06-30' }]
    const its = await begun({ title: 'Cleo steps down', mover: 'cleo', effect: gone }, { title: 'A treasurer until June', motion: 'Eva S. be the treasurer until June 30.', mover: 'dan', effect: filled })
    await its.press('step', { step: `item:${its.ids[0]}` })
    await its.press('heard', { item: its.ids[0] })
    await adopts(its, its.ids[1])
    await over(its)
    await tells(its)
    expect(sent().map(({ takesOffice, leavesOffice }) => [takesOffice, leavesOffice])).toEqual([
      [[], [{ account: 'cleo', how: 'Resigned' }]],
      [[{ account: 'eva', how: 'Filled', from: TODAY(), until: '2027-06-30' }], []],
    ])
  })

  it('can still be told once the minutes are approved, where nothing was', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    await database.pool.query("insert into meetings_minutes (tenant, meeting, approved_at, approved_by) values ($1, $2, now(), 'k7m2qp')", [TENANT, its.code])
    const looked = await lookOver(site, its.code)
    expect([looked.isApproved, toBeTold(looked).map(({ id }) => id)]).toEqual([true, its.ids])
    await tells(its)
    expect(sent()).toMatchObject([{ revision: 1, takesOffice: [{ account: 'dan' }], leavesOffice: [{ account: 'ben' }] }])
    expect(toBeTold(await lookOver(site, its.code))).toEqual([])
  })

  it('ends nobody’s term where who holds it can’t be asked, and says so', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    neighbors.instead = ({ path }) => (path === 'positionreviews' ? { status: 503 } : undefined)
    const { all, isUnread } = await lookOver(site, its.code)
    expect([isUnread, (all[0].spec as Extract<ToldSpec, { what: 'position' }>).leavesOffice]).toEqual([true, []])
  })

  it('ends the terms of several who hold one position only where they are over by then', async () => {
    const holds = (account: string, until?: string) => ({ account, position: { id: 'director', title: 'Director' }, from: '2026-01-13', ...(until ? { until } : {}) })
    neighbors.holders = [...HOLDERS, holds('cleo', addDays(TODAY(), 20)), holds('ana', addDays(TODAY(), 200)), holds('ben')]
    const its = await begun(directors)
    await elects(its, its.ids[0], 'Dan W.', 'Finn L.')
    await over(its)
    expect((await lookOver(site, its.code)).all[0].spec).toMatchObject({ takesOffice: [{ account: 'dan' }, { account: 'finn' }], leavesOffice: [{ account: 'cleo', how: 'term-over' }] })
  })
})

describe('whoever is nominated', () => {
  it('is asked by email and on their first page, and says what they like', async () => {
    const its = await planned(secretary)
    await nominateFrom(acting(eva) as never, its.code, its.ids[0], 'Dan W.')
    expect(await askedOf(TENANT, 'dan')).toEqual([{ candidate: expect.any(String), election: its.ids[0], position: 'Secretary', code: its.code, by: 'eva', byName: null, isElected: false }])
    expect(await asked()).toEqual([{ sub: 'dan', about: expect.objectContaining({ what: 'nominated' }) }])
    // Named by somebody else as well they are asked once.
    await nominateFrom(acting(finn) as never, its.code, its.ids[0], 'dan w.')
    expect(await asked()).toHaveLength(1)
    const [{ candidate }] = await askedOf(TENANT, 'dan')
    for (const who of [eva, ana]) await expect(answerFrom(acting(who) as never, its.code, candidate, 'yes')).rejects.toThrow(why('not-yours'))
    expect(await standingIn(await db(), TENANT, its.ids)).toEqual(new Map())
    await answerFrom(acting(dan) as never, its.code, candidate, 'yes')
    await sayFrom(acting(dan) as never, its.code, candidate, 'I write fast.')
    expect([await askedOf(TENANT, 'dan'), await standingIn(await db(), TENANT, its.ids), (await now(its.code)).candidates[0].words]).toEqual([[], new Map([[its.ids[0], ['Dan W.']]]), 'I write fast.'])
    await answerFrom(acting(dan) as never, its.code, candidate, 'no')
    expect(await standingIn(await db(), TENANT, its.ids)).toEqual(new Map())
  })

  it('is asked nothing where they stand themselves, and nobody without a vote names anybody', async () => {
    const its = await planned(secretary)
    await nominateFrom(acting(finn) as never, its.code, its.ids[0])
    expect([(await now(its.code)).candidates, await asked()]).toMatchObject([[{ account: 'finn', by: 'finn', accepts: 'yes' }], []])
    await database.pool.query("update meetings_attendees set votes = false where account = 'dan'")
    await expect(nominateFrom(acting(dan) as never, its.code, its.ids[0], 'Eva S.')).rejects.toThrow(why('no-vote'))
  })

  it('stands at the next meeting too where this one never came to it, or left a seat open', async () => {
    const its = await begun(secretary, directors)
    // The next one is scheduled already, and has what is left added; one that is scheduled later begins with it.
    const next = await scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(TODAY(), 30), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await nominateFrom(acting(eva) as never, its.code, its.ids[0], 'Dan W.')
    await nominateFrom(acting(finn) as never, its.code, its.ids[0])
    await sayFrom(acting(finn) as never, its.code, (await now(its.code)).candidates.find(({ account }) => account === 'finn')!.id, 'I write fast.')
    await answerFrom(acting(dan) as never, its.code, (await now(its.code)).candidates.find(({ account }) => account === 'dan')!.id, 'no')
    await elects(its, its.ids[1], 'Eva S.')
    await over(its)
    for (const code of [next, (await planned()).code]) {
      const { elections, candidates } = await now(code)
      const [first, second] = ['secretary', 'director'].map((position) => elections.find((one) => one.position === position)!)
      expect([second.seats, candidates.map(({ election, account, accepts, words }) => [election, account, accepts, words])]).toEqual([1, [[first.id, 'finn', 'yes', 'I write fast.']]])
    }
  })

  it('and elected while they were away is asked whether they take it, also after the meeting', async () => {
    const its = await inSession(await planned(secretary))
    await its.press('mark', { person: its.now.attendees.find(({ account }) => account === 'dan')!.id, as: 'absent' })
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    expect(await askedOf(TENANT, 'dan')).toMatchObject([{ isElected: true, position: 'Secretary' }])
    expect(toBeTold(await lookOver(site, its.code))).toEqual([])
    const [{ candidate }] = await askedOf(TENANT, 'dan')
    await expect(takeFrom(acting(eva) as never, its.code, candidate, 'yes')).rejects.toThrow(why('not-yours'))
    await takeFrom(acting(dan) as never, its.code, candidate, 'yes')
    await expect(takeFrom(acting(dan) as never, its.code, candidate, 'no')).rejects.toThrow(why('not-pending'))
    expect([await askedOf(TENANT, 'dan'), toBeTold(await lookOver(site, its.code)).length]).toEqual([[], 1])
  })
})
