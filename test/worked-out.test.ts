import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import type { MotionSaid } from '@fairgarden/meetings/lib/minutes/came-of-it'
import { putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { keptOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { sureIn } from '@fairgarden/meetings/lib/minutes/right-forms'
import { correctionIn } from '@fairgarden/meetings/lib/minutes/saying'
import { suggest, suggestionsOf, takeIn } from '@fairgarden/meetings/lib/minutes/suggesting'
import { agreedSoFar } from '@fairgarden/meetings/lib/minutes/worked-out'
import type { Site } from '@fairgarden/meetings/lib/site'
import { formOf, ticking, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben, eva } from './helpers/people'
import { putMotionsVoteRight } from './helpers/put-right'

/** What follows from a correction is worked out as it goes into the record, from all that is right by then: nobody has it in there without having read it, and no two of them say something else of the same thing. */

let whose: string | undefined
/** Nobody can read the documents. */
let isUnread = false
/** Something that happens while they are asked. */
let meanwhile: (() => Promise<unknown>) | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  const asking = askingOf(() => whose, real.askRules)
  const askRules: typeof real.askRules = async (...asked) => {
    const now = meanwhile
    meanwhile = undefined
    await now?.()
    return isUnread ? undefined : asking(...asked)
  }
  return { ...real, askRules }
})

