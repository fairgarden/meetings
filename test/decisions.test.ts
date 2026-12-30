import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import type { Filled, Value } from '@fairgarden/meetings/lib/blanks'
import { db } from '@fairgarden/meetings/lib/db'
import { actionsOf } from '@fairgarden/meetings/lib/decisions/actions'
import { canTakeItsPlace, NONE_OF_THEM, replaceWith, tookItsPlace } from '@fairgarden/meetings/lib/decisions/later'
import { agree, archive, askAgain, choose, digestOfWay, end, giveTo, goFurther, leave, settle, settleAgainst, takeItsPlace } from '@fairgarden/meetings/lib/decisions/carrying'
import { chosenBefore } from '@fairgarden/meetings/lib/decisions/choosing'
import { findDecisions, type Looked } from '@fairgarden/meetings/lib/decisions/finding'
import type { Does, ServiceAction, Setting, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { isLeft, leftBefore, leftInWords, leftOf, notInForceOf, waitingFor } from '@fairgarden/meetings/lib/decisions/left'
import { lookAt } from '@fairgarden/meetings/lib/decisions/looking'
import { meaningOf } from '@fairgarden/meetings/lib/decisions/meaning'
import { decisionsIn, type Decision, type Way } from '@fairgarden/meetings/lib/decisions/reading'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { canDoNow } from '@fairgarden/meetings/lib/decisions/since'
import { sendDecisions } from '@fairgarden/meetings/lib/decisions/telling'
import type { Row } from '@fairgarden/meetings/lib/emails'
import { emailFor } from '@fairgarden/meetings/lib/emails-written'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { meetingAt, scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { ways } from '@fairgarden/meetings/lib/schema'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { isOnce } from './helpers/clock'
import { election, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/** What a meeting adopted, as it is carried out: by the documents, by a service, by somebody, or by nothing. */

const { database, neighbors, siteOf, begun, noticed, counted, overAndSent, approving } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined }) }))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const TODAY = () => wallAt(new Date(), ZONE).day
const IN = (days: number) => addDays(TODAY(), days)
const cleo: Who = { sub: 'cleo', seats: { bodies: ['membership', 'board', 'executive'], chairs: [], keepsMinutes: [], officer: true } }
type Its = Pick<Meeting, 'code' | 'press'>

const filled = (from: string | null, words: string, is: Record<string, Value | null>, more: Partial<Filled> = {}): Filled => ({
  from,
  words,
  blanks: Object.entries(is).map(([name, value]) => ({ name, kind: name === 'how much' ? 'money' : name === 'date' ? 'date' : 'words', canWait: true, is: value, waits: value ? null : { for: 'meeting' } })),
  ...more,
}) as Filled
const usd = (money: number): Value => ({ money, currency: 'USD' })
const buys = (what = 'two hoses', money = 80): Partial<Written> => ({ mover: 'eva', filled: filled('buy', 'the organization allocate [how much] to the purchase of [what].', { 'how much': usd(money), what: { words: what } }) })
const project = (): Partial<Written> => ({ mover: 'eva', filled: filled('project', 'the organization undertake [project], with a budget of [how much].', { project: { words: 'the cold frame' }, 'how much': usd(300) }) })
const holds = (date: string, what = 'a potluck'): Partial<Written> => ({ mover: 'eva', filled: filled('event', 'the organization hold [what] on [date].', { what: { words: what }, date: { date } }) })
const own = (motion = 'the organization thank the library.', more: Partial<Written> = {}): Partial<Written> => ({ mover: 'dan', title: null, motion, ...more })

const dues = async (): Promise<Setting> => (await settingsOf(site)).find(({ name }) => name === 'dues/amount')!
const bylaw = async (): Promise<Setting> => (await settingsOf(site)).find(({ name }) => name === 'who-may-vote/wait')!
const action = async (id: string): Promise<ServiceAction> => (await actionsOf(site, 'membership', 'en')).actions.find((one) => one.id === id)!
const to = (money: number) => ({ is: money, says: `$${money}` })
const setsDues = async (money = 30, begins?: string): Promise<Does> => ({ what: 'setting', setting: await dues(), value: to(money), ...(begins ? { begins } : {}) })
const suspends = async (more: Partial<Extract<Does, { what: 'service' }>> = {}): Promise<Does> => ({ what: 'service', action: await action('put-on-hold'), values: { member: { is: 'finn', says: 'Finn L.' }, because: { is: 'As agreed.', says: 'As agreed.' } }, ...more })

const adopts = async ({ press }: Its, item: string, how: 'voice' | 'consent' = 'voice') => {
  await press('step', { step: `item:${item}` })
  const motion = topOf((await press('put', { item })).motions)!.id
  await press('second', { motion })
  await press('put-to-vote', { motion, method: how })
  return press('decide', { motion, adopted: 'yes' })
}
const over = async ({ press }: Its) => {
  await press('step', { step: 'adjourn' })
  await press('adjourn')
  await sendDecisions(site)
}
/** One of which everything was adopted, and that is over. */
const held = async (...things: Partial<Written>[]) => {
  const its = await begun(...things)
  for (const id of its.ids) await adopts(its, id)
  await over(its)
  return its
}
const now = async (code: string) => (await heldAt(TENANT, code))!
const all = async (code: string, on = new Date()): Promise<Decision[]> => decisionsIn(site, [(await meetingAt(TENANT, code))!], 'en', { now: on })
const decided = async (id: string, on = new Date()): Promise<Decision> => (await all((await waysOf(id))[0]?.meeting ?? '', on)).find((one) => one.id === id)!
const waysOf = async (id: string): Promise<Way[]> => (await db()).select().from(ways).where(eq(ways.item, id))
const wayOf = async (id: string): Promise<Way> => (await waysOf(id))[0]
const stands = async (id: string, on = new Date()) => {
  const { stands: whole, archived } = await decided(id, on)
  return [whole, archived?.because ?? null]
}
/** It was a week ago: what approves its minutes is held later. */
const aWeekAgo = (code: string) => database.pool.query("update meetings_meetings set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days', started_at = started_at - interval '7 days' where code = $1", [code])
/** The chair and the secretary each say that it is what was decided. */
const both = async (code: string, id: string, way?: string) => {
  for (const [who, as] of [[ana, 'chair'], [ben, 'secretary']] as const) {
    const one = (await waysOf(id)).find((row) => row.id === (way ?? row.id))!
    const { items } = await now(code)
    await agree(site, who, id, one.id, as, digestOfWay(one, items.find((item) => item.id === id)!))
  }
  await sendDecisions(site)
}
const told = (path = /^decisions$/) => neighbors.kept.filter((one) => path.test(one.path) && one.method === 'POST' && (one.body!.spec.vote || !/^decisions$/.test(one.path))).map(({ body }) => body!.spec)
const asked = () => told(/^meetingresults$/)
/** Whatever waits for its turn has it now. */
const again = async () => {
  await database.pool.query('update meetings_ways set next_at = now() where next_at is not null')
  await sendDecisions(site)
}
/** What another service hears of in which order doesn't go by the day, and each of these waits for a service that is away: they are on one of the days. */
const once = it.runIf(isOnce)
const LOOKED: Looked = { find: '', kind: null, body: null, year: null }

