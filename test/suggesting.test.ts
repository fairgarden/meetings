import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { db } from '@fairgarden/meetings/lib/db'
import { actionsOf } from '@fairgarden/meetings/lib/decisions/actions'
import { agree, choose, digestOfWay, leave } from '@fairgarden/meetings/lib/decisions/carrying'
import type { Does, Setting } from '@fairgarden/meetings/lib/decisions/kinds'
import { decisionsIn, type Way } from '@fairgarden/meetings/lib/decisions/reading'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { sendDecisions } from '@fairgarden/meetings/lib/decisions/telling'
import { wholeOf, wholeOfDraft } from '@fairgarden/meetings/lib/decisions/whole'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { meetingAt, scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { approvedOf, draftOf, printAndSendMinutes, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { canBeCorrected, correctionIn, ofWay } from '@fairgarden/meetings/lib/minutes/saying'
import { putTogether, suggest, suggestedOn, suggestionsOf, takeBack, takeIn, untilOf, waitingSuggestions, wordFor } from '@fairgarden/meetings/lib/minutes/suggesting'
import { toCorrect } from '@fairgarden/meetings/lib/minutes/to-correct'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { meetings, ways } from '@fairgarden/meetings/lib/schema'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { atOnce, isServer } from './helpers/database'
import { formOf, ticking, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'
import { putMotionsVoteRight, putThoseThereRight } from './helpers/put-right'

/** Everybody reads how what they decided was written down, and says before the next meeting what of it isn't so. */

const { database, neighbors, siteOf, acting, begun, counted, overAndSent, approving } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined }) }))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const wrong = (box: string, reason: string) => expect.objectContaining({ says: { wrong: { [box]: reason } } }) as never
const now = async (code: string) => (await heldAt(TENANT, code))!
const setting = async (name: string): Promise<Setting> => (await settingsOf(site)).find((one) => one.name === name)!
const duesAre = async (money: number): Promise<Does> => ({ what: 'setting', setting: await setting('dues/amount'), value: { is: money, says: `$${money}` } })
const waysOf = async (item: string): Promise<Way[]> => (await db()).select().from(ways).where(eq(ways.item, item))
const wayOf = async (item: string) => (await waysOf(item))[0]
const both = async (code: string, item: string) => {
  for (const [who, as] of [[ana, 'chair'], [ben, 'secretary']] as const) {
    const way = await wayOf(item)
    await agree(site, who, item, way.id, as, digestOfWay(way, (await now(code)).items.find(({ id }) => id === item)!))
  }
  await sendDecisions(site)
}
const told = () => neighbors.kept.filter(({ path, method, body }) => path === 'decisions' && method === 'POST' && body!.spec.vote).map(({ body }) => body!.spec)
const asked = () => neighbors.kept.filter(({ path }) => path === 'meetingresults').map(({ body }) => body!.spec)

const DUES: Partial<Written> = { title: 'The dues', motion: 'the dues be $30 a year.', mover: 'eva' }
/** The dues were to be $30, by 5 to 1, and somebody put $35 down for that: everybody was sent the minutes. */
const decided = async (does: () => Promise<Does> = () => duesAre(35), things: Partial<Written>[] = [DUES]) => {
  const its = await begun(...things)
  for (const id of its.ids) await counted(its, id, ['5', '1'])
  await overAndSent(its)
  await choose(site, ben, its.ids[0], await does())
  await both(its.code, its.ids[0])
  return { ...its, item: its.ids[0], way: await wayOf(its.ids[0]), motion: (await now(its.code)).motions[0].id }
}
type Decided = Awaited<ReturnType<typeof decided>>
/** What somebody types into the boxes of the page, as a suggestion. */
const says = async (who: Who, { code }: Pick<Decided, 'code'>, of: string, boxes: Record<string, string | string[]>, because: string | null = null): Promise<string> =>
  suggest(site, who, code, { ...(await ticking(formOf(boxes), async (form) => correctionIn({ ...acting(who) }, form, await now(code), of))), why: because })