const { siteOf, acting, database, begun, counted, overAndSent, approving, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => {
  whose = 'usual'
  isUnread = false
  meanwhile = undefined
})

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const comes = (says: string) => expect.objectContaining({ says: { wrong: { comes: says } } }) as never
const BENCHES: Partial<Written> = { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' }
const says = (inFavor: string, against: string, more: Record<string, string> = {}) => ({ mover: 'Dan W.', words: BENCHES.motion!, for: inFavor, against, ...more })
/** Lost by 2 to 4 (or to fewer), over, and everybody was sent the minutes. */
const lost = async (against = '4') => {
  const its = await begun(BENCHES)
  await its.press('step', { step: `item:${its.ids[0]}` })
  const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
  await its.press('second', { motion })
  await its.press('put-to-vote', { motion, method: 'counted' })
  await its.press('decide', { motion, adopted: 'no', for: '2', against })
  await overAndSent(its)
  return { ...its, motion, one: async () => (await now(its.code)).motions[0] }
}

describe('what follows from a correction, as the minutes are approved', () => {
  it('is worked out by then, and is no part of the correction', async () => {
    const its = await lost()
    const { correct, corrections, approve } = await approving(its.code)
    await correct(its.motion, says('4', '2'))
    expect(await corrections()).toMatchObject([{ words: 'There were 4 for and 2 against, and not 2 for and 4 against.', right: { of: 'motion', count: { for: 4, against: 2 } }, read: ['Benches: It was adopted, and not lost.'] }])
    expect((await corrections())[0].right).not.toHaveProperty('outcome')
    // The documents changed since: by the same count it is what it was.
    whose = 'three-quarters'
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4, against: 2 })
    expect((await corrections())[0]).not.toHaveProperty('came')
  })

  it('is no part of it either where somebody says that beside the count', async () => {
    const its = await lost()
    const { correct, approve } = await approving(its.code)
    const { right } = await correct(its.motion, says('4', '2', { outcome: 'adopted' }))
    expect(right).toEqual({ of: 'motion', count: { for: 4, against: 2 } })
    whose = 'three-quarters'
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4, against: 2 })
  })

  it('is refused where there were more votes with all of them than people', async () => {
    const its = await lost('3')
    const { correct, corrections, approve, press, item } = await approving(its.code)
    // Either of them alone can be: six were there.
    await correct(its.motion, says('3', '3'))
    await correct(its.motion, says('2', '4'))
    await expect(approve()).rejects.toEqual(why('too-many-together'))
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2, against: 4 })
  })

  it('is read again by a second meeting, where the first had read it and put the minutes off', async () => {
    const its = await lost()
    const first = await approving(its.code)
    await first.correct(its.motion, says('4', '2'))
    const [{ id, read }] = await first.corrections()
    expect(read).toEqual(['Benches: It was adopted, and not lost.'])
    await first.press('settled', { item: first.item, which: id, end: 'agreed' })
    await first.over()
    const second = await approving(its.code)
    expect(await second.corrections()).toMatchObject([{ id, end: 'agreed' }])
    await expect(second.press('approve-minutes', { item: second.item })).rejects.toEqual(comes('Benches: It was adopted, and not lost.'))
    await second.approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4 })
  })

  it('is read once by the meeting where it is other than whoever said it there had read', async () => {
    whose = 'three-quarters'
    const its = await lost()
    const { correct, corrections, press, item } = await approving(its.code)
    await correct(its.motion, says('4', '2'))
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    whose = 'usual'
    await expect(press('approve-minutes', { item })).rejects.toEqual(comes('Benches: It was adopted, and not lost.'))
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2 })
    // Another sentence than that is no tick.
    await expect(press('approve-minutes', { item, comes: 'Benches: It was lost, and not adopted.' })).rejects.toEqual(comes('Benches: It was adopted, and not lost.'))
    await press('approve-minutes', { item, comes: 'Benches: It was adopted, and not lost.' })
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 2 })
    // It stands beside the correction from then on, in the minutes of both.
    expect(await corrections()).toMatchObject([{ came: 'It was adopted, and not lost.' }])
  })

  it('is refused where two of them say something else of one thing, and not where each is about something of its own', async () => {
    const its = await lost()
    const { correct, corrections, approve, press, item } = await approving(its.code)
    await correct(its.motion, says('4', '2'))
    await correct(its.motion, says('2', '4', { mover: 'Eva S.' }))
    const other = await correct(its.motion, says('3', '3'))
    await expect(approve()).rejects.toEqual(why('corrections-clash'))
    expect(await corrections()).toHaveLength(3)
    await press('settled', { item, which: other.id, end: 'rejected' })
    await press('approve-minutes', { item })
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, mover: 'eva' })
  })

  it('is refused beside what was put right since everybody was sent them, where that says something else', async () => {
    const its = await lost()
    await putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Counted wrong.' }, () => ({ text: BENCHES.motion!, count: { for: 4, against: 2 } }))
    const { correct, corrections, approve, press, item } = await approving(its.code)
    await correct(its.motion, says('3', '3'))
    expect((await corrections()).map(({ since }) => since !== undefined)).toEqual([true, false])
    await expect(approve()).rejects.toEqual(why('corrections-clash'))
    // The meeting turns down what was put right, and goes by the count that somebody says there.
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await press('approve-minutes', { item })
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 3, against: 3 })
  })

  it('has both numbers that somebody said, where the meeting turns down what they were looking at', async () => {
    const its = await lost()
    await putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Counted wrong.' }, () => ({ text: BENCHES.motion!, count: { for: 3, against: 3 } }))
    const { correct, corrections, approve, press, item } = await approving(its.code)
    // Three for it is what they have before them, and not what everybody was sent.
    expect(await correct(its.motion, says('3', '2'))).toMatchObject({ right: { count: { for: 3, against: 2 } } })
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 3, against: 2 })
  })
})

describe('a correction from before, which has what came of it as well', () => {
  it('goes by what somebody saw, and says nothing against another for the rest of it', async () => {
    const its = await lost('3')
    const { corrections, approve, item } = await approving(its.code)
    // One saw three for it, and the other two against it: by either alone it was lost.
    const older = (id: string, inFavor: number, against: number) => ({ id, about: its.motion, words: `There were ${inFavor} for and ${against} against, and not 2 for and 3 against.`, right: { of: 'motion', outcome: 'lost', count: { for: inFavor, against } } })
    await database.pool.query('update meetings_items set corrections = $1 where id = $2', [JSON.stringify([older('one', 3, 3), older('other', 2, 2)]), item])
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 3, against: 2 })
    expect((await corrections()).map(({ came }) => came)).toEqual([undefined, 'It was adopted, and not lost.'])
  })

  it('stays done where it was suggested and taken in, though its other number is another by now', async () => {
    const its = await lost('3')
    const id = await suggest(site, eva, its.code, { about: its.motion, words: 'There were 3 for and 3 against.', right: { of: 'motion', outcome: 'lost', count: { for: 3, against: 3 } }, why: null })
    const takenIn = async () => (await suggestionsOf(TENANT, [its.code]))[0].takenIn
    await takeIn(site, ben, its.code, id)
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 3, against: 3 })
    // Three for it is what was other in that, and so it still is.
    const put = (inFavor: number, against: number) => putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'One of them had left.' }, () => ({ text: BENCHES.motion!, count: { for: inFavor, against } }))
    await put(3, 2)
    expect(await takenIn()).not.toBeNull()
    await put(2, 3)
    expect(await takenIn()).toBeNull()
  })
})

