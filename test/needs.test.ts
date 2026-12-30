import { beforeAll, describe, expect, it, vi } from 'vitest'
import { addFile } from '@fairgarden/meetings/lib/agenda'
import { cast } from '@fairgarden/meetings/lib/ballots/casting'
import { tieTo, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { lastDone } from '@fairgarden/meetings/lib/live/holding'
import type { Site } from '@fairgarden/meetings/lib/site'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import { atOnce, isServer } from './helpers/database'
import { election, formOf, useMeetings, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What has to be true for a deed is asked while the meeting is held, whoever presses what, and from whichever window. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const { database, siteOf, acting, begun, approving, overAndSent, counted, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
/** What came of it: `done`, or why not. */
const tried = async (what: Promise<unknown>): Promise<unknown> =>
  what.then(
    () => 'done',
    (error: unknown) => {
      if (error instanceof NotDone) return error.why
      if (error instanceof NotTaken) return error.says
      throw error
    }
  )
const personOf = async (code: string, account: string) => (await now(code)).attendees.find((one) => one.account === account)!.id
const leave = async ({ code, press }: Pick<Meeting, 'code' | 'press'>, many: number) => {
  for (const { id } of (await now(code)).attendees.slice(0, many)) await press('mark', { person: id, as: 'left' })
}
/** Benches, moved and seconded. */
const moved = async () => {
  const one = await begun(benches)
  await one.press('step', { step: `item:${one.ids[0]}` })
  const motion = topOf((await one.press('put', { item: one.ids[0] })).motions)!.id
  await one.press('second', { motion })
  return { ...one, motion }
}
const onBallot = async (method = 'own-devices', more: Record<string, string> = {}) => {
  const one = await moved()
  const held = await one.press('open-ballot', { method, ...more })
  return { ...one, ballot: held.ballots.at(-1)!.id }
}
const PAPER = { 'teller-1': 'Ana R.', 'teller-2': 'Ben O.' }

describe('while a vote is on', () => {
  const those: [string, Record<string, string>][] = [
    ['withdraw', {}],
    ['no-second', {}],
    ['say', { words: 'the organization have nine benches.' }],
    ['bylaws', { is: 'yes' }],
    ['adjourn', {}],
    ['put-to-vote', { method: 'voice' }],
  ]
  it.each(those)('nothing of it changes by ballot: %s', async (does, says) => {
    const { code, press, motion } = await onBallot()
    expect(await tried(press(does, { motion, ...says }))).toBe('ballot-open')
    const [is] = (await now(code)).motions
    expect(is).toMatchObject({ state: 'voting', words: benches.motion, bylaws: false })
  })
  it.each(those)('nor by voice: %s', async (does, says) => {
    const { code, press, motion } = await moved()
    await press('put-to-vote', { motion, method: 'voice' })
    expect(await tried(press(does, { motion, ...says }))).toBe('vote-on')
    expect((await now(code)).motions[0]).toMatchObject({ state: 'voting', words: benches.motion })
    // Back in discussion they can.
    await press('stop-vote', { motion })
    if (does !== 'no-second') expect(await tried(press(does, { motion, ...says }))).toBe('done')
  })
  it('nor does what it changes once it is adopted, or its document', async () => {
    const { code, press, motion, ids } = await moved()
    await press('put-to-vote', { motion, method: 'voice' })
    expect(await tried(tieTo({ ...acting(), code, form: formOf({}) } as Press, ids[0], () => []))).toBe('vote-on')
    await database.pool.query(`update meetings_motions set filled = '{"from":"project","version":1,"says":[],"blanks":[],"document":{"name":"Plan","file":null}}' where id = $1`, [motion])
    await database.pool.query(`update meetings_items set filled = '{"from":"project","version":1,"says":[],"blanks":[],"document":{"name":"Plan","file":null}}' where id = $1`, [ids[0]])
    expect(await tried(addFile(site, ben, ids[0], { name: 'plan.pdf', bytes: Buffer.from('%PDF-1.7'), isDocument: true }))).toBe('vote-on')
  })
  it('a ballot whose motion is gone can be dropped, and the meeting goes on', async () => {
    const { code, press, motion, ballot } = await onBallot()
    // As one could be that was withdrawn in the meantime.
    await database.pool.query("update meetings_motions set state = 'withdrawn', outcome = 'withdrawn' where id = $1", [motion])
    await press('drop-ballot', { ballot, why: 'It was withdrawn.' })
    await press('adjourn')
    expect((await now(code)).meeting.state).toBe('adjourned')
  })
  it('and what was done before the ballot can’t be taken back', async () => {
    const { code, press } = await onBallot()
    const { revision } = (await lastDone(TENANT, code))!
    expect(await tried(press('undo', { revision: String(revision) }))).toBe('ballot-open')
  })
})

describe('without a vote on', () => {
  it('nothing is decided', async () => {
    const { code, press, motion } = await moved()
    expect(await tried(press('decide', { motion, adopted: 'yes' }))).toBe('no-vote-on')
    expect((await now(code)).motions[0]).toMatchObject({ state: 'pending', outcome: null })
  })
  it('but what is the chair’s to say, or anybody’s to have', async () => {
    const { code, press, motion } = await moved()
    const { makeIt } = await import('@fairgarden/meetings/lib/live/deeds')
    const by = { ...acting(), code, form: formOf({}) } as Press
    const order = topOf((await makeIt(by, { kind: 'point-of-order', words: 'The motion is out of order.' })).motions)!
    await press('decide', { motion: order.id, adopted: 'yes', ruling: 'It is.' })
    expect((await now(code)).motions.find(({ id }) => id === order.id)).toMatchObject({ outcome: 'adopted', method: null })
    expect(topOf((await now(code)).motions)?.id).toBe(motion)
  })
})

describe('without enough people', () => {
  it('nothing is moved, voted on, or approved', async () => {
    const one = await begun(benches, { title: 'A gate', motion: 'the organization have a gate.' })
    const { code, press, ids } = one
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    await press('second', { motion })
    await leave(one, 4)
    expect(await tried(press('put-to-vote', { motion, method: 'voice' }))).toBe('no-quorum')
    expect(await tried(press('open-ballot', { method: 'own-devices' }))).toBe('no-quorum')
    expect(await tried(press('approve-agenda'))).toBe('no-quorum')
    await press('withdraw', { motion })
    await press('step', { step: `item:${ids[1]}` })
    expect(await tried(press('put', { item: ids[1] }))).toBe('not-now:no-quorum')
    await press('adjourn')
    expect((await now(code)).meeting.state).toBe('adjourned')
  })
  it('nothing comes of a vote that some of them went away from', async () => {
    const one = await moved()
    await one.press('put-to-vote', { motion: one.motion, method: 'voice' })
    await leave(one, 4)
    expect(await tried(one.press('decide', { motion: one.motion, adopted: 'yes' }))).toBe('no-quorum')
    await one.press('stop-vote', { motion: one.motion })
    await one.press('adjourn')
  })
  it('whoever voted, and went home before the chair said what came of it, was here for it', async () => {
    const one = await onBallot()
    const { attendees } = await now(one.code)
    for (const { id } of attendees) await cast(site, one.code, one.ballot, { person: id, how: 'own', picks: { choices: ['yes'], written: [] } })
    await one.press('close-ballot', { ballot: one.ballot })
    await leave(one, 4)
    await one.press('declare-ballot', { ballot: one.ballot, adopted: 'yes' })
    expect((await now(one.code)).motions[0].outcome).toBe('adopted')
  })
  it('nor of one that they left without voting', async () => {
    const one = await onBallot()
    const { attendees } = await now(one.code)
    for (const { id } of attendees.slice(-2)) await cast(site, one.code, one.ballot, { person: id, how: 'own', picks: { choices: ['yes'], written: [] } })
    await leave(one, 4)
    await one.press('close-ballot', { ballot: one.ballot })
    expect(await tried(one.press('declare-ballot', { ballot: one.ballot, adopted: 'yes' }))).toBe('no-quorum')
    await one.press('drop-ballot', { ballot: one.ballot, why: 'Too few were left.' })
    await one.press('adjourn')
  })
  it('the only one who stands is not elected', async () => {
    const one = await begun(election({ id: 'secretary', title: 'Secretary' }))
    const { code, press, ids } = one
    await press('step', { step: `item:${ids[0]}` })
    await press('ask-names', { item: ids[0] })
    await press('nominate', { item: ids[0], candidate: 'Dan W.' })
    await press('close-names', { item: ids[0] })
    await leave(one, 4)
    expect(await tried(press('declare-alone', { item: ids[0] }))).toBe('no-quorum')
    expect(await tried(press('ask-names', { item: ids[0] }))).toBe('no-quorum')
    expect((await now(code)).candidates[0].round).toBeNull()
  })
  it('the minutes are not approved, and what is wrong with them is not settled', async () => {
    const first = await begun(benches)
    await counted(first, first.ids[0], ['5', '1'])
    await overAndSent(first)
    const next = await approving(first.code)
    const { id } = await next.correct('else', { correction: 'It was warm.' })
    await leave(next, 4)
    expect(await tried(next.press('settled', { item: next.item, which: id, end: 'agreed' }))).toBe('no-quorum')
    expect(await tried(next.press('approve-minutes', { item: next.item }))).toBe('no-quorum')
  })
})

describe('once the minutes are approved', () => {
  it('no correction of them is settled, changed, taken away, or added', async () => {
    const first = await begun(benches)
    await counted(first, first.ids[0], ['5', '1'])
    await overAndSent(first)
    const next = await approving(first.code)
    const { id: which } = await next.correct('else', { correction: 'It was warm.' })
    await next.approve()
    const [was] = await next.corrections()
    const { item } = next
    expect(await tried(next.press('settled', { item, which, end: 'rejected' }))).toBe('minutes-approved')
    expect(await tried(next.press('settled', { item, which, end: 'open' }))).toBe('minutes-approved')
    expect(await tried(next.press('recorrect', { item, which, correction: 'It was cold.' }))).toBe('minutes-approved')
    expect(await tried(next.press('uncorrect', { item, which }))).toBe('minutes-approved')
    expect(await tried(next.correct('else', { correction: 'It rained.' }))).toBe('minutes-approved')
    expect(await next.corrections()).toEqual([was])
  })
})

/** These need two sessions. */
describe.runIf(isServer)('two who press at once', () => {
  it('a count of slips is put right as the chair declares: they see it, and declare again', async () => {
    const { code, press, ballot } = await onBallot('paper', PAPER)
    await press('count-ballot', { ballot, ballots: '6', 'votes-yes': '4', 'votes-no': '2' })
    const said = await atOnce(database, code, [() => tried(press('count-ballot', { ballot, ballots: '6', 'votes-yes': '2', 'votes-no': '4' })), () => tried(press('declare-ballot', { ballot, adopted: 'yes' }))])
    expect(said).toEqual(['done', 'counts-changed'])
    expect((await now(code)).motions[0]).toMatchObject({ state: 'voting', outcome: null })
    await press('declare-ballot', { ballot, adopted: 'no' })
    expect((await now(code)).motions[0]).toMatchObject({ outcome: 'lost', for: 2, against: 4 })
  })
  it('nor is somebody else elected by it', async () => {
    const { code, press, ids } = await begun(election({ id: 'secretary', title: 'Secretary' }))
    await press('step', { step: `item:${ids[0]}` })
    await press('ask-names', { item: ids[0] })
    for (const candidate of ['Dan W.', 'Eva S.']) await press('nominate', { item: ids[0], candidate })
    await press('close-names', { item: ids[0] })
    const held = await press('open-ballot', { method: 'paper', 'teller-1': 'Ana R.', 'teller-2': 'Ben O.' })
    const [dan, eva] = held.candidates.map(({ id }) => id)
    const { id: ballot } = held.ballots[0]
    await press('count-ballot', { ballot, ballots: '6', [`votes-${dan}`]: '4', [`votes-${eva}`]: '2' })
    const said = await atOnce(database, code, [() => tried(press('count-ballot', { ballot, ballots: '6', [`votes-${dan}`]: '2', [`votes-${eva}`]: '4' })), () => tried(press('declare-ballot', { ballot }))])
    expect(said).toEqual(['done', 'counts-changed'])
    await press('declare-ballot', { ballot })
    expect((await now(code)).candidates.filter(({ round }) => round !== null).map(({ name }) => name)).toEqual(['Eva S.'])
  })
  it('an answer is changed as the chair says what came of the roll', async () => {
    const { code, press, motion } = await moved()
    await press('put-to-vote', { motion, method: 'roll-call' })
    const { attendees } = await now(code)
    for (const [nth, { id }] of attendees.entries()) await press('answer', { motion, person: id, as: nth < 4 ? 'yes' : 'no' })
    const said = await atOnce(database, code, [
      () => tried(press('answer', { motion, person: attendees[0].id, as: 'no' })),
      () => tried(press('answer', { motion, person: attendees[1].id, as: 'no' })),
      () => tried(press('decide', { motion, adopted: 'yes' })),
    ])
    expect(said).toEqual(['done', 'done', 'counts-changed'])
    expect((await now(code)).motions[0].state).toBe('voting')
  })
})
describe('whoever looks at counts that are others by now', () => {
  it('sees them before anything is declared', async () => {
    const { press, ballot } = await onBallot('paper', PAPER)
    const { seenOf } = await import('@fairgarden/meetings/lib/live/balloting')
    const was = await press('count-ballot', { ballot, ballots: '6', 'votes-yes': '4', 'votes-no': '2' })
    const seen = seenOf(was, ballot)
    const is = await press('count-ballot', { ballot, ballots: '6', 'votes-yes': '5', 'votes-no': '1' })
    expect(await tried(press('declare-ballot', { ballot, adopted: 'yes', seen }))).toBe('counts-changed')
    await press('declare-ballot', { ballot, adopted: 'yes', seen: seenOf(is, ballot) })
    expect(await personOf(is.meeting.code, 'ana')).toBeTruthy()
  })
})
