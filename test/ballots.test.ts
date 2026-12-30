import { beforeAll, describe, expect, it, vi } from 'vitest'
import { digestOn, forgetUnopened, sendFromHome, sentFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import { cast } from '@fairgarden/meetings/lib/ballots/casting'
import { bringDevice, deviceAt, devicesOf, passedBallot, sayWho, useTurn } from '@fairgarden/meetings/lib/ballots/devices'
import { whoCanTell, type Picks } from '@fairgarden/meetings/lib/ballots/kinds'
import { declaredLast, howMany } from '@fairgarden/meetings/lib/live/balloting'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { answerFor, refreshRoster } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, useMeetings, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben, dan, eva } from './helpers/people'

/** Ballots with a database: that everybody votes once, that nobody ever finds out what, and what is there when one is closed. */

const { database, neighbors, siteOf, begun, noticed, planned, inSession } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
const [secretary, directors] = [election({ id: 'secretary', title: 'Secretary' }), election({ id: 'director', title: 'Director' }, { sits: ['board'], seats: 2 })]
const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const wrong = (says: Record<string, unknown>) => expect.objectContaining({ says }) as never
const YES: Picks = { choices: ['yes'], written: [] }
const NO: Picks = { choices: ['no'], written: [] }
const BLANK: Picks = { choices: [], written: [] }

const ballotIn = (held: Held) => held.ballots.at(-1)!
const personOf = (held: Held, account: string) => held.attendees.find((one) => one.account === account)!.id
const now = async (code: string) => (await heldAt(TENANT, code))!
const rows = async (table: string) => (await database.pool.query(`select * from meetings_${table}`)).rows as Record<string, unknown>[]
const counts = async () => Object.fromEntries((await rows('ballot_counts')).map(({ choice, votes }) => [choice, votes]))

/** The benches are before the meeting, seconded, with a ballot on them open. */
const onBenches = async ({ code, ids, press }: Meeting, method = 'own-devices', says: Record<string, string> = {}): Promise<Held> => {
  await press('step', { step: `item:${ids[0]}` })
  const held = await press('put', { item: ids[0] })
  await press('second', { motion: topOf(held.motions)!.id })
  await press('open-ballot', { method, ...says })
  return now(code)
}
const votes = (code: string, held: Held, account: string, picks: Picks, how: 'own' | 'passed' = 'own') => cast(site, code, ballotIn(held).id, { person: personOf(held, account), how, picks })