describe('what a meeting agreed to already about the minutes', () => {
  const HERE = (held: Awaited<ReturnType<typeof now>>) => held.attendees.map(({ id }) => id)
  it('is what the next one is looked at beside: one more who was there, and one more who voted', async () => {
    const its = await lost()
    const { correct, approve, press, item } = await approving(its.code)
    const counted = says('4', '3')
    await expect(correct(its.motion, counted)).rejects.toEqual(why('too-many-votes'))
    const { id: which } = await correct('people', { there: HERE(await now(its.code)), besides: 'Gus P.', 'besides-votes': 'yes' })
    await expect(correct(its.motion, counted)).rejects.toEqual(why('too-many-votes'))
    await press('settled', { item, which, end: 'agreed' })
    expect(await correct(its.motion, counted)).toMatchObject({ right: { count: { for: 4, against: 3 } } })
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 3 })
    expect((await now(its.code)).attendees.map(({ name }) => name)).toContain('Gus P.')
  })

  it('has who was there first, whichever of them somebody said first', async () => {
    const its = await lost()
    const { correct, corrections, approve, press, item } = await approving(its.code)
    const { id: first } = await correct(its.motion, says('3', '3'))
    const { id: which } = await correct('people', { there: HERE(await now(its.code)), besides: 'Gus P.', 'besides-votes': 'yes' })
    await press('settled', { item, which, end: 'agreed' })
    await correct(its.motion, says('4', '3'), first)
    expect((await corrections()).map(({ id }) => id)).toEqual([first, which])
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 3 })
  })

  it('is looked at without what it turned down of what was put right since everybody was sent them', async () => {
    const its = await lost()
    const held = await now(its.code)
    // By mistake: Finn was there after all.
    await putRight(site, its.code, ben, { of: 'people', about: null, why: 'Finn was away.' }, (is, doing) => putPeopleRight(is, { there: held.attendees.filter(({ name }) => name !== 'Finn L.').map(({ id }) => id), besides: [] }, doing))
    const { correct, corrections, approve, press, item } = await approving(its.code)
    await expect(correct(its.motion, says('4', '2'))).rejects.toEqual(why('too-many-votes'))
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await correct(its.motion, says('4', '2'))
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 2 })
    expect((await now(its.code)).attendees.find(({ name }) => name === 'Finn L.')).toMatchObject({ status: 'here' })
  })

  it('is what the boxes of the next one have in them, but for what that one says itself', async () => {
    const its = await lost()
    const { correct, corrections, press, item } = await approving(its.code)
    const { id: first } = await correct(its.motion, says('4', '2'))
    await press('settled', { item, which: first, end: 'agreed' })
    const by = { by: 'ben', now: new Date(), locale: 'en' as const }
    const soFar = async (but?: string) => (await agreedSoFar(site, its.code, (await corrections()).filter(({ id }) => id !== but), by))!.now.motions[0]
    expect(await soFar()).toMatchObject({ for: 4, against: 2, outcome: 'adopted' })
    expect(await soFar(first)).toMatchObject({ for: 2, against: 4, outcome: 'lost' })
    // The same count is nothing other by then, and saying the first one again is.
    await expect(correct(its.motion, says('4', '2'))).rejects.toEqual(why('nothing-other'))
    expect(await correct(its.motion, says('5', '1'), first)).toMatchObject({ words: 'There were 5 for and 1 against, and not 2 for and 4 against.' })
  })

  it('is all that is approved: what another window settles while the documents are asked is looked at again', async () => {
    const its = await lost()
    const { correct, corrections, press, item } = await approving(its.code)
    const { id: first } = await correct(its.motion, says('4', '2'))
    const { id: other } = await correct(its.motion, says('3', '3'))
    await press('settled', { item, which: first, end: 'agreed' })
    await press('settled', { item, which: other, end: 'rejected' })
    let wasMeanwhile = false
    meanwhile = async () => {
      await press('settled', { item, which: other, end: 'agreed' })
      wasMeanwhile = true
    }
    await expect(press('approve-minutes', { item })).rejects.toEqual(why('corrections-changed'))
    expect(wasMeanwhile).toBe(true)
    expect((await corrections()).map(({ end }) => end)).toEqual(['agreed', 'agreed'])
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2, against: 4 })
    await expect(press('approve-minutes', { item })).rejects.toEqual(why('corrections-clash'))
    await press('settled', { item, which: other, end: 'rejected' })
    // The record itself can be another by then as well.
    meanwhile = () => database.pool.query('update meetings_meetings set revision = revision + 1 where code = $1', [its.code])
    await expect(press('approve-minutes', { item })).rejects.toEqual(why('corrections-changed'))
    await press('approve-minutes', { item })
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 2 })
  })
})