describe('what is there by itself', () => {
  it('gives a purchase to the treasurer, and a project or an event to whoever says so', async () => {
    const { code, ids } = await held(buys(), project(), holds(IN(30)))
    expect((await all(code)).map(({ kind, nature, stands: whole, worth, ways: [{ does }] }) => [kind, nature, whole, worth.amount?.money ?? worth.day, does])).toEqual([
      ['purchase', 'ways', 'recorded', 80, { what: 'hand', doer: { position: 'Treasurer' } }],
      ['project', 'ways', 'needs', 300, { what: 'hand', doer: null }],
      ['event', 'ways', 'needs', IN(30), { what: 'hand', doer: null }],
    ])
    await giveTo(site, ana, ids[1], (await wayOf(ids[1])).id, { committee: { id: 'tool', title: 'Tool Committee' } })
    expect(await stands(ids[1])).toEqual(['recorded', null])
    // Nothing of them is told to anybody: only what they would go against is asked.
    expect(told()).toEqual([])
    // They are asked at the same time, so in no order.
    const asked = neighbors.kept.filter(({ path }) => path === 'decisions').map(({ body }) => body!.spec.applies)
    expect(asked).toHaveLength(3)
    expect(asked).toEqual(
      expect.arrayContaining([
        { kind: 'purchase', name: expect.any(String), budget: 80 },
        { kind: 'project', name: expect.any(String), budget: 300 },
        { kind: 'event', name: expect.any(String), date: IN(30) },
      ])
    )
  })

  it('needs somebody to say how, for words that nobody tied to anything', async () => {
    const { code, ids } = await held(own())
    const [one] = await all(code)
    expect([one.kind, one.nature, one.stands, one.ways, one.reads]).toEqual(['other', 'ways', 'needs', [], 'Dan W. moved that the organization thank the library.'])
    await choose(site, ben, ids[0], { what: 'kept' })
    expect(await stands(ids[0])).toEqual(['kept', null])
    // It is current until somebody says that it isn't.
    expect((await decided(ids[0], new Date(Date.now() + 900 * 24 * 60 * 60 * 1000))).archived).toBeNull()
    await archive(site, ana, [], ids[0], { why: 'Replaced on March 9' })
    expect(await stands(ids[0])).toEqual(['kept', 'by-hand'])
    await archive(site, ben, [], ids[0], null)
    expect(await stands(ids[0])).toEqual(['kept', null])
  })

  it('is nothing for what was lost, and nobody can say anything of it', async () => {
    const its = await begun(own())
    const { press, ids } = its
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'voice' })
    await press('decide', { motion, adopted: 'no' })
    await over(its)
    expect(await all(its.code)).toEqual([])
    await expect(choose(site, ben, ids[0], { what: 'kept' })).rejects.toThrow(why('gone'))
  })

  it('leaves who holds a position to those who keep that, and a change to the documents to procedure', async () => {
    const its = await noticed(election({ id: 'secretary', title: 'Secretary' }), { kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes', about: null, mover: 'dan' })
    await its.press('step', { step: `item:${its.ids[0]}` })
    await its.press('ask-names', { item: its.ids[0] })
    await its.press('nominate', { item: its.ids[0], candidate: 'Dan W.' })
    await its.press('close-names', { item: its.ids[0] })
    await its.press('declare-alone', { item: its.ids[0] })
    await counted(its, its.ids[1], ['5', '1'])
    await tellVotes(site, its.code)
    await over(its)
    expect((await all(its.code)).map(({ nature, stands: whole, elected, ways: some }) => [nature, whole, elected, some.length])).toEqual([
      ['people', 'untold', ['Dan W.'], 0],
      ['documents', 'officer', [], 1],
    ])
    // Nobody who kept the meeting has anything to do about it, and it isn't in force: an officer puts it there, in procedure.
    const change = async () => (await all(its.code)).filter(({ id }) => id === its.ids[1])
    expect((await change()).map(isLeft)).toEqual([false])
    expect((await change()).flatMap(notInForceOf)).toEqual([{ decision: its.ids[1], title: expect.any(String), url: expect.stringMatching(/^https?:.*\/drafts\/plot-sizes$/), isReady: true }])
    // The two who kept the meeting are asked to see to it, on their first page and once a week.
    const waits = async (who: Who) => (await waitingFor(site, who, [], 'en')).forOfficer.map(({ meeting, count }) => [meeting.code, count])
    expect([await waits(ana), await waits(ben), await waits(finn)]).toEqual([[[its.code, 1]], [[its.code, 1]], []])
    const weekly = () => emailFor(site, { sub: 'ana', about: { what: 'decisions-left', code: its.code } })
    const both = (await weekly())!
    // Who holds the position is still to be told: that has the subject, and the change is in it.
    expect([both.subject, both.text.replace(/\s+/g, ' ').includes('A change to your documents was adopted, and waits for an officer to put it into force in Procedure.')]).toEqual([expect.stringMatching(/^One decision is not carried out yet: /), true])
    neighbors.drafts.get('plot-sizes')!.state = 'adopted'
    await lookAt(site, ben, its.ids[1], 'en')
    expect((await change()).flatMap(notInForceOf)).toEqual([])
    expect([await waits(ana), (await weekly())!.text.includes('waits for an officer')]).toEqual([[], false])
    // In force, and current until its minutes are approved.
    expect(await stands(its.ids[1])).toEqual(['in-force', null])
    await database.pool.query("insert into meetings_minutes (tenant, meeting, approved_at) values ($1, $2, now()) on conflict (tenant, meeting) do update set approved_at = now()", [TENANT, its.code])
    expect(await stands(its.ids[1])).toEqual(['in-force', 'in-force'])
  })
})