describe('a ballot on everybody’s own device', () => {
  it('counts each vote once, says how many have voted, and what they came to only as it is closed', async () => {
    const its = await begun(benches)
    const held = await onBenches(its)
    expect(ballotIn(held)).toMatchObject({ method: 'own-devices', state: 'open', words: 'the organization have two benches.', seats: 1, voters: 6, cast: null, absentee: null })
    for (const [who, picks] of [['ana', YES], ['ben', YES], ['dan', YES], ['eva', NO]] as const) expect(await votes(its.code, held, who, picks)).toBeUndefined()
    await votes(its.code, held, 'finn', BLANK)
    const open = await now(its.code)
    expect([howMany(open, ballotIn(open)), ballotIn(open).cast, open.meeting.revision - held.meeting.revision]).toEqual([{ voted: 5, of: 6 }, null, 5])
    // What it comes to so far is with nobody, not even with whoever keeps the meeting.
    expect(open.counts).toEqual([])

    const closed = await its.press('close-ballot', { ballot: ballotIn(open).id })
    expect(ballotIn(closed)).toMatchObject({ state: 'closed', cast: 4, blank: 1, voters: 6 })
    expect(await counts()).toEqual({ yes: 3, no: 1, blank: 1 })
    await expect(votes(its.code, held, 'cleo', YES)).rejects.toThrow(why('ballot-closed'))
    // Three of four is a majority, so nothing else can be written down.
    await expect(its.press('declare-ballot', { ballot: ballotIn(open).id, adopted: 'no' })).rejects.toThrow(wrong({ error: 'differs-adopted' }))
    const over = await its.press('declare-ballot', { ballot: ballotIn(open).id, adopted: 'yes' })
    expect([ballotIn(over).state, over.items.find(({ id }) => id === its.ids[0])!.outcome]).toEqual(['declared', 'adopted'])
    expect(over.motions[0]).toMatchObject({ method: 'ballot', for: 3, against: 1, abstained: 1 })
  })

  it('takes one of a hundred presses of the same person, and loses none of fifty who press at once', async () => {
    const its = await planned(benches)
    for (let nth = 1; nth <= 45; nth += 1) await database.pool.query('insert into meetings_attendees (tenant, meeting, account, name, votes, status) values ($1, $2, $3, $4, true, $5)', [TENANT, its.code, `new-${nth}`, `Neighbor ${nth}`, 'here'])
    const held = await onBenches(await inSession(its))
    const people = held.attendees.filter(({ votes: may }) => may).map(({ account }) => account!)
    expect(people).toHaveLength(51)
    const [last, ...fifty] = people
    const twice = await Promise.allSettled(Array.from({ length: 20 }, () => votes(its.code, held, last, NO)))
    expect(twice.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
    for (const one of twice) if (one.status === 'rejected') expect(one.reason).toEqual(why('already-voted'))
    await Promise.all(fifty.map((who, nth) => votes(its.code, held, who, nth % 5 === 0 ? NO : YES)))
    expect(await counts()).toEqual({ yes: 40, no: 11 })
    expect(await rows('ballot_turns')).toHaveLength(51)
  })

  it('is closed by one press while somebody votes: they are in the count, or are told that they are not', async () => {
    const its = await begun(benches)
    const held = await onBenches(its)
    await votes(its.code, held, 'ana', YES)
    const [, ...cast] = await Promise.allSettled([its.press('close-ballot', { ballot: ballotIn(held).id }), ...(['dan', 'eva', 'finn', 'cleo'] as const).map((who) => votes(its.code, held, who, YES))])
    const taken = cast.filter(({ status }) => status === 'fulfilled').length
    for (const one of cast) if (one.status === 'rejected') expect(one.reason).toEqual(why('ballot-closed'))
    expect([(await counts()).yes, ballotIn(await now(its.code)).cast]).toEqual([1 + taken, 1 + taken])
  })

  it('is not for whoever has no vote, has gone, or is at another meeting or of another garden', async () => {
    const its = await begun(benches)
    await its.press('person', { name: 'A guest', votes: 'no', as: 'here' })
    await its.press('mark', { person: personOf(its.now, 'finn'), as: 'left' })
    const held = await onBenches(its)
    const id = ballotIn(held).id
    const guest = held.attendees.find(({ name }) => name === 'A guest')!.id
    for (const person of [guest, personOf(held, 'finn'), '00000000-0000-4000-8000-000000000000']) await expect(cast(site, its.code, id, { person, how: 'own', picks: YES })).rejects.toThrow(why('no-vote'))
    const other = await planned(benches)
    await expect(cast(site, other.code, id, { person: personOf(held, 'ana'), how: 'own', picks: YES })).rejects.toThrow(why('gone'))
    await expect(cast({ tenant: 'another.garden' }, its.code, id, { person: personOf(held, 'ana'), how: 'own', picks: YES })).rejects.toThrow(why('gone'))
    // On a motion there is yes and no, and nothing of anybody's own.
    for (const picks of [{ choices: ['perhaps'], written: [] }, { choices: [], written: ['perhaps'] }]) await expect(votes(its.code, held, 'ana', picks)).rejects.toThrow(why('moved-on'))
    expect(await votes(its.code, held, 'ana', { choices: ['yes', 'no'], written: [] })).toEqual({ wrong: 'too-many' })
    expect([await rows('ballot_turns'), await rows('ballot_counts')]).toEqual([[], []])
    // Whoever comes late votes too.
    await its.press('mark', { person: personOf(held, 'finn'), as: 'here' })
    await votes(its.code, held, 'finn', YES)
    expect(await counts()).toEqual({ yes: 1 })
  })

  it('has everything else wait until it is declared, or dropped for a reason that everybody sees', async () => {
    const its = await begun(benches, { ...benches, title: 'Hoses' })
    const held = await onBenches(its)
    const { id } = ballotIn(held)
    for (const who of ['ana', 'ben', 'dan'] as const) await votes(its.code, held, who, YES)
    for (const [does, says] of [['step', { step: `item:${its.ids[1]}` }], ['put', { item: its.ids[1] }], ['stop-vote', { motion: held.motions[0].id }], ['open-ballot', { method: 'own-devices' }]] as const) await expect(its.press(does, says)).rejects.toThrow()
    await expect(its.press('drop-ballot', { ballot: id })).rejects.toThrow(wrong({ wrong: { why: 'needs-why' } }))
    const dropped = await its.press('drop-ballot', { ballot: id, why: 'Two of us had not heard the motion.' })
    expect(ballotIn(dropped)).toMatchObject({ state: 'dropped', why: 'Two of us had not heard the motion.', cast: null })
    expect([dropped.motions[0].state, await rows('ballot_turns'), await rows('ballot_counts')]).toEqual(['pending', [], []])
    // Held again it is the first one still: the one before was none.
    await its.press('open-ballot', { method: 'own-devices' })
    const again = await now(its.code)
    expect([ballotIn(again).round, again.ballots]).toEqual([1, [expect.objectContaining({ state: 'dropped' }), expect.objectContaining({ state: 'open' })]])
    await votes(its.code, again, 'ana', NO)
    expect(await counts()).toEqual({ no: 1 })
  })
})

describe('one device that goes round', () => {
  const round = async () => {
    const its = await begun(benches)
    await its.press('mark', { person: personOf(its.now, 'finn'), as: 'online' })
    const held = await onBenches(its, 'passed')
    const { id } = ballotIn(held)
    const cookie = await bringDevice((await passedBallot(TENANT, its.code))!)
    const digits = async () => (await deviceAt(TENANT, cookie))!.digits
    const passes = (who: string, picks: Picks, by = cookie) => cast(site, its.code, id, { person: personOf(held, who), how: 'passed', picks }, (tx) => useTurn(tx, TENANT, by, id, personOf(held, who)))
    return { ...its, held, id, cookie, digits, passes }
  }

  it('is let in by the digits it shows, which are new after five wrong ones', async () => {
    const { press, id, digits, cookie } = await round()
    const first = await digits()
    expect(first).toMatch(/^\d{6}$/)
    const other = first === '000000' ? '000001' : '000000'
    await expect(press('let-in', { ballot: id, digits: '12' })).rejects.toThrow(wrong({ wrong: { digits: 'needs-digits' } }))
    for (let times = 0; times < 5; times += 1) await expect(press('let-in', { ballot: id, digits: other })).rejects.toThrow(wrong({ wrong: { digits: 'wrong-digits' } }))
    const next = await digits()
    if (next !== first) await expect(press('let-in', { ballot: id, digits: first })).rejects.toThrow(wrong({ wrong: { digits: 'wrong-digits' } }))
    await press('let-in', { ballot: id, digits: `${next.slice(0, 3)} ${next.slice(3)}` })
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ isIn: true, person: null })
    // The secret itself is nowhere, and a cookie somebody made up is nobody's.
    expect(JSON.stringify(await rows('devices'))).not.toContain(cookie.split('.')[1])
    for (const made of [undefined, '', `${cookie.split('.')[0]}.${'a'.repeat(43)}`, cookie.replace(/^./, 'x')]) expect(await deviceAt(TENANT, made)).toBeUndefined()
    expect(await deviceAt('another.garden', cookie)).toBeUndefined()
  })

  it('has a ballot for whoever’s turn it is, once they say that it is them, and for nobody a second time', async () => {
    const { press, code, held, id, cookie, digits, passes } = await round()
    const { id: device } = (await deviceAt(TENANT, cookie))!
    await expect(press('give-turn', { ballot: id, device, person: personOf(held, 'dan') })).rejects.toThrow(why('gone'))
    await press('let-in', { ballot: id, digits: await digits() })
    await press('give-turn', { ballot: id, device, person: personOf(held, 'dan') })
    await expect(passes('dan', YES)).rejects.toThrow(why('already-voted'))
    // It isn't them: nobody votes, and it is nobody's turn.
    await sayWho(TENANT, code, cookie, personOf(held, 'dan'), false)
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ person: null, isNotThem: true })
    await expect(sayWho(TENANT, code, cookie, personOf(held, 'dan'), true)).rejects.toThrow(why('moved-on'))
    await press('give-turn', { ballot: id, device, person: personOf(held, 'dan') })
    await sayWho(TENANT, code, cookie, personOf(held, 'dan'), true)
    await expect(passes('eva', YES)).rejects.toThrow(why('already-voted'))
    await passes('dan', NO)
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ person: null, isUsed: true })
    // Back to the ballot, or from a second tab: it is used up.
    await expect(passes('dan', YES)).rejects.toThrow(why('already-voted'))
    await expect(press('give-turn', { ballot: id, device, person: personOf(held, 'dan') })).rejects.toThrow(why('already-voted'))
    // Finn is online, and votes on his own; and nobody in the room does.
    await expect(press('give-turn', { ballot: id, device, person: personOf(held, 'finn') })).rejects.toThrow(why('already-voted'))
    await expect(votes(code, held, 'eva', YES)).rejects.toThrow(why('on-the-device'))
    await votes(code, held, 'finn', YES)
    expect(await counts()).toEqual({ yes: 1, no: 1 })
    await press('close-ballot', { ballot: id })
    expect([await devicesOf(TENANT, id), await deviceAt(TENANT, cookie)]).toEqual([[], undefined])
  })

  it('says so where the turn was taken back as somebody was at it, and counts nothing', async () => {
    const { press, code, held, id, cookie, digits, passes } = await round()
    const { id: device } = (await deviceAt(TENANT, cookie))!
    await press('let-in', { ballot: id, digits: await digits() })
    // Nobody had one, so there was none to take back.
    await press('give-turn', { ballot: id, device, person: '' })
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ isTakenBack: false })
    await press('give-turn', { ballot: id, device, person: personOf(held, 'dan') })
    await sayWho(TENANT, code, cookie, personOf(held, 'dan'), true)
    await press('give-turn', { ballot: id, device, person: '' })
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ person: null, isTakenBack: true })
    await expect(passes('dan', YES)).rejects.toThrow(why('turn-gone'))
    expect(await counts()).toEqual({})
    // The next one begins anew, and once somebody has voted it says that.
    await press('give-turn', { ballot: id, device, person: personOf(held, 'eva') })
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ isTakenBack: false })
    await sayWho(TENANT, code, cookie, personOf(held, 'eva'), true)
    await passes('eva', YES)
    expect(await deviceAt(TENANT, cookie)).toMatchObject({ isUsed: true, isTakenBack: false })
    await expect(passes('eva', YES)).rejects.toThrow(why('already-voted'))
  })

  it('is one of two, and nobody has a turn on both', async () => {
    const { press, held, id, cookie, digits } = await round()
    await press('let-in', { ballot: id, digits: await digits() })
    const second = await bringDevice((await passedBallot(TENANT, held.meeting.code))!)
    await press('let-in', { ballot: id, digits: (await deviceAt(TENANT, second))!.digits })
    const [one, other] = [(await deviceAt(TENANT, cookie))!.id, (await deviceAt(TENANT, second))!.id]
    await press('give-turn', { ballot: id, device: one, person: personOf(held, 'dan') })
    await expect(press('give-turn', { ballot: id, device: other, person: personOf(held, 'dan') })).rejects.toThrow(why('already-voted'))
    await press('give-turn', { ballot: id, device: other, person: personOf(held, 'eva') })
    await press('take-away', { ballot: id, device: other })
    expect(await deviceAt(TENANT, second)).toBeUndefined()
  })

  it('can’t go round where nobody is in the room', async () => {
    const its = await begun(benches)
    for (const { id } of its.now.attendees) await its.press('mark', { person: id, as: 'online' })
    await expect(onBenches(its, 'passed')).rejects.toThrow(why('nobody-here'))
  })
})