describe('what was put right since everybody was sent the minutes', () => {
  const right = (its: { code: string; motion: string }, said: Partial<MotionSaid>) => putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Written down wrong.' }, ({ motions }) => ({ text: BENCHES.motion!, count: null, ...said, ...(motions[0].method ? {} : { method: 'voice' as const }) }))
  const marks = async (code: string) => Object.values((await keptOf(TENANT, code))?.sinceSent ?? {}).flatMap(({ byBook = [] }) => byBook)

  it('stays what came of it then, where the documents ask for more by the time the meeting approves them', async () => {
    const its = await lost()
    await right(its, { count: { for: 4, against: 2 } })
    expect(await its.one()).toMatchObject({ outcome: 'adopted' })
    whose = 'three-quarters'
    const { corrections, approve, press, item } = await approving(its.code)
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    // It is what everybody was sent, or what was put right since, and the second is what they agreed to.
    expect((await agreedSoFar(site, its.code, await corrections(), { by: 'ben', now: new Date(), locale: 'en' }))!.now.motions[0]).toMatchObject({ outcome: 'adopted', for: 4 })
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4, against: 2 })
  })

  it('gives way to the documents where it went by the book, as nobody could read them then', async () => {
    const its = await lost()
    whose = 'three-quarters'
    isUnread = true
    await right(its, { count: { for: 4, against: 2 } })
    expect([(await its.one()).outcome, await marks(its.code)]).toEqual(['adopted', [its.motion]])
    isUnread = false
    const { approve } = await approving(its.code)
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4, against: 2 })
  })

  it('goes by the book only until somebody puts something about it right with the documents there', async () => {
    const its = await lost()
    whose = 'three-quarters'
    isUnread = true
    await right(its, { count: { for: 4, against: 2 } })
    isUnread = false
    // The count is what it was: that it was lost comes of the documents, which nobody could read before.
    await right(its, { count: { for: 4, against: 2 }, mover: { mover: 'eva', moverName: null } })
    expect([(await its.one()).outcome, await marks(its.code)]).toEqual(['lost', []])
    whose = 'usual'
    const { approve } = await approving(its.code)
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4, against: 2, mover: 'eva' })
  })

  it('is what the next correction is looked at beside, also where nobody counted', async () => {
    const its = await begun(BENCHES)
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
    await its.press('second', { motion })
    await its.press('put-to-vote', { motion, method: 'voice' })
    await its.press('decide', { motion, adopted: 'yes' })
    await overAndSent(its)
    await right({ ...its, motion }, { outcome: 'lost' })
    const { correct, corrections, press, item } = await approving(its.code)
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    const { id } = await correct(motion, { mover: 'Eva S.', words: BENCHES.motion!, outcome: 'lost' })
    await press('settled', { item, which: id, end: 'agreed' })
    // Who moved it changes nothing about what the chair heard.
    expect((await agreedSoFar(site, its.code, await corrections(), { by: 'ben', now: new Date(), locale: 'en' }))!.now.motions[0]).toMatchObject({ outcome: 'lost', mover: 'eva' })
  })
})

