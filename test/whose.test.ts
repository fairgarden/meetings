import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, changeItem, type Written } from '@fairgarden/meetings/lib/agenda'
import { lookOver, sendTellings, toBeTold } from '@fairgarden/meetings/lib/ballots/telling'
import { isCommitteeOf, isPositionOf, type Whose } from '@fairgarden/meetings/lib/ballots/whose'
import { begunFrom, boxOf } from '@fairgarden/meetings/lib/blanks'
import { effectOf } from '@fairgarden/meetings/lib/effects'
import { filledIn } from '@fairgarden/meetings/lib/filling'
import type { Effect } from '@fairgarden/meetings/lib/kinds'
import { doIt, fillingAt, makeIt, sayPeople, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { madeOf, movedIn } from '@fairgarden/meetings/lib/live/moving'
import { scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import type { Position } from '@fairgarden/meetings/lib/planning-rules'
import { templateAt } from '@fairgarden/meetings/lib/templates'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { BLANK, election, formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben, dan, finn } from './helpers/people'
import { putMotionsVoteRight } from './helpers/put-right'

/** Whose it is to say who does what: the members, or a committee of its own people. */

const documents: { positions: Position[] | undefined } = { positions: [] }
vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({
  ...(await load<object>()),
  askRules: async (_: unknown, question: string) => (question !== 'positions' ? { answered: false } : documents.positions && { answered: true, terms: { positions: documents.positions } }),
}))

const { database, neighbors, siteOf, acting, now } = useMeetings()
const PRESIDENT: Position = { id: 'president', title: 'President', elected: true, on: ['officers', 'board'] }
const HEAD: Position = { id: 'tool-head', title: 'Keeper of the Tools', elected: true, on: ['committee:tool'] }
const DIRECTOR: Position = { id: 'director', title: 'Director', elected: true, on: ['board'] }
const of = ({ id, title }: Position) => ({ id, title })
beforeEach(() => {
  documents.positions = [PRESIDENT, HEAD, DIRECTOR]
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

describe('who has a position', () => {
  const whose: Whose = { positions: [PRESIDENT, HEAD, DIRECTOR], bodies: [{ ref: 'membership' }, { ref: 'board' }, { ref: 'committee:tool' }] }
  const byWhom = (position: { id: string; title: string }, its = whose) => ['membership', 'board', 'executive', 'committee:tool', 'committee:garden'].filter((body) => isPositionOf(body, position, its))
  it('is for the members to say, and for a committee of its own', () => {
    expect([PRESIDENT, HEAD, DIRECTOR].map((one) => byWhom(one))).toEqual([['membership'], ['membership', 'committee:tool'], ['membership']])
  })
  it('goes by what a position is called where the documents don’t have it', () => {
    const called = (title: string) => byWhom({ id: 'typed', title })
    expect([called('Head of the Tool Committee'), called('Chair of the Board'), called('Treasurer'), called('Keeper of the Keys')]).toEqual([['membership', 'committee:tool'], ['membership', 'board'], ['membership'], ['membership']])
  })
  it('is all for the board where the documents have no meetings of the members', () => {
    expect(byWhom(PRESIDENT, { ...whose, bodies: [{ ref: 'board' }, { ref: 'committee:tool' }] })).toEqual(['membership', 'board'])
  })
  it('is the same of who is on a committee, and a committee begins no other', () => {
    const by = (committee: { id?: string; name: string }, how: 'joined' | 'created') => ['membership', 'board', 'executive', 'committee:tool', 'committee:garden'].filter((body) => isCommitteeOf(body, { committee, how }))
    expect([by({ id: 'tool', name: 'Tool Committee' }, 'joined'), by({ name: 'the Tool Committee' }, 'joined'), by({ name: 'Bake Table' }, 'created')]).toEqual([['membership', 'board', 'executive', 'committee:tool'], ['membership', 'board', 'executive', 'committee:tool'], ['membership', 'board']])
  })
})

/** A meeting of the Tool Committee, which Dan heads. */
const planned = async (...things: Partial<Written>[]) => {
  const code = await scheduleMeeting(siteOf(), dan, { body: 'committee:tool', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 2), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/tools', timeZone: ZONE })
  const ids: string[] = []
  for (const one of things) ids.push((await addItem(siteOf(), code, dan, { ...BLANK, ...one })).id)
  await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
  const press = async (does: string, says: Record<string, string> = {}, who = dan) => {
    await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
    return now(code)
  }
  const begin = async () => {
    const { attendees } = await press('open')
    await press('step', { step: 'order' })
    for (const { id } of attendees) await press('mark', { person: id, as: 'here' })
    return now(code)
  }
  return { code, ids, press, begin }
}
/** What was agreed to before, or by whoever could get round the pages. */
const puts = (item: string, effect: Effect) => database.pool.query('update meetings_items set effect = $2 where id = $1', [item, JSON.stringify(effect)])
const gives = (position: Position): Effect => ({ what: 'office', position: of(position), how: 'filled', who: ['eva'] })
const adopts = async ({ press }: Pick<Awaited<ReturnType<typeof planned>>, 'press'>, item: string) => {
  await press('step', { step: `item:${item}` })
  const motion = topOf((await press('put', { item })).motions)!.id
  await press('second', { motion })
  await press('put-to-vote', { motion, method: 'voice' })
  return press('decide', { motion, adopted: 'yes' })
}
const sent = () => neighbors.kept.filter(({ path }) => /results$/.test(path)).map(({ body }) => body!.spec)

describe('a committee', () => {
  it('has an election only to what is its own on its agenda', async () => {
    await expect(planned(election(of(PRESIDENT)))).rejects.toMatchObject({ why: 'not-theirs' })
    await expect(planned({ title: 'A president', motion: 'Eva be our president.', mover: 'dan', effect: gives(PRESIDENT) })).rejects.toMatchObject({ why: 'not-theirs' })
    const { code, ids } = await planned(election(of(HEAD)))
    await expect(changeItem(siteOf(), code, dan, ids[0], { effect: gives(PRESIDENT) })).rejects.toMatchObject({ why: 'not-theirs' })
  })

  it('has none while nobody can read whose it is, and the members have theirs all the same', async () => {
    documents.positions = undefined
    await expect(planned(election(of(HEAD)))).rejects.toMatchObject({ why: 'not-asked' })
    const code = await scheduleMeeting(siteOf(), ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 2), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await expect(addItem(siteOf(), code, ben, { ...BLANK, ...election(of(PRESIDENT)) })).resolves.toMatchObject({ waits: false })
  })

  it('asks for no names, opens no ballot, and declares nobody elected to what is the members’', async () => {
    const one = await planned(election(of(HEAD)))
    const [item] = one.ids
    await one.begin()
    await one.press('step', { step: `item:${item}` })
    await one.press('ask-names', { item })
    await one.press('nominate', { item, candidate: 'Eva S.' })
    await one.press('close-names', { item })
    // By then it is another's.
    await puts(item, { what: 'office', position: of(PRESIDENT), how: 'elected', who: [], seats: 1, kind: 'term', from: null, until: null })
    for (const [does, says] of [['ask-names', { item }], ['declare-alone', { item }], ['open-ballot', { method: 'paper', 'teller-1': 'Ana R.', 'teller-2': 'Ben O.' }]] as const) await expect(one.press(does, says), does).rejects.toMatchObject({ why: 'not-theirs' })
    expect((await now(one.code)).candidates.every(({ round }) => round === null)).toBe(true)
    // Nothing is stuck by that: the meeting goes on, and is over.
    await one.press('step', { step: 'adjourn' })
    expect((await one.press('adjourn')).meeting.state).toBe('adjourned')
  })

  it('has no motion written down as adopted afterwards that gives away what is the members’', async () => {
    for (const count of [null, { for: 2, against: 0 }]) {
      const one = await planned({ title: 'Our president', motion: 'Eva be our president.', mover: 'dan' })
      const [item] = one.ids
      await one.begin()
      await one.press('step', { step: `item:${item}` })
      const motion = topOf((await one.press('put', { item })).motions)!.id
      await one.press('second', { motion })
      await one.press('put-to-vote', { motion, method: count ? 'counted' : 'voice' })
      await one.press('decide', { motion, adopted: 'no', ...(count ? { for: '0', against: '2' } : {}) })
      await one.press('step', { step: 'adjourn' })
      await one.press('adjourn')
      await puts(item, gives(PRESIDENT))
      const right = () => putMotionsVoteRight(siteOf(), one.code, dan, { motion, about: 'It', why: 'It was adopted.' }, () => ({ text: 'Eva be our president.', count, ...(count ? {} : { outcome: 'adopted' as const }) }))
      await expect(right(), JSON.stringify(count)).rejects.toMatchObject({ why: 'not-theirs' })
      expect((await now(one.code)).motions[0].outcome).toBe('lost')
      await puts(item, gives(HEAD))
      await right()
      expect((await now(one.code)).motions[0].outcome).toBe('adopted')
      // Once it was adopted there, its count can be put right whosever it is by now.
      if (count) {
        await puts(item, gives(PRESIDENT))
        await putMotionsVoteRight(siteOf(), one.code, dan, { motion, about: 'It', why: 'One abstained.' }, () => ({ text: 'Eva be our president.', count: { for: 1, against: 0 } }))
        expect((await now(one.code)).motions[0]).toMatchObject({ outcome: 'adopted', for: 1 })
      }
    }
  })

  it('adopts no motion that gives away what is the members’, whenever it came to change that', async () => {
    const one = await planned({ title: 'Our president', motion: 'Eva be our president.', mover: 'dan' })
    await one.begin()
    await expect(sayPeople({ ...acting(dan), code: one.code, form: formOf({}) } as Press, one.ids[0], gives(PRESIDENT))).rejects.toMatchObject({ why: 'not-theirs' })
    await one.press('step', { step: `item:${one.ids[0]}` })
    const motion = topOf((await one.press('put', { item: one.ids[0] })).motions)!.id
    await one.press('second', { motion })
    await puts(one.ids[0], gives(PRESIDENT))
    await expect(one.press('put-to-vote', { motion, method: 'voice' })).rejects.toMatchObject({ why: 'not-theirs' })
    await puts(one.ids[0], gives(HEAD))
    await one.press('put-to-vote', { motion, method: 'voice' })
    await puts(one.ids[0], gives(PRESIDENT))
    await expect(one.press('decide', { motion, adopted: 'yes' })).rejects.toMatchObject({ why: 'not-theirs' })
    expect((await one.press('decide', { motion, adopted: 'no' })).motions[0].outcome).toBe('lost')
  })

  it('has nobody told of what was the members’ to decide, nor while nobody can tell', async () => {
    const one = await planned({ title: 'A keeper', motion: 'Eva keep the tools.', mover: 'dan', effect: gives(HEAD) })
    await one.begin()
    await adopts(one, one.ids[0])
    await one.press('step', { step: 'adjourn' })
    await one.press('adjourn')
    const over = async () => {
      const decided = await lookOver(siteOf(), one.code)
      return [decided.all.map(({ isTheirs }) => isTheirs), toBeTold(decided).length]
    }
    expect(await over()).toEqual([[true], 1])
    documents.positions = undefined
    expect(await over()).toEqual([[undefined], 0])
    documents.positions = [PRESIDENT, DIRECTOR, { ...HEAD, on: ['officers'] }]
    expect(await over()).toEqual([[false], 0])
    await one.press('tell', { seen: (await lookOver(siteOf(), one.code)).digest })
    await sendTellings(siteOf())
    expect(sent()).toEqual([])
  })
})

describe('somebody who joins a committee at a meeting of it', () => {
  const who = 'who'
  const fromTemplate = async (id: string, name: string, code: string) => {
    const template = (await templateAt(siteOf(), 'committee:tool', id, 'en'))!
    const read = filledIn(formOf({ [boxOf(who).is]: name }), begunFrom(template), { ...(await fillingAt(acting(dan), code)), locale: 'en' })
    if ('wrong' in read) return read
    return read.filled
  }

  it('is anybody who is a member, from a template that only a committee is offered', async () => {
    expect(await templateAt(siteOf(), 'membership', 'join', 'en')).toBeUndefined()
    const { code } = await planned()
    expect(await fromTemplate('join', 'Nobody Here', code)).toEqual({ wrong: { [boxOf(who).is]: 'not-person' } })
    const filled = await fromTemplate('join', 'Finn L.', code)
    if ('wrong' in filled) throw new Error('He is a member')
    expect(filled.words).toBe('[who] join the Tool Committee.')
    expect(effectOf({ effect: null, filled })).toEqual({ what: 'committee', committee: { id: 'tool', name: 'Tool Committee' }, how: 'joined', who: ['finn'], names: { finn: 'Finn L.' } })
  })

  it('is told to Members, as whoever stands in it once it is adopted', async () => {
    const one = await planned()
    await one.begin()
    const made = (await madeOf(siteOf(), 'committee:tool', 'join', 'en'))!
    const moved = await movedIn(formOf({ [boxOf(who).is]: 'Finn L.' }), made, { ...(await fillingAt(acting(dan), one.code)), locale: 'en', canWait: true })
    if ('wrong' in moved) throw new Error('He is a member')
    expect(moved.title).toBe('Finn L. joins the committee')
    await makeIt({ ...acting(dan), code: one.code, form: formOf({}) } as Press, { ...moved, mover: 'eva' })
    const motion = topOf((await now(one.code)).motions)!.id
    await one.press('second', { motion })
    await one.press('put-to-vote', { motion, method: 'voice' })
    await one.press('decide', { motion, adopted: 'yes' })
    await one.press('step', { step: 'adjourn' })
    await one.press('adjourn')
    await one.press('tell', { seen: (await lookOver(siteOf(), one.code)).digest })
    await sendTellings(siteOf())
    expect(sent()).toMatchObject([{ committee: { id: 'tool', name: 'Tool Committee' }, joined: ['finn'], left: [] }])
    expect(finn.sub).toBe('finn')
  })
})
