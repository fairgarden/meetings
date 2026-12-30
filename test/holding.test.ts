import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addFile, addItem, addSection, type Written } from '@fairgarden/meetings/lib/agenda'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import { decide, goTo, make, mark, open, putItem, putToVote, raise, answerRoll, write, adjourn, correct, second } from '@fairgarden/meetings/lib/live/doing'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, hold, lastDone, takeNotes, undo } from '@fairgarden/meetings/lib/live/holding'
import { merged } from '@fairgarden/meetings/lib/live/rows'
import { scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/** A meeting that is held, in the database: by more than one at once, and with what was done taken back. */

const database = useDatabase()
useNeighbors()
let site: Site
const ZONE = 'America/New_York'
/** By a deed that nothing has to be so for. */
const EN = { locale: 'en-US', deed: 'mark' as const }

vi.mock('@fairgarden/meetings/lib/storage', () => {
  const kept = new Map<string, Buffer>()
  return { storage: async () => ({ upload: async (key: string, content: Buffer) => void kept.set(key, content), download: async (key: string) => new Blob([new Uint8Array(kept.get(key)!)]), delete: async (key: string) => void kept.delete(key), has: (key: string) => kept.has(key) }) }
})
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  await database.pool.query("insert into meetings_people (tenant, sub, name, member) values ($1, 'ana', 'Ana R.', true)", [TENANT])
})