describe('what somebody has read of what comes of a correction', () => {
  it('is only what comes of that one, and not what another came to before it', async () => {
    const its = await begun(BENCHES, { title: 'Hoses', motion: 'the organization buy two hoses.', mover: 'dan' })
    for (const id of its.ids) await counted(its, id, ['5', '1'])
    await overAndSent(its)
    const [benches, hoses] = (await now(its.code)).motions
    await suggest(site, eva, its.code, { about: benches.id, words: 'There were 2 for and 4 against.', right: { of: 'motion', count: { for: 2, against: 4 } }, why: null })
    const { correct, corrections, press, item } = await approving(its.code)
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    const other = await correct(hoses.id, { mover: 'Dan W.', words: hoses.words!, for: '1', against: '5' })
    expect(other.read).toEqual(['Hoses: It was lost, and not adopted.'])
    await press('settled', { item, which: other.id, end: 'agreed' })
    // Nobody at this meeting read that the benches were lost.
    await expect(press('approve-minutes', { item })).rejects.toEqual(comes('Benches: It was lost, and not adopted.'))
    await press('approve-minutes', { item, comes: 'Benches: It was lost, and not adopted.' })
    expect((await now(its.code)).motions.map(({ outcome }) => outcome)).toEqual(['lost', 'lost'])
  })
})

describe('what follows from a suggestion, as somebody puts it into the record', () => {
  it('is read before it goes in', async () => {
    const its = await lost()
    const correction = await ticking(formOf(says('4', '2')), async (form) => correctionIn({ ...acting(eva) }, form, await now(its.code), its.motion))
    const id = await suggest(site, eva, its.code, { ...correction, why: null })
    // Whoever does that reads what comes of it by now.
    const taken = (ticked: string) => takeIn(site, ben, its.code, id, { locale: 'en', is: sureIn(formOf({ comes: ticked })) })
    await expect(taken('')).rejects.toEqual(comes('It was adopted, and not lost.'))
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2 })
    expect((await suggestionsOf(TENANT, [its.code]))[0].takenIn).toBeNull()
    // Nothing goes over what another window wrote while the documents were asked.
    meanwhile = () => database.pool.query('update meetings_motions set against = 3 where id = $1', [its.motion])
    await expect(takeIn(site, ben, its.code, id)).rejects.toEqual(why('counts-changed'))
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2, against: 3 })
    expect((await suggestionsOf(TENANT, [its.code]))[0].takenIn).toBeNull()
    await taken('It was adopted, and not lost.')
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4 })
  })

  it('is what its count came to by the documents of then, where that is nothing other', async () => {
    const its = await lost()
    const correction = await ticking(formOf(says('4', '2')), async (form) => correctionIn({ ...acting(eva) }, form, await now(its.code), its.motion))
    const id = await suggest(site, eva, its.code, { ...correction, why: null })
    whose = 'three-quarters'
    await takeIn(site, ben, its.code, id, { locale: 'en', is: sureIn(formOf({})) })
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4 })
    // It is done all the same: whether it is goes by the count, and not by what came of that.
    expect((await suggestionsOf(TENANT, [its.code]))[0].takenIn).not.toBeNull()
  })
})

