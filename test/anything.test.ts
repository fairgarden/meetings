import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { cast } from '@fairgarden/meetings/lib/ballots/casting'
import { lookOver, sendTellings } from '@fairgarden/meetings/lib/ballots/telling'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { sendDecisions } from '@fairgarden/meetings/lib/decisions/telling'
import { electionUp } from '@fairgarden/meetings/lib/live/electing'
import { isThere, pileOf, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { lastDone } from '@fairgarden/meetings/lib/live/holding'
import { isTaken } from '@fairgarden/meetings/lib/live/kinds'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { approvedOf, draftOf, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { putMotionRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { rulesOf, type MotionKind, type Takes } from '@fairgarden/meetings/lib/order/motions'
import { METHODS, passes } from '@fairgarden/meetings/lib/order/votes'
import { cameFrom, originOf, thingOf } from '@fairgarden/meetings/lib/origins'
import { sayFor, sayTasksFor } from '@fairgarden/meetings/lib/referrals/reporting'
import { seeToReferrals } from '@fairgarden/meetings/lib/referrals/telling'
import type { Site } from '@fairgarden/meetings/lib/site'
import { db } from '@fairgarden/meetings/lib/db'
import { election, formOf, useMeetings, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan } from './helpers/people'
import { doingAt, inDays, toCome } from './helpers/referring'

/**
 * Several people press anything there is, at the same time and by what they saw
 * a while ago, and whatever they press: a meeting can always be ended, nothing
 * is decided but by a vote that was on, approved minutes stay as they are, and
 * the other apps have in the end what the record says. So does each committee
 * that something was sent to, and the next agenda, on which nothing is twice,
 * also where a meeting is put in between. `FG_MEETINGS_TEST_MANY`
 * is how many meetings; on a server's database two really are at it at once.
 */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const its_ = useMeetings()
const { database, neighbors, siteOf, noticed, approving, now, acting } = its_
const { held: begin } = doingAt(its_)
let site: Site
const MANY = Number(process.env.FG_MEETINGS_TEST_MANY ?? 8)
const FIRST = Number(process.env.FG_MEETINGS_TEST_FIRST ?? 1)

/** The same for the same number: what goes wrong once goes wrong again. */
const chanceOf = (seed: number) => {
  let state = seed * 2654435761
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  const below = (many: number) => Math.floor(next() * many)
  // At every third, people go home early.
  return { isLate: seed % 3 === 0, below, is: (part: number) => next() < part, one: <Of>(those: readonly Of[]): Of | undefined => those[below(those.length)] }
}
type Chance = ReturnType<typeof chanceOf>

/** Every row of a motion as it was and as it is, with who was there then. */
interface Row {
  id: string
  kind: MotionKind
  state: string
  outcome: string | null
  words: string | null
  filled: unknown
  takes: Takes | null
  bylaws: boolean
  told: boolean
  method: string | null
  for: number | null
  against: number | null
}
interface Went {
  was: Row
  is: Row
  here: string[]
  voted: string[]
  quorum: number | null
  state: string
}
beforeAll(async () => {
  site = siteOf()
  await database.pool.query(`
    create table went (nth serial primary key, meeting text not null, what jsonb not null);
    create function went() returns trigger language plpgsql as $$ begin
      insert into went (meeting, what) select new.meeting, jsonb_build_object(
        'was', to_jsonb(old), 'is', to_jsonb(new), 'quorum', its.quorum, 'state', its.state,
        'here', (select coalesce(jsonb_agg(one.id), '[]') from meetings_attendees one where one.tenant = new.tenant and one.meeting = new.meeting and one.votes and one.status in ('here', 'online')),
        'voted', (select coalesce(jsonb_agg(one.person), '[]') from meetings_votes one where one.tenant = new.tenant and one.motion = new.id)
          || (select coalesce(jsonb_agg(one.person), '[]') from meetings_ballot_turns one join meetings_ballots of on of.tenant = one.tenant and of.id = one.ballot where of.tenant = new.tenant and of.motion = new.id))
      from meetings_meetings its where its.tenant = new.tenant and its.code = new.meeting;
      return new;
    end $$;
    create trigger went after update on meetings_motions for each row execute function went();`)
})

/** An id that nothing has. */
const NOBODY = '00000000-0000-4000-8000-000000000000'
type Pressed = [does: string, says: Record<string, string>]
const NAMES = ['Dan W.', 'Eva S.', 'Ana R.', 'Finn L.']

/** Something to press, by what somebody has before them: mostly what a page has a button for, and now and then whatever there is. */
const toPress = (held: Held, revision: number, { isLate, below, is, one }: Chance): Pressed => {
  const { items, attendees, motions, ballots, candidates, elections } = held
  const some = (those: readonly { id: string }[]) => one(those)?.id ?? NOBODY
  const number = () => String(below(7))
  const yesNo = () => (is(0.6) ? 'yes' : 'no')
  const top = topOf(motions)
  const election_ = electionUp(held) ?? one(elections)
  const ballot = ballots.findLast(({ state }) => state === 'open' || state === 'closed') ?? one(ballots)
  const its = { motion: is(0.85) && top ? top.id : some(motions), item: some(items), person: some(attendees), ballot: ballot?.id ?? NOBODY, candidate: some(candidates) }
  const [counts, few]: [Record<string, string>, string] = [{ for: number(), against: number() }, number()]
  /** What a page has most to press for now, so that it is pressed most. */
  const often = (many: number, those: Pressed[]): Pressed[] => Array.from({ length: many }, () => those).flat()
  const [yes, no] = [1 + below(6), below(3)]
  const slips = () => Object.fromEntries([['ballots', few], ...(ballot?.choices ?? []).map(({ id }) => [`votes-${id}`, String(below(5))])])
  /** Slips that add up, with the most of them for the first there is. */
  const evenly = () => {
    const [first, ...rest] = ballot?.choices ?? []
    const second = rest[0]
    const [most, some_] = [3 + below(3), below(2)]
    return { ballots: String(most + some_), ...Object.fromEntries((ballot?.choices ?? []).map(({ id }) => [`votes-${id}`, id === first?.id ? String(most) : id === second?.id ? String(some_) : '0'])) }
  }
  const goes: Pressed = ['mark', { person: some(attendees.filter(isThere)), as: 'left' }]
  const onVote: Pressed[] = [
    ...often(isLate ? 14 : 0, [goes]),
    ['adjourn', {}],
    ['decide', { motion: its.motion, adopted: yesNo(), ...counts }],
    ...often(4, [['decide', { motion: its.motion, adopted: yes > 2 * no ? 'yes' : 'no', for: String(yes), against: String(yes > 2 * no ? no : yes) }]]),
    ['answer', { motion: its.motion, person: its.person, as: one(['yes', 'no', 'abstain', 'none'])! }],
    ['stop-vote', { motion: its.motion }],
    ['again', { motion: its.motion, revision: String(revision) }],
  ]
  const onBallot: Pressed[] = [
    ...often(ballot?.state === 'open' && ballot.method === 'own-devices' ? 20 : 1, [['cast', { ballot: its.ballot, person: its.person, choice: (is(0.8) ? ballot?.choices[0]?.id : one(ballot?.choices ?? [])?.id) ?? 'none' }]]),
    ...often(ballot?.state === 'open' && ballot.method === 'own-devices' ? 4 : 1, [['close-ballot', { ballot: its.ballot }]]),
    ...often(ballot?.state === 'open' && ballot.method !== 'own-devices' ? 6 : 1, [['count-ballot', { ballot: its.ballot, ...evenly() }]]),
    ...often(ballot?.state === 'closed' ? 6 : 1, [['declare-ballot', { ballot: its.ballot, adopted: 'yes' }]]),
    ['count-ballot', { ballot: its.ballot, ...slips() }],
    ['declare-ballot', { ballot: its.ballot, adopted: yesNo() }],
    ['drop-ballot', { ballot: its.ballot, why: 'Somebody had two.' }],
    ['give-turn', { ballot: its.ballot, person: its.person, device: 'none' }],
  ]
  const onMotion: Pressed[] = [
    ...often(isLate ? 2 : 0, [goes]),
    ...often(top && !top.seconded ? 8 : 1, [['second', { motion: its.motion }]]),
    ...often(top?.seconded ? 5 : 1, [['put-to-vote', { motion: its.motion, method: top?.bylaws || top?.isItems ? 'counted' : one(METHODS)! }], ['open-ballot', { method: one(['hands', 'paper', 'own-devices'])!, 'teller-1': 'Rosa', 'teller-2': 'Mo' }]]),
    ['put-to-vote', { motion: its.motion, method: one(METHODS)! }],
    ['put-to-vote', { motion: its.motion, method: is(0.5) ? 'counted' : 'voice' }],
    ['open-ballot', { method: one(['hands', 'paper', 'own-devices'])!, 'teller-1': 'Rosa', 'teller-2': 'Mo' }],
    ['say', { motion: its.motion, words: `the organization have ${below(9) + 2} benches.` }],
    ...often(top?.kind === 'main' ? 2 : 1, [['refer', { committee: one(['Tool Committee', 'The Tools Committee', 'Garden Committee'])!, until: is(0.3) ? inDays(40) : '' }]]),
    ['bylaws', { motion: its.motion, is: yesNo() }],
    ['let-through', { motion: its.motion, ruling: 'It was on the door.' }],
    ['withdraw', { motion: its.motion }],
    ['no-second', { motion: its.motion }],
    ['bring-next', { motion: its.motion }],
    ['decide', { motion: its.motion, adopted: yesNo() }],
  ]
  const onElection: Pressed[] = [
    ...often(election_?.state === 'planned' ? 6 : 1, [['ask-names', { item: election_?.id ?? 'none' }]]),
    ...often(election_?.state === 'nominating' ? 6 : 1, [['nominate', { item: election_?.id ?? 'none', candidate: one(NAMES)! }]]),
    ...often(election_?.state === 'nominating' ? 3 : 1, [['close-names', { item: election_?.id ?? 'none' }]]),
    ['second-name', { candidate: its.candidate }],
    ['stand-down', { candidate: its.candidate }],
    ['may-serve', { candidate: its.candidate, is: yesNo() }],
    ['close-names', { item: election_?.id ?? 'none' }],
    ...often(election_?.state === 'closed' ? 4 : 1, [['declare-alone', { item: election_?.id ?? 'none' }], ['open-ballot', { method: one(['hands', 'paper'])!, 'teller-1': 'Rosa', 'teller-2': 'Mo' }]]),
    ['takes-it', { candidate: its.candidate, takes: yesNo() }],
  ]
  const here = items.find(({ id }) => held.meeting.step === `item:${id}`)
  const doneOrNot = Object.fromEntries((here?.tasks ?? []).flatMap(({ id }) => [[`done:${id}`, is(0.5) ? inDays(0) : ''], [`says:${id}`, is(0.3) ? 'We need two more rakes.' : '']]))
  /** What a committee says of what it was sent, and what is done with work for one. */
  const onSent: Pressed[] = [
    ['recommend', { item: here?.id ?? its.item, mover: one(NAMES)!, recommends: one(['adopt', 'not', 'other-words', 'more-time', 'none'])!, instead: 'the organization have four benches.', report: is(0.7) ? 'We like it.' : '' }],
    ['tasks', { item: here?.id ?? its.item, ...doneOrNot }],
    ['no-objection', { item: here?.id ?? its.item }],
    ['take-up', { item: here?.id ?? its.item, mover: one(NAMES)! }],
    ['more-time', { item: here?.id ?? its.item, mover: one(NAMES)! }],
  ]
  const goOn: Pressed[] = [
    ...often(here?.work || here?.tasks || here?.asks || here?.fromCommittee ? 6 : 0, onSent),
    ['step', { step: `item:${its.item}` }],
    ['step', { step: `item:${its.item}` }],
    ['step', { step: one(['agenda', 'roll', 'adjourn', 'order'])! }],
    ...often(3, [['put', { item: is(0.7) && held.meeting.step?.startsWith('item:') ? held.meeting.step.slice(5) : its.item }]]),
  ]
  const others: Pressed[] = [
    ['mark', { person: its.person, as: one(['here', 'here', 'here', 'absent', 'left'])! }],
    ...often(isLate ? 8 : 0, [['mark', { person: its.person, as: 'here' }]]),
    ['has-vote', { person: its.person, votes: is(0.8) ? 'yes' : 'no' }],
    ['undo', { revision: String(revision) }],
    ['undo', { revision: String(revision) }],
    ['add', { title: 'Something else', kind: is(0.5) ? 'report' : 'motion' }],
    ['take-off', { item: its.item }],
    ['take-on', { item: its.item }],
    ['move', { item: its.item, way: is(0.5) ? 'up' : 'down' }],
    ['let-go', { item: its.item, is: yesNo() }],
    ['approve-agenda', {}],
    ...often(is(0.15) ? 1 : 0, [['adjourn', {}]]),
    ['go-on', {}],
    ['hand-over', { part: 'chair', to: one(['ana', 'dan'])! }],
  ]
  const isElection = held.meeting.step !== null && elections.some(({ id }) => held.meeting.step === `item:${id}`)
  const likely = ballots.some(({ state }) => state === 'open' || state === 'closed') ? onBallot : top?.state === 'voting' ? onVote : top ? onMotion : isElection ? onElection : goOn
  // Over by mistake, and on again.
  if (held.meeting.state === 'adjourned' && is(0.7)) return ['undo', { revision: String(revision) }]
  return one(is(0.8) ? likely : is(0.5) ? others : [...onVote, ...onBallot, ...onMotion, ...onElection, ...goOn, ...onSent, ...others])!
}

/** What is turned away is turned away with a reason, and nothing else ever goes wrong. */
const orNot = async (doing: Promise<unknown>): Promise<void> => {
  await doing.catch((error: unknown) => {
    if (!(error instanceof NotDone || error instanceof NotTaken)) throw error
  })
}

/** From wherever it is, whoever keeps it gets it to its end alone, with nobody else at it. */
const toItsEnd = async ({ code, press }: Pick<Meeting, 'code' | 'press'>): Promise<void> => {
  for (let steps = 0; steps < 40; steps += 1) {
    const held = await now(code)
    const ballot = held.ballots.find(({ state }) => state === 'open' || state === 'closed')
    const top = topOf(held.motions)
    if (held.meeting.state === 'adjourned') return
    if (ballot) await press('drop-ballot', { ballot: ballot.id, why: 'We go home.' })
    else if (top?.state === 'voting') await press('stop-vote', { motion: top.id })
    else if (top) await press('withdraw', { motion: top.id })
    else if (held.meeting.step !== 'adjourn') await press('step', { step: 'adjourn' })
    else await press('adjourn', { unopened: 'yes' })
  }
  throw new Error('It does not end.')
}

const words = ({ words, filled, takes, bylaws }: Row) => JSON.stringify([words, filled, takes, bylaws])
const SETTLED = new Set(['adopted', 'lost'])
/** Each decision there was, by all that was ever written down of the motions of a meeting. */
const decidedByVotes = async (code: string): Promise<void> => {
  const { rows } = await database.pool.query<{ what: Went }>('select what from went where meeting = $1 order by nth', [code])
  /** As each was decided by a vote: taking something back can have it be that again. */
  const so = new Set<string>()
  for (const { what: { was, is, here, voted, quorum, state } } of rows) {
    if (state !== 'inSession') continue
    if (was.state === 'voting' && (is.state === 'voting' || is.state === 'decided')) expect(words(is), `the words while they voted on ${is.id}`).toBe(words(was))
    if (was.state === 'voting' && is.state === 'decided') expect(is.outcome, `what came of the vote on ${is.id}`).not.toBe('unreached')
    if (is.state !== 'decided' || !SETTLED.has(is.outcome ?? '') || (was.state === 'decided' && was.outcome === is.outcome)) continue
    const its = JSON.stringify([is.id, words(is), is.outcome, is.for, is.against])
    const takes = is.takes ?? (is.bylaws ? 'two-thirds' : rulesOf(is.kind).takes)
    const isWithout = takes === 'chair' || takes === 'demand'
    if (was.state !== 'voting' && !isWithout) {
      expect(so.has(its), `${its} is decided with no vote`).toBe(true)
      continue
    }
    so.add(its)
    if (isWithout) continue
    if (is.for !== null && is.against !== null) expect(passes(takes, { for: is.for, against: is.against }, { told: is.told }), `${its} by its count`).toBe(is.outcome === 'adopted')
    if (!rulesOf(is.kind).withoutQuorum) expect(new Set([...here, ...voted]).size, `${its} with so few here`).toBeGreaterThanOrEqual(quorum ?? 0)
  }
}

/** Whoever was elected by a ballot has more than half of what was cast on it. */
const electedByVotes = ({ ballots, counts, candidates }: Held): void => {
  for (const one of ballots.filter(({ election, state }) => election !== null && state === 'declared')) {
    const votesFor = (id: string) => counts.find(({ ballot, choice }) => ballot === one.id && choice === id)?.votes ?? 0
    for (const { id } of candidates.filter(({ election, round }) => election === one.election && round === one.round)) {
      // One with nobody else standing can have been declared in the same round, later.
      if (one.choices.some((choice) => choice.id === id) && votesFor(id) > 0 && one.method === 'paper') expect(votesFor(id) * 2).toBeGreaterThan(one.cast ?? 0)
    }
  }
}

/** What is so of a meeting at every moment: it is at what is before it, and is not over while people vote. */
const isWhole = ({ meeting, motions, ballots }: Held): void => {
  const [first] = pileOf(motions)
  if (meeting.state === 'inSession' && first?.item) expect(meeting.step, 'what is before the meeting').toBe(`item:${first.item}`)
  if (meeting.state === 'adjourned') expect([...motions.filter(({ state }) => state === 'voting'), ...ballots.filter(({ state }) => state === 'open' || state === 'closed')], 'a vote as it is over').toEqual([])
}

/** Somebody at the windows of a meeting: each looks now and then, and presses by what they saw. */
const pressing = async (code: string, press: Meeting['press'], chance: Chance, many: number, more: (held: Held) => Pressed | undefined = () => undefined) => {
  const look = async () => ({ held: await now(code), revision: (await lastDone(TENANT, code))?.revision ?? -1 })
  let seen = [await look(), await look()]
  for (let round = 0; round < many; round += 1) {
    if (chance.is(0.75)) seen = [seen[1], await look()]
    const at = Array.from({ length: chance.is(0.6) ? 1 : 2 + chance.below(3) }, () => {
      const { held, revision } = seen[chance.is(0.8) ? 1 : 0]
      const [does, says] = more(held) ?? toPress(held, revision, chance)
      if (does === 'cast') return orNot(cast(site, code, says.ballot, { person: says.person, how: 'own', picks: { choices: [says.choice], written: [] } }))
      const who = chance.is(0.85) ? ben : ana
      if (does === 'refer') return orNot(makeIt({ ...acting(who), code, form: formOf({}) } as Press, { kind: 'refer', committee: says.committee, words: 'look at this.', until: says.until || null, mover: 'dan' }))
      return orNot(press(does, says, who))
    })
    await Promise.all(at)
    isWhole(await now(code))
  }
}

/** What an evening is about: words of its own, the documents by a tie and by a draft, a position, a committee, and a report. */
const evening = async (): Promise<Partial<Written>[]> => {
  const dues = (await settingsOf(site)).find(({ name }) => name === 'dues/amount')!
  const amount = { what: 'setting' as const, setting: dues, value: { blank: 'how much' } }
  return [
    { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' },
    { mover: 'dan', filled: { from: 'dues', words: 'the dues be [how much] a year.', blanks: [{ name: 'how much', kind: 'money', canWait: true, is: { money: 30, currency: 'USD' }, waits: null }], changes: [amount] } as Filled },
    { kind: 'amendment', title: 'Smaller plots', mover: 'dan', draft: 'plot-sizes' },
    election({ id: 'secretary', title: 'Secretary' }),
    election({ id: 'director', title: 'Director' }, { sits: ['board'], seats: 2 }),
    { title: 'Tool Committee', motion: 'Finn L. join the Tool Committee.', mover: 'eva', effect: { what: 'committee', how: 'joined', committee: { id: 'tool', name: 'Tool Committee' }, who: [{ account: 'finn', name: 'Finn L.' }] } as unknown as Written['effect'] },
    { kind: 'report', title: 'Report of the Treasurer', reporter: 'Cleo M.' },
    { title: 'Work for the committees', motion: null, mover: null, work: [{ committee: 'Tool Committee', tasks: [{ id: 'shears', title: 'sharpening the shears', due: null }, { id: 'leaves', title: 'raking the leaves', due: { month: inDays(60).slice(0, 7) } }] }, { committee: 'Garden Committee', tasks: [{ id: 'roof', title: 'cleaning the shed roof', due: null }] }] },
    { kind: 'amendment', title: 'Quiet hours', mover: 'dan', draft: 'quiet-hours', approvals: [{ from: TOOLS, name: 'the Tool Committee', met: false }], wordForWord: false },
  ]
}

/** What procedure, id, and members were last told of a meeting is what its record says. */
const toldAsItIs = async (code: string): Promise<void> => {
  const held = await now(code)
  const kept = neighbors.kept.filter(({ method }) => method === 'POST').map(({ path, body }) => ({ path, spec: body?.spec ?? {} }))
  const last = (is: (one: (typeof kept)[number]) => boolean) => kept.findLast(is)?.spec
  const draft = held.items.find(({ kind }) => kind === 'amendment')!
  const vote = last(({ path, spec }) => path.endsWith('/votes') && path.includes('plot-sizes') && spec.meeting?.id === code)
  const decided = held.motions.findLast(({ item, isItems, state, outcome }) => item === draft.id && isItems && state === 'decided' && SETTLED.has(outcome ?? ''))
  // Only while the item itself was decided by it is there a vote to tell.
  if (decided && draft.outcome === decided.outcome && decided.for !== null) expect(vote, 'the vote on the draft').toMatchObject({ inFavor: decided.for, against: decided.against })
  else if (!decided && vote) expect(vote.taken, 'a vote that was none').toBe(false)
  const { rows } = await database.pool.query<{ id: string; item: string; does: { what: string } }>('select id, item, does from meetings_ways where meeting = $1', [code])
  for (const way of rows.filter(({ does }) => does.what === 'setting')) {
    const spec = last(({ path, spec: of }) => path === 'decisions' && of.uid === way.id && of.vote)
    if (spec) expect(spec.vote.adopted, 'the dues').toBe(held.items.find(({ id }) => id === way.item)!.outcome === 'adopted')
  }
  for (const { spec, isOther } of (await lookOver(site, code)).all) expect(isOther, `what was told: ${JSON.stringify(spec)}`).toBe(false)
}

const TOOLS = 'committee:tool'
interface Asked {
  id: string
  item: string
  body: string
  what: string
  ended_at: string | null
}
/** Whatever was pressed: what follows a meeting was all done, whoever was asked something is still asked just what the record says, and nothing is on an agenda twice. */
const passedOn = async (): Promise<void> => {
  const { rows: left } = await database.pool.query('select meeting, step from meetings_steps')
  expect(left, 'what follows a meeting').toEqual([])
  const { rows: asked } = await database.pool.query<Asked>("select id, item, body, what, ended_at from meetings_referrals where what <> 'approval'")
  const { rows: items } = await database.pool.query("select i.id, i.meeting, i.state, i.outcome, i.kind, i.minutes_of as \"minutesOf\", i.from_committee as \"fromCommittee\", i.referral, i.asks, i.work, i.title, m.state as is, m.body, m.starts_at as at from meetings_items i join meetings_meetings m on m.tenant = i.tenant and m.code = i.meeting")
  for (const one of asked) {
    const item = items.find(({ id }) => id === one.item)
    const stands = item?.is === 'adjourned' && item.state === 'on' && item.outcome === (one.what === 'work' ? 'adopted' : 'referred')
    if (!stands) expect(one.ended_at, `${one.what} on ${item?.title}, which is ${item?.outcome}, is asked no more`).not.toBeNull()
  }
  for (const item of items.filter(({ is, state, asks }) => is === 'adjourned' && state === 'on' && !asks)) {
    if (item.outcome === 'referred') expect(asked.some(({ id, item: from }) => from === item.id || id === item.referral), `${item.title} is with a committee`).toBe(true)
    if (item.work && item.outcome === 'adopted') expect(asked.filter(({ item: from }) => from === item.id).length, 'work is with each committee').toBe(item.work.length)
  }
  const toDo = items.filter(({ is, state }) => (is === 'planned' || is === 'noticed') && ['on', 'asked', 'waits'].includes(state))
  const lines = await cameFrom(await db(), TENANT, toDo.map(({ id }) => id))
  const things = toDo.map((item) => `${item.meeting}: ${thingOf(item, originOf(lines, item.id))}`)
  expect(things.filter((one, nth) => things.indexOf(one) !== nth), 'what is on an agenda twice').toEqual([])
  // The minutes of each are approved, or on an agenda of whoever held it, wherever there is one to come.
  const { rows: minutes } = await database.pool.query("select m.code, m.body from meetings_meetings m where m.state = 'adjourned' and not exists (select from meetings_minutes one where one.tenant = m.tenant and one.meeting = m.code and one.approved_at is not null)")
  for (const { code, body } of minutes) if (items.some((one) => one.body === body && one.is !== 'adjourned' && one.is !== 'cancelled')) expect(toDo.filter(({ minutesOf, body: of }) => minutesOf === code && of === body).length, `the minutes of ${code}`).toBeGreaterThan(0)
}
const again = async () => {
  await database.pool.query('update meetings_referrals set next_at = clock_timestamp() where next_at is not null')
  await database.pool.query('update meetings_tellings set next_at = now() where next_at is not null')
  await database.pool.query('update meetings_ways set next_at = clock_timestamp() where next_at is not null')
}

describe('whatever anybody presses', () => {
  it.each(Array.from({ length: MANY }, (_, nth) => FIRST + nth))('at meeting %i', async (seed) => {
    const chance = chanceOf(seed)
    await database.pool.query('truncate meetings_referrals')
    const quiet = { ...neighbors.drafts.get('plot-sizes')!, approvals: [{ from: TOOLS, name: 'the Tool Committee', met: false }], wordForWord: false }
    neighbors.drafts.set('quiet-hours', quiet)
    const its = await noticed(...(await evening()))
    const theirs = await toCome(site, TOOLS as BodyRef, dan, 12)
    if (chance.is(0.5)) quiet.approvals[0].met = true
    await pressing(its.code, its.press, chance, 20 + chance.below(80))
    await toItsEnd(its)
    await passedOn()
    await decidedByVotes(its.code)
    electedByVotes(await now(its.code))
    expect(pileOf((await now(its.code)).motions)).toEqual([])
    await tellVotes(site, its.code)

    // One is there already as the committee meets, and as another is put in between.
    const last = await toCome(site, 'membership', ben, 30)
    await passedOn()
    const committee = await begin(theirs, dan)
    await pressing(theirs, committee.press, chance, 10 + chance.below(30))
    await toItsEnd(committee)
    await passedOn()
    quiet.approvals[0].met = chance.is(0.5)
    // Whoever heads it says something of all of that by themselves.
    const { rows: open } = await database.pool.query<Asked>("select id, item, body, what, ended_at from meetings_referrals where ended_at is null and body = 'committee:tool' and what <> 'approval'")
    for (const { id, what } of open.filter(() => chance.is(0.4))) await orNot(what === 'work' ? sayTasksFor(site, dan, id, (tasks) => tasks.map((task) => ({ ...task, done: inDays(0) }))) : sayFor(site, dan, id, { recommends: { what: 'adopt' }, report: 'We like it.' }))

    // The minutes: two say that they are right, and what was wrong in them is put right before or after that.
    const right = async () => {
      const { digest } = (await draftOf(site, its.code))!
      for (const [who, as] of [[ana, 'chair'], [ben, 'secretary']] as const) await orNot(sayRight(site, its.code, who, as, digest))
      await orNot(sendDraft(site, its.code, ben, digest))
    }
    await right()
    const wrong = (await now(its.code)).motions.filter(({ isItems, state, outcome }) => isItems && state === 'decided' && SETTLED.has(outcome ?? ''))
    const other = chance.one(wrong)
    if (other && chance.is(0.4)) {
      const outcome = other.outcome === 'adopted' ? 'lost' : 'adopted'
      const count = outcome === 'adopted' ? { for: 6, against: 0 } : { for: 0, against: 6 }
      await orNot(putRight(site, its.code, ben, { of: `motion:${other.id}`, about: 'It', why: 'The count was the other way round.' }, (held, doing) => putMotionRight(held, other.id, { text: other.words ?? '', outcome, count, method: 'counted' }, doing)))
      await passedOn()
      if (chance.is(0.5)) await right()
    }
    if (chance.is(0.6)) await orNot(its.press('tell', { seen: (await lookOver(site, its.code)).digest }))

    // The next meeting is at them, and says of some of it that it was otherwise.
    const next = await approving(its.code)
    const about = chance.one(wrong)
    const correct = async () => about && next.correct(about.id, { mover: 'Dan W.', method: 'counted', ...(chance.is(0.5) ? { words: 'the organization have a gate.', for: '5', against: '0', outcome: 'adopted' } : { words: about.words ?? 'it be so.', outcome: about.outcome === 'adopted' ? 'lost' : 'adopted', for: about.outcome === 'adopted' ? '1' : '5', against: about.outcome === 'adopted' ? '5' : '0' }) })
    const atMinutes = (held: Held): Pressed | undefined => {
      const item = held.items.find(({ id }) => id === next.item)!
      const which = chance.one(item.corrections)?.id ?? 'none'
      if (chance.is(0.35)) return undefined
      return chance.one<Pressed>([
        ['settled', { item: item.id, which, end: chance.one(['agreed', 'voted', 'rejected', 'new', 'open'])!, method: 'hands', for: '5', against: '0' }],
        ['recorrect', { item: item.id, which, correction: 'It was a gate.' }],
        ['uncorrect', { item: item.id, which }],
        ['approve-minutes', { item: item.id }],
      ])
    }
    /** As they were approved: that they say the same for as long as they are. */
    let approved: { digest: string; at: string } | undefined
    const same = async () => {
      const edition = await approvedOf(site, its.code)
      const { rows: [{ at } = { at: null }] } = await database.pool.query<{ at: string | null }>('select approved_at::text as at from meetings_minutes where meeting = $1', [its.code])
      if (edition && at && approved?.at === at) expect(edition.digest, 'approved minutes').toBe(approved.digest)
      approved = edition && at ? { digest: edition.digest, at } : undefined
    }
    for (let round = 0; round < 6; round += 1) {
      if (chance.is(0.5)) await orNot(correct())
      await pressing(next.code, next.press, chance, 1 + chance.below(4), atMinutes)
      await same()
      // Nobody but that meeting puts anything of it right any more.
      if (approved && other) await expect(putRight(site, its.code, ben, { of: `motion:${other.id}`, about: 'It', why: 'Again.' }, (held, doing) => putMotionRight(held, other.id, { text: 'something else', outcome: 'withdrawn', count: null }, doing))).rejects.toThrow()
    }
    await toItsEnd(next)
    await decidedByVotes(next.code)
    await passedOn()
    await same()
    if (approved) {
      const edition = (await approvedOf(site, its.code))!
      const { corrections } = (await now(next.code)).items.find(({ id }) => id === next.item)!
      expect(edition.approved!.corrections.length, 'the corrections in them').toBeLessThanOrEqual(corrections.filter(({ end }) => isTaken(end)).length)
      expect(edition.minutes, 'the minutes and the record').toEqual((await draftOf(site, its.code))!.minutes)
    }

    // An hour later nothing of it can be taken back.
    await next.anHourLater()
    await orNot(its.press('tell', { seen: (await lookOver(site, its.code)).digest }))
    for (let times = 0; times < 3; times += 1) {
      await again()
      await seeToReferrals(site)
      await sendTellings(site)
      await sendDecisions(site)
      await tellVotes(site, its.code)
      await tellVotes(site, next.code)
    }
    await toldAsItIs(its.code)
    await passedOn()
    // The one after both has what is left, and each of them can be held.
    const end = await begin(last)
    await pressing(last, end.press, chance, 10)
    await toItsEnd(end)
    await passedOn()
  }, 180_000)
})