const DOLLARS = (money: string) => ({ 'from:value': 'always', 'is:value': money, begins: 'at-once' })
const RECORD = { mover: 'Eva S.', words: 'the dues be $30 a year.', for: '5', against: '1', outcome: 'adopted' }
/** It was a week ago: what approves its minutes is held later. */
const aWeekAgo = (code: string) => database.pool.query("update meetings_meetings set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days', started_at = started_at - interval '7 days' where code = $1", [code])
const there = async (code: string) => suggestionsOf(TENANT, [code])
const next = async () => scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 9), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })

describe('how a change was written down', () => {
  it('is every text it touches, whole, with the rules in words and what they answer', async () => {
    const { way } = await decided()
    expect(await wholeOf(site, way)).toEqual({
      texts: [{ title: 'Dues', reference: null, change: 'changed', before: 'The dues are $25 a year.', after: 'The dues are $35 a year.' }],
      rules: [{ policy: 'dues', title: 'Dues', inWords: true, before: { words: 'The dues are $25 a year.', rego: expect.stringContaining(':= 25') }, after: { words: 'The dues are $35 a year.', rego: expect.stringContaining(':= 35') }, examples: [{ situation: 'How much are the dues for a year?', before: 'The dues are $25 a year.', after: 'The dues are $35 a year.' }] }],
      effectiveOn: null,
      corrections: [],
    })
  })
  it('is there of a draft before anybody has voted on it', async () => {
    expect(await wholeOfDraft(site, 'plot-sizes')).toMatchObject({ texts: [{ title: 'Plots', reference: 'Section 2.3' }], rules: [] })
  })
  it('has the texts alone until procedure was told, is nothing for what is not in the documents, and can’t be had while procedure is away', async () => {
    const its = await begun(DUES)
    await counted(its, its.ids[0], ['5', '1'])
    await overAndSent(its)
    await choose(site, ben, its.ids[0], await duesAre(35))
    expect(await wholeOf(site, await wayOf(its.ids[0]))).toMatchObject({ texts: [{ title: 'Dues', after: 'The dues are $35 a year.' }], rules: [] })
    neighbors.instead = ({ to }) => (to === 'procedure' ? { status: 503 } : undefined)
    expect(await wholeOf(site, await wayOf(its.ids[0]))).toBeNull()
    neighbors.instead = () => undefined
    await choose(site, ben, its.ids[0], { what: 'kept' })
    expect(await wholeOf(site, (await waysOf(its.ids[0])).find(({ does }) => does.what === 'kept')!)).toBeUndefined()
  })
})