describe('a change to the documents that was adopted', () => {
  it('waits for an officer once it waits for nothing else, and the two hear of it though nothing else is left', async () => {
    const its = await noticed({ kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes', about: null, mover: 'dan' })
    const [item] = its.ids
    await counted(its, item, ['5', '1'])
    await tellVotes(site, its.code)
    await over(its)
    const waits = async () => {
      const [its_] = await all(its.code)
      return [its_.stands, notInForceOf(its_).map(({ isReady }) => isReady), await leftOf(site, (await meetingAt(TENANT, its.code))!, 'en')]
    }
    const weekly = () => emailFor(site, { sub: 'ana', about: { what: 'decisions-left', code: its.code } })
    expect(await waits()).toEqual(['officer', [true], { left: 0, forOfficer: 1 }])
    expect((await weekly())!.subject).toMatch(/^A change to your documents is not in force yet: /)
    // Somebody still has to approve it: it isn't in force, and there is nothing for an officer to do yet.
    await database.pool.query(`update meetings_ways set says = jsonb_set(says, '{state}', '"waiting"') where item = $1`, [item])
    expect(await waits()).toEqual(['waiting', [false], { left: 0, forOfficer: 0 }])
    expect((await waitingFor(site, ben, [], 'en')).forOfficer).toEqual([])
    expect(await weekly()).toBeUndefined()
  })
})

describe('what somebody does by hand', () => {
  it('is done on a day, or won’t be, by whoever does it or keeps the meeting, and goes to the archive by that', async () => {
    const { ids } = await held(buys(), buys('a wheelbarrow', 120))
    const [first, second] = await Promise.all(ids.map(wayOf))
    for (const who of [dan, finn]) await expect(end(site, who, ['Tool Committee Head'], ids[0], first.id, { how: 'done', on: TODAY(), why: null })).rejects.toThrow(why('not-yours'))
    await end(site, cleo, ['Treasurer'], ids[0], first.id, { how: 'done', on: TODAY(), why: null })
    expect((await decided(ids[0])).archived).toEqual({ because: 'done', on: TODAY() })
    await end(site, ben, [], ids[1], second.id, { how: 'wont', on: TODAY(), why: 'We were given one' })
    expect(await stands(ids[1])).toEqual(['wont', 'wont'])
    // Either can be taken back.
    await end(site, cleo, ['Treasurer'], ids[0], first.id, null)
    expect(await stands(ids[0])).toEqual(['recorded', null])
  })

  it('is over with its day, for an event, whether anybody was named or not', async () => {
    const { ids } = await held(holds(IN(3)), holds(IN(3), 'a seed swap'))
    await giveTo(site, ben, ids[1], (await wayOf(ids[1])).id, { person: 'eva', name: 'Eva S.' })
    const later = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
    expect(await Promise.all(ids.map((id) => stands(id)))).toEqual([['needs', null], ['recorded', null]])
    expect(await Promise.all(ids.map((id) => stands(id, later)))).toEqual([['past', 'day-past'], ['past', 'day-past']])
    expect((await decided(ids[0], later)).archived!.on).toBe(IN(4))
  })

  it('is for nobody to do while it goes against something in force', async () => {
    neighbors.decides.against = [{ title: 'What a committee may spend', says: 'No more than $50 at a time.' }]
    const { ids } = await held(buys())
    const { id } = await wayOf(ids[0])
    expect(await stands(ids[0])).toEqual(['against', null])
    await expect(end(site, cleo, ['Treasurer'], ids[0], id, { how: 'done', on: TODAY(), why: null })).rejects.toThrow(why('against-first'))
    await expect(settleAgainst(site, cleo, ids[0], id, 'It is fine.')).rejects.toThrow(why('not-yours'))
    await settleAgainst(site, ana, ids[0], id, 'The members decide about it themselves.')
    expect(await stands(ids[0])).toEqual(['recorded', null])
    await end(site, cleo, ['Treasurer'], ids[0], id, { how: 'done', on: TODAY(), why: null })
    expect(await stands(ids[0])).toEqual(['done', 'done'])
  })

  it('is offered to a service that does the same since, and nothing else is', async () => {
    const { ids } = await held(buys(), project(), own())
    const current = async () => (await findDecisions(site, ben, LOOKED, 'en')).current
    neighbors.does.actions = { membership: [{ id: 'pay', title: 'Pay for it', undo: true, for: 'purchase', asks: [] }, { id: 'put-on-hold', title: 'Suspend a membership', undo: true, asks: [] }] }
    expect(await canDoNow(site, finn, await current(), 'en')).toEqual([])
    const offered = await canDoNow(site, ben, await current(), 'en')
    expect(offered.map(({ action: { id }, those }) => [id, those.map((one) => one.id)])).toEqual([['pay', [ids[0]]]])
    // Nothing goes by itself. Once it is chosen, the service does it in the place of whoever was to.
    expect(asked()).toEqual([])
    await choose(site, ben, ids[0], { what: 'service', action: offered[0].action, values: {} })
    expect((await waysOf(ids[0])).map(({ does }) => does.what)).toEqual(['service'])
    expect(await canDoNow(site, ben, await current(), 'en')).toEqual([])
  })
})

describe('a value in the documents', () => {
  const tied = async (more: Partial<Extract<Tie, { what: 'setting' }>> = {}): Promise<Tie> => ({ what: 'setting', setting: await dues(), value: to(30), ...more })

  it('that was a part of the motion goes to procedure as it was voted on, with everything it asks for, and nobody has to say anything', async () => {
    const its = await noticed(own('the dues be $30 a year.', { title: 'Dues', changes: [await tied()] }))
    await counted(its, its.ids[0], ['5', '1'])
    await over(its)
    const { id } = await wayOf(its.ids[0])
    expect(told()).toEqual([
      {
        uid: id,
        revision: 1,
        body: 'membership',
        heldOn: TODAY(),
        meeting: { id: its.code, startedAt: (await now(its.code)).meeting.startedAt!.toISOString() },
        noticedOn: TODAY(),
        motion: { title: 'Dues', text: 'That the dues be $30 a year.', movedBy: 'Dan W.' },
        minutes: `${SITE_URL}/${its.code}/minutes`,
        // Two are members and have made no account: they count among those who could vote.
        vote: { method: 'counted', adopted: true, present: 6, entitled: 8, inFavor: 5, against: 1 },
        applies: { kind: 'setting', setting: 'dues/amount', value: 30 },
      },
    ])
    expect(await stands(its.ids[0])).toEqual(['officer', null])
    neighbors.decides.putIntoForce(id)
    await lookAt(site, finn, its.ids[0], 'en')
    expect(await stands(its.ids[0])).toEqual(['in-force', null])
  })

  it('waits for its day: that goes with it, and only where it comes after the meeting', async () => {
    const day = IN(60)
    const its = await begun(own('the dues be $30 a year from then on.', { changes: [await tied({ begins: { is: day, says: 'that day' } })] }), own('the dues be $35 a year from today.', { changes: [await tied({ value: to(35), begins: { is: TODAY(), says: 'today' } })] }))
    for (const id of its.ids) await adopts(its, id)
    await over(its)
    expect(told().map(({ applies, effectiveOn }) => [applies.value, effectiveOn])).toEqual([[30, day], [35, undefined]])
    const { decision } = (await lookAt(site, ben, its.ids[0], 'en'))!
    expect([decision.stands, decision.ways[0].says]).toEqual(['waiting', expect.objectContaining({ state: 'waiting', effectiveOn: day, missing: [expect.stringMatching(/^It takes effect on /)] })])
    neighbors.decides.today = () => day
    await lookAt(site, ben, its.ids[0], 'en')
    expect(await stands(its.ids[0])).toEqual(['officer', null])
  })

  once('is told in the order it was decided in, and not in that of the agenda, though the first of them did not get there', async () => {
    const its = await begun(...(await Promise.all([30, 35, 40].map(async (money) => own(`the dues be $${money} a year.`, { changes: [await tied({ value: to(money) })] })))))
    for (const nth of [2, 0, 1]) await adopts(its, its.ids[nth])
    let isLost = false
    neighbors.instead = ({ body }) => {
      if (isLost || body?.spec?.applies?.value !== 40) return undefined
      isLost = true
      return { status: 503 }
    }
    await over(its)
    // Those that wait for it are asked for now and then.
    for (let nth = 0; nth < 3; nth += 1) await again()
    expect([isLost, told().map(({ applies }) => applies.value)]).toEqual([true, [40, 30, 35]])
  })

  /** What nothing gets through for, however often it is tried. */
  const isLost = (lost: (spec: Record<string, any>) => boolean) => {
    const its = { is: true, tried: 0 }
    neighbors.instead = ({ body }) => {
      if (!its.is || !body?.spec || !lost(body.spec)) return undefined
      its.tried += 1
      return { status: 503 }
    }
    return its
  }

  once('is not told any more once the later one was, where the first of them did not get there for long: the later one is what holds, and the page says so', async () => {
    const its = await begun(...(await Promise.all([30, 35].map(async (money) => own(`the dues be $${money} a year.`, { changes: [await tied({ value: to(money) })] })))))
    for (const id of its.ids) await adopts(its, id)
    const lost = isLost(({ applies }) => applies?.value === 30)
    await over(its)
    for (let nth = 0; nth < 3; nth += 1) await again()
    expect((await wayOf(its.ids[1])).toldAt).toBeNull()
    for (let nth = 0; nth < 8; nth += 1) await again()
    lost.is = false
    neighbors.kept.length = 0
    await again()
    await again()
    // It was told before that, and nobody hears of the first one after it.
    expect(told()).toEqual([])
    expect((await wayOf(its.ids[1])).toldAt).not.toBeNull()
    expect((await stands(its.ids[0]))[0]).toBe('replaced')
    expect(await tookItsPlace(site, ben, (await meetingAt(TENANT, its.code))!, await wayOf(its.ids[0]), 'en')).toMatchObject({ id: its.ids[1] })
  })

  it('goes at once where the first of them is from another day on: then both hold, each from its own', async () => {
    const its = await begun(own('the dues be $30 a year from then on.', { changes: [await tied({ begins: { is: IN(40), says: 'then' } })] }), own('the dues be $35 a year.', { changes: [await tied({ value: to(35) })] }))
    for (const id of its.ids) await adopts(its, id)
    const lost = isLost(({ applies }) => applies?.value === 30)
    await over(its)
    expect((await wayOf(its.ids[1])).toldAt).not.toBeNull()
    lost.is = false
    await again()
    expect([(await wayOf(its.ids[0])).toldAt, (await wayOf(its.ids[0])).replaced]).toEqual([expect.any(Date), null])
  })

  it('goes by the blank it was tied to, as that was filled in at the meeting', async () => {
    const motion = filled('dues', 'the dues be [how much] a year.', { 'how much': null }, { changes: [await tied({ value: { blank: 'how much' } })] })
    const its = await begun({ mover: 'dan', filled: motion })
    await its.press('step', { step: `item:${its.ids[0]}` })
    const id = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
    await its.press('second', { motion: id })
    const { items } = await now(its.code)
    expect(items.find((one) => one.id === its.ids[0])!.filled!.blanks[0].is).toBeNull()
    const suggested = topOf((await its.press('suggest', { motion: id, 'is:how much': '32' })).motions)!.suggested.at(-1)!
    await its.press('settle', { motion: id, which: suggested.id, 'is-in': 'yes' })
    await its.press('put-to-vote', { motion: id, method: 'voice' })
    await its.press('decide', { motion: id, adopted: 'yes' })
    await over(its)
    expect(told().map(({ applies }) => applies)).toEqual([{ kind: 'setting', setting: 'dues/amount', value: 32 }])
  })

  it('is let go where the meeting put its words otherwise: somebody has to choose then', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [await tied()] }))
    const { press, ids } = its
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    await press('second', { motion })
    await press('say', { motion, words: 'the dues stay as they are, and everybody brings a plant.' })
    await press('put-to-vote', { motion, method: 'voice' })
    await press('decide', { motion, adopted: 'yes' })
    await over(its)
    expect([await waysOf(ids[0]), told()]).toEqual([[], []])
    expect((await all(its.code))[0].stands).toBe('needs')
  })

  it('that somebody chose afterwards goes once the chair and the secretary have both looked at that very thing, and nobody else can say so', async () => {
    const { code, ids: [id] } = await held(own('the dues be $30 a year from March on.'))
    await expect(choose(site, eva, id, await setsDues())).rejects.toThrow(why('not-yours'))
    const way = await choose(site, ben, id, await setsDues())
    const item = async () => (await now(code)).items.find((one) => one.id === id)!
    const digest = async () => digestOfWay(await wayOf(id), await item())
    expect(await stands(id)).toEqual(['agree', null])
    for (const who of [dan, finn]) await expect(agree(site, who, id, way, 'chair', await digest())).rejects.toThrow(why('not-yours'))
    await expect(agree(site, ana, id, way, 'chair', 'something else')).rejects.toThrow(why('changed-since'))
    await agree(site, ana, id, way, 'chair', await digest())
    // The chair doesn’t keep the minutes; an officer who was there can say it for either of the two, and not for both.
    await expect(agree(site, ana, id, way, 'secretary', await digest())).rejects.toThrow(why('not-yours'))
    await sendDecisions(site)
    expect(told()).toEqual([])

    // The day was missing. With it, it is something else, and both have to look again.
    await choose(site, ben, id, await setsDues(30, IN(60)))
    const other = await wayOf(id)
    expect([(await waysOf(id)).length, other.chair, other.does]).toEqual([1, null, expect.objectContaining({ begins: IN(60) })])
    await agree(site, cleo, id, other.id, 'chair', await digest())
    await expect(agree(site, cleo, id, other.id, 'secretary', await digest())).rejects.toThrow(why('same-person'))
    await agree(site, ben, id, other.id, 'secretary', await digest())
    await sendDecisions(site)
    expect(told()).toEqual([expect.objectContaining({ applies: { kind: 'setting', setting: 'dues/amount', value: 30 }, effectiveOn: IN(60) })])
    // What was told is not for anybody to take out any more.
    await expect(leave(site, ben, id, other.id)).rejects.toThrow(why('over'))
    // Until it is in force it can still be another: the two look at it again, and it is told in place of the first.
    expect(await choose(site, ben, id, await setsDues(32, IN(60)))).toBe(other.id)
    expect(await stands(id)).toEqual(['agree', null])
    await both(code, id)
    expect(told().map(({ uid, revision, applies }) => [uid, revision, applies.value])).toEqual([[other.id, 1, 30], [other.id, 2, 32]])
    neighbors.decides.putIntoForce(other.id)
    await lookAt(site, ben, id, 'en')
    await expect(choose(site, ben, id, await setsDues(35))).rejects.toThrow(why('is-carried-out'))
  })

  it('that was voted on as it is stays that: somebody who takes something else is told so', async () => {
    const { ids: [id] } = await held(own('the dues be $30 a year.', { changes: [await tied()] }))
    await expect(choose(site, ben, id, await setsDues(35))).rejects.toThrow(why('is-carried-out'))
    expect(told()).toHaveLength(1)
  })

  it('that goes further than what was decided is for the next meeting to vote on, in those words', async () => {
    const { ids: [id] } = await held(own('the board look into the dues.'))
    const way = await choose(site, ben, id, await setsDues(30, IN(60)))
    const words = { title: 'Dues', motion: 'the dues be $30 a year.', about: 'It goes further than what we decided.' }
    await expect(goFurther(site, finn, id, way, words)).rejects.toThrow(why('not-yours'))
    await expect(goFurther(site, ana, id, way, words)).rejects.toThrow(why('no-next'))
    const code = await scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: IN(30), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    expect(await goFurther(site, ana, id, way, words)).toEqual({ meeting: code })
    const [item] = (await now(code)).items.filter(({ kind }) => kind === 'motion')
    expect([item.motion, item.changes]).toEqual([words.motion, [expect.objectContaining({ what: 'setting', value: to(30), begins: expect.objectContaining({ is: IN(60) }) })]])
    expect(await stands(id)).toEqual(['next', null])
    await sendDecisions(site)
    expect(told()).toEqual([])
    await database.pool.query("update meetings_items set outcome = 'lost' where id = $1", [item.id])
    expect(await stands(id)).toEqual(['given-up', null])
  })

  it('is kept as it is while procedure can’t be reached, and says why where it says no', async () => {
    const { code, ids: [id] } = await held(own('the dues be $30 a year.'))
    await choose(site, ben, id, await setsDues())
    neighbors.instead = ({ path }) => (path === 'decisions' ? { status: 503 } : undefined)
    await both(code, id)
    expect(await wayOf(id)).toMatchObject({ state: 'waiting', says: null, nextAt: expect.any(Date) })
    expect(await stands(id)).toEqual(['on-its-way', null])
    neighbors.decides.settings = neighbors.decides.settings.filter(({ name }) => name !== 'dues/amount')
    neighbors.instead = () => undefined
    await again()
    expect(await wayOf(id)).toMatchObject({ state: 'refused', problem: 'UnknownSetting', nextAt: null })
    expect(await stands(id)).toEqual(['refused', null])
    // Asked once more it goes again; and what was refused can be left.
    await askAgain(site, ana, id, (await wayOf(id)).id)
    await sendDecisions(site)
    expect(await stands(id)).toEqual(['refused', null])
    await leave(site, ben, id, (await wayOf(id)).id)
    expect((await all(code))[0].stands).toBe('needs')
  })

  it('stays with this service where there is no procedure', async () => {
    const { code, ids: [id] } = await held(own('the dues be $30 a year.'))
    await choose(site, ben, id, await setsDues())
    const url = process.env.FG_MEETINGS_PROCEDURE_URL
    process.env.FG_MEETINGS_PROCEDURE_URL = ''
    try {
      await both(code, id)
      expect(await wayOf(id)).toMatchObject({ toldAt: null, nextAt: null, state: 'waiting' })
      expect(told()).toEqual([])
    } finally {
      process.env.FG_MEETINGS_PROCEDURE_URL = url
    }
  })

  it('that nobody objected to says who was there, and waits where that was too few', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [await tied()] }))
    const { attendees } = await now(its.code)
    for (const { id, account } of attendees) if (account === 'eva') await its.press('mark', { person: id, as: 'absent' })
    neighbors.decides.quorum = 6
    await adopts(its, its.ids[0], 'consent')
    await over(its)
    expect(told()[0].vote).toEqual({ method: 'consent', adopted: true, present: 5, entitled: 8 })
    expect([await stands(its.ids[0]), (await wayOf(its.ids[0])).says!.missing]).toEqual([['waiting', null], ['Nobody objected, and 5 of 8 was there.']])
  })

  it('is somebody else’s to put back where something else is in force by now, and is never told again', async () => {
    const { code, ids: [id] } = await held(own('the dues be $30 a year.'))
    await choose(site, ben, id, await setsDues())
    await both(code, id)
    const { id: uid } = await wayOf(id)
    neighbors.decides.putSomethingElse(uid, 40)
    const { decision } = (await lookAt(site, ben, id, 'en'))!
    expect([decision.stands, decision.ways[0].says!.differs]).toEqual(['otherwise', [{ title: 'Dues', decided: 'The dues are $30 a year.', says: 'The dues are $40 a year.' }]])
    await again()
    await sendDecisions(site)
    expect(told()).toHaveLength(1)
  })

  describe('that a later meeting decided something else about', () => {
    /** That the dues be $30, told and with an officer; and what was decided since. */
    const overtaken = async () => {
      const its = await held(own('the dues be $30 a year.', { changes: [await tied()] }))
      const { id: uid } = await wayOf(its.ids[0])
      neighbors.decides.sayDecidedSince(uid, 'The dues stay $25')
      return { ...its, id: its.ids[0], uid }
    }

    it('says so, and nothing more comes of it once somebody who keeps the meeting says that it took its place', async () => {
      const { id, uid } = await overtaken()
      const { decision } = (await lookAt(site, ben, id, 'en'))!
      expect([decision.stands, decision.ways[0].says!.missing]).toEqual(['officer', [expect.stringContaining('“The dues stay $25”')]])
      await expect(takeItsPlace(site, dan, id, uid)).rejects.toThrow(why('not-yours'))
      // Nothing was decided here since, so there is nothing to pick from.
      await replaceWith(site, ben, id, uid, null, 'en')
      await sendDecisions(site)
      const [first, second] = told()
      expect([second.revision, second.vote.adopted]).toEqual([2, false])
      // Everything else is as it was.
      expect({ ...second, revision: 1, vote: { ...second.vote, adopted: true } }).toEqual(first)
      expect([(await wayOf(id)).says!.state, await stands(id)]).toEqual(['given-up', ['replaced', 'replaced']])
      await again()
      expect(told()).toHaveLength(2)
      await expect(choose(site, ben, id, await setsDues(35))).resolves.not.toBe(uid)
    })

    it('is known by its name, as the one about the same thing or the one that somebody picked', async () => {
      const { id, uid, code } = await overtaken()
      await aWeekAgo(code)
      const [since, other] = [await held(own('the dues stay $25.', { title: 'The dues stay' }), own('the organization thank the library.', { title: 'Thanks' })), await held(own('the dues be looked at in May.', { title: 'In May' }))]
      await choose(site, ben, since.ids[0], await setsDues(25))
      const its = async () => (await lookAt(site, ben, id, 'en'))!.held.meeting
      const { those, same } = await canTakeItsPlace(site, ben, await its(), await wayOf(id), 'en')
      expect(those.map(({ title }) => title)).toEqual(['In May', 'Thanks', 'The dues stay'])
      expect(same).toBe(since.ids[0])
      // Nothing of a meeting before it is among them.
      expect((await canTakeItsPlace(site, ben, (await meetingAt(TENANT, other.code))!, await wayOf(id), 'en')).those).toEqual([])
      expect((await tookItsPlace(site, ben, await its(), await wayOf(id), 'en'))?.title).toBe('The dues stay')
      // Which one it was is asked, and of those alone.
      for (const picked of [null, id]) await expect(replaceWith(site, ben, id, uid, picked, 'en')).rejects.toThrow(expect.objectContaining({ says: { wrong: { later: 'needs-later' } } }) as never)
      await expect(replaceWith(site, dan, id, uid, other.ids[0], 'en')).rejects.toThrow(why('not-yours'))
      await replaceWith(site, ben, id, uid, other.ids[0], 'en')
      expect((await tookItsPlace(site, finn, await its(), await wayOf(id), 'en'))?.title).toBe('In May')
    })

    it('is said to have been none of those there are', async () => {
      const { id, uid, code } = await overtaken()
      await aWeekAgo(code)
      const since = await held(own('the dues stay $25.', { title: 'The dues stay' }))
      await choose(site, ben, since.ids[0], await setsDues(25))
      await replaceWith(site, ben, id, uid, NONE_OF_THEM, 'en')
      expect(await tookItsPlace(site, ben, (await lookAt(site, ben, id, 'en'))!.held.meeting, await wayOf(id), 'en')).toBeUndefined()
    })

    it('stays as it was decided where it is in force by then', async () => {
      const { id, uid } = await overtaken()
      await takeItsPlace(site, ben, id, uid)
      neighbors.decides.putIntoForce(uid)
      await sendDecisions(site)
      const way = await wayOf(id)
      expect([way.replaced, way.says!.state, (await stands(id))[0]]).toEqual([null, 'in-force', 'in-force'])
      await again()
      expect(told()).toHaveLength(2)
      await expect(takeItsPlace(site, ben, id, uid)).rejects.toThrow(why('is-carried-out'))
    })
  })

  it('is told as what will be until it is so, and as what was to be once it won’t', async () => {
    const { code, ids } = await held(own('the dues be $30 a year.'), own('the dues be $30 a year, once more.'))
    const meant = async (item: string) => meaningOf((await lookAt(site, ben, item, 'en'))!.decision.ways[0], 'en')
    for (const id of ids) await choose(site, ben, id, await setsDues())
    expect(await meant(ids[0])).toBe(`The apps will go by $30 instead of $25 for “Dues: How much are the dues for a year?”`)
    for (const id of ids) await both(code, id)
    expect(await meant(ids[0])).toBe(`The apps will go by $30 instead of $25 for “Dues: How much are the dues for a year?”`)
    neighbors.decides.putIntoForce((await wayOf(ids[0])).id)
    neighbors.decides.putSomethingElse((await wayOf(ids[1])).id, 40)
    expect(await meant(ids[0])).toBe(`The apps go by $30 instead of $25 for “Dues: How much are the dues for a year?”`)
    expect(await meant(ids[1])).toBe(`The apps were to go by $30 instead of $25 for “Dues: How much are the dues for a year?”`)
  })
})