const BLANK: Written = { kind: 'motion', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const ORDER = { mayOrder: null }
const why = (reason: string) => expect.objectContaining({ why: reason })
/** One with two motions in a section, half an hour before it begins. */
const planned = async (): Promise<{ code: string; benches: string; hoses: string }> => {
  const code = await scheduleMeeting(site, ben, {
    body: 'membership',
    kind: 'regular',
    title: null,
    purpose: null,
    at: { day: addDays(wallAt(new Date(), ZONE).day, 2), time: '18:30' },
    lasts: 120,
    where: { at: 'new', said: { ...UNSAID, name: 'The tool shed', ours: true }, isListed: false },
    joinUrl: null,
    timeZone: ZONE,
  })
  await addSection(site, code, ben, 'New business', ORDER)
  const { id: benches } = await addItem(site, code, dan, { ...BLANK, title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' })
  const { id: hoses } = await addItem(site, code, eva, { ...BLANK, title: 'Hoses', motion: 'the organization buy two hoses.', mover: 'eva' })
  await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
  return { code, benches, hoses }
}
const begun = async () => {
  const its = await planned()
  await hold(site, its.code, ben, 'keep', EN, (held) => open(held, { needed: 3, seen: { voters: 6, inDocuments: false } }))
  await hold(site, its.code, ben, 'keep', EN, (held, doing) => {
    const now = goTo(held, 'order', doing)
    return now.attendees.reduce((all, { id }) => mark(all, id, 'here', doing), now)
  })
  return its
}
const read = async (code: string): Promise<Held> => (await heldAt(TENANT, code))!
const top = (held: Held) => topOf(held.motions)!
const vote = (code: string, id: string, adopted = true) =>
  hold(site, code, ben, 'keep', { ...EN, undo: 'decided' }, (held, doing) => decide(putToVote(held, id, 'voice'), id, { adopted }, doing))

describe('what is written of it', () => {
  it('is what somebody did, with one more revision for each, and nothing where nothing was', async () => {
    const { code, benches } = await begun()
    const before = await read(code)
    expect(before.meeting).toMatchObject({ state: 'inSession', step: 'order', quorum: 3, quorumSeen: { voters: 6, inDocuments: false, had: true } })
    expect(before.meeting.startedAt).toBeInstanceOf(Date)
    const now = await hold(site, code, ben, 'keep', EN, (held, doing) => putItem(held, benches, {}, doing))
    const after = await read(code)
    expect(after).toEqual({ ...now, attendees: after.attendees })
    expect([after.meeting.revision, after.meeting.step, top(after).words]).toEqual([before.meeting.revision + 1, `item:${benches}`, 'the organization have two benches.'])
    await hold(site, code, ben, 'keep', EN, (held) => held)
    expect((await read(code)).meeting.revision).toBe(after.meeting.revision)
  })

  it('is all of two who press at once, one after the other, and the second is told where it is too late', async () => {
    const { code, benches } = await begun()
    const people = (await read(code)).attendees
    await Promise.all(people.map(({ id }, nth) => hold(site, code, nth % 2 ? ana : ben, 'keep', EN, (held, doing) => mark(held, id, nth % 2 ? 'online' : 'left', doing))))
    expect((await read(code)).attendees.map(({ status }) => status)).toEqual(people.map((_, nth) => (nth % 2 ? 'online' : 'left')))
    const both = await Promise.allSettled([ana, ben].map((who) => hold(site, code, who, 'keep', EN, (held, doing) => putItem(held, benches, {}, doing))))
    expect(both.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(both.find((one) => one.status === 'rejected')).toMatchObject({ reason: { why: 'not-now:something-pending' } })
    expect((await read(code)).motions).toHaveLength(1)
  })

  it('has the answers of a vote by name, and what goes with a change of one', async () => {
    const { code, benches } = await begun()
    const { attendees } = await read(code)
    const now = await hold(site, code, ben, 'keep', EN, (held, doing) => putItem(held, benches, {}, doing))
    const { id } = top(now)
    await hold(site, code, ben, 'keep', EN, (held) => putToVote(held, id, 'roll-call'))
    for (const [nth, answer] of (['yes', 'no', 'yes'] as const).entries()) await hold(site, code, ben, 'keep', EN, (held) => answerRoll(held, id, attendees[nth].id, answer))
    await hold(site, code, ben, 'keep', EN, (held) => answerRoll(answerRoll(held, id, attendees[1].id, 'yes'), id, attendees[0].id, null))
    expect((await read(code)).votes.map(({ person, answer }) => [person, answer]).sort()).toEqual([[attendees[1].id, 'yes'], [attendees[2].id, 'yes']].sort())
    const decided = await hold(site, code, ben, 'keep', { ...EN, undo: 'decided' }, (held, doing) => decide(held, id, { adopted: true }, doing))
    expect(decided.motions[0]).toMatchObject({ for: 2, against: 0, abstained: 0 })
    // A vote that is undone is being taken again, with what everybody said.
    const back = await undo(site, code, ben, decided.meeting.revision)
    expect([back.motions[0].state, back.motions[0].for, (await read(code)).votes.length]).toEqual(['voting', null, 2])
  })
})

describe('who may', () => {
  it('is whoever keeps it, from an hour before; and whoever is on it can only be there', async () => {
    const { code } = await planned()
    const nothing = (held: Held) => held
    await expect(hold(site, code, finn, 'keep', EN, nothing)).rejects.toThrow(why('not-yours') as never)
    await expect(hold(site, code, { ...finn, seats: { ...finn.seats, bodies: [] }, sub: 'nobody' }, 'join', EN, nothing)).rejects.toThrow(why('gone') as never)
    await expect(hold(site, 'zzzzzz', ben, 'keep', EN, nothing)).rejects.toThrow(why('gone') as never)
    await hold(site, code, finn, 'join', EN, (held, doing) => raise(held, 'finn', 'speak', doing))
    expect((await read(code)).hands.map(({ account }) => account)).toEqual(['finn'])
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '2 hours' where code = $1", [code])
    await expect(hold(site, code, ben, 'keep', EN, nothing)).rejects.toThrow(why('too-early') as never)
    await database.pool.query("update meetings_meetings set state = 'cancelled' where code = $1", [code])
    await expect(hold(site, code, ben, 'keep', EN, nothing)).rejects.toThrow(why('over') as never)
  })
})

describe('taking something back', () => {
  it('has everything as it was, one thing after the other, and no row that was not there', async () => {
    const { code, benches, hoses } = await begun()
    const start = await read(code)
    let now = await hold(site, code, ben, 'keep', { ...EN, undo: 'made' }, (held, doing) => putItem(held, benches, {}, doing))
    const main = top(now)
    now = await hold(site, code, ben, 'keep', { ...EN, undo: 'made' }, (held, doing) => make(held, { kind: 'amend', words: 'the organization have three benches.', mover: 'eva' }, doing))
    now = await vote(code, top(now).id)
    expect(top(now).words).toBe('the organization have three benches.')
    now = await vote(code, main.id)
    expect((await read(code)).items.find(({ id }) => id === benches)?.outcome).toBe('adopted')
    now = await hold(site, code, ben, 'keep', { ...EN, undo: 'step' }, (held, doing) => goTo(held, `item:${hoses}`, doing))

    for (let left = 5; left > 0; left -= 1) {
      const last = (await lastDone(TENANT, code))!
      now = await undo(site, code, ana, last.revision)
    }
    expect(await lastDone(TENANT, code)).toBeUndefined()
    const end = await read(code)
    expect(end).toEqual({ ...start, meeting: { ...start.meeting, revision: end.meeting.revision } })
    expect(end.meeting.revision).toBe(start.meeting.revision + 10)
    await expect(undo(site, code, ben, end.meeting.revision)).rejects.toThrow(why('nothing-done') as never)
  })

  it('is done once, where two press at once', async () => {
    const { code, benches } = await begun()
    let now = await hold(site, code, ben, 'keep', { ...EN, undo: 'made' }, (held, doing) => putItem(held, benches, {}, doing))
    now = await vote(code, top(now).id)
    const both = await Promise.allSettled([ana, ben].map((who) => undo(site, code, who, now.meeting.revision)))
    expect(both.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(top(await read(code)).state).toBe('pending')
  })

  it('leaves what others did in the meantime, and no word of somebody’s notes behind', async () => {
    const { code, benches } = await begun()
    await hold(site, code, ben, 'keep', EN, (held, doing) => goTo(held, `item:${benches}`, doing))
    let now = await hold(site, code, ben, 'keep', { ...EN, undo: 'made' }, (held, doing) => make(held, { kind: 'main', title: 'Coffee', words: 'the organization have coffee.', mover: 'eva' }, doing))
    const { revision } = now.meeting
    const coffee = top(now).item!
    await takeNotes(site, code, ben, coffee, { from: '', to: 'With milk.' })
    const [first] = now.attendees
    now = await hold(site, code, ana, 'keep', EN, (held, doing) => mark(held, first.id, 'left', doing))
    now = await hold(site, code, dan, 'join', EN, (held, doing) => raise(held, 'dan', 'speak', doing))
    now = await undo(site, code, ben, revision)
    const end = await read(code)
    expect(end.items.some(({ id }) => id === coffee)).toBe(false)
    expect(end.items.find(({ id }) => id === benches)?.notes).toBe('With milk.')
    expect([end.attendees[0].status, end.hands.length, end.motions, end.meeting.step]).toEqual(['left', 1, [], `item:${benches}`])
  })

  it('leaves the document that was added to a motion in the meantime', async () => {
    const { code, benches } = await begun()
    const filled = { from: 'project', words: 'the organization take on the project “[name]”.', blanks: [{ name: 'name', kind: 'words', canWait: false, is: { words: 'Cold frame' } }], document: { name: 'the project document', file: null, waits: null } } as unknown as Filled
    await database.pool.query('update meetings_items set motion = null, filled = $2 where id = $1', [benches, JSON.stringify(filled)])
    await hold(site, code, ben, 'keep', { ...EN, undo: 'motion' }, (held, doing) => putItem(held, benches, {}, doing))
    const now = await hold(site, code, ben, 'keep', { ...EN, undo: 'second' }, (held) => second(held, top(held).id))
    await addFile(site, ben, benches, { name: 'Cold frame.pdf', bytes: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF\n')), isDocument: true })
    const file = expect.any(String)
    await undo(site, code, ben, now.meeting.revision)
    expect(top(await read(code))).toMatchObject({ seconded: false, filled: { document: { file } } })
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    const end = await read(code)
    expect([end.motions, end.items.find(({ id }) => id === benches)?.filled?.document?.file]).toEqual([[], file])
  })

  it('goes on with a meeting that was just adjourned, and not with one that was a while ago', async () => {
    const { code, benches } = await begun()
    const end = () => hold(site, code, ben, 'keep', { ...EN, undo: 'adjourned' }, (held, doing) => adjourn(putItem(held, benches, {}, doing), doing))
    let now = await end()
    expect(now.meeting.state).toBe('adjourned')
    now = await undo(site, code, ben, now.meeting.revision)
    expect([now.meeting.state, now.meeting.adjournedAt, now.items.map(({ outcome }) => outcome)]).toEqual(['inSession', null, [null, null]])
    now = await end()
    await expect(undo(site, code, ben, now.meeting.revision, { now: new Date(Date.now() + 2 * 60 * 60 * 1000) })).rejects.toThrow(why('over') as never)
  })
})

describe('notes', () => {
  it('are kept with nothing said of it, both where two write, and are nobody’s else', async () => {
    const { code, benches } = await begun()
    const { revision } = (await read(code)).meeting
    expect(await takeNotes(site, code, ben, benches, { from: '', to: 'They are wet.' })).toBe('They are wet.')
    expect(await takeNotes(site, code, ana, benches, { from: '', to: 'Dan has wood.' })).toBe('Dan has wood.\nThey are wet.')
    expect((await read(code)).meeting.revision).toBe(revision)
    await expect(takeNotes(site, code, dan, benches, { from: '', to: 'x' })).rejects.toThrow(why('not-yours') as never)
    await expect(takeNotes(site, code, ben, '00000000-0000-4000-8000-000000000000', { from: '', to: 'x' })).rejects.toThrow(why('gone') as never)
  })

  it.each([
    ['one', 'one\ntwo', 'one', 'one\ntwo'],
    ['one', 'one', 'zero\none', 'zero\none'],
    ['one', 'one\ntwo', 'zero\none', 'zero\none\ntwo'],
    ['one\ntwo\nthree', 'one\nthree', 'one\ntwo\nthree\nfour', 'one\nthree\nfour'],
    ['one', 'one and mine', 'one and theirs', 'one and mine\none and theirs'],
    ['', 'mine', 'theirs', 'mine\ntheirs'],
    ['one\ntwo', '', 'one\ntwo\nthree', '\nthree'],
  ])('from %j: %j and %j are %j', (from, mine, theirs, both) => {
    expect(merged(from, mine, theirs)).toBe(both)
  })
})

describe('beside it', () => {
  it('has what a written motion, a correction, and a file are', async () => {
    const { code, benches } = await begun()
    await hold(site, code, dan, 'join', EN, (held, doing) => write(held, { kind: 'main', words: 'the organization go home.', mover: 'dan' }, doing))
    await hold(site, code, ben, 'keep', EN, (held) => correct(held, benches, { about: null, words: 'Two, and not three.' }))
    await addFile(site, dan, benches, { name: 'Benches.pdf', bytes: Buffer.from('%PDF-1.4\nOf wood.') }).catch(() => undefined)
    const now = await read(code)
    expect([now.motions[0].state, now.hands[0].kind, now.items.find(({ id }) => id === benches)?.corrections[0].words]).toEqual(['written', 'motion', 'Two, and not three.'])
    expect((await wholeMeeting(TENANT, code))?.items).toHaveLength(2)
  })
})