describe('slips of paper', () => {
  it('take two tellers, everybody in the room, and a count that adds up', async () => {
    const its = await begun(benches)
    await its.press('mark', { person: personOf(its.now, 'finn'), as: 'online' })
    const tellers = { 'teller-1': 'Dan W.', 'teller-2': 'Eva S.' }
    await expect(onBenches(its, 'paper', { 'teller-1': 'Dan W.' })).rejects.toThrow(wrong({ wrong: { 'teller-2': 'needs-tellers' } }))
    await expect(its.press('open-ballot', { method: 'paper', ...tellers })).rejects.toThrow(why('somebody-online'))
    await its.press('mark', { person: personOf(its.now, 'finn'), as: 'here' })
    const held = await its.press('open-ballot', { method: 'paper', ...tellers })
    const { id } = ballotIn(held)
    expect(ballotIn(held).tellers).toEqual(['Dan W.', 'Eva S.'])
    await expect(votes(its.code, held, 'ana', YES)).rejects.toThrow(why('no-vote'))
    await expect(its.press('close-ballot', { ballot: id })).rejects.toThrow(why('needs-count'))
    const count = (says: Record<string, string>) => its.press('count-ballot', { ballot: id, ballots: '6', blank: '', 'not-counted': '', 'votes-yes': '4', 'votes-no': '2', ...says })
    await expect(count({ ballots: '' })).rejects.toThrow(wrong({ wrong: { ballots: 'needs-count' } }))
    await expect(count({ ballots: '7', 'votes-yes': '5' })).rejects.toThrow(wrong({ wrong: { ballots: 'more-than-voters' } }))
    await expect(count({ 'votes-yes': '5' })).rejects.toThrow(wrong({ wrong: { ballots: 'too-many' } }))
    await expect(count({ 'votes-yes': '3' })).rejects.toThrow(wrong({ wrong: { ballots: 'too-few' } }))
    await expect(count({ 'votes-yes': '3', 'not-counted': '1' })).rejects.toThrow(wrong({ wrong: { 'why-not-counted': 'needs-why' } }))
    expect(ballotIn(await count({ 'votes-yes': '2', 'votes-no': '2', blank: '1', 'not-counted': '1', 'why-not-counted': 'Both were marked.' }))).toMatchObject({ state: 'closed', cast: 5, blank: 1, notCounted: 1, whyNotCounted: 'Both were marked.' })
    // Put right for as long as it is not declared.
    expect(ballotIn(await count({}))).toMatchObject({ cast: 6, blank: 0, notCounted: 0 })
    expect(await counts()).toEqual({ yes: 4, no: 2 })
    // The same slips, and one of them was on the wrong pile.
    await count({ 'votes-yes': '5', 'votes-no': '1' })
    expect(await counts()).toEqual({ yes: 5, no: 1 })
    const over = await its.press('declare-ballot', { ballot: id, adopted: 'yes' })
    expect(over.motions[0]).toMatchObject({ for: 5, against: 1, outcome: 'adopted' })
    await expect(count({})).rejects.toThrow(why('ballot-closed'))
  })
})