describe('who can suggest a correction', () => {
  it('is everybody who is one of those who met, by their name, until the meeting opens that approves them', async () => {
    const its = await decided()
    const first = await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' }, 'I counted them too')
    const second = await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    expect(await there(its.code)).toMatchObject([
      { id: first, about: its.motion, words: 'There were 4 for and 2 against, and not 5 for and 1 against.', why: 'I counted them too', by: [{ account: 'finn', name: 'Finn L.' }] },
      { id: second, about: its.motion, right: { of: 'way', way: its.way.id, does: { value: { is: 30 } } }, by: [{ account: 'dan', name: 'Dan W.' }] },
    ])
    // The same once more is that one.
    expect(await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' })).toBe(first)
    expect(await waitingSuggestions(TENANT, ben)).toMatchObject([{ meeting: { code: its.code }, count: 2 }])
    expect(await waitingSuggestions(TENANT, eva)).toEqual([])
    await expect(takeBack(site, dan, its.code, first)).rejects.toThrow(why('not-yours'))
    await takeBack(site, finn, its.code, first)
    expect((await there(its.code)).map(({ id }) => id)).toEqual([second])
    const at = await next()
    expect(await untilOf(TENANT, its.code)).toMatchObject({ is: 'open', at: { code: at } })
    await (await db()).update(meetings).set({ state: 'gathering' }).where(eq(meetings.code, at))
    expect(await untilOf(TENANT, its.code)).toMatchObject({ is: 'opened' })
    await expect(says(finn, its, its.motion, { ...RECORD, outcome: 'lost', for: '3', against: '3' })).rejects.toThrow(why('has-opened'))
    await expect(takeBack(site, dan, its.code, second)).rejects.toThrow(why('has-opened'))
    expect(await waitingSuggestions(TENANT, ben)).toEqual([])
  })
  it('is nobody who may not read them, nobody before the meeting is over, and nobody once they are approved', async () => {
    const its = await begun(DUES)
    const plain = { about: null, words: 'The meeting began at 7:10 PM.', why: null }
    await expect(suggest(site, finn, its.code, plain)).rejects.toThrow(why('too-early'))
    await counted(its, its.ids[0], ['5', '1'])
    await overAndSent(its)
    // Somebody who is no member any more, or never was one.
    const nobody: Who = { sub: 'gone', seats: { bodies: [], chairs: [], keepsMinutes: [], officer: false } }
    await expect(suggest(site, nobody, its.code, plain)).rejects.toThrow(why('gone'))
    const { approve } = await approving(its.code)
    await approve()
    await expect(suggest(site, eva, its.code, plain)).rejects.toThrow(why('minutes-approved'))
    expect(await untilOf(TENANT, its.code)).toEqual({ is: 'approved' })
  })
  // Only two sessions ever wait for each other.
  it.runIf(isServer)('is told so in a word where the meeting approves them at that moment', async () => {
    const its = await decided()
    const next = await approving(its.code)
    const plain = { about: null, words: 'The meeting began at 7:10 PM.', why: null }
    const said = await atOnce(database, its.code, [() => suggest(site, dan, its.code, plain).then(() => 'done', (error: Error) => error), () => next.press('approve-minutes', { item: next.item }).then(() => 'done', (error: Error) => error)])
    expect(said).toEqual([why('has-opened'), 'done'])
    expect(await untilOf(TENANT, its.code)).toEqual({ is: 'approved' })
  })
  it('is said to with a word for what is wrong with it', async () => {
    const its = await decided()
    await expect(says(dan, its, its.motion, RECORD)).rejects.toThrow(why('nothing-other'))
    await expect(says(dan, its, ofWay(its.way.id), DOLLARS('35'))).rejects.toThrow(why('nothing-other'))
    await expect(says(dan, its, ofWay(its.way.id), DOLLARS('a lot'))).rejects.toEqual(wrong('is:value', 'not-money'))
    await expect(says(dan, its, 'else', {})).rejects.toEqual(wrong('correction', 'needs-correction'))
    await expect(says(dan, its, ofWay('00000000-0000-4000-8000-000000000000'), DOLLARS('30'))).rejects.toThrow(why('gone'))
  })
  it('isn’t asked for one of the bylaws: that was voted on in those very words', async () => {
    const wait = await setting('who-may-vote/wait')
    const { code, way, item } = await decided(async () => ({ what: 'setting', setting: wait, value: { is: 2, says: '2 months' } }), [{ title: 'Voting', motion: 'somebody may vote after two months.', mover: 'eva' }])
    expect(canBeCorrected(way)).toBe(false)
    expect((await toCorrect(site, code, 'en'))!.all.map(({ of }) => of)).not.toContain(ofWay(way.id))
    await expect(says(dan, { code }, ofWay(way.id), DOLLARS('3'))).rejects.toThrow(why('is-carried-out'))
    // The count can still be wrong.
    expect((await toCorrect(site, code, 'en'))!.all.filter((one) => one.item === item)).toHaveLength(1)
  })
})

describe('whoever keeps the minutes', () => {
  it('puts it right at once, and the meeting hears of it', async () => {
    const its = await decided()
    const count = await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' })
    const dues = await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    await expect(takeIn(site, eva, its.code, count)).rejects.toThrow(why('not-yours'))
    await takeIn(site, ben, its.code, count)
    await takeIn(site, ben, its.code, dues)
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 4, against: 2 })
    // The two look at the other one again.
    expect(await wayOf(its.item)).toMatchObject({ state: 'chosen', does: { value: { is: 30 } } })
    await both(its.code, its.item)
    expect(told().map(({ applies, revision }) => [applies.value, revision > 0])).toEqual([[35, true], [30, true]])
    await expect(takeIn(site, ben, its.code, count)).rejects.toThrow(why('gone'))
    const { corrections, approve } = await approving(its.code)
    // What is other in the record than everybody was sent is for the meeting to settle, and what carries it out is done.
    expect(await corrections()).toMatchObject([{ id: dues, isDone: true }, { since: `motion:${its.motion}`, words: 'There were 4 for and 2 against, and not 5 for and 1 against.', by: [{ name: 'Finn L.' }] }])
    await approve()
    const names = (await approvedOf(site, its.code))!.minutes
    expect(JSON.stringify(names)).toContain('4')
  })
  it('puts two together that say the same, and has one say what the meeting votes on', async () => {
    const its = await decided()
    const one = await says(finn, its, 'else', { correction: 'The dues are wrong' }, 'We said $30')
    const other = await says(dan, its, 'else', { correction: 'It was not $35' }, 'I was there')
    await expect(putTogether(site, dan, its.code, one, other)).rejects.toThrow(why('not-yours'))
    await putTogether(site, ben, its.code, one, other)
    expect(await there(its.code)).toMatchObject([{ id: other, words: 'It was not $35.', why: 'I was there\nWe said $30', by: [{ name: 'Dan W.' }, { name: 'Finn L.' }] }])
    await wordFor(site, ben, its.code, other, { words: 'The dues are $30 a year.', right: undefined })
    expect(await there(its.code)).toMatchObject([{ words: 'The dues are $30 a year.', wordsFirst: 'It was not $35.', by: [{ name: 'Dan W.' }, { name: 'Finn L.' }] }])
    // One of the two still says it after the other has taken it back.
    await takeBack(site, dan, its.code, other)
    expect(await there(its.code)).toMatchObject([{ by: [{ name: 'Finn L.' }] }])
    await takeBack(site, finn, its.code, other)
    expect(await there(its.code)).toEqual([])
  })
})

