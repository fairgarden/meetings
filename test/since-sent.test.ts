import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lastDone, takeSummary } from '@fairgarden/meetings/lib/live/holding'
import { putMotionRight, type MotionPutRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { approvedOf, keptOf, putIn, sayRight, sendDraft, draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { suggest, suggestedOn, suggestionsOf, takeIn } from '@fairgarden/meetings/lib/minutes/suggesting'
import { TENANT } from './helpers/neighbors'
import { useMeetings } from './helpers/meeting'
import { ana, ben, dan } from './helpers/people'

/** What was put right since everybody was sent the minutes is for the next meeting to settle, as anything else that is not right in them. */

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

const { siteOf, database, begun, planned, counted, overAndSent, approving, now } = useMeetings()
beforeEach(() => {
  store.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

const HOSES = { title: 'Two new hoses', motion: 'the organization buy two hoses.', mover: 'dan' } as const
const sent = async () => {
  const its = await begun(HOSES)
  await counted(its, its.ids[0], ['4', '1'])
  await overAndSent(its)
  const [{ id: motion }] = (await now(its.code)).motions
  return { ...its, motion, item: its.ids[0] }
}
type Sent = Awaited<ReturnType<typeof sent>>
const LOST: MotionPutRight = { text: 'the organization buy two hoses.', outcome: 'lost', count: { for: 1, against: 4 } }
const right = ({ code, motion }: Pick<Sent, 'code' | 'motion'>, is: MotionPutRight, why = 'The two were mixed up.') => putRight(siteOf(), code, ben, { of: `motion:${motion}`, about: 'Two new hoses', why }, (held, doing) => putMotionRight(held, motion, is, doing))
/** What the approved minutes say of the motion, beside what the record says. */
const both = async ({ code }: Pick<Sent, 'code'>) => {
  const edition = (await approvedOf(siteOf(), code))!
  const [said] = edition.minutes.parts.flatMap(({ entries }) => entries).flatMap(({ said: all }) => all).filter((one) => one.said === 'motion')
  const [motion] = (await now(code)).motions
  return { minutes: [said.end.outcome, said.count?.for, said.count?.against], record: [motion.outcome, motion.for, motion.against], corrections: edition.approved!.corrections.map(({ words, end }) => [words, end]) }
}

describe('what was put right after everybody was sent the draft', () => {
  it('is a correction at the next meeting, which says what it says now and what it said', async () => {
    const its = await sent()
    await right(its, LOST)
    const next = await approving(its.code)
    expect(await next.corrections()).toMatchObject([{ about: its.motion, words: 'There were 1 for and 4 against, and not 4 for and 1 against.', by: [{ account: 'ben', name: 'Ben O.' }], why: 'The two were mixed up.', since: `motion:${its.motion}` }])
    await expect(next.press('approve-minutes', { item: next.item })).rejects.toThrow('corrections-open')
    // Nobody makes it say something else, or lets it disappear.
    const [{ id }] = await next.corrections()
    await expect(next.press('recorrect', { item: next.item, which: id, correction: 'Nothing.' })).rejects.toThrow('wrong')
    await expect(next.press('uncorrect', { item: next.item, which: id })).rejects.toThrow('wrong')
    // It is in the record already, so it is nothing new for somebody to move.
    await expect(next.press('settled', { item: next.item, which: id, end: 'new' })).rejects.toThrow('wrong')
    await next.approve()
    expect(await both(its)).toEqual({ minutes: ['lost', 1, 4], record: ['lost', 1, 4], corrections: [['There were 1 for and 4 against, and not 4 for and 1 against. It was lost, and not adopted.', 'agreed']] })
  })

  it('is again as it was sent where the meeting turns it down, until that is taken back', async () => {
    const its = await sent()
    await right(its, LOST)
    const next = await approving(its.code)
    await next.press('settled', { item: next.item, which: (await next.corrections())[0].id, end: 'rejected' })
    await next.press('approve-minutes', { item: next.item })
    expect(await both(its)).toEqual({ minutes: ['adopted', 4, 1], record: ['adopted', 4, 1], corrections: [] })
    await next.press('undo', { revision: String((await lastDone(TENANT, next.code))!.revision) })
    expect((await now(its.code)).motions[0]).toMatchObject({ outcome: 'lost', for: 1, against: 4 })
  })

  it('keeps nothing else off the next agenda where an older release has it as a new change', async () => {
    const its = await sent()
    await right(its, LOST)
    const next = await approving(its.code)
    await database.pool.query("update meetings_items set corrections = jsonb_set(corrections, '{0,end}', '\"new\"') where id = $1", [next.item])
    await next.approve()
    await next.over()
    const after = await planned()
    expect((await database.pool.query('select step from meetings_steps')).rows).toEqual([])
    expect((await now(after.code)).items.map(({ kind, minutesOf }) => [kind, minutesOf])).toEqual([['minutes', next.code]])
  })

  it('goes by how it was in the draft, however often it was put right, and is nothing where that is so again', async () => {
    const its = await sent()
    await right(its, { ...LOST, count: { for: 2, against: 3 } })
    await right(its, LOST)
    expect(Object.keys((await keptOf(TENANT, its.code))!.sinceSent!)).toEqual([`motion:${its.motion}`])
    await right(its, { ...LOST, outcome: 'adopted', count: { for: 4, against: 1 } }, 'It was right after all.')
    expect((await keptOf(TENANT, its.code))!.sinceSent).toEqual({})
    const next = await approving(its.code)
    expect(await next.corrections()).toEqual([])
  })

  it('is settled with the draft that has it, where that is sent before the meeting', async () => {
    const its = await sent()
    await right(its, LOST)
    const { digest } = (await draftOf(siteOf(), its.code))!
    await sayRight(siteOf(), its.code, ana, 'chair', digest)
    await sayRight(siteOf(), its.code, ben, 'secretary', digest)
    await sendDraft(siteOf(), its.code, ben, digest)
    const next = await approving(its.code)
    expect(await next.corrections()).toEqual([])
    await next.approve()
    expect(await both(its)).toMatchObject({ minutes: ['lost', 1, 4], record: ['lost', 1, 4], corrections: [] })
  })

  it('is also what the minutes tell of something, and whether they have a motion at all', async () => {
    const its = await sent()
    await takeSummary(siteOf(), its.code, ben, its.item, { from: '', to: 'They are green.' })
    await putIn(siteOf(), its.code, ben, its.motion, false)
    const next = await approving(its.code)
    const all = await next.corrections()
    expect(all.map(({ words }) => words)).toEqual(['The minutes say of it: “They are green.” They said nothing of it.', 'It is left out of the minutes.'])
    await next.press('settled', { item: next.item, which: all[0].id, end: 'agreed' })
    await next.press('settled', { item: next.item, which: all[1].id, end: 'rejected' })
    await next.press('approve-minutes', { item: next.item })
    const { minutes } = (await approvedOf(siteOf(), its.code))!
    expect(minutes.parts.flatMap(({ entries }) => entries)).toMatchObject([{ summary: 'They are green.', said: [{ said: 'motion' }] }])
    expect((await now(its.code)).motions[0].inMinutes).toBeNull()
  })

  it('has the name of whoever suggested it, where that was taken in', async () => {
    const its = await sent()
    const id = await suggest(siteOf(), dan, its.code, { about: its.motion, words: 'It was lost.', right: { of: 'motion', outcome: 'lost', count: { for: 1, against: 4 } }, why: 'I counted.' })
    await takeIn(siteOf(), ben, its.code, id)
    expect((await suggestionsOf(TENANT, [its.code]))[0].takenIn).not.toBeNull()
    const next = await approving(its.code)
    expect(await next.corrections()).toMatchObject([{ since: `motion:${its.motion}`, by: [{ account: 'dan' }], why: 'I counted.' }])
  })

  it('is said on the agenda before the meeting', async () => {
    const its = await sent()
    await right(its, LOST)
    const said = await suggestedOn(siteOf(), [{ id: 'one', kind: 'minutes', state: 'on', outcome: null, minutesOf: its.code }], 'en')
    expect(said.get(its.code)).toEqual(['Put right after the draft was sent, as Ben O. said: There were 1 for and 4 against, and not 4 for and 1 against. It was lost, and not adopted. The next meeting says whether that is so. Why: The two were mixed up.'])
  })

  it('is said at the meeting, once that is open', async () => {
    const its = await sent()
    const next = await approving(its.code)
    await expect(right(its, LOST)).rejects.toThrow('has-opened')
    await expect(takeSummary(siteOf(), its.code, ben, its.item, { from: '', to: 'They are green.' })).rejects.toThrow('has-opened')
    await expect(putIn(siteOf(), its.code, ben, its.motion, false)).rejects.toThrow('has-opened')
    await next.approve()
    expect(await both(its)).toMatchObject({ minutes: ['adopted', 4, 1], record: ['adopted', 4, 1] })
  })
})

describe('minutes that are put off', () => {
  it('go on with everything that was said of them, and with what was settled of that', async () => {
    const its = await sent()
    await right(its, LOST)
    const next = await approving(its.code)
    await next.correct('else', { correction: 'The hoses are 50 feet long.' })
    const [since, said] = await next.corrections()
    await next.press('settled', { item: next.item, which: since.id, end: 'agreed' })
    await next.over()
    const later = await approving(its.code)
    expect(await later.corrections()).toMatchObject([{ id: said.id, words: said.words }, { since: since.since, end: 'agreed' }])
    await later.approve()
    expect((await both(its)).corrections).toHaveLength(2)
  })
})
