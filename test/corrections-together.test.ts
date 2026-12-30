import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { answersTo, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import type { RollAnswer } from '@fairgarden/meetings/lib/live/kinds'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { ballotsOf, onBallot, onRollOf, votesOn } from '@fairgarden/meetings/lib/minutes/correcting'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { areOnList, moverOf, putIn, type SaidRight } from '@fairgarden/meetings/lib/minutes/in-record'
import { draftOf, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { putFactsRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { answerBox, NO_ANSWER, votesBox } from '@fairgarden/meetings/lib/minutes/right-forms'
import { correctionIn, PEOPLE, saidIn } from '@fairgarden/meetings/lib/minutes/saying'
import type { OfRecord } from '@fairgarden/meetings/lib/minutes/since-sent'
import { suggest, suggestionsOf, takeIn } from '@fairgarden/meetings/lib/minutes/suggesting'
import { workOut } from '@fairgarden/meetings/lib/minutes/worked-out'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import type { Site } from '@fairgarden/meetings/lib/site'
import { chanceOf, type Chance } from './helpers/chance'
import { election, formOf, ticking, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/**
 * Whatever was written down wrong at a meeting, and whoever puts which of it
 * right when and in what order: in the end the record is the one of the same
 * meeting where all of it was written down right from the start. Each number is
 * a meeting: up to four corrections of the same or of different things, taken
 * in by the secretary, suggested, or said at the meeting that approves the
 * minutes; some turned down, opened again, or put back.
 *
 * `FG_MEETINGS_TEST_TOGETHER` is how many of them, and
 * `FG_MEETINGS_TEST_FIRST` the first.
 */

let whose: string
/** Nobody can read the documents just now. */
let isUnread = false
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  const asking = askingOf(() => whose, real.askRules)
  return { ...real, askRules: (async (...asked) => (isUnread ? undefined : asking(...asked))) as typeof asking }
})

const MANY = Number(process.env.FG_MEETINGS_TEST_TOGETHER ?? 48)
const FIRST = Number(process.env.FG_MEETINGS_TEST_FIRST ?? 1)
/** More than half, three-quarters, and more than half of all the members there are. */
const THEIRS = ['usual', 'three-quarters', 'removing'] as const

const { database, siteOf, acting, begun, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

type Votes = Readonly<Record<string, number>>
/** What somebody knows about one thing: whatever they leave out they don't know, and take as it is written down. */
type Knows =
  | { of: 'called' | 'removal'; answers?: Readonly<Record<string, RollAnswer | null>>; for?: number; against?: number; suspended?: number; mover?: string; words?: string }
  | { of: 'secretary' | 'greeter'; ballot: number; votes: Votes }
  | { of: 'people'; was: Readonly<Record<string, boolean>> }

/** Everything that somebody can see of it, by the names of whoever it is about. */
const seenOf = (held: Held) => {
  const nameOf = (id: string) => held.attendees.find((one) => one.id === id)?.name ?? id
  const titleOf = (id: string | null) => held.items.find((one) => one.id === id)?.title
  return {
    suspended: held.meeting.suspended,
    there: held.attendees.filter(wasThere).map(({ name, votes }) => `${name}${votes ? '' : ', without a vote'}`).sort(),
    items: held.items.map(({ title, outcome }) => [title, outcome]),
    motions: held.motions.map((one) => ({
      of: titleOf(one.item),
      came: [one.outcome, one.unmet, one.method, one.for, one.against, one.abstained],
      says: [moverOf(held, one), asText(one, 'en')],
      answers: Object.fromEntries([...answersTo(held, one.id)].map(([id, answer]) => [nameOf(id), answer]).sort()),
    })),
    elections: held.elections.map(({ id, state }) => ({
      of: titleOf(id),
      state,
      elected: held.candidates.filter((one) => one.election === id && one.round !== null).map(({ name, round, how }) => [name, round, how]).sort(),
      ballots: ballotsOf(held, id).map((ballot) => [ballot.round, ballot.cast, ballot.needed, Object.fromEntries(votesOn(held, ballot).filter(({ votes }) => votes > 0).map((one) => [onBallot(held, ballot, one.choice)!.name, one.votes]).sort())]),
    })),
  }
}
type Seen = ReturnType<typeof seenOf>

const TITLES = { called: 'Benches', removal: 'A director', secretary: 'Secretary', greeter: 'Greeter' } as const
const idOf = (held: Held, of: Exclude<Knows['of'], 'people'>): string => {
  const item = held.items.find(({ title }) => title === TITLES[of])!.id
  return of === 'called' || of === 'removal' ? held.motions.find((one) => one.item === item)!.id : item
}
const ofRecord = (held: Held, { of }: Knows): string => (of === 'people' ? PEOPLE : idOf(held, of))
/** What the page posts: each box as it is in what they look at, but for what they know. Undefined where there is no box for it so far. */
const boxesOf = (held: Held, knows: Knows): Record<string, string | string[]> | undefined => {
  const its = held.attendees
  if (knows.of === 'people') {
    const [added, ...more] = Object.keys(knows.was).filter((name) => knows.was[name] && !its.some((one) => one.name === name))
    if (more.length > 0) throw new Error('There is one box for a name')
    return { there: its.filter((one) => knows.was[one.name!] ?? wasThere(one)).map(({ id }) => id), ...(added ? { besides: added, 'besides-votes': 'yes' } : {}) }
  }
  const id = idOf(held, knows.of)
  if ('ballot' in knows) {
    const ballots = ballotsOf(held, id)
    return Object.fromEntries(ballots.flatMap((ballot, nth) => votesOn(held, ballot).map((one) => [votesBox(one), String((nth === knows.ballot ? knows.votes[onBallot(held, ballot, one.choice)!.name] : undefined) ?? one.votes)])))
  }
  const motion = held.motions.find((one) => one.id === id)!
  const answers = answersTo(held, id)
  const roll = onRollOf(held, id)
  if (Object.keys(knows.answers ?? {}).some((name) => !roll.some((one) => one.name === name))) return undefined
  const answered = (person: (typeof its)[number]) => (knows.answers && person.name! in knows.answers ? knows.answers[person.name!] : answers.get(person.id)) ?? NO_ANSWER
  return {
    mover: knows.mover ?? moverOf(held, motion),
    words: knows.words ?? asText(motion, 'en'),
    ...(motion.method === 'roll-call' ? Object.fromEntries(roll.map((one) => [answerBox(one.id), answered(one)])) : { for: String(knows.for ?? motion.for), against: String(knows.against ?? motion.against) }),
    ...(knows.suspended === undefined ? {} : { suspended: String(knows.suspended) }),
  }
}
/** Why something wasn't taken. */
const reasonOf = (error: unknown): string => {
  if (error instanceof NotDone) return error.why
  if (error instanceof NotTaken) return Object.values(error.says.wrong ?? {}).join(' ') || String(error.says.error)
  throw error
}

/** Whoever keeps the minutes puts it right by themselves, on its page. */
const putRight = async (code: string, knows: Knows): Promise<void> => {
  const record = (await heldAt(TENANT, code))!
  const boxes = boxesOf(record, knows)
  if (!boxes) throw new NotDone('not-on-roll')
  const about = ofRecord(record, knows)
  const of: OfRecord = knows.of === 'people' ? 'people' : 'ballot' in knows ? `election:${about}` : `motion:${about}`
  await putFactsRight(site, code, ben, { of, about: null, why: 'It was written down wrong.' }, (is, sent) => saidIn(formOf(boxes), is, about, 'en', sent), { locale: 'en', is: () => undefined })
}
const taken = async (code: string, id: string): Promise<void> => {
  let comes: string | undefined
  await takeIn(site, ben, code, id, { locale: 'en', is: (says) => void (comes = says) })
  expect(comes ?? '').not.toContain('undefined')
}

/* The meeting as it was, held by its buttons, with everything written down right. */

const NAMES = ['Ana R.', 'Ben O.', 'Cleo M.', 'Dan W.', 'Eva S.', 'Finn L.'] as const
/** Two who came by, and are on no list before the meeting. */
const GUESTS = ['Gia B.', 'Zed Q.'] as const
const BENCHES: Partial<Written> = { title: TITLES.called, filled: { from: 'buy', words: 'the organization allocate [how much] to the purchase of benches.', blanks: [{ name: 'how much', kind: 'money', canWait: true, is: { money: 80, currency: 'USD' }, waits: null }] }, mover: 'dan' }
/** The same with an amount in it, as somebody types that. */
const allocates = (amount: string) => `the organization allocate ${amount} to the purchase of benches.`
const REMOVAL: Partial<Written> = { title: TITLES.removal, motion: 'Cleo be removed as a director.', mover: 'dan', effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } }

/** What is true of it: as the made-up meetings go, each is one of a few. */
interface Truth {
  code: string
  whose: string
  away: string
  answers: Readonly<Record<string, RollAnswer | null>>
  removal: { for: number; against: number; suspended: number }
  secretary: readonly [Votes]
  greeter: readonly [Votes, Votes]
  seen: Seen
  minutes: string
  tables: readonly string[]
  key: string
}
const truths = new Map<string, Promise<Truth>>()
const textOf = async (code: string) => JSON.stringify(await writtenMinutes((await draftOf(site, code))!.minutes, 'en'))
const holdIt = async (chance: Chance, key: string): Promise<Truth> => {
  const one = await begun(BENCHES, REMOVAL, election({ id: 'secretary', title: TITLES.secretary }), election({ id: 'greeter', title: TITLES.greeter }))
  const { code, press, ids } = one
  const personOf = (held: Held, name: string) => held.attendees.find((each) => each.name === name)!.id
  for (const name of GUESTS) await press('person', { name, votes: 'yes', as: 'here' })
  const away = chance.one(NAMES.filter((name) => name !== 'Ana R.' && name !== 'Ben O.' && name !== 'Dan W.'))!
  await press('mark', { person: personOf(one.now, away), as: 'absent' })
  const there = [...NAMES, ...GUESTS].filter((name) => name !== away)
  const decided = async (motion: string, says: Record<string, string>) => {
    try {
      await press('decide', { motion, adopted: 'yes', ...says })
    } catch (error) {
      if (!reasonOf(error).startsWith('differs-')) throw error
      await press('decide', { motion, adopted: 'no', ...says })
    }
  }
  const upFor = async (item: string, method: string) => {
    await press('step', { step: `item:${item}` })
    const motion = topOf((await press('put', { item })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method })
    return motion
  }

  const called = await upFor(ids[0], 'roll-call')
  const answers = Object.fromEntries(there.map((name) => [name, chance.one(['yes', 'yes', 'yes', 'no', 'no', 'abstain', null] as const)!]))
  for (const [name, as] of Object.entries(answers)) if (as) await press('answer', { motion: called, person: personOf(await now(code), name), as })
  await decided(called, {})

  const removed = await upFor(ids[1], 'counted')
  const removal = { for: 3 + chance.below(4), against: chance.below(2), suspended: chance.below(4) }
  await press('suspended', { motion: removed, suspended: String(removal.suspended) }).catch(() => undefined)
  await decided(removed, { for: String(removal.for), against: String(removal.against) })

  const voted = async (votes: Votes) => {
    const ballot = (await press('open-ballot', { method: 'paper', 'teller-1': 'Ana R.', 'teller-2': 'Zed Q.' })).ballots.at(-1)!
    const boxes = Object.fromEntries(ballot.choices.map(({ id, name }) => [`votes-${id}`, String(votes[name!] ?? 0)]))
    await press('count-ballot', { ballot: ballot.id, ballots: String(Object.values(votes).reduce((sum, many) => sum + many, 0)), blank: '0', 'not-counted': '0', ...boxes })
    await press('declare-ballot', { ballot: ballot.id })
  }
  const elects = async (item: string, names: readonly string[], ballots: readonly Votes[]) => {
    await press('step', { step: `item:${item}` })
    await press('ask-names', { item })
    for (const candidate of names) await press('nominate', { item, candidate })
    for (const { id, election: of } of (await now(code)).candidates) if (of === item) await press('stands', { candidate: id })
    await press('close-names', { item })
    for (const votes of ballots) await voted(votes)
  }
  const secretary = [chance.is(0.5) ? { 'Dan W.': 4, 'Eva S.': 2 } : { 'Dan W.': 2, 'Eva S.': 4 }] as const
  await elects(ids[2], ['Dan W.', 'Eva S.'], secretary)
  const greeter = [{ 'Ben O.': 2, 'Finn L.': 2, 'Gia B.': 2 }, chance.one([{ 'Ben O.': 4, 'Finn L.': 1, 'Gia B.': 1 }, { 'Ben O.': 1, 'Finn L.': 0, 'Gia B.': 5 }])!] as const
  await elects(ids[3], ['Ben O.', 'Finn L.', 'Gia B.'], greeter)
  await press('step', { step: 'adjourn' })
  await press('adjourn')

  // It is kept as it is, for every made-up meeting that is like it.
  const { rows } = await database.pool.query<{ name: string }>("select table_name as name from information_schema.tables where table_schema = 'public' and table_name like 'meetings_%' and table_type = 'BASE TABLE' and table_name <> 'meetings_migrations'")
  const tables = rows.map(({ name }) => name)
  for (const name of tables) await database.pool.query(`create table kept.${key}_${name} as table ${name}`)
  return { code, whose, away, answers, removal, secretary, greeter, seen: seenOf(await now(code)), minutes: await textOf(code), tables, key }
}
beforeAll(async () => void (await database.pool.query('create schema kept')))
/** The database as it was right after that meeting. */
const backTo = async ({ tables, key }: Truth) => {
  const all = tables.map((name) => `insert into ${name} select * from kept.${key}_${name};`)
  await database.pool.query(`begin; set local session_replication_role = replica; truncate ${tables.join(', ')}; ${all.join(' ')} commit;`)
}

/* What was written down wrong of it, and who knows what about that. */

/** Something that is wrong in the record, and what is right. */
interface Wrong {
  wrong: Knows
  right: Knows
}
const others = <Of>(those: readonly Of[], than: Of) => those.filter((one) => one !== than)
/** What of a ballot is other in the one than in the other. */
const otherVotes = (votes: Votes, than: Votes): Votes => Object.fromEntries(Object.entries(votes).filter(([name, many]) => than[name] !== many))
/** What can be wrong, each once: two of them can be about the same vote, and never about the same fact. */
const wrongs = (truth: Truth, chance: Chance): Wrong[] => {
  const { answers, away, removal, secretary, greeter } = truth
  const there = Object.keys(answers)
  const called = chance.some(there, 4).map((name): Wrong => ({ wrong: { of: 'called', answers: { [name]: chance.one(others(['yes', 'no', 'abstain', null] as const, answers[name]))! } }, right: { of: 'called', answers: { [name]: answers[name] } } }))
  // Two of them can be one correction.
  const two = called.splice(0, 2)
  const asOne = (which: 'wrong' | 'right'): Knows => ({ of: 'called', answers: Object.assign({}, ...two.map((one) => (one[which] as { answers: object }).answers)) })
  called.push(...(chance.is(0.4) ? [{ wrong: asOne('wrong'), right: asOne('right') }] : two))
  const count = { for: Math.max(0, removal.for + chance.one([-3, -2, -1, 1])!), against: removal.against + 1 }
  const counts: Wrong[] = chance.is(0.5) ? [{ wrong: { of: 'removal', ...count }, right: { of: 'removal', for: removal.for, against: removal.against } }] : [{ wrong: { of: 'removal', for: count.for }, right: { of: 'removal', for: removal.for } }, { wrong: { of: 'removal', against: count.against }, right: { of: 'removal', against: removal.against } }]
  if (truth.whose === 'removing') counts.push({ wrong: { of: 'removal', suspended: chance.one(others([0, 1, 2, 3, 4], removal.suspended))! }, right: { of: 'removal', suspended: removal.suspended } })
  const ballot = (of: 'secretary' | 'greeter', nth: number, is: Votes, was: Votes): Wrong[] => {
    const [right, wrong] = [otherVotes(is, was), otherVotes(was, is)]
    // Each can know how many voted for one of them.
    return chance.is(0.4) ? Object.keys(right).map((name) => ({ wrong: { of, ballot: nth, votes: { [name]: wrong[name] } }, right: { of, ballot: nth, votes: { [name]: right[name] } } })) : [{ wrong: { of, ballot: nth, votes: wrong }, right: { of, ballot: nth, votes: right } }]
  }
  const [first] = secretary
  const ballots = [
    ...ballot('secretary', 0, first, { 'Dan W.': first['Eva S.'], 'Eva S.': first['Dan W.'] }),
    ...ballot('greeter', 0, greeter[0], { 'Ben O.': 3, 'Finn L.': 2, 'Gia B.': 1 }),
    ...ballot('greeter', 1, greeter[1], { 'Ben O.': greeter[1]['Gia B.'], 'Finn L.': greeter[1]['Finn L.'], 'Gia B.': greeter[1]['Ben O.'] }),
  ]
  const person = chance.one(others(there, 'Zed Q.'))!
  const those: Wrong[] = [
    { wrong: { of: 'people', was: { [away]: true } }, right: { of: 'people', was: { [away]: false } } },
    { wrong: { of: 'people', was: { [person]: false } }, right: { of: 'people', was: { [person]: true } } },
    // Nobody wrote him down at all.
    { wrong: { of: 'people', was: { 'Zed Q.': false } }, right: { of: 'people', was: { 'Zed Q.': true } } },
  ]
  const words: Wrong[] = [
    { wrong: { of: 'called', words: allocates('$85') }, right: { of: 'called', words: allocates(chance.one(['$80', '$80.00', '80'])!) } },
    { wrong: { of: 'called', mover: 'Eva S.' }, right: { of: 'called', mover: 'Dan W.' } },
    { wrong: { of: 'removal', mover: 'Ana R.' }, right: { of: 'removal', mover: 'Dan W.' } },
  ]
  // Most often it is what something comes of, and more than one of the same thing.
  const kinds = [called, called, counts, counts, ballots, ballots, those, words]
  const picked = chance.some([...new Set(chance.some(kinds, 1 + chance.below(3)).flatMap((kind) => chance.some(kind, 1 + chance.below(3))))], 1 + chance.below(4))
  return picked
}

type Its = Awaited<ReturnType<typeof approving>>
/** What somebody does about one of them, step by step: each is done as soon as it can be. */
const whoSays = [dan, eva, finn]

const meeting = async (seed: number) => {
  const chance = chanceOf(seed)
  isUnread = false
  whose = THEIRS[seed % THEIRS.length]
  const key = `${whose.replace('-', '_')}_${Math.floor(seed / THEIRS.length) % Math.max(2, Math.floor(MANY / 60))}`
  if (!truths.has(key)) truths.set(key, holdIt(chanceOf(1000 + truths.size), key))
  const truth = await truths.get(key)!
  await backTo(truth)
  const { code } = truth
  const did: string[] = [`${key}`]
  const say = (what: string, knows?: Knows) => void did.push(knows ? `${what} ${JSON.stringify(knows)}` : what)

  // What is wrong is written down before anybody was sent anything.
  const said: Knows[] = []
  /** What was written down of each at first. */
  const wronglyOf = new Map<Knows, Knows>()
  for (const { wrong, right } of wrongs(truth, chance)) {
    if ('was' in wrong && wrong.was['Zed Q.'] === false) {
      await database.pool.query("delete from meetings_attendees where meeting = $1 and name = 'Zed Q.'", [code])
      await database.pool.query("update meetings_meetings set revision = revision + 1 where code = $1", [code])
      if (truth.answers['Zed Q.'] !== null) {
        const held = await now(code)
        await database.pool.query('delete from meetings_votes where motion = $1 and not exists (select from meetings_attendees one where one.id = meetings_votes.person)', [idOf(held, 'called')])
        await database.pool.query("update meetings_motions one set \"for\" = (select count(*) from meetings_votes where motion = one.id and answer = 'yes'), against = (select count(*) from meetings_votes where motion = one.id and answer = 'no'), abstained = (select count(*) from meetings_votes where motion = one.id and answer = 'abstain') where id = $1", [idOf(held, 'called')])
        said.push({ of: 'called', answers: { 'Zed Q.': truth.answers['Zed Q.'] } })
      }
      said.push(right)
      say('wrong', wrong)
      continue
    }
    try {
      await putRight(code, wrong)
      said.push(right)
      wronglyOf.set(right, wrong)
      say('wrong', wrong)
    } catch (error) {
      reasonOf(error)
    }
  }
  const { digest } = (await draftOf(site, code))!
  await sayRight(site, code, ana, 'chair', digest)
  await sayRight(site, code, ben, 'secretary', digest)
  await sendDraft(site, code, ben, digest)
  const asSent = await now(code)

  /** Those that can be said of what everybody was sent, in every order: the same comes of them. */
  const straight: SaidRight[] = []
  for (const knows of said) {
    const boxes = boxesOf(asSent, knows)
    const right = boxes && (await saidIn(formOf(boxes), asSent, ofRecord(asSent, knows), 'en'))
    if (right) straight.push({ about: knows.of === 'people' ? null : idOf(asSent, knows.of), right })
  }
  const orders = (those: readonly SaidRight[]): SaidRight[][] => (those.length < 2 ? [[...those]] : those.flatMap((one, nth) => orders(those.filter((_, other) => other !== nth)).map((rest) => [one, ...rest])))
  const doing = { by: 'ben', now: new Date(), locale: 'en' as const }
  const came = new Set<string>()
  for (const those of orders(straight).slice(0, 24)) {
    try {
      const is = putIn(asSent, await workOut(site, asSent, those, doing), doing)
      if (areOnList(is)) came.add(JSON.stringify(seenOf(is)))
    } catch (error) {
      came.add(reasonOf(error))
    }
  }
  expect(came.size, did.join('\n')).toBeLessThan(2)
  return { chance, truth, code, said, wronglyOf, say, did, straight, came, asSent: seenOf(asSent) }
}

describe('whatever is put right, in whatever order', () => {
  it.each(Array.from({ length: MANY }, (_, nth) => FIRST + nth))('comes to the same as if it had been written down right: meeting %i', async (seed) => {
    const { chance, truth, code, said, wronglyOf, say, did, straight, came, asSent } = await meeting(seed)
    if (straight.length === said.length && said.length > 0) expect([...came], did.join('\n')).toEqual([JSON.stringify(truth.seen)])

    /** Whoever says something of it before the next meeting, or as it is held. */
    const [sinces, later] = [said.filter(() => chance.is(0.35)), [] as Knows[]]
    for (const one of said) if (!sinces.includes(one)) later.push(one)
    const waiting = later.filter(() => chance.is(0.5))
    const atIt = later.filter((one) => !waiting.includes(one))
    const wrong = wrongs(truth, chance)[0]?.wrong

    /** Each of these is tried until it can be done; when none of what is left can be, it goes round. */
    const all = async (steps: (() => Promise<unknown>)[], isLast = true) => {
      let left = chance.some(steps)
      while (left.length > 0) {
        const still: typeof left = []
        const reasons: string[] = []
        for (const step of left) {
          try {
            await step()
          } catch (error) {
            reasons.push(reasonOf(error))
            if (reasons.at(-1) !== 'nothing-other') still.push(step)
          }
        }
        if (still.length === left.length) {
          if (isLast) throw new Error(`It goes round: ${reasons.join(', ')}\n${did.join('\n')}`)
          return still
        }
        left = chance.some(still)
      }
      return []
    }

    const suggested = async (knows: Knows) => {
      const who = chance.one(whoSays)!
      const record = await now(code)
      const boxes = boxesOf(record, knows)
      if (!boxes) throw new NotDone('not-on-roll')
      const about = ofRecord(record, knows)
      const words = await ticking(formOf(boxes), (form) => correctionIn(acting(who), form, record, about))
      return suggest(site, who, code, { ...words, why: null })
    }
    const before = [
      ...sinces.map((knows) => async () => {
        if (chance.is(0.4)) {
          await putRight(code, knows)
          say('since', knows)
          return
        }
        const id = await suggested(knows)
        await taken(code, id)
        say('taken in', knows)
        const was = wronglyOf.get(knows)
        if (!was || !chance.is(0.25)) return
        // They take that back, and it is open for the next meeting again.
        await putRight(code, was)
        say('put back', was)
      }),
      ...waiting.map((knows) => async () => {
        await suggested(knows)
        say('suggested', knows)
      }),
    ]
    // What can't be said before is said at the meeting.
    const left = await all(before.map((step) => async () => {
      // They go by the book then, for as long as nobody can read what the documents say.
      isUnread = chance.is(0.15)
      await step().finally(() => (isUnread = false))
    }), false)
    if (left.length > 0) say(`${left.length} not said before`)

    const spoken = async (its: Its, knows: Knows) => {
      const { agreedSoFar } = await import('@fairgarden/meetings/lib/minutes/worked-out')
      const so = await agreedSoFar(site, code, await its.corrections(), { by: 'ben', now: new Date(), locale: 'en' })
      const boxes = boxesOf(so!.now, knows)
      if (!boxes) throw new NotDone('not-on-roll')
      await its.correct(ofRecord(so!.now, knows), boxes)
      return (await its.corrections()).at(-1)!
    }
    const settle = async (its: Its, id: string, end: string) => its.press('settled', { item: its.item, which: id, end, method: 'consent' })
    const openOf = async (its: Its) => (await its.corrections()).filter(({ end, isDone }) => !end && !isDone)

    let its = await approving(code)
    const toSay = [...atIt, ...(left.length > 0 ? said : [])]
    if (wrong && chance.is(0.25)) {
      const one = await spoken(its, wrong).catch((error: unknown) => void reasonOf(error))
      if (one) {
        if (chance.is(0.4)) {
          await settle(its, one.id, 'agreed')
          await settle(its, one.id, 'open')
        }
        await settle(its, one.id, 'rejected')
        say('rejected', wrong)
      }
    }
    if (chance.is(0.2)) {
      // The first meeting gets to some of it and puts the minutes off.
      for (const { id } of await openOf(its)) if (chance.is(0.4)) await settle(its, id, 'agreed')
      await its.over()
      say('put off')
      its = await approving(code)
    }
    const agreeToAll = async () => {
      for (const { id, words } of chance.some(await openOf(its))) {
        if (chance.is(0.2)) {
          await settle(its, id, 'rejected')
          // They think again: it is opened again, or somebody says it once more.
          if (chance.is(0.5)) await settle(its, id, 'open')
          else {
            toSay.push(...said)
            say(`turned down: ${words}`)
            continue
          }
        }
        await settle(its, id, 'agreed')
        say(`agreed: ${words}`)
      }
    }
    for (let times = 0; ; times++) {
      if (times > 8) throw new Error(`It goes round\n${did.join('\n')}`)
      const still = await all(toSay.splice(0).map((knows) => async () => {
        isUnread = chance.is(0.1)
        await spoken(its, knows).finally(() => (isUnread = false))
        say('said', knows)
      }), false)
      const open = await openOf(its)
      if (still.length > 0 && open.length === 0) throw new Error(`Nobody can say it\n${did.join('\n')}`)
      if (still.length > 0) toSay.push(...said)
      await agreeToAll()
      if (toSay.length === 0) break
    }

    let is: Seen
    try {
      await its.approve()
      if (chance.is(0.15)) {
        await undo(site, its.code, ben, (await lastDone(TENANT, its.code))!.revision)
        await its.approve()
      }
      is = seenOf(await now(code))
    } catch (error) {
      throw new Error(`${reasonOf(error)}\n${did.join('\n')}`, { cause: error })
    }
    expect(is, did.join('\n')).toEqual(truth.seen)
    expect(await textOf(code)).toBe(truth.minutes)
    // Whatever came of any of it is said beside one of them, and was read as they approved them.
    const outcomesOf = ({ motions, elections }: Seen) => JSON.stringify([motions.map(({ came: [outcome] }) => outcome), elections.map(({ elected }) => elected.map(([name]) => name))])
    if (outcomesOf(asSent) !== outcomesOf(truth.seen)) expect((await its.corrections()).some(({ came: says }) => says), did.join('\n')).toBe(true)
    // Of whatever was suggested and taken in, nothing says that it isn't so.
    expect((await suggestionsOf(TENANT, [code])).filter((one) => one.broughtTo === null && one.takenIn === null)).toEqual([])
  })
})
