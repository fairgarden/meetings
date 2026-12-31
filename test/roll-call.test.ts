import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { correctMotion } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/[code]/minutes/correct/[of]/actions'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { STAYS, WHOSE, type Answer } from '@fairgarden/meetings/lib/kept-form'
import { answersTo, topOf } from '@fairgarden/meetings/lib/live/held'
import { lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import type { RollAnswer } from '@fairgarden/meetings/lib/live/kinds'
import { onRollOf, putMotionRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { answerBox, motionRightIn } from '@fairgarden/meetings/lib/minutes/right-forms'
import { correctionIn } from '@fairgarden/meetings/lib/minutes/saying'
import { suggest, suggestionsOf, takeIn } from '@fairgarden/meetings/lib/minutes/suggesting'
import { comesOfEach } from '@fairgarden/meetings/lib/minutes/worked-out'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import type { Site } from '@fairgarden/meetings/lib/site'
import { formOf, ticking, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva } from './helpers/people'
import { putThoseThereRight } from './helpers/put-right'

/** What each answered as the roll was called can have been written down wrong. It is put right by name, by whoever keeps the minutes, as somebody's suggestion, and at the meeting that approves them; and the numbers follow from it. */

let whose: string | undefined
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))
vi.mock('@fairgarden/meetings/lib/policy', async (load) => {
  const real = await load<typeof import('@fairgarden/meetings/lib/policy')>()
  const { askingOf } = await import('./helpers/organizations')
  return { ...real, askRules: askingOf(() => whose, real.askRules) }
})
vi.mock('next/server', () => ({ after: () => undefined }))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', async (load) => ({ ...(await load<object>()), redirect: () => undefined }))
vi.mock('@fairgarden/meetings/lib/afterwards', () => ({ afterwards: () => undefined }))
vi.mock('@fairgarden/meetings/lib/session', async (load) => ({ ...(await load<object>()), currentSession: async () => ({ sub: 'ben', tenant: TENANT }) }))
vi.mock('@fairgarden/meetings/lib/site-request', () => ({ siteOf: async () => all.siteOf() }))

const all = useMeetings()
const { siteOf, acting, begun, overAndSent, approving, now } = all
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (whose = 'usual'))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const comes = (says: string) => expect.objectContaining({ says: { wrong: { comes: says } } }) as never
const BENCHES: Partial<Written> = { title: 'Benches', motion: 'the organization buy two benches.', mover: 'dan' }
type Said = Readonly<Record<string, RollAnswer | 'none'>>
/** Four were for it and two against; it was the other way round. */
const AS_WRITTEN: Said = { 'Ana R.': 'yes', 'Ben O.': 'yes', 'Cleo M.': 'yes', 'Dan W.': 'yes', 'Eva S.': 'no', 'Finn L.': 'no' }
const AS_IT_WAS: Said = { 'Cleo M.': 'no', 'Dan W.': 'no' }
const COMES = 'Cleo M.: no, not yes. Dan W.: no, not yes. By these answers there were 2 for and 4 against. It was lost, and not adopted.'
const WORDS = 'Cleo M. and Dan W. answered “no”, where “yes” was written down.'
const CAME = 'By these answers there were 2 for and 4 against. It was lost, and not adopted.'