describe('what follows where nobody can read what the documents ask', () => {
  const UNREAD = 'Our documents could not be read just now, so this goes by Robert’s Rules.'
  it('is by the book, and is said to whoever puts it right, whether or not it comes to something else', async () => {
    const its = await lost()
    const told: string[] = []
    const right = (count: { for: number; against: number }) => putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Counted wrong.' }, () => ({ text: BENCHES.motion!, count }), { locale: 'en', is: (says) => void (says && told.push(says)) })
    whose = 'three-quarters'
    isUnread = true
    await right({ for: 3, against: 3 })
    await right({ for: 4, against: 2 })
    expect(told).toEqual([UNREAD, `It was adopted, and not lost. ${UNREAD}`])
    expect(await its.one()).toMatchObject({ outcome: 'adopted' })
  })

  it('is said to whoever suggests it, and once more as the minutes are approved only where it is another by then', async () => {
    const its = await lost()
    const { correct, corrections, approve } = await approving(its.code)
    isUnread = true
    await expect(correct(its.motion, says('3', '3', { comes: '' }))).rejects.toEqual(comes(UNREAD))
    await expect(correct(its.motion, says('4', '2', { comes: UNREAD }))).rejects.toEqual(comes(`It was adopted, and not lost. ${UNREAD}`))
    await correct(its.motion, says('4', '2', { comes: `It was adopted, and not lost. ${UNREAD}` }))
    expect((await corrections())[0]).toMatchObject({ words: 'There were 4 for and 2 against, and not 2 for and 4 against.' })
    await approve()
    expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4 })
  })

  it('is read by the meeting, where it is only then that nobody can, and gives way as soon as somebody can again', async () => {
    whose = 'three-quarters'
    const its = await lost()
    const { correct, corrections, press, item } = await approving(its.code)
    await correct(its.motion, says('4', '2'))
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    isUnread = true
    const byTheBook = `Benches: It was adopted, and not lost. ${UNREAD}`
    await expect(press('approve-minutes', { item })).rejects.toEqual(comes(byTheBook))
    isUnread = false
    await press('approve-minutes', { item, comes: byTheBook })
    expect(await its.one()).toMatchObject({ outcome: 'lost', for: 4, against: 2 })
  })
})

it('writes nothing over what somebody else changed while the documents were asked', async () => {
  const its = await lost()
  meanwhile = () => database.pool.query('update meetings_motions set against = 3 where id = $1', [its.motion])
  const right = () => putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Counted wrong.' }, () => ({ text: BENCHES.motion!, count: { for: 4, against: 2 } }))
  await expect(right()).rejects.toEqual(why('counts-changed'))
  expect(await its.one()).toMatchObject({ outcome: 'lost', for: 2, against: 3 })
  await right()
  expect(await its.one()).toMatchObject({ outcome: 'adopted', for: 4 })
})

describe('how many were suspended', () => {
  const REMOVAL: Partial<Written> = { title: 'A director', motion: 'Cleo be removed as a director.', mover: 'dan', effect: { what: 'office', position: { id: 'director', title: 'Director' }, how: 'removed', who: ['cleo'] } }
  /** Voted on by more than half of all members, and by no more than that. */
  const removed = async (is: 'adopted' | 'lost') => {
    whose = 'removing'
    const its = await begun(REMOVAL)
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
    await its.press('second', { motion })
    const held = await its.press('put-to-vote', { motion, method: 'counted' })
    const enough = Math.floor((held.attendees.length + held.meeting.withoutAccount) / 2) + 1
    await its.press('decide', { motion, adopted: is === 'adopted' ? 'yes' : 'no', for: String(is === 'adopted' ? enough : 1), against: '0' })
    await overAndSent(its)
    const right = (said: Partial<MotionSaid>) => putMotionsVoteRight(site, its.code, ben, { motion, about: 'A director', why: 'Counted wrong.' }, ({ motions: [one] }) => ({ text: REMOVAL.motion!, count: { for: one.for!, against: one.against! }, ...said }))
    const isNow = async () => (({ meeting: { suspended }, motions: [one] }) => [suspended, one.outcome])(await now(its.code))
    return { ...its, motion, enough, right, isNow }
  }

  it('is looked at again where another count was put right while the documents were asked', async () => {
    const { enough, right, isNow } = await removed('lost')
    // With one for it, it is lost however many are suspended: nothing comes of that alone.
    meanwhile = () => right({ count: { for: enough, against: 0 } })
    await expect(right({ suspended: 3 })).rejects.toEqual(why('counts-changed'))
    expect(await isNow()).toEqual([null, 'adopted'])
    await right({ suspended: 3 })
    expect(await isNow()).toEqual([3, 'lost'])
  })

  it('has what came of the vote with as many of them, also where the documents don’t go by that any more', async () => {
    const { code, right, isNow } = await removed('adopted')
    await right({ suspended: 3 })
    expect(await isNow()).toEqual([3, 'lost'])
    // By these it was adopted with either number, as everybody was sent it.
    whose = 'usual'
    const { approve } = await approving(code)
    await approve()
    expect(await isNow()).toEqual([3, 'lost'])
  })

  it('is what everybody was sent again with as many as they were sent, also while nobody can read the documents', async () => {
    const { right, isNow } = await removed('adopted')
    await right({ suspended: 3 })
    isUnread = true
    await right({ suspended: 0 })
    expect(await isNow()).toEqual([0, 'adopted'])
  })
})