describe('one that was taken in, and put back since', () => {
  const COUNTED = 'There were 4 for and 2 against, and not 5 for and 1 against.'
  /** Whoever keeps the minutes has the vote as it was sent again. */
  const backToFive = (its: Decided) => putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'The dues', why: 'It was right as it was.' }, () => ({ text: DUES.motion!, count: { for: 5, against: 1 } }))
  const taken = async () => {
    const its = await decided()
    const id = await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' }, 'I counted them too')
    await takeIn(site, ben, its.code, id)
    expect(await there(its.code)).toMatchObject([{ id, takenIn: { account: 'ben' }, takenAt: expect.any(Date) }])
    expect(await waitingSuggestions(TENANT, ben)).toEqual([])
    return { ...its, id }
  }

  it('is open again wherever anybody has it before them, and can be taken in again', async () => {
    const { id, ...its } = await taken()
    const code = await next()
    const lines = async () => (await suggestedOn(site, (await wholeMeeting(TENANT, code))!.items, 'en')).get(its.code)
    const notice = async () => (await written(site, (await wholeMeeting(TENANT, code))!, 'notice')).text.replace(/\s+/g, ' ')
    expect(await lines()).toEqual([`Put right after the draft was sent, as Finn L. said: ${COUNTED} The next meeting says whether that is so. Why: I counted them too.`])
    await backToFive(its)
    expect(await there(its.code)).toMatchObject([{ id, takenIn: null, takenAt: null }])
    expect(await waitingSuggestions(TENANT, ben)).toMatchObject([{ meeting: { code: its.code }, count: 1 }])
    expect(await lines()).toEqual([`Finn L. suggests a correction: ${COUNTED} Why: I counted them too.`])
    expect(await notice()).toContain(`Finn L. suggests a correction: ${COUNTED}`)
    // The same once more is the one that is there, and that can be done with it whatever can be done with an open one.
    expect(await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' })).toBe(id)
    await takeIn(site, ben, its.code, id)
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 4, against: 2 })
    expect(await there(its.code)).toMatchObject([{ id, takenIn: { account: 'ben' } }])
    await backToFive(its)
    await takeBack(site, finn, its.code, id)
    expect(await there(its.code)).toEqual([])
  })

  it('is what the meeting settles, with all that it would put right', async () => {
    const { id, ...its } = await taken()
    await backToFive(its)
    const { corrections, press, item, approve } = await approving(its.code)
    expect(await corrections()).toEqual([{ id, about: its.motion, words: COUNTED, right: { of: 'motion', count: { for: 4, against: 2 } }, by: [{ account: 'finn', name: 'Finn L.' }], why: 'I counted them too' }])
    await expect(press('approve-minutes', { item })).rejects.toThrow(why('corrections-open'))
    await approve()
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 4, against: 2 })
  })

  it('is so again after a meeting had it as done, and put the minutes off', async () => {
    const its = await decided()
    // Nothing of what carries something out is in the draft, so an earlier meeting has that as done.
    const dues = await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    await takeIn(site, ben, its.code, dues)
    const first = await approving(its.code)
    expect(await first.corrections()).toMatchObject([{ id: dues, isDone: true }])
    await first.over()
    await choose(site, ben, its.item, await duesAre(35))
    const second = await approving(its.code)
    const [one] = await second.corrections()
    expect(one).toMatchObject({ id: dues, right: { of: 'way', does: { value: { is: 30 } } } })
    expect(one.isDone).toBeUndefined()
  })

  it('stays done where it is only words, and where what carries it out is what it says', async () => {
    const its = await decided()
    const words = await says(finn, its, 'else', { correction: 'The meeting began at 7:10 PM.' })
    const dues = await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    const people = await says(eva, its, 'people', { there: (await now(its.code)).attendees.map(({ id }) => id), besides: 'Hal D.', 'besides-votes': 'no' })
    for (const id of [words, dues, people]) await takeIn(site, ben, its.code, id)
    const done = async () => (await there(its.code)).filter(({ takenIn }) => takenIn).map(({ id }) => id)
    expect(await done()).toEqual([words, dues, people])
    await choose(site, ben, its.item, await duesAre(35))
    expect(await done()).toEqual([words, people])
    const { attendees } = await now(its.code)
    await putRight(site, its.code, ben, { of: 'people', about: null, why: 'He came for the potluck.' }, (held, doing) => putPeopleRight(held, { there: attendees.filter(({ name }) => name !== 'Hal D.').map(({ id }) => id), besides: [] }, doing))
    expect(await done()).toEqual([words])
  })

  it('is done by no change that the service refused, or whose place a later decision took', async () => {
    const its = await decided()
    const dues = await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    await takeIn(site, ben, its.code, dues)
    const isDone = async () => (await there(its.code))[0].takenIn !== null
    const set = async (values: Partial<Way>) => (await db()).update(ways).set(values).where(eq(ways.id, its.way.id))
    expect(await isDone()).toBe(true)
    await set({ state: 'refused' })
    expect(await isDone()).toBe(false)
    await set({ state: 'waiting' })
    expect(await isDone()).toBe(true)
    await set({ replaced: { by: 'ben', at: new Date().toISOString() } })
    expect(await isDone()).toBe(false)
  })

  it('has somebody there again who was added by it, and marked absent since', async () => {
    const its = await decided()
    const { attendees } = await now(its.code)
    const id = await says(eva, its, 'people', { there: attendees.map((one) => one.id), besides: 'Zed Z.', 'besides-votes': 'yes' })
    const zed = async () => (await now(its.code)).attendees.filter(({ name }) => name === 'Zed Z.').map(({ status }) => status)
    const away = () => putThoseThereRight(site, its.code, ben, 'Zed was at the gate.', () => ({ there: attendees.map((one) => one.id), besides: [] }))
    await takeIn(site, ben, its.code, id)
    expect(await zed()).toEqual(['here'])
    await away()
    expect(await zed()).toEqual(['absent'])
    await takeIn(site, ben, its.code, id)
    expect(await zed()).toEqual(['here'])
    await away()
    // The meeting that approves them has it to settle as well.
    const { corrections, approve } = await approving(its.code)
    expect(await corrections()).toMatchObject([{ id, words: 'Zed Z. was there, and has a vote.', right: { of: 'people' } }])
    await approve()
    expect(await zed()).toEqual(['here'])
  })

  it('is about whoever came onto the list by that name since, as where the meeting was closed too soon', async () => {
    const its = await begun(DUES)
    await counted(its, its.ids[0], ['5', '1'])
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    const id = await says(eva, its, 'people', { there: (await now(its.code)).attendees.map((one) => one.id), besides: 'zed z.', 'besides-votes': 'yes' })
    await undo(site, its.code, ben, (await lastDone(TENANT, its.code))!.revision)
    const zed = (await its.press('person', { name: 'Zed Z.', votes: 'yes' })).attendees.find(({ name }) => name === 'Zed Z.')!.id
    await its.press('mark', { person: zed, as: 'absent' })
    await its.press('adjourn')
    await takeIn(site, ben, its.code, id)
    expect((await now(its.code)).attendees.filter(({ name }) => name?.toLowerCase() === 'zed z.').map((one) => [one.id, one.status])).toEqual([[zed, 'here']])
    expect((await there(its.code))[0].takenIn).not.toBeNull()
  })

  it('is before the second meeting once, where the first had it as done and the same person said it again', async () => {
    const its = await decided()
    const again = () => says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    await takeIn(site, ben, its.code, await again())
    const first = await approving(its.code)
    await first.over()
    await choose(site, ben, its.item, await duesAre(35))
    await again()
    const second = await approving(its.code)
    expect(await second.corrections()).toMatchObject([{ right: { of: 'way', does: { value: { is: 30 } } } }])
  })
})