describe('a ballot from home', () => {
  const sent = async (...things: Parameters<typeof planned>) => {
    const its = await planned(...things)
    const { sendNotice } = await import('@fairgarden/meetings/lib/notices')
    await sendNotice(site, its.code, (await import('./helpers/people')).ben)
    // Everybody has an account here, so that with two of the six at home there are enough.
    await database.pool.query('update meetings_meetings set without_account = 0 where code = $1', [its.code])
    const held = await now(its.code)
    const send = async (account: string, picks: Picks | null, item = its.ids[0]) => sendFromHome(site, its.code, { account, item, digest: digestOn(await now(its.code), item)!, picks })
    return { ...its, held, send }
  }

  it('counts only from whoever has a vote as it is opened: one who left since has none', async () => {
    const { code, ids, press, send, held } = await sent(benches)
    await send('eva', NO)
    await send('finn', NO)
    // Eva had said that she comes, so she is on the list still.
    await answerFor(site, code, eva, { coming: true, reason: null }, null)
    const all = neighbors.people
    neighbors.people = all.filter(({ account }) => account !== 'eva')
    await refreshRoster(site, (await now(code)).meeting, { matters: true })
    expect((await now(code)).attendees.find(({ account }) => account === 'eva')).toMatchObject({ votes: false, onBody: false })
    expect(await sentFromHome(TENANT, ids[0])).toEqual([personOf(held, 'finn')])
    await inSession({ code, ids, press })
    for (const who of ['eva', 'finn'] as const) await press('mark', { person: personOf(held, who), as: 'absent' })
    const open = await onBenches({ code, ids, press })
    expect([ballotIn(open).absentee, open.turns.map(({ person }) => person)]).toEqual([{ counted: true, there: false, changed: false }, [personOf(held, 'finn')]])
    await votes(code, open, 'ana', YES)
    await press('close-ballot', { ballot: ballotIn(open).id })
    expect(await counts()).toEqual({ yes: 1, no: 1 })
    neighbors.people = all
  })
  it('that nobody opened is said before the meeting ends, and is there for as long as that can be taken back', async () => {
    const { code, ids, press, held, send } = await sent(benches)
    await send('eva', NO)
    await send('dan', YES)
    await inSession({ code, ids, press })
    await press('mark', { person: personOf(held, 'eva'), as: 'absent' })
    await press('step', { step: 'adjourn' })
    await expect(press('adjourn')).rejects.toThrow(why('home-unopened'))
    // Whoever keeps it has read what is lost by that.
    await press('adjourn', { unopened: 'yes' })
    await forgetUnopened()
    expect(await sentFromHome(TENANT, ids[0])).toHaveLength(2)
    await press('undo', { revision: String((await lastDone(TENANT, code))!.revision) })
    const open = await onBenches({ code, ids, press })
    expect(ballotIn(open)).toMatchObject({ absentee: { counted: true, there: true } })
    await press('drop-ballot', { ballot: ballotIn(open).id, why: 'It was the wrong one' })

    await press('step', { step: 'adjourn' }).catch(() => undefined)
    await database.pool.query("update meetings_meetings set state = 'adjourned', adjourned_at = now() - interval '61 minutes' where code = $1", [code])
    await forgetUnopened()
    expect(await rows('sealed_ballots')).toEqual([])
  })
  it('of whoever has no vote any more is nothing that is lost either', async () => {
    const { code, ids, press, held, send } = await sent(benches)
    await send('eva', NO)
    await inSession({ code, ids, press })
    await press('mark', { person: personOf(held, 'eva'), as: 'absent' })
    await press('step', { step: 'adjourn' })
    await expect(press('adjourn')).rejects.toThrow(why('home-unopened'))
    await database.pool.query("update meetings_attendees set votes = false where meeting = $1 and account = 'eva'", [code])
    expect((await press('adjourn')).meeting.state).toBe('adjourned')
  })
  it('of whoever is here is nothing that is lost', async () => {
    const { code, ids, press, send } = await sent(benches)
    await send('dan', YES)
    await inSession({ code, ids, press })
    await press('step', { step: 'adjourn' })
    expect((await press('adjourn')).meeting.state).toBe('adjourned')
  })

  it('is sealed until the vote, counted with the others, and gone as that is declared', async () => {
    const { code, ids, press, send, held } = await sent(benches)
    await send('eva', NO)
    await send('finn', NO)
    await send('dan', YES)
    // Changed as often as they like, and taken back.
    await send('eva', YES)
    await send('cleo', NO)
    await send('cleo', null)
    expect(await sentFromHome(TENANT, ids[0])).toEqual(['dan', 'eva', 'finn'].map((who) => personOf(held, who)).sort())
    // All that anybody can read is that there are three, each as long as the others.
    const kept = await rows('sealed_ballots')
    expect(new Set(kept.map(({ sealed }) => String(sealed).length)).size).toBe(1)
    expect(JSON.stringify(kept)).not.toMatch(/"yes"|"no"|choices/)

    await inSession({ code, ids, press })
    for (const who of ['eva', 'finn'] as const) await press('mark', { person: personOf(held, who), as: 'absent' })
    // Dan came: what he sent is thrown away unread, and he votes there.
    const open = await onBenches({ code, ids, press })
    expect(ballotIn(open)).toMatchObject({ absentee: { counted: true, there: true, changed: false }, state: 'open' })
    // What came from home is in no count of its own, and how many it was is said to nobody.
    expect([await counts(), howMany(open, ballotIn(open)), ballotIn(open).voters]).toEqual([{}, { voted: 0, of: 4 }, 4])
    expect(open.turns).toEqual(expect.arrayContaining([expect.objectContaining({ person: personOf(held, 'eva'), how: 'absentee' })]))
    await expect(send('finn', YES)).rejects.toThrow(why('not-from-home'))
    // Eva comes after all: she has voted.
    await press('mark', { person: personOf(held, 'eva'), as: 'here' })
    await expect(votes(code, open, 'eva', NO)).rejects.toThrow(why('already-voted'))
    for (const who of ['ana', 'ben', 'dan'] as const) await votes(code, open, who, YES)
    expect(await counts()).toEqual({ yes: 3 })
    await press('close-ballot', { ballot: ballotIn(open).id })
    expect([await counts(), (await rows('sealed_ballots')).length, ballotIn(await now(code))]).toMatchObject([{ yes: 4, no: 1 }, 2, { cast: 5, voters: 4 }])
    await press('declare-ballot', { ballot: ballotIn(open).id, adopted: 'yes' })
    expect([await rows('sealed_ballots'), await rows('ballot_turns')]).toEqual([[], []])
  })

  it('counts again where the ballot is dropped and held once more, and beside a count of slips however often that is put right', async () => {
    const { code, ids, press, send, held } = await sent(benches)
    await send('eva', NO)
    await inSession({ code, ids, press })
    await press('mark', { person: personOf(held, 'eva'), as: 'absent' })
    const first = await onBenches({ code, ids, press })
    await press('drop-ballot', { ballot: ballotIn(first).id, why: 'The network was gone.' })
    const open = await press('open-ballot', { method: 'paper', 'teller-1': 'Dan W.', 'teller-2': 'Finn L.' })
    expect(ballotIn(open).absentee).toEqual({ counted: true, there: false, changed: false })
    const count = (yes: string, no: string) => press('count-ballot', { ballot: ballotIn(open).id, ballots: '5', 'votes-yes': yes, 'votes-no': no })
    await expect(press('count-ballot', { ballot: ballotIn(open).id, ballots: '6', 'votes-yes': '6', 'votes-no': '0' })).rejects.toThrow(wrong({ wrong: { ballots: 'more-than-voters' } }))
    await count('5', '0')
    await count('4', '1')
    // Only the whole is kept: neither what the slips came to, nor what came from home, nor how many that was.
    const its = ballotIn(await now(code))
    expect([await counts(), its]).toMatchObject([{ yes: 4, no: 2 }, { cast: 6, blank: 0, voters: 5, absentee: { counted: true, there: false, changed: false } }])
    // Once it was declared what came from home is gone, and a count of slips can't be put right without it.
    await press('declare-ballot', { ballot: its.id, adopted: 'yes' })
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    expect(ballotIn(await now(code)).state).toBe('closed')
    await expect(count('5', '0')).rejects.toThrow(why('home-gone'))
    expect([await counts(), ballotIn(await now(code)).cast]).toEqual([{ yes: 4, no: 2 }, 6])
  })

  it('doesn’t count for other words than they voted on, or for somebody who is no longer on the ballot', async () => {
    const { code, ids, press, send, held } = await sent(benches, secretary)
    await send('eva', NO)
    await database.pool.query("update meetings_items set motion = 'the organization have three benches.' where id = $1", [ids[0]])
    await expect(sendFromHome(site, code, { account: 'finn', item: ids[0], digest: digestOn(held, ids[0])!, picks: YES })).rejects.toThrow(why('moved-on'))

    await press('nominate', { item: ids[1], candidate: 'Dan W.' })
    const { candidates } = await press('nominate', { item: ids[1], candidate: 'Cleo M.' })
    const [first, second] = candidates.map(({ id }) => id)
    await send('eva', { choices: [first], written: [] }, ids[1])
    await send('finn', { choices: [second], written: [] }, ids[1])
    expect(await send('finn', { choices: [first, second], written: [] }, ids[1])).toEqual({ wrong: 'too-many' })
    await inSession({ code, ids, press })
    for (const who of ['eva', 'finn'] as const) await press('mark', { person: personOf(held, who), as: 'absent' })
    const open = await onBenches({ code, ids, press })
    expect(ballotIn(open).absentee).toEqual({ counted: false, there: false, changed: true })
    for (const who of ['ana', 'ben', 'dan'] as const) await votes(code, open, who, YES)
    await press('close-ballot', { ballot: ballotIn(open).id })
    await press('declare-ballot', { ballot: ballotIn(open).id, adopted: 'yes' })

    await press('step', { step: `item:${ids[1]}` })
    await press('ask-names', { item: ids[1] })
    // Somebody new stands, which spoils nothing; and one who was voted for doesn't any more.
    await press('nominate', { item: ids[1], candidate: 'Ana R.' })
    await press('stand-down', { candidate: second })
    await press('close-names', { item: ids[1] })
    // Everybody in the room knows how many hands were up.
    await expect(press('open-ballot', { method: 'hands' })).rejects.toThrow(why('sent-from-home'))
    const election = await press('open-ballot', { method: 'own-devices' })
    expect(ballotIn(election)).toMatchObject({ absentee: { counted: true, there: false, changed: true }, choices: [{ name: 'Dan W.' }, { name: 'Ana R.' }] })
    await press('close-ballot', { ballot: ballotIn(election).id })
    expect(await counts()).toMatchObject({ [first]: 1 })
  })

  it('goes with the meeting, where nobody voted on it by ballot there', async () => {
    const { code, ids, press, send } = await sent(benches)
    await send('eva', NO)
    await inSession({ code, ids, press })
    expect((await rows('sealed_ballots')).length).toBe(1)
    await press('adjourn', {})
    await forgetUnopened(new Date(Date.now() + 61 * 60_000))
    expect(await rows('sealed_ballots')).toEqual([])

    const other = await sent(benches)
    await other.send('eva', NO)
    const { cancelMeeting } = await import('@fairgarden/meetings/lib/notices')
    await cancelMeeting(site, other.code, ben, null)
    expect(await rows('sealed_ballots')).toEqual([])
  })

  it('promises nothing that isn’t so', () => {
    expect([whoCanTell({ voters: 12 }), whoCanTell({ voters: 3 }), whoCanTell({ voters: 2 }), whoCanTell({ voters: 1 })]).toEqual(['nobody', 'nobody', 'count', 'count'])
    // Nobody knows by then how the others will vote, or how many come: it is said of each.
    expect([whoCanTell({ isFromHome: true }), whoCanTell({ isFromHome: true, voters: 40 })]).toEqual(['counters', 'counters'])
  })

  it('is not taken before the notice, from whoever has no vote, or on what nobody votes on', async () => {
    const { code, ids } = await planned(benches)
    await expect(sendFromHome(site, code, { account: 'eva', item: ids[0], digest: digestOn(await now(code), ids[0])!, picks: YES })).rejects.toThrow(why('not-from-home'))
    const its = await sent({ kind: 'report', title: 'The water', reporter: 'Dan W.' }, benches)
    expect(digestOn(its.held, its.ids[0])).toBeUndefined()
    await expect(its.send('somebody-else', YES, its.ids[1])).rejects.toThrow(why('no-vote'))
    await database.pool.query('update meetings_attendees set votes = false where account = $1', ['finn'])
    await expect(its.send('finn', YES, its.ids[1])).rejects.toThrow(why('no-vote'))
  })
})