describe('what came of it otherwise than was written down', () => {
  it('is read and ticked before it is saved, by whoever suggests it and by whoever says it at the meeting', async () => {
    const its = await lost()
    const suggesting = async (more: Record<string, string>) => correctionIn({ ...acting(eva) }, formOf(says('4', '2', more)), await now(its.code), its.motion)
    await expect(suggesting({})).rejects.toEqual(comes('It was adopted, and not lost.'))
    // Another sentence than what comes of it is no tick.
    await expect(suggesting({ comes: 'It was lost, and not adopted.' })).rejects.toEqual(comes('It was adopted, and not lost.'))
    expect(await suggesting({ comes: 'It was adopted, and not lost.' })).toMatchObject({ right: { of: 'motion', count: { for: 4, against: 2 } } })
    const { correct } = await approving(its.code)
    await expect(correct(its.motion, says('4', '2', { comes: '' }))).rejects.toEqual(comes('It was adopted, and not lost.'))
    expect(await correct(its.motion, says('4', '2', { comes: 'It was adopted, and not lost.' }))).toMatchObject({ right: { count: { for: 4, against: 2 } } })
    // What comes to the same as before needs none.
    expect(await correct(its.motion, says('3', '3', { comes: '' }))).toMatchObject({ right: { count: { for: 3, against: 3 } } })
  })

  it('is told whoever puts a count right before it is, and only then', async () => {
    const its = await lost()
    const told: string[] = []
    const right = (count: { for: number; against: number }, more: { outcome?: 'adopted' | 'lost' } = {}) =>
      putMotionsVoteRight(site, its.code, ben, { motion: its.motion, about: 'Benches', why: 'Counted wrong.' }, () => ({ text: BENCHES.motion!, count, ...more }), { locale: 'en', is: (says) => void (says && told.push(says)) })
    await right({ for: 3, against: 3 })
    expect(told).toEqual([])
    await right({ for: 4, against: 2 })
    expect(told).toEqual(['It was adopted, and not lost.'])
    await right({ for: 5, against: 1 })
    // Whoever says so themselves knows it.
    await right({ for: 1, against: 5 }, { outcome: 'lost' })
    expect(told).toHaveLength(1)
  })
})

it('has nobody write down that something was not done that was done at the meeting', async () => {
  const its = await begun(BENCHES)
  await its.press('step', { step: `item:${its.ids[0]}` })
  await its.press('put', { item: its.ids[0] })
  await its.press('second', { motion: topOf((await now(its.code)).motions)!.id })
  await makeIt({ ...acting(), code: its.code, form: formOf({}) } as Press, { kind: 'refer', committee: 'Tool Committee', mover: 'eva' })
  const refer = topOf((await now(its.code)).motions)!.id
  await its.press('second', { motion: refer })
  await its.press('put-to-vote', { motion: refer, method: 'counted' })
  await its.press('decide', { motion: refer, adopted: 'yes', for: '4', against: '2' })
  await its.press('step', { step: 'adjourn' })
  await its.press('adjourn')
  const right = (motion: string, how: Parameters<typeof putMotionsVoteRight>[4]) => putMotionsVoteRight(site, its.code, ben, { motion, about: 'It', why: 'Counted wrong.' }, how)
  await expect(right(refer, () => ({ text: null, count: { for: 2, against: 4 } }))).rejects.toEqual(why('done-there'))
  await right(refer, () => ({ text: null, count: { for: 5, against: 1 } }))
  const [main, sent] = (await now(its.code)).motions
  expect([main.outcome, sent.outcome, sent.for]).toEqual(['referred', 'adopted', 5])
  // What became of the one that was sent there came of that.
  await expect(right(main.id, () => ({ text: BENCHES.motion!, count: null, outcome: 'adopted', method: 'voice' }))).rejects.toEqual(why('done-there'))
})