describe('a policy', () => {
  it('that nobody has written is begun in procedure at once, and is one the two agree to once it is there', async () => {
    const { code, ids: [id] } = await held(own('there be a rule about dogs.'))
    await choose(site, ben, id, { what: 'draft', draft: null, title: null })
    await sendDecisions(site)
    const { id: uid, says } = await wayOf(id)
    expect([told().map(({ applies }) => applies), says!.state, await stands(id)]).toEqual([[{ kind: 'draft' }], 'to-write', ['needs', null]])
    neighbors.decides.writeIn(uid, [{ title: 'Dogs', before: null, after: 'A dog is on a leash.' }])
    await lookAt(site, ben, id, 'en')
    expect(await stands(id)).toEqual(['agree', null])
    await both(code, id)
    expect(told().at(-1)).toMatchObject({ revision: 2, applies: { kind: 'draft', name: says!.draft!.name, version: expect.any(String) } })
    expect((await stands(id))[0]).toBe('officer')
  })

  it('that is in a draft already has the day of that draft, and none is sent with it', async () => {
    neighbors.drafts.set('dogs', { title: 'Dogs', state: 'open', version: 'sha256-dogs', texts: [{ title: 'Dogs', before: null, after: 'A dog is on a leash.' }], effectiveOn: IN(90) })
    const { code, ids: [id] } = await held(own('the rule about dogs be adopted.'))
    await choose(site, ben, id, { what: 'draft', draft: 'dogs', title: 'Dogs' })
    await both(code, id)
    expect(told().map(({ applies, effectiveOn }) => [applies.name, effectiveOn])).toEqual([['dogs', undefined]])
    expect((await wayOf(id)).says).toMatchObject({ state: 'waiting', effectiveOn: IN(90) })
  })

  it('and a service can both come of one motion, and it is done once both are', async () => {
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended, and the dues be $30.'))
    await choose(site, ben, id, await setsDues())
    await choose(site, ben, id, await suspends())
    for (const { id: way } of await waysOf(id)) await both(code, id, way)
    expect((await all(code))[0].each).toEqual(['officer', 'done'])
    expect(await stands(id)).toEqual(['officer', null])
  })
})

