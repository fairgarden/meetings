import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { askedOf } from '@fairgarden/meetings/lib/ballots/asked'
import { isFilledAlready } from '@fairgarden/meetings/lib/ballots/filled'
import { itemInWords, type Around } from '@fairgarden/meetings/lib/in-words'
import { wereElected } from '@fairgarden/meetings/lib/live/electing'
import { lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { showing } from '@fairgarden/meetings/lib/live/showing'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { ballotsOf, keyOf, onBallot, votesOn } from '@fairgarden/meetings/lib/minutes/correcting'
import { correctionIn } from '@fairgarden/meetings/lib/minutes/saying'
import type { ElectionSaid } from '@fairgarden/meetings/lib/minutes/who-was-elected'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, formOf, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'
import { putElectionsVoteRight } from './helpers/put-right'

/** Who was elected follows from the votes, also as those are put right after the meeting: nobody writes down that somebody has a position whom nobody gave it to. */

/** What the documents say of elections, in the place of the book: null for nothing. */
let theySay: ((facts: Record<string, unknown>) => { allow: boolean; reasons?: Record<string, string> }) | null = null
let runoff: string | null = null
/** Nobody can read the documents. */
let isUnread = false
/** Something that happens while they are asked. */
let meanwhile: (() => Promise<unknown>) | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const askRules = async (site: never, question: string, facts: Record<string, unknown>, how: never) => {
    const now = meanwhile
    meanwhile = undefined
    await now?.()
    if (isUnread) return undefined
    if (question === 'elections' && theySay) return { answered: true, missing: [], ...theySay(facts) }
    if (question === 'holding-elections' && runoff) return { answered: true, terms: { runoff } }
    return real.askRules(site, question as never, facts as never, how)
  }
  return { ...real, askRules }
})

const { siteOf, acting, database, begun, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => {
  theySay = null
  runoff = null
  isUnread = false
  meanwhile = undefined
})

const wrong = (box: string, reason: string) => expect.objectContaining({ says: { wrong: { [box]: reason } } }) as never
const says = (error: string) => expect.objectContaining({ says: { error } }) as never
const why = (reason: string) => expect.objectContaining({ why: reason }) as never
type Its = Awaited<ReturnType<typeof begun>>
type Votes = Record<string, number>

const secretary = election({ id: 'secretary', title: 'Secretary' })
/** Somebody is nominated for it, and nobody else is any more. */
const stood = async (what: Partial<Written>, names: readonly string[]) => {
  const its = await begun(what)
  const [item] = its.ids
  await its.press('step', { step: `item:${item}` })
  await its.press('ask-names', { item })
  for (const candidate of names) await its.press('nominate', { item, candidate })
  for (const { id } of (await now(its.code)).candidates) await its.press('stands', { candidate: id })
  await its.press('close-names', { item })
  return its
}
/** They vote on it on paper; `written` is by names that were on no slip before. */
const voted = async (its: Its, votes: Votes, written: Votes = {}) => {
  const ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })).ballots.at(-1)!
  const of = (name: string) => ballot.choices.find((one) => one.name === name)!.id
  const all = [...Object.values(votes), ...Object.values(written)].reduce((sum, one) => sum + one, 0)
  const names = Object.keys(written)
  const box = Object.fromEntries(ballot.choices.map(({ id, name }) => [`votes-${id}`, String(votes[name] ?? 0)]))
  const lines = Object.fromEntries(names.flatMap((name, nth) => [[`written-${nth + 1}`, name], [`written-votes-${nth + 1}`, String(written[name])]]))
  await its.press('count-ballot', { ballot: ballot.id, ballots: String(all / ballot.seats), blank: '0', 'not-counted': '0', ...box, ...lines })
  await its.press('declare-ballot', { ballot: ballot.id })
  return { ballot, of }
}
const ended = async (its: Its) => {
  await its.press('step', { step: 'adjourn' })
  await its.press('adjourn')
}
/** Its votes by name, of its last ballot or another, as they are put right. */
const asVotes = async (its: Its, votes: Votes, nth = -1): Promise<Votes> => {
  const held = await now(its.code)
  const ballot = ballotsOf(held, its.ids[0]).at(nth)!
  return Object.fromEntries(votesOn(held, ballot).map((one) => [keyOf(one), votes[onBallot(held, ballot, one.choice)!.name] ?? one.votes]))
}
const right = async (its: Its, said: ElectionSaid) => putElectionsVoteRight(site, its.code, ben, { election: its.ids[0], about: 'Secretary', why: 'It was counted wrong.' }, () => said)
const has = async (its: Its) => wereElected(await now(its.code), its.ids[0]).map(({ name, takes }) => (takes === 'no' ? `${name} said no` : name))
const itemOf = async (its: Its) => (await now(its.code)).items.find(({ id }) => id === its.ids[0])!