describe('what is kept of a ballot', () => {
  it('ties nobody to what they voted: not in the database, and not in a log', async () => {
    const said: string[] = []
    for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, level).mockImplementation((...what) => void said.push(JSON.stringify(what)))
    const its = await noticed(directors)
    const [id] = its.ids
    await its.press('step', { step: `item:${id}` })
    await its.press('ask-names', { item: id })
    for (const candidate of ['Dan W.', 'Eva S.', 'Cleo M.']) await its.press('nominate', { item: id, candidate })
    await its.press('close-names', { item: id })
    const held = await its.press('open-ballot', { method: 'own-devices' })
    const [first, second, third] = ballotIn(held).choices.map((choice) => choice.id)
    const picked: [who: string, picks: Picks][] = [['ana', { choices: [first, second], written: [] }], ['ben', { choices: [first], written: ['Finn L.'] }], ['cleo', { choices: [third], written: [] }], ['dan', { choices: [first, second], written: [] }], ['eva', BLANK], ['finn', { choices: [], written: ['a bell for the gate'] }]]
    for (const [who, picks] of picked) await votes(its.code, held, who, picks)

    // Each table, row by row: nowhere is a person beside what somebody picked.
    const looked = async (when: string) => {
      const { rows: tables } = await database.pool.query("select table_name from information_schema.tables where table_schema = 'public'")
      for (const { table_name: table } of tables as { table_name: string }[]) {
        if (['meetings_candidates', 'meetings_attendees', 'meetings_elections', 'meetings_undoes'].includes(table)) continue
        for (const row of (await database.pool.query(`select * from ${table}`)).rows) {
          const text = JSON.stringify(row)
          const isOf = table === 'meetings_ballots' ? [] : [first, second, third, 'a bell for the gate', `person:`].filter((choice) => text.includes(choice))
          const people = held.attendees.filter((one) => new RegExp(`"(?:${one.id}|${one.account})"`).test(text))
          expect(isOf.length > 0 && people.length > 0, `${when}: ${table} ${text}`).toBe(false)
        }
      }
      // Who has voted has no time, no number, and nothing of what.
      for (const row of await rows('ballot_turns')) expect(Object.keys(row).sort()).toEqual(['ballot', 'how', 'person', 'tenant'])
      for (const row of await rows('ballot_counts')) expect(Object.keys(row).sort()).toEqual(['ballot', 'choice', 'name', 'tenant', 'votes'])
      for (const { before } of (await rows('undoes')) as { before: object }[]) expect(JSON.stringify(before)).not.toMatch(/ballot_counts|"written:/)
    }
    await looked('open')
    const closed = await its.press('close-ballot', { ballot: ballotIn(held).id })
    await looked('closed')
    // Both are written anew as it is closed, in an order that is not the one they came in.
    const inOrder = (table: string, by: string) => database.pool.query(`select ${by} as one from meetings_${table} order by ctid`).then(({ rows: all }) => all.map(({ one }: { one: string }) => one))
    for (const [table, by] of [['ballot_turns', 'person'], ['ballot_counts', 'choice']] as const) expect(await inOrder(table, by)).toEqual([...(await inOrder(table, by))].sort())
    expect(declaredLast(closed)).toBeUndefined()
    const over = await its.press('declare-ballot', { ballot: ballotIn(closed).id })
    await looked('declared')
    // Nobody knows who voted any more. That there was one on this is known until the next item.
    expect([declaredLast(over)?.id, declaredLast(await its.press('step', { step: 'adjourn' }))]).toEqual([ballotIn(held).id, undefined])
    expect(said.filter((line) => picked.some(([, { choices, written }]) => [...choices, ...written].some((one) => line.includes(one))))).toEqual([])
    vi.restoreAllMocks()
  })

  it('says nothing of what was sent where the database fails', async () => {
    const its = await begun(benches)
    const held = await onBenches(its)
    await database.pool.query('alter table meetings_ballot_counts add constraint nothing check (votes < 0)')
    const failed = await votes(its.code, held, 'ana', NO).catch((error: unknown) => error as Error)
    await database.pool.query('alter table meetings_ballot_counts drop constraint nothing')
    expect(failed).toBeInstanceOf(Error)
    const { inspect } = await import('node:util')
    expect(inspect(failed, { depth: 9 })).not.toMatch(/['"]no['"]|person/)
    expect([await rows('ballot_turns'), await rows('ballot_counts')]).toEqual([[], []])
    await votes(its.code, held, 'ana', NO)
  })
})

describe('who does what with one', () => {
  it('is whoever keeps the meeting, and nobody else', async () => {
    const its = await begun(benches)
    const held = await onBenches(its)
    const { id } = ballotIn(held)
    for (const who of [dan, eva]) for (const [does, says] of [['close-ballot', { ballot: id }], ['drop-ballot', { ballot: id, why: 'I say so.' }], ['give-turn', { ballot: id, device: id, person: '' }]] as const) await expect(its.press(does, says, who)).rejects.toThrow(why('not-yours'))
    expect(ballotIn(await now(its.code)).state).toBe('open')
  })
})