describe('what a service does', () => {
  it('is asked of it once, as it was decided, and as soon as both have said so', async () => {
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended.'))
    await choose(site, ben, id, await suspends())
    await sendDecisions(site)
    expect(asked()).toEqual([])
    await both(code, id)
    const { id: uid } = await wayOf(id)
    expect(asked()).toEqual([{ uid, revision: 1, meeting: { body: 'membership', name: expect.any(String), heldOn: TODAY(), url: `${SITE_URL}/${code}/minutes` }, action: 'put-on-hold', values: { member: 'finn', because: 'As agreed.' }, approved: false }])
    expect(await stands(id)).toEqual(['done', null])
  })

  it('has the count with it where there was one', async () => {
    const its = await begun(own('Finn’s membership be suspended.'))
    await counted(its, its.ids[0], ['4', '1'])
    await over(its)
    await choose(site, ben, its.ids[0], await suspends())
    await both(its.code, its.ids[0])
    expect(asked()[0].vote).toEqual({ for: 4, against: 1, present: 6, entitled: 8 })
  })

  it('that it doesn’t do says why, in its own words, and is asked for again only by somebody', async () => {
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended.'))
    neighbors.does.refuses = () => ({ reason: 'DocumentsSayNo', message: 'Your organization’s documents say no: They speak for themselves first.' })
    await choose(site, ben, id, await suspends())
    await both(code, id)
    expect((await wayOf(id)).says).toEqual({ state: 'refused', reason: 'DocumentsSayNo', missing: ['Your organization’s documents say no: They speak for themselves first.'] })
    expect(await stands(id)).toEqual(['refused', null])
    await again()
    expect(asked()).toHaveLength(1)
    neighbors.does.refuses = () => undefined
    await askAgain(site, ben, id, (await wayOf(id)).id)
    await sendDecisions(site)
    expect(await stands(id)).toEqual(['done', null])
    // What is new since is a telling of its own, as it looks at one that it has refused again.
    expect(asked().map(({ revision }) => revision)).toEqual([1, 2])
  })

  const suspension = async (member: string, more: Partial<Extract<Tie, { what: 'service' }>> = {}): Promise<Tie[]> => [{ what: 'service', action: await action('put-on-hold'), values: { member: { is: member, says: member }, because: { is: 'As agreed.', says: 'As agreed.' } }, ...more }]
  const lift = async (member: string) => suspension(member, { action: { ...(await action('put-on-hold')), id: 'take-off-hold', title: 'End a suspension' } })
  /** Two of them about somebody, and the first doesn't get there for longer than the second waits. */
  const outOfOrder = async (first: Tie[], second: Tie[]) => {
    const { membership } = neighbors.does.actions
    neighbors.does.actions = { membership: [...membership, { ...membership.find(({ id }) => id === 'put-on-hold')!, id: 'take-off-hold', title: 'End a suspension' }] }
    const its = await begun(own('the first be so.', { changes: first }), own('the second be so.', { changes: second }))
    for (const id of its.ids) await adopts(its, id)
    let isGone = true
    neighbors.instead = ({ body }) => (isGone && body?.spec?.action === 'put-on-hold' && body.spec.values.member === 'finn' && body.spec.values.because === 'As agreed.' ? { status: 503 } : undefined)
    await over(its)
    for (const id of its.ids) await both(its.code, id)
    const sooner = (await wayOf(its.ids[1])).toldAt !== null
    for (let nth = 0; nth < 10; nth += 1) await again()
    isGone = false
    await again()
    await again()
    return { ...its, sooner }
  }

  once('about one person doesn’t wait for what it does about another', async () => {
    const { ids, sooner } = await outOfOrder(await suspension('finn'), await suspension('eva'))
    expect(sooner).toBe(true)
    expect(await Promise.all(ids.map((id) => stands(id)))).toEqual([['done', null], ['done', null]])
  })

  once('about the same person has somebody say whether the first still holds, where the second went before it and isn’t all of it', async () => {
    const { ids, code } = await outOfOrder(await suspension('finn'), await lift('finn'))
    expect([asked().map(({ action: does }) => does), await Promise.all(ids.map((id) => stands(id)))]).toEqual([['take-off-hold'], [['refused', null], ['done', null]]])
    const [first] = await waysOf(ids[0])
    expect(first).toMatchObject({ problem: 'LaterFirst', toldAt: null, replaced: null })
    expect(await tookItsPlace(site, ben, (await meetingAt(TENANT, code))!, first, 'en')).toMatchObject({ id: ids[1] })
    // Nothing more comes of it where whoever kept the meeting says that the second took its place: no app hears of it, however often it is looked at.
    await expect(replaceWith(site, finn, ids[0], first.id, null, 'en')).rejects.toThrow(why('not-yours'))
    await replaceWith(site, ben, ids[0], first.id, null, 'en')
    await sendDecisions(site)
    await settle(site, code)
    await again()
    expect([asked().length, await stands(ids[0]), (await wayOf(ids[0])).replaced]).toEqual([1, ['replaced', 'replaced'], { by: 'ben', at: expect.any(String), later: ids[1] }])
    expect((await all(code)).map(({ each }) => each)).toEqual([['replaced'], ['done']])
  })

  once('about the same person is told in place of the second where somebody asks for it again', async () => {
    const { ids } = await outOfOrder(await suspension('finn'), await lift('finn'))
    await askAgain(site, ben, ids[0], (await wayOf(ids[0])).id)
    await sendDecisions(site)
    expect([asked().map(({ action: does }) => does), (await stands(ids[0]))[0]]).toEqual([['take-off-hold', 'put-on-hold'], 'done'])
  })

  once.each([['isn’t all of it', 'lift'], ['is all of it', 'anew']])('about the same person is told after all where the second %s, and is put right as lost', async (_, which) => {
    const { ids, code } = await outOfOrder(await suspension('finn'), which === 'lift' ? await lift('finn') : await suspension('finn', { values: { member: { is: 'finn', says: 'Finn L.' }, because: { is: 'As they asked.', says: 'As they asked.' } } }))
    expect((await stands(ids[0]))[0]).toBe(which === 'lift' ? 'refused' : 'replaced')
    await database.pool.query("update meetings_items set outcome = 'lost' where id = $1", [ids[1]])
    await database.pool.query("update meetings_motions set outcome = 'lost' where item = $1", [ids[1]])
    await settle(site, code)
    await sendDecisions(site)
    await again()
    expect(asked().at(-1)).toMatchObject({ action: 'put-on-hold', values: { because: 'As agreed.' } })
    expect([(await stands(ids[0]))[0], (await wayOf(ids[0])).says?.later]).toEqual(['done', undefined])
  })

  once('about the same person is over where the second does all of it anew, and waits for somebody where it had more in it', async () => {
    const [member, because, until] = [{ is: 'finn', says: 'Finn L.' }, { is: 'As they asked.', says: 'As they asked.' }, { is: IN(40), says: 'then' }]
    const second = await suspension('finn', { values: { member, because } })
    const { ids } = await outOfOrder(await suspension('finn'), second)
    expect([(await stands(ids[0]))[0], (await stands(ids[1]))[0]]).toEqual(['replaced', 'done'])
    const more = await outOfOrder(await suspension('finn', { values: { member, because: { is: 'As agreed.', says: 'As agreed.' }, until } }), second)
    expect([(await stands(more.ids[0]))[0], (await stands(more.ids[1]))[0]]).toEqual(['refused', 'done'])
  })

  once('about the same person is told again where it was refused for want of the first', async () => {
    let isSuspended = false
    neighbors.does.refuses = ({ action: does }) => {
      if (does === 'take-off-hold' && !isSuspended) return { reason: 'NotSuspended', message: 'Nobody has suspended them.' }
      isSuspended = does === 'put-on-hold'
      return undefined
    }
    const { ids, sooner } = await outOfOrder(await suspension('finn'), await lift('finn'))
    expect(sooner).toBe(false)
    expect([isSuspended, await Promise.all(ids.map((id) => stands(id)))]).toEqual([false, [['done', null], ['done', null]]])
    expect(asked().filter(({ action: does }) => does === 'take-off-hold').map(({ revision }) => revision)).toEqual([1, 2])
  })

  it('that can’t be undone waits for the minutes, and is told with a higher number then', async () => {
    const its = await begun(own('Finn’s membership be ended.'))
    await counted(its, its.ids[0], ['5', '0'])
    await overAndSent(its)
    const [id] = its.ids
    await choose(site, ben, id, { what: 'service', action: await action('end-membership'), values: { member: { is: 'finn', says: 'Finn L.' }, because: { is: 'As agreed.', says: 'As agreed.' } } })
    await both(its.code, id)
    expect([await stands(id), (await wayOf(id)).says!.missing]).toEqual([['waiting', null], ['This can’t be undone, so it’s done once the minutes are approved.']])
    const next = await approving(its.code)
    await next.approve()
    await sendDecisions(site)
    // The meeting that approved them can still take that back.
    await next.over()
    await sendDecisions(site)
    expect(asked().map(({ approved }) => approved)).toEqual([false])
    await next.anHourLater()
    await sendDecisions(site)
    expect(asked().map(({ revision, approved }) => [revision, approved])).toEqual([[1, false], [2, true]])
    expect(await stands(id)).toEqual(['done', 'done'])
  })

  it('on a later day is told on that day, and not before it', async () => {
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended from then on.'))
    const day = IN(20)
    await choose(site, ben, id, await suspends({ begins: day }))
    await both(code, id)
    expect([asked(), await stands(id)]).toEqual([[], ['waiting', null]])
    const { nextAt } = await wayOf(id)
    expect(wallAt(nextAt!, ZONE)).toEqual({ day, time: '00:00' })
    // Once that is so, it goes.
    await database.pool.query(`update meetings_ways set does = jsonb_set(does, '{begins}', to_jsonb($1::text)), chair = null, secretary = null, state = 'chosen' where id = $2`, [TODAY(), (await wayOf(id)).id])
    await both(code, id)
    expect(asked()).toHaveLength(1)
  })

  it('is taken back where the meeting goes on after all, and what was decided is undone', async () => {
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended.'))
    await choose(site, ben, id, await suspends())
    await both(code, id)
    for (const what of ['adjourned', 'step', 'decision'] as const) {
      const last = (await lastDone(TENANT, code))!
      expect(last.what).toBe(what)
      await undo(site, code, ben, last.revision)
    }
    const { motions } = await now(code)
    const { press } = await pressing(code)
    await press('decide', { motion: motions[0].id, adopted: 'no' })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    await sendDecisions(site)
    expect(asked().at(-1)).toMatchObject({ revision: 2 })
    expect(asked().at(-1)).not.toHaveProperty('values')
    expect(await all(code)).toEqual([])
  })

  it('says it where nobody is left who can let people in', async () => {
    neighbors.does.leavesNobody = true
    const { code, ids: [id] } = await held(own('Finn’s membership be suspended.'))
    await choose(site, ben, id, await suspends())
    await both(code, id)
    expect([await stands(id), (await wayOf(id)).says]).toEqual([['done', null], { state: 'done', reason: 'NobodyLeft', missing: [expect.stringMatching(/^Nobody can let new members in now\./)] }])
  })
})