describe('who was elected by a ballot', () => {
  it('is whoever the votes elect, and nobody else, whatever somebody says', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    const { of } = await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    // The secretary alone, before the minutes are approved.
    await expect(right(its, { who: [of('Eva S.')], votes: {} })).rejects.toEqual(wrong('elected', 'came-elected'))
    await expect(right(its, { who: [of('Dan W.')], votes: await asVotes(its, { 'Dan W.': 2, 'Eva S.': 4 }) })).rejects.toEqual(wrong('elected', 'came-elected'))
    expect(await has(its)).toEqual(['Dan W.'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 2, 'Eva S.': 4 }) })
    expect(await has(its)).toEqual(['Eva S.'])
    // Another count by which it is the same person changes nothing about that.
    await right(its, { votes: await asVotes(its, { 'Dan W.': 0, 'Eva S.': 6 }) })
    expect(await has(its)).toEqual(['Eva S.'])
  })

  it('is told whoever puts the votes right before it is written down, where that is somebody else', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    const told: string[] = []
    const by = async (votes: Votes) => {
      const said = { votes: await asVotes(its, votes) }
      return putElectionsVoteRight(site, its.code, ben, { election: its.ids[0], about: 'Secretary', why: 'It was counted wrong.' }, () => said, { locale: 'en', is: (says) => void (says && told.push(says)) })
    }
    await by({ 'Dan W.': 5, 'Eva S.': 1 })
    expect(told).toEqual([])
    await by({ 'Dan W.': 1, 'Eva S.': 5 })
    expect(told).toEqual([expect.stringMatching(/Eva S\..*Dan W\./)])
  })

  it('is not written over what somebody else changed while the documents were asked', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    const { ballot } = await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    const votes = await asVotes(its, { 'Dan W.': 2, 'Eva S.': 4 })
    meanwhile = () => database.pool.query('update meetings_ballot_counts set votes = 3 where ballot = $1 and votes > 0', [ballot.id])
    await expect(right(its, { votes })).rejects.toEqual(why('counts-changed'))
    expect(await has(its)).toEqual(['Dan W.'])
    await right(its, { votes })
    expect(await has(its)).toEqual(['Eva S.'])
  })

  it('is nobody where nobody has enough, and the seat is open', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    expect(await itemOf(its)).toMatchObject({ outcome: 'done' })
    await right(its, { votes: await asVotes(its, { 'Dan W.': 3, 'Eva S.': 3 }) })
    expect(await has(its)).toEqual([])
    expect([(await itemOf(its)).outcome, (await now(its.code)).elections[0].state]).toEqual(['unreached', 'closed'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 4, 'Eva S.': 2 }) })
    expect([await has(its), (await itemOf(its)).outcome]).toEqual([['Dan W.'], 'done'])
  })

  it('goes by what the documents ask for, as at the meeting', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 1, 'Finn L.': 1 })
    await ended(its)
    const recount = { 'Dan W.': 1, 'Eva S.': 3, 'Finn L.': 2 }
    theySay = (facts) => ({ allow: facts['most-votes'] === true })
    await right(its, { votes: await asVotes(its, recount) })
    // Half of them is no majority, and is enough where the most votes win.
    expect(await has(its)).toEqual(['Eva S.'])
    theySay = (facts) => ({ allow: Number(facts['candidate-votes']) >= 5, reasons: { few: 'Five have to be for somebody.' } })
    await right(its, { votes: await asVotes(its, { 'Dan W.': 4, 'Eva S.': 2, 'Finn L.': 0 }) })
    expect(await has(its)).toEqual([])
  })

  it('has somebody who had no vote at all, and is as it was again where that is taken back', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    const { ballot, of } = await voted(its, { 'Dan W.': 6 })
    await overAndSent(its)
    const before = await now(its.code)
    expect(before.counts.map(({ choice }) => choice)).toEqual([of('Dan W.')])
    const { correct, approve, code } = await approving(its.code)
    const one = await correct(its.ids[0], { [`votes ${ballot.id} ${of('Dan W.')}`]: '2', [`votes ${ballot.id} ${of('Eva S.')}`]: '4' })
    expect(one.right).toEqual({ of: 'election', votes: { [`${ballot.id} ${of('Dan W.')}`]: 2, [`${ballot.id} ${of('Eva S.')}`]: 4 } })
    await approve()
    expect([await has(its), (await now(its.code)).counts.length]).toEqual([['Eva S.'], 2])
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    const again = await now(its.code)
    expect([again.counts, again.ballots, again.candidates, again.elections]).toEqual([before.counts, before.ballots, before.candidates, before.elections])
  })

  it('still has whoever said no since, as long as the votes elect them', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await its.press('takes-it', { candidate: (await now(its.code)).candidates.find(({ name }) => name === 'Dan W.')!.id, takes: 'no' })
    await ended(its)
    await right(its, { votes: await asVotes(its, { 'Dan W.': 5, 'Eva S.': 1 }) })
    expect(await has(its)).toEqual(['Dan W. said no'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 1, 'Eva S.': 5 }) })
    expect(await has(its)).toEqual(['Eva S.'])
  })

  it('goes by the last ballot, and another before it has to have come to what it did', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 2, 'Eva S.': 2, 'Finn L.': 2 })
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    await expect(right(its, { votes: await asVotes(its, { 'Dan W.': 1, 'Eva S.': 4, 'Finn L.': 1 }, 0) })).rejects.toEqual(says('came-earlier'))
    await right(its, { votes: await asVotes(its, { 'Dan W.': 3, 'Eva S.': 2, 'Finn L.': 1 }, 0) })
    expect(await has(its)).toEqual(['Dan W.'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 2, 'Eva S.': 4 }) })
    expect(await has(its)).toEqual(['Eva S.'])
    // Where only the two with the most stay on, who they are follows from the one before.
    runoff = 'two-most'
    await expect(right(its, { votes: await asVotes(its, { 'Dan W.': 1, 'Eva S.': 3, 'Finn L.': 2 }, 0) })).rejects.toEqual(says('came-earlier'))
  })

  it('can be somebody who was written in, once somebody says that they may serve', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4 }, { 'Gia B.': 2 })
    await ended(its)
    const votes = await asVotes(its, { 'Dan W.': 2, 'Gia B.': 4 })
    const gia = (await now(its.code)).counts.find(({ name }) => name === 'Gia B.')!.choice
    await expect(right(its, { votes })).rejects.toEqual(wrong(`may:${gia}`, 'needs-may'))
    await right(its, { votes, may: { [gia]: false } })
    expect(await has(its)).toEqual([])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 1, 'Gia B.': 5 }), may: { [gia]: true } })
    expect(await has(its)).toEqual(['Gia B.'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 4, 'Gia B.': 2 }) })
    expect(await has(its)).toEqual(['Dan W.'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 2, 'Gia B.': 4 }) })
    // By now she is on the list.
    expect(await has(its)).toEqual(['Gia B.'])
  })

  it('still has whoever stood alone after a ballot, whom nobody would have been asked about otherwise', async () => {
    const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.', 'Finn L.'])
    const { ballot } = await voted(its, { 'Dan W.': 6, 'Eva S.': 3, 'Finn L.': 3 })
    expect(await has(its)).toEqual(['Dan W.'])
    await its.press('stand-down', { candidate: (await now(its.code)).candidates.find(({ name }) => name === 'Finn L.')!.id })
    await its.press('declare-alone', { item: its.ids[0] })
    await ended(its)
    expect((await now(its.code)).candidates.map(({ name, how, round }) => [name, how, round])).toEqual([['Dan W.', 'ballot', 1], ['Eva S.', 'declared', 2], ['Finn L.', null, null]])
    // Finn would have been elected by that ballot, and then nobody would have stood alone.
    await expect(right(its, { votes: await asVotes(its, { 'Dan W.': 2, 'Eva S.': 4, 'Finn L.': 6 }) })).rejects.toEqual(says('came-earlier'))
    await right(its, { votes: await asVotes(its, { 'Dan W.': 6, 'Eva S.': 2, 'Finn L.': 3 }) })
    expect([ballot.round, (await has(its)).sort()]).toEqual([1, ['Dan W.', 'Eva S.']])
  })

  it('is looked at once more as the minutes are approved, where the documents changed since', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 1, 'Finn L.': 1 })
    await overAndSent(its)
    theySay = (facts) => ({ allow: facts['most-votes'] === true })
    const { correct, corrections, approve, press, item } = await approving(its.code)
    const boxes = Object.fromEntries(Object.entries(await asVotes(its, { 'Dan W.': 1, 'Eva S.': 3, 'Finn L.': 2 })).map(([name, votes]) => [`votes ${name}`, String(votes)]))
    await correct(its.ids[0], boxes)
    theySay = (facts) => ({ allow: Number(facts['candidate-votes']) >= 5, reasons: { few: 'Five have to be for somebody.' } })
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    await expect(press('approve-minutes', { item })).rejects.toEqual(wrong('comes', 'Secretary: Dan W. was not elected.'))
    expect(await has(its)).toEqual(['Dan W.'])
    await approve()
    expect(await has(its)).toEqual([])
  })

  it('is read by whoever suggests other votes, before that is saved, also that nobody could read the documents', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await overAndSent(its)
    const suggested = async (votes: Votes, ticked = '') => correctionIn(acting(), formOf({ ...Object.fromEntries(Object.entries(await asVotes(its, votes)).map(([name, many]) => [`votes ${name}`, String(many)])), comes: ticked }), await now(its.code), its.ids[0])
    const EVA = 'Eva S. was elected, and not Dan W.'
    await expect(suggested({ 'Dan W.': 2, 'Eva S.': 4 })).rejects.toEqual(wrong('comes', EVA))
    expect(await suggested({ 'Dan W.': 2, 'Eva S.': 4 }, EVA)).toMatchObject({ read: [`Secretary: ${EVA}`] })
    // The same is elected by these.
    expect(await suggested({ 'Dan W.': 5, 'Eva S.': 1 })).not.toHaveProperty('read')
    isUnread = true
    const UNREAD = 'Our documents could not be read just now, so this goes by Robert’s Rules.'
    await expect(suggested({ 'Dan W.': 5, 'Eva S.': 1 })).rejects.toEqual(wrong('comes', UNREAD))
    await expect(suggested({ 'Dan W.': 2, 'Eva S.': 4 }, EVA)).rejects.toEqual(wrong('comes', `${EVA} ${UNREAD}`))
  })

  it('is what two ballots come to together, where one correction is about each', async () => {
    const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 6, 'Eva S.': 3, 'Finn L.': 3 })
    const second = await voted(its, { 'Eva S.': 4, 'Finn L.': 2 })
    await overAndSent(its)
    expect(await has(its)).toEqual(['Dan W.', 'Eva S.'])
    const first = ballotsOf(await now(its.code), its.ids[0])[0]
    const boxes = async (nth: number, votes: Votes) => Object.fromEntries(Object.entries(await asVotes(its, votes, nth)).map(([name, many]) => [`votes ${name}`, String(many)]))
    const { correct, corrections, approve } = await approving(its.code)
    // Each is said before the other is agreed to.
    await correct(its.ids[0], await boxes(0, { 'Dan W.': 5 }))
    await correct(its.ids[0], await boxes(1, { 'Eva S.': 2, 'Finn L.': 4 }))
    await approve()
    const after = await now(its.code)
    expect(after.counts.filter(({ ballot }) => ballot === first.id).map(({ votes }) => votes).sort()).toEqual([3, 3, 5])
    expect((await has(its)).sort()).toEqual(['Dan W.', 'Finn L.'])
    expect((await corrections()).map(({ came }) => came)).toEqual([undefined, 'Dan W. and Finn L. were elected, and not Eva S.'])
    expect(second.ballot.round).toBe(2)
  })

  it('is what every ballot has that somebody said, where the meeting turns down what they were looking at', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 1, 'Finn L.': 1 })
    await overAndSent(its)
    // Put right since everybody was sent them, and not as it was either.
    await right(its, { votes: await asVotes(its, { 'Dan W.': 1, 'Eva S.': 1, 'Finn L.': 4 }) })
    const { correct, corrections, approve, press, item } = await approving(its.code)
    const boxes = Object.fromEntries(Object.entries(await asVotes(its, { 'Dan W.': 1, 'Eva S.': 4, 'Finn L.': 1 })).map(([name, many]) => [`votes ${name}`, String(many)]))
    // One vote for Dan is what they have before them, and is another than everybody was sent.
    await correct(its.ids[0], boxes)
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await approve()
    expect(await has(its)).toEqual(['Eva S.'])
    expect((await now(its.code)).counts.filter(({ votes }) => votes > 0).map(({ votes }) => votes).sort()).toEqual([1, 1, 4])
  })

  it('is so by corrections from before as well, which have who was elected and all the votes of their ballot', async () => {
    const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 6, 'Eva S.': 3, 'Finn L.': 3 })
    await voted(its, { 'Eva S.': 4, 'Finn L.': 2 })
    await overAndSent(its)
    const rowOf = Object.fromEntries((await now(its.code)).candidates.map(({ name, id }) => [name, id]))
    const older = async (id: string, nth: number, votes: Votes, who: readonly string[]) => ({ id, about: its.ids[0], words: `Ballot ${nth + 1} was counted wrong.`, right: { of: 'election', who: who.map((name) => rowOf[name]), votes: await asVotes(its, votes, nth) } })
    const { approve, item } = await approving(its.code)
    const both = [await older('one', 0, { 'Dan W.': 5 }, ['Dan W.', 'Eva S.']), await older('other', 1, { 'Eva S.': 2, 'Finn L.': 4 }, ['Dan W.', 'Finn L.'])]
    await database.pool.query('update meetings_items set corrections = $1 where id = $2', [JSON.stringify(both), item])
    await approve()
    expect((await has(its)).sort()).toEqual(['Dan W.', 'Finn L.'])
  })

  it('is so by two of those about one ballot, of which each has another name counted wrong', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 2, 'Eva S.': 1, 'Finn L.': 1 })
    await overAndSent(its)
    expect(await has(its)).toEqual([])
    const older = async (id: string, votes: Votes) => ({ id, about: its.ids[0], words: 'It was counted wrong.', right: { of: 'election', who: [], votes: await asVotes(its, votes) } })
    const { approve, item } = await approving(its.code)
    // Three of six would not be enough, nor would anything of three with one each: with both of them it is three of five.
    await database.pool.query('update meetings_items set corrections = $1 where id = $2', [JSON.stringify([await older('one', { 'Eva S.': 3 }), await older('other', { 'Dan W.': 1 })]), item])
    await approve()
    expect(await has(its)).toEqual(['Eva S.'])
  })

  it('leaves an election that the meeting went on from as one that it went on from', async () => {
    const its = await begun(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' })
    const [item, benches] = its.ids
    await its.press('step', { step: `item:${item}` })
    await its.press('ask-names', { item })
    for (const candidate of ['Dan W.', 'Eva S.', 'Finn L.']) await its.press('nominate', { item, candidate })
    for (const { id } of (await now(its.code)).candidates) await its.press('stands', { candidate: id })
    await its.press('close-names', { item })
    await voted(its, { 'Dan W.': 6, 'Eva S.': 3, 'Finn L.': 3 })
    await its.press('step', { step: `item:${benches}` })
    await ended(its)
    expect([await has(its), (await itemOf(its)).outcome]).toEqual([['Dan W.'], 'passed'])
    await right(its, { votes: await asVotes(its, { 'Dan W.': 3, 'Eva S.': 6 }) })
    expect([await has(its), (await itemOf(its)).outcome]).toEqual([['Eva S.'], 'passed'])
  })

  it('refuses more votes than there were people', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    await voted(its, { 'Dan W.': 4, 'Eva S.': 2 })
    await ended(its)
    await expect(right(its, { votes: await asVotes(its, { 'Dan W.': 4, 'Eva S.': 40 }) })).rejects.toEqual(why('too-many-votes'))
  })
})