/** Voted on by roll call, over, and everybody was sent the minutes. */
const called = async (said: Said = AS_WRITTEN, isGone: readonly string[] = []) => {
  const its = await begun(BENCHES)
  await its.press('step', { step: `item:${its.ids[0]}` })
  const rowOf = (name: string) => its.now.attendees.find((one) => one.name === name)!.id
  for (const name of isGone) await its.press('mark', { person: rowOf(name), as: 'absent' })
  const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
  await its.press('second', { motion })
  await its.press('put-to-vote', { motion, method: 'roll-call' })
  for (const [name, as] of Object.entries(said)) await its.press('answer', { motion, person: rowOf(name), as })
  const inFavor = Object.values(said).filter((one) => one === 'yes').length
  await its.press('decide', { motion, adopted: inFavor * 2 > Object.values(said).filter((one) => one !== 'abstain').length ? 'yes' : 'no' })
  await overAndSent(its)
  /** What the page posts: each box as it is by now, but for these. */
  const boxes = async (these: Said, more: Record<string, string> = {}): Promise<Record<string, string>> => {
    const held = await now(its.code)
    const answers = answersTo(held, motion)
    return { mover: 'Dan W.', words: BENCHES.motion!, ...Object.fromEntries(onRollOf(held, motion).map(({ id, name }) => [answerBox(id), these[name!] ?? answers.get(id) ?? 'none'])), ...more }
  }
  const has = async () => {
    const held = await now(its.code)
    const { for: yes, against, abstained, outcome } = held.motions[0]
    const nameOf = (id: string) => held.attendees.find((one) => one.id === id)!.name!
    return { yes, against, abstained, outcome, answers: Object.fromEntries([...answersTo(held, motion)].map(([id, answer]) => [nameOf(id), answer]).sort()) }
  }
  return { ...its, motion, rowOf, boxes, has }
}
type Called = Awaited<ReturnType<typeof called>>
const IS_RIGHT = { yes: 2, against: 4, abstained: 0, outcome: 'lost', answers: { ...AS_WRITTEN, ...AS_IT_WAS } }
const minutesOf = async (code: string) => JSON.stringify(await writtenMinutes((await draftOf(site, code))!.minutes, 'en'))

/** By whoever keeps the minutes, on their page. Where it was taken, they go on to another. */
const secretary = async ({ code, motion }: Pick<Called, 'code' | 'motion'>, says: Record<string, string>): Promise<Answer | undefined> => correctMotion({ tenant: `host~${TENANT}`, locale: 'en' }, code, motion, 'Benches', {}, formOf({ [WHOSE]: 'ben', [STAYS]: '', why: 'The two columns were mixed up.', ...says }))

describe('a roll call that was written down wrong', () => {
  it('is put right by whoever keeps the minutes, who reads first what comes of the answers', async () => {
    const its = await called()
    const boxes = await its.boxes(AS_IT_WAS)
    expect(await secretary(its, boxes)).toMatchObject({ wrong: { comes: COMES } })
    expect(await its.has()).toMatchObject({ yes: 4, outcome: 'adopted' })
    expect(await secretary(its, { ...boxes, comes: COMES })).toBeUndefined()
    expect(await its.has()).toEqual(IS_RIGHT)
    // It is in the minutes by name, and the next meeting hears of it.
    expect(await minutesOf(its.code)).toMatch(/2 for, 4 against\. Yes: Ana R\. and Ben O\. No: Cleo M\., Dan W\., Eva S\., and Finn L\./)
    const { corrections } = await approving(its.code)
    expect((await corrections()).map(({ words }) => words)).toEqual([WORDS])
    const heard = await comesOfEach(site, { minutesOf: its.code, corrections: await corrections() }, 'en')
    expect([...heard.values()]).toEqual([CAME])
  })

  it('is put right by what somebody suggests, once that is taken in', async () => {
    const its = await called()
    const says = async (more: Record<string, string> = {}) => correctionIn({ ...acting(dan) }, formOf(await its.boxes(AS_IT_WAS, more)), await now(its.code), its.motion)
    await expect(says()).rejects.toEqual(comes(COMES))
    const said = await says({ comes: COMES })
    expect(said).toEqual({ about: its.motion, words: WORDS, right: { of: 'motion', answers: { [its.rowOf('Cleo M.')]: 'no', [its.rowOf('Dan W.')]: 'no' } }, read: [`Benches: ${CAME}`] })
    await takeIn(site, ben, its.code, await suggest(site, dan, its.code, { ...said, why: null }))
    expect(await its.has()).toEqual(IS_RIGHT)
    expect(await suggestionsOf(TENANT, [its.code])).toMatchObject([{ takenIn: { account: 'ben' } }])
  })

  it('is put right by the meeting that approves the minutes, as it does, and by nothing before that', async () => {
    const its = await called()
    const { correct, corrections, approve, code } = await approving(its.code)
    await expect(correct(its.motion, await its.boxes(AS_IT_WAS, { comes: '' }))).rejects.toEqual(comes(COMES))
    await correct(its.motion, await its.boxes(AS_IT_WAS))
    expect(await corrections()).toMatchObject([{ words: WORDS }])
    expect(await its.has()).toMatchObject({ yes: 4, outcome: 'adopted' })
    await approve()
    expect(await its.has()).toEqual(IS_RIGHT)
    expect(await corrections()).toMatchObject([{ words: WORDS, came: CAME }])
    // Taken back with the approval, each answer is what it was.
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    expect(await its.has()).toEqual({ yes: 4, against: 2, abstained: 0, outcome: 'adopted', answers: AS_WRITTEN })
  })

  it('is as it was sent again, where that meeting turns down what was put right since', async () => {
    const its = await called()
    await secretary(its, { ...(await its.boxes(AS_IT_WAS)), comes: COMES })
    const { corrections, press, item } = await approving(its.code)
    await press('settled', { item, which: (await corrections())[0].id, end: 'rejected' })
    await press('approve-minutes', { item })
    expect(await its.has()).toEqual({ yes: 4, against: 2, abstained: 0, outcome: 'adopted', answers: AS_WRITTEN })
  })
})