describe('once the minutes are approved', () => {
  it('procedure is told, once and with its number, and the decision goes to the archive once it is in force', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [{ what: 'setting', setting: await dues(), value: to(30) }] }))
    await counted(its, its.ids[0], ['5', '1'])
    await aWeekAgo(its.code)
    await overAndSent(its)
    await sendDecisions(site)
    const { id: uid } = await wayOf(its.ids[0])
    neighbors.decides.putIntoForce(uid)
    const next = await approving(its.code)
    await next.approve()
    await next.over()
    await next.anHourLater()
    await sendDecisions(site)
    await again()
    expect(told(/\/approval$/)).toEqual([{ revision: 1, heldOn: TODAY(), meeting: { id: next.code, startedAt: expect.stringMatching(/Z$/) }, minutes: `${SITE_URL}/${next.code}/minutes` }])
    expect(told()).toHaveLength(1)
    expect(await stands(its.ids[0])).toEqual(['in-force', 'in-force'])
  })

  it('by a meeting later the same day, procedure is told as well', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [{ what: 'setting', setting: await dues(), value: to(30) }] }))
    await counted(its, its.ids[0], ['5', '1'])
    await database.pool.query("update meetings_meetings set started_at = started_at - interval '2 seconds' where code = $1", [its.code])
    await overAndSent(its)
    const next = await approving(its.code)
    await next.approve()
    await next.over()
    await next.anHourLater()
    await sendDecisions(site)
    const [{ meeting }] = told()
    const approvals = told(/\/approval$/)
    expect(approvals.map(({ meeting: { id } }) => id)).toEqual([next.code])
    expect(approvals[0].meeting.startedAt > meeting.startedAt).toBe(true)
    expect((await wayOf(its.ids[0])).state).toBe('told')
  })

  it('it is in force until something adopted later takes its place, and says until when, in the archive', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [{ what: 'setting', setting: await dues(), value: to(30) }] }))
    await counted(its, its.ids[0], ['5', '1'])
    await over(its)
    const { id: uid } = await wayOf(its.ids[0])
    neighbors.decides.putIntoForce(uid)
    neighbors.decides.putInItsPlace(uid, 35, { since: '2027-09-01T16:04:00.000Z', title: 'Dues of $35' })
    await lookAt(site, finn, its.ids[0], 'en')
    expect(await stands(its.ids[0])).toEqual(['replaced', 'replaced'])
    const [{ ways: [way], archived }] = await decisionsIn(site, [(await meetingAt(TENANT, its.code))!], 'en')
    expect([way.until, archived]).toEqual(['2027-09-01', { because: 'replaced', on: '2027-09-01' }])
  })

  it('it is in force all the same where only a part of it says something else since, and says which decision that was', async () => {
    const its = await begun(own('the dues be $30 a year.', { changes: [{ what: 'setting', setting: await dues(), value: to(30) }] }))
    await counted(its, its.ids[0], ['5', '1'])
    await over(its)
    const { id: uid } = await wayOf(its.ids[0])
    neighbors.decides.putIntoForce(uid)
    neighbors.decides.putInPlaceOfPart(uid, { since: '2027-09-01T16:04:00.000Z', title: 'Quiet for 8 again' })
    await lookAt(site, finn, its.ids[0], 'en')
    const [{ stands: whole, each, ways: [way], changed, archived }] = await decisionsIn(site, [(await meetingAt(TENANT, its.code))!], 'en')
    expect([whole, each, archived]).toEqual(['in-force', ['in-force'], null])
    expect([way.until, way.changed, changed]).toEqual([undefined, { on: '2027-09-01', title: 'Quiet for 8 again' }, { on: '2027-09-01', title: 'Quiet for 8 again' }])
  })

  it('of two values, the one that nothing took the place of has the decision in force', async () => {
    const both = [{ what: 'setting', setting: await dues(), value: to(30) }, { what: 'setting', setting: await bylaw(), value: { is: 60, says: '60 days' } }] satisfies Tie[]
    const its = await noticed(own('the dues be $30 a year, and new members wait 60 days for their vote.', { changes: both }))
    await counted(its, its.ids[0], ['6', '0'])
    await over(its)
    const [first, second] = (await decided(its.ids[0])).ways
    for (const { id } of [first, second]) neighbors.decides.putIntoForce(id)
    neighbors.decides.putInItsPlace(first.id, 35, { since: '2027-09-01T16:04:00.000Z', title: 'Dues of $35' })
    await lookAt(site, finn, its.ids[0], 'en')
    const { stands: whole, each, changed, archived } = await decided(its.ids[0])
    expect([whole, each, changed, archived]).toEqual(['in-force', ['replaced', 'in-force'], { on: '2027-09-01', title: 'Dues of $35' }, null])
    neighbors.decides.putInItsPlace(second.id, 30, { since: '2027-10-01T16:04:00.000Z', title: 'A shorter wait' })
    await lookAt(site, finn, its.ids[0], 'en')
    const later = await decided(its.ids[0])
    expect([later.stands, later.changed, later.archived]).toEqual(['replaced', null, { because: 'replaced', on: '2027-10-01' }])
  })

  describe('and put something right', () => {
    /** The dues, as they were voted on a week ago: in words of their own, or with the amount and the day in blanks. */
    const voted = async (what: Partial<Written>, isInForce: boolean) => {
      const its = await begun(what)
      await counted(its, its.ids[0], ['5', '1'])
      await aWeekAgo(its.code)
      await overAndSent(its)
      await sendDecisions(site)
      const [id] = its.ids
      const { id: uid } = await wayOf(id)
      if (isInForce) neighbors.decides.putIntoForce(uid)
      await lookAt(site, ben, id, 'en')
      const next = await approving(its.code)
      const [motion] = (await now(its.code)).motions
      const putRight = async (words: string) => {
        await next.correct(motion.id, { mover: 'Dan W.', words, for: '5', against: '1', outcome: 'adopted' })
        await next.approve()
        // It can still be taken back until that meeting is over.
        await sendDecisions(site)
        expect(told()).toHaveLength(1)
        await next.over()
        await next.anHourLater()
        await sendDecisions(site)
      }
      return { ...its, id, uid, putRight, vote: { heldOn: TODAY(), meeting: { id: next.code, startedAt: expect.stringMatching(/Z$/) }, minutes: `${SITE_URL}/${next.code}/minutes`, vote: { method: 'consent', adopted: true, present: 6, entitled: 8 } } }
    }
    /** March of next year: a day that is over by then is none to begin on. */
    const YEAR = Number(TODAY().slice(0, 4)) + 1
    const inBlanks = async () => ({ mover: 'dan', filled: filled('dues', 'the dues be [how much] a year from [date] on.', { 'how much': usd(30), date: { date: `${YEAR}-03-01` } }, { changes: [{ what: 'setting', setting: await dues(), value: { blank: 'how much' }, begins: { blank: 'date' } }] }) })
    const values = () => told().map(({ revision, applies, effectiveOn }) => [revision, applies.value, effectiveOn])

    it('has the two look again where the words are the meeting’s own, and it goes with the vote on that once it is in force', async () => {
      const { code, id, uid, putRight, vote } = await voted(own('the dues be $30 a year.', { changes: [{ what: 'setting', setting: await dues(), value: to(30) }] }), true)
      await putRight('the dues be $35 a year.')
      // Nobody can say for them that it is still the same, and nothing is told until they have.
      expect([values(), told(/approval$/), await stands(id)]).toEqual([[[1, 30, undefined]], [], ['agree', null]])
      expect(await choose(site, ben, id, await setsDues(35))).toBe(uid)
      await both(code, id)
      expect([values(), told()[1].corrected]).toEqual([[[1, 30, undefined], [2, 35, undefined]], vote])
      expect(told(/approval$/)).toEqual([{ revision: 1, heldOn: vote.heldOn, meeting: vote.meeting, minutes: vote.minutes }])
      // It is in force as it was, until somebody puts what is right there too.
      expect([(await waysOf(id)).length, await stands(id)]).toEqual([1, ['in-force', null]])
      await expect(choose(site, ben, id, await setsDues(40))).rejects.toThrow(why('is-carried-out'))
    })

    it('goes by itself where only the amount is another', async () => {
      const { id, putRight, vote } = await voted(await inBlanks(), true)
      await putRight(`the dues be $35 a year from March 1, ${YEAR} on.`)
      expect([values(), told()[1].corrected]).toEqual([[[1, 30, `${YEAR}-03-01`], [2, 35, `${YEAR}-03-01`]], vote])
      expect(await stands(id)).toEqual(['in-force', null])
      await again()
      expect(told()).toHaveLength(2)
    })

    it('changes nothing in the documents where only the day is another', async () => {
      const { id, putRight, vote } = await voted(await inBlanks(), true)
      await putRight(`the dues be $30 a year from March 15, ${YEAR} on.`)
      expect([values(), told()[1].corrected]).toEqual([[[1, 30, `${YEAR}-03-01`], [2, 30, `${YEAR}-03-15`]], vote])
      expect(await stands(id)).toEqual(['in-force', 'in-force'])
    })

    it('is told as it is instead, as long as it is not in force', async () => {
      const { id, putRight } = await voted(await inBlanks(), false)
      await putRight(`the dues be $35 a year from March 15, ${YEAR} on.`)
      expect([values(), told()[1].corrected]).toEqual([[[1, 30, `${YEAR}-03-01`], [2, 35, `${YEAR}-03-15`]], undefined])
      expect([(await wayOf(id)).isApprovalTold, await stands(id)]).toEqual([true, ['waiting', null]])
    })
  })

  it('a service does what was meant instead, and is told so with the approval', async () => {
    const its = await begun(own('Finn’s membership be suspended.'))
    await counted(its, its.ids[0], ['5', '0'])
    await aWeekAgo(its.code)
    await overAndSent(its)
    const [id] = its.ids
    const uid = await choose(site, ben, id, await suspends())
    await both(its.code, id)
    const next = await approving(its.code)
    const [motion] = (await now(its.code)).motions
    await next.correct(motion.id, { mover: 'Dan W.', words: 'Eva’s membership be suspended.', for: '5', against: '0', outcome: 'adopted' })
    await next.approve()
    await next.over()
    await next.anHourLater()
    await sendDecisions(site)
    expect([asked().length, await stands(id)]).toEqual([1, ['agree', null]])
    expect(await choose(site, ben, id, await suspends({ values: { member: { is: 'eva', says: 'Eva S.' }, because: { is: 'As agreed.', says: 'As agreed.' } } }))).toBe(uid)
    await both(its.code, id)
    expect(asked().map(({ revision, values, approved }) => [revision, values.member, approved])).toEqual([[1, 'finn', false], [2, 'eva', true]])
    await expect(choose(site, ben, id, await suspends())).rejects.toThrow(why('is-carried-out'))
  })
})

