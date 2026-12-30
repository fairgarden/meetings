import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { lookOver, sendTellings, toBeTold, untoldOf } from '@fairgarden/meetings/lib/ballots/telling'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import { db } from '@fairgarden/meetings/lib/db'
import { decisionsIn, type Way } from '@fairgarden/meetings/lib/decisions/reading'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { lookAgain, sendDecisions } from '@fairgarden/meetings/lib/decisions/telling'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { lastDone } from '@fairgarden/meetings/lib/live/holding'
import { standsThere, tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { datesOf, meetingAt } from '@fairgarden/meetings/lib/meetings'
import { putMotionRight, type MotionPutRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { ways } from '@fairgarden/meetings/lib/schema'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, useMeetings, type Meeting } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What the other apps were last told is what the record says in the end: also after something was undone, put right, or taken back. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const { database, neighbors, siteOf, begun, noticed, counted, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const told = (path = /^decisions$/) => neighbors.kept.filter((one) => path.test(one.path) && one.method === 'POST' && (one.body!.spec.vote || !/^decisions$/.test(one.path))).map(({ body }) => body!.spec)
const WORDS = 'the dues be $30 a year.'
const setting = async () => (await settingsOf(site)).find(({ name }) => name === 'dues/amount')!
/** That the dues be so much: what procedure is told of once it is adopted. */
const dues = async (): Promise<Partial<Written>> => ({ title: 'Dues', mover: 'dan', motion: WORDS, changes: [{ what: 'setting', setting: await setting(), value: { is: 30, says: '$30' } }] })
const duesInBlanks = async (): Promise<Partial<Written>> => ({
  mover: 'dan',
  filled: { from: 'dues', words: 'the dues be [how much] a year.', blanks: [{ name: 'how much', kind: 'money', canWait: true, is: { money: 30, currency: 'USD' }, waits: null }], changes: [{ what: 'setting', setting: await setting(), value: { blank: 'how much' } }] } as Filled,
})
const up = async ({ press }: Pick<Meeting, 'press'>, item: string) => {
  await press('step', { step: `item:${item}` })
  const { id } = topOf((await press('put', { item })).motions)!
  await press('second', { motion: id })
  return id
}
const over = async ({ press }: Pick<Meeting, 'press'>) => {
  await press('step', { step: 'adjourn' })
  await press('adjourn')
  await sendDecisions(site)
}
const wayOf = async (item: string): Promise<Way> => (await (await db()).select().from(ways).where(eq(ways.item, item)))[0]
const stands = async (code: string) => (await decisionsIn(site, [(await meetingAt(TENANT, code))!], 'en')).map(({ stands }) => stands)
const startedBefore = (code: string, how: string) => database.pool.query('update meetings_meetings set starts_at = starts_at - $2::interval, ends_at = ends_at - $2::interval, started_at = started_at - $2::interval where code = $1', [code, how])
const aWeekAgo = (code: string) => startedBefore(code, '7 days')

describe('how it was voted on is never made up', () => {
  const right = (code: string, motion: string, is: MotionPutRight) => putRight(site, code, ben, { of: `motion:${motion}`, about: 'Dues', why: 'It was adopted.' }, (held, doing) => putMotionRight(held, motion, is, doing))

  it('is asked of whoever writes down that something was adopted that no vote is known of', async () => {
    const its = await begun(await dues())
    const motion = await up(its, its.ids[0])
    await its.press('withdraw', { motion })
    await over(its)
    const adopted = { text: WORDS, outcome: 'adopted', count: null } as const
    await expect(right(its.code, motion, adopted)).rejects.toThrow(why('needs-how'))
    await right(its.code, motion, { ...adopted, method: 'hands' })
    await sendDecisions(site)
    expect(told().map(({ vote }) => vote)).toEqual([{ method: 'hands', adopted: true, present: 6, entitled: 6 }])
  })

  it('and until it is known nobody else is told, and the decision says what is missing', async () => {
    const its = await begun(await dues())
    const motion = await up(its, its.ids[0])
    await its.press('put-to-vote', { motion, method: 'voice' })
    await its.press('decide', { motion, adopted: 'yes' })
    await database.pool.query('update meetings_motions set method = null where id = $1', [motion])
    await over(its)
    expect([told(), await stands(its.code)]).toEqual([[], ['unsaid']])
    // What came of it stays as it was: what is other is how they voted.
    await right(its.code, motion, { text: WORDS, outcome: 'adopted', count: null, method: 'standing' })
    await sendDecisions(site)
    expect([told().map(({ vote }) => vote.method), await stands(its.code)]).toEqual([['standing'], ['officer']])
  })

  it('nor of a count that nobody has the numbers of', async () => {
    const its = await begun(await dues())
    await counted(its, its.ids[0], ['5', '1'])
    await database.pool.query('update meetings_motions set "for" = null, against = null')
    await over(its)
    expect([told(), await stands(its.code)]).toEqual([[], ['unsaid']])
  })

  it('nor of a correction that was voted in', async () => {
    const its = await begun(await duesInBlanks())
    await counted(its, its.ids[0], ['5', '1'])
    await aWeekAgo(its.code)
    await overAndSent(its)
    await sendDecisions(site)
    neighbors.decides.putIntoForce((await wayOf(its.ids[0])).id)
    const next = await approving(its.code)
    const { id: which } = await next.correct((await now(its.code)).motions[0].id, { mover: 'Dan W.', words: 'the dues be $35 a year.', for: '5', against: '1', outcome: 'adopted' })
    await expect(next.press('settled', { item: next.item, which, end: 'voted' })).rejects.toThrow(NotTaken)
    await next.press('settled', { item: next.item, which, end: 'voted', method: 'standing' })
    await next.approve()
    await next.over()
    await next.anHourLater()
    await sendDecisions(site)
    expect(told().at(-1)).toMatchObject({ applies: { value: 35 }, corrected: { vote: { method: 'standing', adopted: true } } })
  })
})

describe('a vote on a draft', () => {
  const PLOTS: Partial<Written> = { kind: 'amendment', title: 'Plot sizes', draft: 'plot-sizes' }
  const votes = () => told(/\/votes$/).map(({ revision, taken, inFavor, against }) => [revision, taken ?? true, inFavor, against])
  const undoLast = async (its: Meeting) => its.press('undo', { revision: String((await lastDone(TENANT, its.code))!.revision) })
  const voted = async () => {
    const its = await noticed(PLOTS)
    await counted(its, its.ids[0], ['5', '1'])
    await tellVotes(site, its.code)
    expect(votes()).toEqual([[1, true, 5, 1]])
    return { ...its, motion: (await now(its.code)).motions[0].id }
  }

  it('is taken back there where it is undone, also once nothing is left of the motion, and is told anew where they vote again', async () => {
    const its = await voted()
    await undoLast(its)
    await tellVotes(site, its.code)
    await tellVotes(site, its.code)
    expect(votes().slice(1)).toEqual([[2, false, 0, 0]])
    // Back to before anybody had moved it.
    for (const _ of ['put to the vote', 'seconded', 'moved']) await undoLast(its)
    expect((await now(its.code)).motions).toEqual([])
    await tellVotes(site, its.code)
    expect(votes()).toHaveLength(2)
    await counted(its, its.ids[0], ['4', '2'])
    await tellVotes(site, its.code)
    expect(votes().slice(2)).toEqual([[3, true, 4, 2]])
    expect((await now(its.code)).motions[0].procedure).toMatchObject({ isTold: true, ready: true })
  })

  it('is taken back where nobody was told of anything since, and the motion is gone', async () => {
    const its = await voted()
    for (const _ of ['decided', 'put to the vote', 'seconded', 'moved']) await undoLast(its)
    await tellVotes(site, its.code)
    expect(votes()).toEqual([[1, true, 5, 1], [2, false, 0, 0]])
  })

  it('that never got there is taken back all the same, once procedure can be reached', async () => {
    const its = await noticed(PLOTS)
    await counted(its, its.ids[0], ['5', '1'])
    neighbors.loses = ({ path }) => /votes$/.test(path)
    await tellVotes(site, its.code)
    neighbors.loses = () => false
    await undoLast(its)
    await tellVotes(site, its.code)
    expect(votes()).toEqual([[1, true, 5, 1], [2, false, 0, 0]])
  })

  it('stays there where it is in force by then, and whoever keeps the meeting is told that', async () => {
    const its = await voted()
    neighbors.drafts.get('plot-sizes')!.state = 'adopted'
    await undoLast(its)
    await its.press('stop-vote', { motion: its.motion })
    await its.press('withdraw', { motion: its.motion })
    await tellVotes(site, its.code)
    expect(await standsThere(TENANT, its.code)).toEqual([its.ids[0]])
    // Voted on again as it was it is so here too.
    await its.press('undo', { revision: String((await lastDone(TENANT, its.code))!.revision) })
    expect(await standsThere(TENANT, its.code)).toEqual([its.ids[0]])
  })

  it('is taken back while the draft is only on its way there', async () => {
    const its = await voted()
    neighbors.drafts.get('plot-sizes')!.state = 'approved'
    await undoLast(its)
    await tellVotes(site, its.code)
    expect([votes().at(-1), await standsThere(TENANT, its.code)]).toEqual([[2, false, 0, 0], []])
    expect(neighbors.drafts.get('plot-sizes')!.state).toBe('review')
  })

  it.each([['a week later', '7 days'], ['the same day', '2 hours']])('counts no more once another meeting voted on the same draft %s, and does again where that was none after all', async (_, before) => {
    const its = await noticed(PLOTS)
    await startedBefore(its.code, before)
    await counted(its, its.ids[0], ['5', '1'])
    await over(its)
    await tellVotes(site, its.code)
    const said = async (code: string) => (await now(code)).motions[0].procedure
    expect(await said(its.code)).toMatchObject({ counts: true, ready: true })

    const next = await noticed(PLOTS)
    await counted(next, next.ids[0], ['4', '2'])
    await tellVotes(site, next.code)
    const minutes = `${SITE_URL}/${next.code}/minutes`
    // Which of the two counts is known at both, though nobody has looked at the first since.
    expect(await said(next.code)).toMatchObject({ counts: true, ready: true })
    expect(await said(its.code)).toMatchObject({ isTold: true, counts: false, instead: { minutes } })
    await lookAgain(site, [await wayOf(its.ids[0])])
    expect(await stands(its.code)).toEqual(['replaced'])

    await undoLast(next)
    await tellVotes(site, next.code)
    expect(await said(its.code)).toMatchObject({ isTold: true, counts: true })
    expect((await said(its.code))!.instead).toBeUndefined()
    await lookAgain(site, [await wayOf(its.ids[0])])
    expect(await stands(its.code)).toEqual(['officer'])
  })

  it('is one that was taken back where procedure says so of a later telling', async () => {
    const its = await noticed(PLOTS)
    await counted(its, its.ids[0], ['5', '1'])
    // From before this service was set up anew: they had it under a higher number, and it was taken back.
    neighbors.votes.set(`plot-sizes ${its.code}`, { revision: 7, taken: false })
    await tellVotes(site, its.code)
    await tellVotes(site, its.code)
    expect(votes()).toEqual([[1, true, 5, 1], [8, true, 5, 1]])
  })

  it('is of the day the meeting was held on, whenever that was to be', async () => {
    const its = await noticed(PLOTS)
    await counted(its, its.ids[0], ['5', '1'])
    await database.pool.query("update meetings_meetings set started_at = '2027-03-09T23:30:00Z' where code = $1", [its.code])
    await tellVotes(site, its.code)
    expect(told(/\/votes$/)[0]).toMatchObject({ heldOn: '2027-03-09', meeting: { id: its.code, startedAt: '2027-03-09T23:30:00.000Z' } })
    expect((await datesOf(TENANT, [its.code])).get(its.code)).toEqual({ at: new Date('2027-03-09T23:30:00Z') })
  })
})

describe('an approval that is taken back', () => {
  const values = () => told().map(({ revision, applies, vote, corrected }) => [revision, applies.value, vote.inFavor, corrected ? 'corrected' : null])
  const approvals = () => told(/^decisions\/.*\/approval$/)
  /** Undo the last of a meeting, up to and with that. */
  const undoTo = async (code: string, press: Meeting['press'], what: string) => {
    for (;;) {
      const last = (await lastDone(TENANT, code))!
      await press('undo', { revision: String(last.revision) })
      if (last.what === what) return
    }
  }
  /** The dues, 5 to 1 a week ago, in force since. */
  const decided = async () => {
    const its = await begun(await duesInBlanks())
    await counted(its, its.ids[0], ['5', '1'])
    await aWeekAgo(its.code)
    await overAndSent(its)
    await sendDecisions(site)
    neighbors.decides.putIntoForce((await wayOf(its.ids[0])).id)
    return { ...its, motion: (await now(its.code)).motions[0].id }
  }

  it('is told to nobody while it can be, and neither is what was put right by it', async () => {
    const its = await decided()
    const next = await approving(its.code)
    await next.correct(its.motion, { mover: 'Dan W.', words: 'the dues be $35 a year.', for: '5', against: '1', outcome: 'adopted' })
    await next.approve()
    await next.over()
    await sendDecisions(site)
    expect([values(), approvals()]).toEqual([[[1, 30, 5, null]], []])
    // An hour later nobody can.
    await next.anHourLater()
    await sendDecisions(site)
    expect([values(), approvals()]).toEqual([[[1, 30, 5, null], [2, 35, 5, 'corrected']], [expect.objectContaining({ revision: 1 })]])
  })

  it('leaves nothing told that is not so any more', async () => {
    const its = await decided()
    const next = await approving(its.code)
    await next.correct(its.motion, { mover: 'Dan W.', words: 'the dues be $35 a year.', for: '4', against: '2', outcome: 'adopted' })
    await next.approve()
    await next.over()
    await sendDecisions(site)
    await undoTo(next.code, next.press, 'minutes')
    expect((await now(its.code)).motions[0].for).toBe(5)
    await next.over()
    await next.anHourLater()
    await sendDecisions(site)
    expect([values(), approvals()]).toEqual([[[1, 30, 5, null]], []])
    const way = await wayOf(its.ids[0])
    expect([way.does, way.corrected, way.isApprovalTold]).toMatchObject([{ value: { is: 30 } }, null, false])
  })
})

describe('who was elected', () => {
  const results = () => told(/results$/).map(({ revision, takesOffice, joined }) => [revision, (takesOffice?.map(({ account }: { account: string }) => account) ?? joined) as string[]])
  const secretary = election({ id: 'secretary', title: 'Secretary' })
  const elects = async ({ press }: Pick<Meeting, 'press'>, item: string, name: string) => {
    await press('step', { step: `item:${item}` })
    await press('ask-names', { item })
    const { candidates } = await press('nominate', { item, candidate: name })
    await press('stands', { candidate: candidates.at(-1)!.id })
    await press('close-names', { item })
    await press('declare-alone', { item })
  }
  const tells = async ({ code, press }: Pick<Meeting, 'code' | 'press'>) => {
    await press('tell', { seen: (await lookOver(site, code)).digest })
    await sendTellings(site)
  }
  const undoLast = async (its: Meeting) => its.press('undo', { revision: String((await lastDone(TENANT, its.code))!.revision) })

  it('is told again by itself once the meeting went on and somebody else was', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    await tells(its)
    for (const _ of ['adjourned', 'step', 'elected']) await undoLast(its)
    // While it goes on nobody knows yet how it ends.
    await sendTellings(site)
    expect(results()).toEqual([[1, ['dan']]])
    await its.press('ask-names', { item: its.ids[0] })
    await its.press('stand-down', { candidate: (await now(its.code)).candidates[0].id })
    await its.press('nominate', { item: its.ids[0], candidate: 'Eva S.' })
    await its.press('close-names', { item: its.ids[0] })
    await its.press('declare-alone', { item: its.ids[0] })
    await over(its)
    await sendTellings(site)
    expect(results()).toEqual([[1, ['dan']], [2, ['eva']]])
  })

  it('is taken back by itself where they don’t take it after all, and where that is undone', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await over(its)
    await tells(its)
    await its.press('takes-it', { candidate: (await now(its.code)).candidates[0].id, takes: 'no' })
    await sendTellings(site)
    await undoLast(its)
    await sendTellings(site)
    expect(results()).toEqual([[1, ['dan']], [2, []], [3, ['dan']]])
  })

  it('is told with the approval at the latest, where nobody had it told before', async () => {
    const its = await begun(secretary, { title: 'Finn joins', mover: 'dan', motion: 'Finn L. be on the Tool Committee.', effect: { what: 'committee', committee: { id: 'tool', name: 'Tool Committee' }, how: 'joined', who: ['finn'] } })
    await elects(its, its.ids[0], 'Dan W.')
    await counted(its, its.ids[1], ['6', '0'])
    await aWeekAgo(its.code)
    await overAndSent(its)
    const next = await approving(its.code)
    // Whoever keeps the meeting reads that before anybody approves them.
    expect(await untoldOf(site, its.code)).toEqual(['Secretary', 'Tool Committee'])
    await next.approve()
    await sendTellings(site)
    expect(results()).toEqual([])
    await next.over()
    await sendTellings(site)
    expect(results()).toEqual([[1, ['dan']], [1, ['finn']]])
  })

  it('keeps the button where it couldn’t be told with the approval, and is told by that', async () => {
    const its = await begun(secretary)
    await elects(its, its.ids[0], 'Dan W.')
    await aWeekAgo(its.code)
    await overAndSent(its)
    const next = await approving(its.code)
    await next.approve()
    neighbors.instead = ({ path }) => (path === 'positionreviews' ? { status: 503 } : undefined)
    await next.over()
    await sendTellings(site)
    neighbors.instead = () => undefined
    // Whose term is over by it was not known.
    expect(results()).toEqual([])
    expect(toBeTold(await lookOver(site, its.code))).toHaveLength(1)
    await tells(its)
    expect(told(/results$/)).toMatchObject([{ takesOffice: [{ account: 'dan' }], leavesOffice: [{ account: 'ben' }] }])
  })
})