describe('a change that nobody was told of yet', () => {
  /** The dues were to be $30, and somebody put $35 down for that, which the two have not looked at. Dan says what it should be. */
  const chosen = async () => {
    const its = await begun(DUES)
    const [item] = its.ids
    await counted(its, item, ['5', '1'])
    await overAndSent(its)
    await choose(site, ben, item, await duesAre(35))
    const way = await wayOf(item)
    return { ...its, item, way, suggestion: await says(dan, its, ofWay(way.id), DOLLARS('30')) }
  }

  it('is what the meeting corrects, also where another amount was chosen for it since', async () => {
    const its = await chosen()
    await choose(site, ben, its.item, await duesAre(40))
    expect((await waysOf(its.item)).map(({ id, does }) => [id, does])).toEqual([[its.way.id, await duesAre(40)]])
    await both(its.code, its.item)
    expect(told()).toMatchObject([{ applies: { value: 40 } }])
    const { approve, over, anHourLater } = await approving(its.code)
    await approve()
    await over()
    await anHourLater()
    await sendDecisions(site)
    expect(told().at(-1)).toMatchObject({ applies: { setting: 'dues/amount', value: 30 } })
  })

  it('is nobody’s to correct once it was taken off the list: the meeting says it again, or turns it down', async () => {
    const its = await chosen()
    await leave(site, ben, its.item, its.way.id)
    const { corrections, press, item, approve } = await approving(its.code)
    await expect(approve()).rejects.toThrow(why('way-is-gone'))
    expect((await corrections()).map(({ end }) => end)).toEqual(['agreed'])
    await press('settled', { item, which: its.suggestion, end: 'rejected' })
    await press('approve-minutes', { item })
    expect(await approvedOf(site, its.code)).toBeDefined()
  })
})