/** The buttons of a meeting that is there already. */
const pressing = async (code: string): Promise<Pick<Meeting, 'press'>> => {
  const { doIt } = await import('@fairgarden/meetings/lib/live/deeds')
  const { formOf } = await import('./helpers/meeting')
  return {
    press: async (does, says = {}, who = ben) => {
      await doIt({ site, place: { tenant: `host~${TENANT}`, locale: 'en' }, who, roles: [], session: undefined as never, code, form: formOf({ do: does, ...says }) } as never)
      return now(code)
    },
  }
}

describe('everything that was decided', () => {
  it('is found by its words, its kind, who decided it, and its year, in both lists', async () => {
    const { ids } = await held(buys('two hoses'), buys('a hose reel', 40), own('the organization thank the library for its hoses.'))
    await end(site, ben, [], ids[1], (await wayOf(ids[1])).id, { how: 'done', on: TODAY(), why: null })
    const find = async (more: Partial<Looked>, who = finn) => {
      const { current, archived } = await findDecisions(site, who, { ...LOOKED, ...more }, 'en')
      return [current.map(({ id }) => ids.indexOf(id)), archived.map(({ id }) => ids.indexOf(id))]
    }
    expect(await find({})).toEqual([[0, 2], [1]])
    expect(await find({ find: 'HOSE' })).toEqual([[0, 2], [1]])
    expect(await find({ find: 'hoses eva' })).toEqual([[0], []])
    expect(await find({ kind: 'purchase' })).toEqual([[0], [1]])
    expect(await find({ kind: 'other', find: 'treasurer' })).toEqual([[], []])
    expect(await find({ body: 'board' })).toEqual([[], []])
    expect(await find({ year: Number(TODAY().slice(0, 4)) })).toEqual([[0, 2], [1]])
    expect(await find({ year: 1999 })).toEqual([[], []])
    // Whoever has nothing to do with who decided it doesn't see it.
    expect(await find({}, { sub: 'nobody', seats: { bodies: [], chairs: [], keepsMinutes: [], officer: false } })).toEqual([[], []])
    expect(await lookAt(site, { sub: 'nobody', seats: { bodies: [], chairs: [], keepsMinutes: [], officer: false } }, ids[0], 'en')).toBeUndefined()
  })

  it('can be chosen again with what the motion has for it by now', async () => {
    const { ids: [id], code } = await held(own('Finn’s membership be suspended.', { changes: [{ what: 'service', action: { ...(await action('put-on-hold')) }, values: { member: { is: 'finn', says: 'Finn L.' } } }] }))
    // What was tied to it and can't be told so far, as something is missing, is offered as it is.
    const item = (await now(code)).items.find((one) => one.id === id)!
    expect(chosenBefore(item, await waysOf(id))).toEqual([expect.objectContaining({ what: 'service', values: { member: { is: 'finn', says: 'Finn L.' } } })])
  })
})