describe('an election that the next meeting has as well, as nobody was elected', () => {
  it('is not filled where only one of two seats is', async () => {
    const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.', 'Finn L.'])
    await voted(its, { 'Dan W.': 6, 'Eva S.': 3, 'Finn L.': 3 })
    await overAndSent(its)
    expect(await has(its)).toEqual(['Dan W.'])
    const { correct, approve, code } = await approving(its.code)
    const filled = async () => [...(await wholeMeeting(TENANT, code))!.filled.values()].map(({ names }) => names)
    expect((await wholeMeeting(TENANT, code))!.items.filter(({ kind }) => kind === 'election')).toHaveLength(1)
    expect(await filled()).toEqual([])
    await correct(its.ids[0], Object.fromEntries(Object.entries(await asVotes(its, { 'Eva S.': 4, 'Finn L.': 2 })).map(([name, votes]) => [`votes ${name}`, String(votes)])))
    await approve()
    expect((await filled()).map((names) => [...names].sort())).toEqual([['Dan W.', 'Eva S.']])
  })

  it('says that it is filled by now, wherever anybody has it before them, once the votes are put right there', async () => {
    const its = await stood(secretary, ['Dan W.', 'Eva S.'])
    const { ballot, of } = await voted(its, { 'Dan W.': 3, 'Eva S.': 3 })
    await overAndSent(its)
    const { correct, approve, press, code } = await approving(its.code)
    const next = async () => (await wholeMeeting(TENANT, code))!
    const its_ = (await next()).items.find(({ kind }) => kind === 'election')!
    const reads = async () => {
      const { filled } = await next()
      return (await itemInWords(its_, { locale: 'en', timeZone: ZONE, dates: new Map(), names: new Map(), body: 'membership', filled } as unknown as Around)).notes
    }
    const onScreen = async () => (await showing(site, await now(code), 'en')).election!
    const shown = async () => (await onScreen()).filled
    const isFilled = async () => isFilledAlready((await now(code)).elections.find(({ id }) => id === its_.id)!, (await next()).filled)
    expect(its_).toMatchObject({ fromItem: its.ids[0], outcome: null })
    await press('step', { step: `item:${its_.id}` })
    expect([[...(await next()).filled.keys()], await shown(), await isFilled()]).toEqual([[], null, false])
    // Whoever stood then stands here as well.
    const stand = [{ name: 'Dan W.' }, { name: 'Eva S.' }]
    expect(await onScreen()).toMatchObject({ state: 'planned', left: 1, standing: stand })
    // One of them has yet to say whether they would serve.
    await database.pool.query("update meetings_candidates set accepts = null where meeting = $1 and name = 'Eva S.'", [code])
    const asksEva = async () => (await askedOf(TENANT, 'eva')).map(({ election }) => election)
    expect(await asksEva()).toEqual([its_.id])
    await correct(its.ids[0], { [`votes ${ballot.id} ${of('Dan W.')}`]: '4', [`votes ${ballot.id} ${of('Eva S.')}`]: '2' })
    await approve()
    expect(await has(its)).toEqual(['Dan W.'])
    const says = expect.stringMatching(/^This is filled by now: Dan W\. was elected on \w+ \d+, as the minutes of that meeting say\.$/) as never
    expect(await reads()).toEqual([says])
    // Nobody is asked to stand, so the room reads who has it and nothing of an election.
    expect(await isFilled()).toBe(true)
    expect(await onScreen()).toMatchObject({ state: 'planned', filled: says, left: 0, standing: [] })
    expect(await asksEva()).toEqual([])
    // The meeting can hold it all the same, and from then on it is one like any other.
    await press('ask-names', { item: its_.id })
    expect([await isFilled(), await asksEva()]).toEqual([false, [its_.id]])
    expect(await onScreen()).toMatchObject({ state: 'nominating', filled: says, left: 1, standing: stand })
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    expect(await isFilled()).toBe(true)
    // Nothing leaves an agenda by itself while a meeting is held: whoever keeps it lets it go as that ends, and it is on no other.
    await press('step', { step: 'adjourn' })
    await press('let-go', { item: its_.id, is: 'yes' })
    await press('adjourn')
    expect((await next()).items.find(({ id }) => id === its_.id)?.outcome).toBe('let-go')
    // Whoever said no since has left it open.
    await database.pool.query("update meetings_candidates set takes = 'no' where meeting = $1 and name = 'Dan W.'", [its.code])
    await database.pool.query('update meetings_items set outcome = null where id = $1', [its_.id])
    expect([...(await next()).filled.keys()]).toEqual([])
  })
})