describe('several who each know one answer', () => {
  /** Five for it and one against. Ana and Ben had said no: with one of them it is still adopted, and with both it is lost. */
  const FIVE: Said = { ...AS_WRITTEN, 'Eva S.': 'yes' }
  const BOTH = { yes: 3, against: 3, abstained: 0, outcome: 'lost', answers: { ...FIVE, 'Ana R.': 'no', 'Ben O.': 'no' } }
  const TOGETHER = 'Benches: By these answers there were 3 for and 3 against. It was lost, and not adopted.'

  it('are both right, whoever says it first: the meeting that approves the minutes reads what comes of the two', async () => {
    for (const names of [['Ana R.', 'Ben O.'], ['Ben O.', 'Ana R.']]) {
      const its = await called(FIVE)
      const { correct, corrections, approve, press, item } = await approving(its.code)
      // Both are said before either is agreed to.
      for (const name of names) await correct(its.motion, await its.boxes({ [name]: 'no' }))
      for (const { id } of await corrections()) await press('settled', { item, which: id, end: 'agreed' })
      await expect(press('approve-minutes', { item })).rejects.toEqual(comes(TOGETHER))
      await approve()
      expect(await its.has()).toEqual(BOTH)
      expect((await corrections()).map(({ came }) => came)).toEqual([undefined, 'By these answers there were 3 for and 3 against. It was lost, and not adopted.'])
    }
  })

  it('and nobody reads it again who said the second once the first was agreed to', async () => {
    const its = await called(FIVE)
    const { correct, corrections, press, item } = await approving(its.code)
    await correct(its.motion, await its.boxes({ 'Ana R.': 'no' }))
    await press('settled', { item, which: (await corrections())[0].id, end: 'agreed' })
    const second = await correct(its.motion, await its.boxes({ 'Ana R.': 'no', 'Ben O.': 'no' }))
    expect(second.read).toEqual([TOGETHER])
    await press('settled', { item, which: second.id, end: 'agreed' })
    await press('approve-minutes', { item })
    expect(await its.has()).toEqual(BOTH)
  })

  it('come to the same where they suggested it, and it is taken in one after the other', async () => {
    const its = await called(FIVE)
    const ids: string[] = []
    for (const [name, who] of [['Ana R.', dan], ['Ben O.', ana]] as const) {
      const said = await ticking(formOf(await its.boxes({ [name]: 'no' })), async (form) => correctionIn({ ...acting(who) }, form, await now(its.code), its.motion))
      ids.push(await suggest(site, who, its.code, { ...said, why: null }))
    }
    for (const id of ids) await takeIn(site, ben, its.code, id)
    expect(await its.has()).toEqual(BOTH)
    // Each is done, whatever came of the other.
    expect((await suggestionsOf(TENANT, [its.code])).map(({ takenIn }) => takenIn !== null)).toEqual([true, true])
  })

  it('come to the same where three suggested theirs and the meeting settles them, and nothing goes round', async () => {
    const its = await called(FIVE)
    for (const [name, who] of [['Ana R.', dan], ['Ben O.', ana], ['Finn L.', eva]] as const) {
      const said = await ticking(formOf(await its.boxes({ [name]: name === 'Finn L.' ? 'yes' : 'no' })), async (form) => correctionIn({ ...acting(who) }, form, await now(its.code), its.motion))
      await suggest(site, who, its.code, { ...said, why: null })
    }
    const { approve, corrections } = await approving(its.code)
    await approve()
    expect(await its.has()).toEqual({ yes: 4, against: 2, abstained: 0, outcome: 'adopted', answers: { ...FIVE, 'Ana R.': 'no', 'Ben O.': 'no', 'Finn L.': 'yes' } })
    expect((await corrections()).map(({ came }) => came).filter(Boolean)).toEqual(['By these answers there were 4 for and 2 against.'])
  })

  it('come to the same where one is put right since everybody was sent them, and the other at the meeting', async () => {
    const its = await called(FIVE)
    const boxes = await its.boxes({ 'Ana R.': 'no' })
    const asked = (await secretary(its, boxes))!.wrong!.comes!
    expect(await secretary(its, { ...boxes, comes: asked })).toBeUndefined()
    const { correct, corrections, approve } = await approving(its.code)
    await correct(its.motion, await its.boxes({ 'Ben O.': 'no' }))
    expect((await corrections()).map(({ since }) => since !== undefined)).toEqual([true, false])
    await approve()
    expect(await its.has()).toEqual(BOTH)
  })
})