describe('what is left of a meeting', () => {
  const next = (days: number, kind: 'regular' | 'special' = 'regular') => scheduleMeeting(site, ben, { body: 'membership', kind, title: null, purpose: kind === 'special' ? 'The roof' : null, at: { day: IN(days), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
  const at = async (code: string) => (await meetingAt(TENANT, code))!

  it('is on the agenda of the next one of the same people, and of no other', async () => {
    const { code, ids } = await held(buys(), own(), own('there be a rule about dogs.'))
    const [special, first, second] = [await next(10, 'special'), await next(20), await next(40)]
    expect(await leftBefore(site, await at(first), 'en')).toEqual([{ code, at: expect.any(Date), count: 2 }])
    expect(await leftInWords(site, await at(first), { locale: 'en', timeZone: ZONE })).toEqual([expect.stringMatching(/^From \w+ \d+: 2 decisions are not carried out yet\.$/)])
    expect(await leftBefore(site, await at(second), 'en')).toEqual([])
    expect(await leftBefore(site, await at(special), 'en')).toEqual([])
    const noticeOf = async (of: string) => (await written(site, (await wholeMeeting(TENANT, of))!, 'notice')).text
    expect(await noticeOf(first)).toContain('2 decisions are not carried out yet')
    expect(await noticeOf(second)).not.toContain('not carried out yet')
    await choose(site, ben, ids[1], { what: 'kept' })
    await archive(site, ben, [], ids[2], { why: null })
    // What somebody does by hand doesn't hold it up, and nor does what was put away.
    expect(await leftBefore(site, await at(first), 'en')).toEqual([])
  })

  it('waits for whoever kept it, and what is to be done by hand for whoever does that', async () => {
    const { code, ids } = await held(buys(), own('the dues be $30 a year.'))
    const waits = async (who: Who, roles: readonly string[] = []) => {
      const { kept, theirs } = await waitingFor(site, who, roles, 'en')
      return [kept.map(({ meeting, count }) => [meeting.code, count]), theirs.map(({ id }) => ids.indexOf(id))]
    }
    expect(await waits(ben)).toEqual([[[code, 1]], []])
    expect(await waits(cleo, ['Treasurer'])).toEqual([[], [0]])
    expect(await waits(finn)).toEqual([[], []])
    // Once one of the two has said so it only waits for the other.
    const way = await choose(site, ben, ids[1], await setsDues())
    const item = (await now(code)).items.find(({ id }) => id === ids[1])!
    await agree(site, ana, ids[1], way, 'chair', digestOfWay(await wayOf(ids[1]), item))
    expect([await waits(ana), await waits(ben)]).toEqual([[[], []], [[[code, 1]], []]])
  })

  it('has both reminded once a week, for as long as anything is', async () => {
    const { code, ids } = await held(own())
    const rows = async () => (await database.pool.query<{ sub: string; about: Row['about']; next_at: Date }>("select sub, about, next_at from meetings_emails where about->>'what' = 'decisions-left' order by next_at, sub")).rows
    const all26 = await rows()
    expect([all26.length, all26[0].sub, all26[1].sub, wallAt(all26[0].next_at, ZONE), wallAt(all26.at(-1)!.next_at, ZONE)]).toEqual([52, 'ana', 'ben', { day: IN(7), time: '09:00' }, { day: IN(26 * 7), time: '09:00' }])
    const email = await emailFor(site, { sub: 'ana', about: all26[0].about })
    expect([email!.subject, email!.text.includes(`/${code}/decisions`), email!.text.includes('library')]).toEqual([expect.stringMatching(/^One decision is not carried out yet: /), true, false])
    await choose(site, ben, ids[0], { what: 'kept' })
    expect(await emailFor(site, { sub: 'ana', about: all26[0].about })).toBeUndefined()
  })
})