describe('the meeting that approves the minutes', () => {
  it('has each on its agenda and in its notice, with whose it is', async () => {
    const its = await decided()
    await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' }, 'I counted them too')
    const code = await next()
    const { items } = (await wholeMeeting(TENANT, code))!
    const lines = (await suggestedOn(site, items, 'en')).get(its.code)
    expect(lines).toEqual(['Finn L. suggests a correction: There were 4 for and 2 against, and not 5 for and 1 against. Why: I counted them too.'])
    const { text } = await written(site, (await wholeMeeting(TENANT, code))!, 'notice')
    expect(text.replace(/\s+/g, ' ')).toContain('Finn L. suggests a correction: There were 4 for and 2 against')
  })

  it('settles each by itself, by as many as the change took, and tells whoever carries it out with the approval', async () => {
    const its = await decided()
    await aWeekAgo(its.code)
    neighbors.decides.putIntoForce(its.way.id)
    await says(finn, its, its.motion, { ...RECORD, for: '4', against: '2' })
    await says(dan, its, ofWay(its.way.id), DOLLARS('30'))
    await says(eva, its, ofWay(its.way.id), DOLLARS('32'))
    const { code, corrections, press, item, approve, over, anHourLater } = await approving(its.code)
    const [count, dues, other] = await corrections()
    expect([count, dues, other].map(({ by }) => by![0].name)).toEqual(['Finn L.', 'Dan W.', 'Eva S.'])
    await expect(press('approve-minutes', { item })).rejects.toThrow(why('corrections-open'))
    // Whoever keeps the meeting can't take away what somebody else said.
    await expect(press('uncorrect', { item, which: count.id })).rejects.toThrow(why('wrong'))
    await press('settled', { item, which: count.id, end: 'rejected' })
    // Not as many as it took, or more than there are.
    await expect(press('settled', { item, which: dues.id, end: 'voted', for: '2', against: '4' })).rejects.toEqual(wrong('for', 'too-few-for-it'))
    await expect(press('settled', { item, which: dues.id, end: 'voted', for: '20', against: '4' })).rejects.toThrow(why('too-many-votes'))
    await press('settled', { item, which: dues.id, end: 'voted', for: '5', against: '1' })
    await press('settled', { item, which: other.id, end: 'rejected' })
    expect((await corrections()).map(({ end }) => end)).toEqual(['rejected', 'voted', 'rejected'])
    expect(told()).toHaveLength(1)
    await approve()
    await over()
    await anHourLater()
    await sendDecisions(site)
    expect(told().at(-1)).toMatchObject({ applies: { setting: 'dues/amount', value: 30 }, corrected: { heldOn: expect.any(String) } })
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 5, against: 1 })
    expect((await now(code)).items.find(({ id }) => id === item)).toMatchObject({ outcome: 'adopted' })
    // The one that was turned down is there no more, and the page has what was put right with the day.
    expect(await wholeOf(site, await wayOf(its.item))).toMatchObject({ corrections: [{ isInForce: expect.any(Boolean), texts: [{ before: 'The dues are $35 a year.', after: 'The dues are $30 a year.' }] }] })
  })

  it('takes two thirds for one of a change that took two thirds', async () => {
    const its = await begun(DUES)
    const [item] = its.ids
    await its.press('step', { step: `item:${item}` })
    const motion = (await its.press('put', { item })).motions[0].id
    await its.press('second', { motion })
    await its.press('put-to-vote', { motion, method: 'counted' })
    await its.press('decide', { motion, adopted: 'yes', for: '5', against: '1' })
    await overAndSent(its)
    await database.pool.query("update meetings_motions set takes = 'two-thirds' where id = $1", [motion])
    await choose(site, ben, item, await duesAre(35))
    await both(its.code, item)
    await says(dan, its, ofWay((await wayOf(item)).id), DOLLARS('30'))
    const { corrections, press, item: minutes } = await approving(its.code)
    const [{ id }] = await corrections()
    await expect(press('settled', { item: minutes, which: id, end: 'voted', for: '3', against: '2' })).rejects.toEqual(wrong('for', 'too-few-for-it'))
    await press('settled', { item: minutes, which: id, end: 'voted', for: '4', against: '2' })
    expect(await corrections()).toMatchObject([{ end: 'voted', count: { for: 4, against: 2 } }])
  })

  it('rules that one is a new change, which goes on the next agenda, and changes nothing now', async () => {
    const its = await decided()
    await says(dan, its, ofWay(its.way.id), DOLLARS('20'))
    const { code, corrections, press, item, approve, over } = await approving(its.code)
    const [{ id }] = await corrections()
    await press('settled', { item, which: id, end: 'new' })
    // Somebody appeals, and it is open again.
    await press('settled', { item, which: id, end: 'open' })
    expect((await corrections())[0].end).toBeUndefined()
    await press('settled', { item, which: id, end: 'new' })
    await approve()
    await over()
    await sendDecisions(site)
    expect(await wayOf(its.item)).toMatchObject({ does: { value: { is: 35 } }, corrected: null })
    expect(told().map(({ applies }) => applies.value)).toEqual([35])
    const after = await scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 40), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    expect((await meetingAt(TENANT, code))!.state).toBe('adjourned')
    expect(JSON.stringify((await now(after)).items.map(({ title, about, motion }) => [title, about, motion]))).toContain('$20')
  })

  it('has one changed before it agrees, brings back what was taken back, and goes to a service too', async () => {
    const action = (await actionsOf(site, 'membership', 'en')).actions.find(({ id }) => id === 'put-on-hold')!
    const values = (who: string, name: string) => ({ member: { is: who, says: name }, because: { is: 'As agreed.', says: 'As agreed.' } })
    const its = await decided(async () => ({ what: 'service', action, values: values('finn', 'Finn L.') }), [{ title: 'A suspension', motion: 'Eva S. be suspended.', mover: 'dan' }])
    await says(dan, its, ofWay(its.way.id), { 'is:member': 'Eva S.', 'is:because': 'As agreed.', begins: 'at-once' })
    const { code, corrections, press, item, over } = await approving(its.code)
    const [{ id, words }] = await corrections()
    expect(words).toContain('Eva S.')
    await press('settled', { item, which: id, end: 'voted', for: '5', against: '0' })
    await press('approve-minutes', { item })
    await over()
    expect(await wayOf(its.item)).toMatchObject({ does: { values: { member: { is: 'eva' } } }, corrected: { isValue: true } })
    await sendDecisions(site)
    expect(asked().at(-1)).toMatchObject({ values: { member: 'eva' } })
    // It goes on after all, and they will not have it: what was made of the decision first is so again.
    for (const _ of ['adjourn', 'step', 'approve-minutes']) await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    await press('settled', { item, which: id, end: 'rejected' })
    await press('approve-minutes', { item })
    await over()
    expect(await wayOf(its.item)).toMatchObject({ does: { values: { member: { is: 'finn' } } }, corrected: null })
    await sendDecisions(site)
    expect(asked().at(-1)).toMatchObject({ values: { member: 'finn' } })
  })

  it('has nothing more once they are approved without any', async () => {
    const its = await decided()
    const { corrections, approve, over } = await approving(its.code)
    expect(await corrections()).toEqual([])
    await approve()
    await over()
    expect((await decisionsIn(site, [(await meetingAt(TENANT, its.code))!], 'en'))[0].ways[0].does).toMatchObject({ value: { is: 35 } })
    await expect(says(dan, its, ofWay(its.way.id), DOLLARS('30'))).rejects.toThrow(why('minutes-approved'))
  })
})

describe('the minutes that everybody is sent', () => {
  it('say how to suggest a correction', async () => {
    const its = await begun(DUES)
    await counted(its, its.ids[0], ['5', '1'])
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    const { digest } = (await draftOf(site, its.code))!
    await sayRight(site, its.code, ana, 'chair', digest)
    await sayRight(site, its.code, ben, 'secretary', digest)
    const sent = await sendDraft(site, its.code, ben, digest)
    await printAndSendMinutes(site, sent!, async () => Buffer.from('%PDF-1.7'))
    await sendMailings(site)
    const { text } = neighbors.kept.findLast(({ path }) => path === 'mailings')!.body!.spec
    expect(text.replace(/\s+/g, ' ')).toContain('suggest a correction on the page')
  })
})