describe('the answers of a roll call', () => {
  it('can be anybody’s who was there and could vote, also where nobody wrote one down', async () => {
    const { 'Finn L.': _, ...others } = AS_WRITTEN
    const its = await called(others)
    const by = 'Finn L.: no, where nothing was written down. By these answers there were 4 for and 2 against.'
    expect(await secretary(its, await its.boxes({ 'Finn L.': 'no' }))).toMatchObject({ wrong: { comes: by } })
    expect(await secretary(its, { ...(await its.boxes({ 'Finn L.': 'no' })), comes: by })).toBeUndefined()
    expect(await its.has()).toMatchObject({ yes: 4, against: 2, outcome: 'adopted', answers: AS_WRITTEN })
    // One that was written down for the wrong person is taken away again.
    const none = 'Finn L.: no answer, not no. By these answers there were 4 for and 1 against.'
    expect(await secretary(its, { ...(await its.boxes({ 'Finn L.': 'none' })), comes: none })).toBeUndefined()
    expect(await its.has()).toMatchObject({ yes: 4, against: 1, answers: others })
  })

  it('are nobody’s who was not there, until that is put right', async () => {
    const { 'Finn L.': _, ...others } = AS_WRITTEN
    const its = await called(others, ['Finn L.'])
    const finn = its.rowOf('Finn L.')
    expect(Object.keys(await its.boxes({}))).not.toContain(answerBox(finn))
    // Whatever is posted for them is not read, and nothing takes it from anywhere else.
    expect(await secretary(its, { ...(await its.boxes({})), [answerBox(finn)]: 'no' })).toMatchObject({ error: 'nothing-other' })
    const held = await now(its.code)
    expect(() => putMotionRight(held, its.motion, { text: BENCHES.motion!, outcome: 'adopted', count: null, answers: { [finn]: 'no' } }, { locale: 'en' })).toThrow(why('not-on-roll'))
    // At the meeting that approves them the two go together: that Finn was there, and what Finn said.
    const { correct, approve, press, item } = await approving(its.code)
    const { id: which } = await correct('people', { there: held.attendees.filter((one) => one.name !== null).map(({ id }) => id) })
    await expect(correct(its.motion, { ...(await its.boxes({})), [answerBox(finn)]: 'no' })).rejects.toThrow(why('nothing-other'))
    await press('settled', { item, which, end: 'agreed' })
    expect(await correct(its.motion, { ...(await its.boxes({})), [answerBox(finn)]: 'no' })).toMatchObject({ right: { of: 'motion', answers: { [finn]: 'no' } } })
    await approve()
    expect(await its.has()).toMatchObject({ yes: 4, against: 2, answers: AS_WRITTEN })
  })

  it('are nobody’s whom the meeting turns down as having been there', async () => {
    const its = await called()
    const all = (await now(its.code)).attendees.map(({ id }) => id)
    await putThoseThereRight(site, its.code, ben, 'Zed was there as well.', () => ({ there: all, besides: [{ name: 'Zed Q.', votes: true }] }))
    const zed = (await now(its.code)).attendees.find(({ name }) => name === 'Zed Q.')!.id
    const by = 'Zed Q.: yes, where nothing was written down. By these answers there were 5 for and 2 against.'
    expect(await secretary(its, { ...(await its.boxes({ 'Zed Q.': 'yes' })), comes: by })).toBeUndefined()
    const { corrections, press, item, approve } = await approving(its.code)
    const [there, answer] = (await corrections()).map(({ id }) => id)
    await press('settled', { item, which: there, end: 'rejected' })
    await press('settled', { item, which: answer, end: 'agreed' })
    await expect(approve()).rejects.toEqual(why('not-on-roll'))
    await press('settled', { item, which: answer, end: 'rejected' })
    await approve()
    const held = await now(its.code)
    expect(held.attendees.map(({ id }) => id)).not.toContain(zed)
    expect(await its.has()).toEqual({ yes: 4, against: 2, abstained: 0, outcome: 'adopted', answers: AS_WRITTEN })
  })

  it('are nobody’s who has no vote, and still somebody’s who answered and turns out not to have been there', async () => {
    const its = await called()
    const all = (await now(its.code)).attendees.map(({ id }) => id)
    await putThoseThereRight(site, its.code, ben, 'Hal came to look on.', () => ({ there: all, besides: [{ name: 'Hal D.', votes: false }] }))
    const hal = (await now(its.code)).attendees.find(({ name }) => name === 'Hal D.')!.id
    expect(Object.keys(await its.boxes({}))).not.toContain(answerBox(hal))
    expect(await secretary(its, { ...(await its.boxes({})), [answerBox(hal)]: 'yes' })).toMatchObject({ error: 'nothing-other' })
    const finn = its.rowOf('Finn L.')
    await putThoseThereRight(site, its.code, ben, 'Finn was away.', () => ({ there: all.filter((id) => id !== finn), besides: [] }))
    // What is written down for him has a box, so that somebody can take it away.
    expect((await its.boxes({}))[answerBox(finn)]).toBe('no')
    const none = 'Finn L.: no answer, not no. By these answers there were 4 for and 1 against.'
    expect(await secretary(its, { ...(await its.boxes({ 'Finn L.': 'none' })), comes: none })).toBeUndefined()
    expect(await its.has()).toMatchObject({ yes: 4, against: 1 })
  })

  it('can be others with the same numbers, and that somebody abstained is neither', async () => {
    const its = await called()
    const swapped: Said = { 'Dan W.': 'no', 'Eva S.': 'yes' }
    const { correct, corrections, approve } = await approving(its.code)
    expect(await correct(its.motion, await its.boxes(swapped))).toMatchObject({ words: 'Dan W. answered “no”, where “yes” was written down. Eva S. answered “yes”, where “no” was written down.' })
    // Another one is read beside that, as the page has it.
    await correct(its.motion, await its.boxes({ ...swapped, 'Ana R.': 'abstain' }), (await corrections())[0].id)
    await approve()
    expect(await its.has()).toEqual({ yes: 3, against: 2, abstained: 1, outcome: 'adopted', answers: { ...AS_WRITTEN, ...swapped, 'Ana R.': 'abstain' } })
  })

  it('are held to what the documents ask, like any count', async () => {
    whose = 'three-quarters'
    const its = await called({ ...AS_WRITTEN, 'Eva S.': 'yes' })
    expect(await its.has()).toMatchObject({ yes: 5, against: 1, outcome: 'adopted' })
    // Four of six is enough by the book, and not by theirs.
    expect(await secretary(its, await its.boxes({ 'Eva S.': 'no' }))).toMatchObject({ wrong: { comes: 'Eva S.: no, not yes. By these answers there were 4 for and 2 against. It was lost, and not adopted.' } })
  })

  it('are said by name before they are saved, up to five of them, and of more how many there are', async () => {
    const its = await called({ ...AS_WRITTEN, 'Finn L.': 'abstain' })
    // One that was picked by mistake among sixty is the first thing they read, also where nothing else comes of it.
    expect(await secretary(its, await its.boxes({ 'Eva S.': 'yes' }))).toMatchObject({ wrong: { comes: 'Eva S.: yes, not no. By these answers there were 5 for and 0 against.' } })
    const five: Said = { 'Ana R.': 'abstain', 'Ben O.': 'no', 'Cleo M.': 'none', 'Eva S.': 'yes', 'Finn L.': 'yes' }
    const names = 'Ana R.: abstained, not yes. Ben O.: no, not yes. Cleo M.: no answer, not yes. Eva S.: yes, not no. Finn L.: yes, not abstained.'
    expect(await secretary(its, await its.boxes(five))).toMatchObject({ wrong: { comes: `${names} By these answers there were 3 for and 1 against.` } })
    expect(await secretary(its, await its.boxes({ ...five, 'Dan W.': 'no' }))).toMatchObject({ wrong: { comes: 'This changes 6 answers. By these answers there were 2 for and 2 against. It was lost, and not adopted.' } })
  })

  it('are asked about together with why they are changed, so nobody sends it twice for that', async () => {
    const its = await called()
    const boxes = { ...(await its.boxes(AS_IT_WAS)), why: '' }
    expect(await secretary(its, boxes)).toMatchObject({ wrong: { comes: COMES, why: 'needs-why' } })
    // They are taken to the first of the two.
    expect(Object.keys((await secretary(its, boxes))!.wrong!)).toEqual(['comes', 'why'])
    expect(await secretary(its, { ...boxes, comes: COMES })).toMatchObject({ wrong: { why: 'needs-why' } })
    expect(await its.has()).toMatchObject({ outcome: 'adopted' })
  })

  it('are never asked or read where they voted by ballot: who marked what is nobody’s to say', async () => {
    const its = await begun(BENCHES)
    await its.press('step', { step: `item:${its.ids[0]}` })
    const motion = topOf((await its.press('put', { item: its.ids[0] })).motions)!.id
    await its.press('second', { motion })
    const { id } = (await its.press('open-ballot', { method: 'paper', motion, 'teller-1': 'Cleo M.', 'teller-2': 'Ana R.' })).ballots.at(-1)!
    await its.press('count-ballot', { ballot: id, ballots: '6', blank: '0', 'not-counted': '0', 'votes-yes': '4', 'votes-no': '2' })
    await its.press('declare-ballot', { ballot: id, adopted: 'yes' })
    await overAndSent(its)
    const held = await now(its.code)
    const posted = formOf({ mover: 'Dan W.', words: BENCHES.motion!, for: '2', against: '4', ...Object.fromEntries(held.attendees.map((one) => [answerBox(one.id), 'no'])) })
    expect(motionRightIn(posted, held, motion, { locale: 'en', starts: await startsIn('en') })).not.toHaveProperty('answers')
    expect(await secretary({ code: its.code, motion }, { ...(Object.fromEntries(posted) as Record<string, string>), comes: 'It was lost, and not adopted.' })).toBeUndefined()
    expect((await now(its.code)).votes).toEqual([])
    const said = await ticking(posted, async (form) => correctionIn({ ...acting(dan) }, form, held, motion))
    expect(said.right).toEqual({ of: 'motion', count: { for: 2, against: 4 } })
    expect(() => putMotionRight(held, motion, { text: BENCHES.motion!, outcome: 'adopted', count: { for: 4, against: 2 }, answers: { [held.attendees[0].id]: 'no' } }, { locale: 'en' })).toThrow(why('wrong'))
  })
})