describe('who was elected to several seats', () => {
  it('are those with the most of them, by hands and on slips', async () => {
    for (const method of ['hands', 'paper']) {
      const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.', 'Finn L.'])
      const ballot = (await its.press('open-ballot', { method, 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })).ballots.at(-1)!
      const boxes = Object.fromEntries(ballot.choices.map(({ id, name }) => [`votes-${id}`, { 'Dan W.': '5', 'Eva S.': '4', 'Finn L.': '3' }[name]!]))
      await its.press('count-ballot', { ballot: ballot.id, ...(method === 'hands' ? {} : { ballots: '6', blank: '0', 'not-counted': '0' }), ...boxes })
      await its.press('declare-ballot', { ballot: ballot.id })
      await ended(its)
      expect((await has(its)).sort(), method).toEqual(['Dan W.', 'Eva S.'])
      await right(its, { votes: await asVotes(its, { 'Eva S.': 2, 'Finn L.': 5 }) })
      expect((await has(its)).sort(), method).toEqual(['Dan W.', 'Finn L.'])
      await expect(right(its, { votes: await asVotes(its, { 'Dan W.': 6, 'Eva S.': 6, 'Finn L.': 6 }) }), method).rejects.toEqual(why('too-many-votes'))
    }
  })
})

describe('who was elected without a vote', () => {
  it('is for whoever writes it down to say, but for whoever said no', async () => {
    const its = await stood(secretary, ['Dan W.'])
    await its.press('declare-alone', { item: its.ids[0] })
    await ended(its)
    expect(await has(its)).toEqual(['Dan W.'])
    await right(its, { who: [], votes: {} })
    expect(await has(its)).toEqual([])
    const [dan] = (await now(its.code)).candidates
    await right(its, { who: [dan.id], votes: {} })
    await its.press('takes-it', { candidate: dan.id, takes: 'no' })
    await expect(right(its, { who: [], votes: {} })).rejects.toEqual(why('nothing-other'))
    expect(await has(its)).toEqual(['Dan W. said no'])
  })

  it('is whoever a correction from before says, which has everybody who was elected by it', async () => {
    const its = await stood(election({ id: 'greeter', title: 'Greeter' }, { seats: 2 }), ['Dan W.', 'Eva S.'])
    await its.press('declare-alone', { item: its.ids[0] })
    await overAndSent(its)
    expect(await has(its)).toEqual(['Dan W.', 'Eva S.'])
    const rowOf = Object.fromEntries((await now(its.code)).candidates.map(({ name, id }) => [name, id]))
    const { approve, item } = await approving(its.code)
    // By a second one that says who it was the seat is still Eva’s: nothing of that is other.
    const older = (id: string, who: readonly string[], more: Record<string, unknown> = {}) => ({ id, about: its.ids[0], words: 'It was only one of them.', right: { of: 'election', who: who.map((name) => rowOf[name]), ...more } })
    await database.pool.query('update meetings_items set corrections = $1 where id = $2', [JSON.stringify([older('one', ['Eva S.']), older('other', ['Dan W.', 'Eva S.'])]), item])
    await approve()
    expect(await has(its)).toEqual(['Eva S.'])
  })
})
