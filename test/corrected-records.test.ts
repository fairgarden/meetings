import { beforeAll, describe, expect, it, vi } from 'vitest'
import { askedOf } from '@fairgarden/meetings/lib/ballots/asked'
import { takeFrom } from '@fairgarden/meetings/lib/ballots/nominating'
import { lookOver, sendTellings } from '@fairgarden/meetings/lib/ballots/telling'
import type { Filled } from '@fairgarden/meetings/lib/blanks'
import { correctRecord, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { asText, reworded } from '@fairgarden/meetings/lib/live/rewording'
import { scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import { wasThere } from '@fairgarden/meetings/lib/minutes/drafting'
import { approvedOf, draftOf, draftsSent, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { asText as minutesAsText } from '@fairgarden/meetings/lib/minutes/text'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { election, formOf, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, eva } from './helpers/people'

/** What the next meeting finds wrong in the minutes, put right in the record as it approves them. */

const { database, neighbors, siteOf, acting, begun, planned, inSession, counted, overAndSent, approving } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined }) }))

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const wrong = (box: string, reason: string) => expect.objectContaining({ says: { wrong: { [box]: reason } } }) as never
const now = async (code: string) => (await heldAt(TENANT, code))!
type Its = Pick<Meeting, 'code' | 'press'>

const buys = (money: number): Filled => ({
  from: 'buy',
  words: 'the organization allocate [how much] to the purchase of [what].',
  blanks: [
    { name: 'how much', kind: 'money', canWait: true, is: { money, currency: 'USD' }, waits: null },
    { name: 'what', kind: 'words', canWait: true, is: { words: 'hoses' }, waits: null },
  ],
})
const secretary = election({ id: 'secretary', title: 'Secretary' })

const words = 'the organization allocate $80 to the purchase of hoses.'
const as = (more: Record<string, string> = {}) => ({ mover: 'Eva S.', words, for: '5', against: '1', outcome: 'adopted', ...more })
const reads = async (code: string) => minutesAsText(await writtenMinutes((await approvedOf(site, code))!.minutes, 'en'))
/** Hoses for $80, adopted by 5 to 1, and everybody was sent that. */
const bought = async () => {
  const its = await begun({ title: 'Hoses', filled: buys(80), mover: 'eva' })
  await counted(its, its.ids[0], ['5', '1'])
  await overAndSent(its)
  return { ...its, motion: (await now(its.code)).motions[0].id }
}

describe('a correction of what was written down', () => {
  it('is so in the minutes once they are approved, and stands beside what was corrected', async () => {
    const its = await bought()
    const { correct, approve } = await approving(its.code)
    const one = await correct(its.motion, as({ for: '4', against: '2' }))
    expect(one).toMatchObject({ about: its.motion, words: 'There were 4 for and 2 against, and not 5 for and 1 against.', right: { of: 'motion', count: { for: 4, against: 2 } } })
    // Until they are approved nothing is other.
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 5, against: 1 })
    await approve()
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 4, against: 2, outcome: 'adopted' })
    expect(await reads(its.code)).toContain('Eva S. moved that the organization allocate $80 to the purchase of hoses. Adopted. 4 for, 2 against.')
    const { approved, digest } = (await approvedOf(site, its.code))!
    expect(approved?.corrections).toEqual([{ words: one.words, about: 'Hoses', motion: its.motion, end: 'agreed' }])
    // What everybody was sent stays as it was.
    const [sent] = await draftsSent(TENANT, its.code)
    expect(minutesAsText(await writtenMinutes(sent.minutes, 'en'))).toContain('5 for, 1 against')
    expect(digest).not.toBe(sent.digest)
  })

  it('has two about one motion beside each other, and nothing of one that the meeting would not have', async () => {
    const its = await bought()
    const { correct, approve, press, item } = await approving(its.code)
    expect((await correct(its.motion, as({ mover: 'Dan W.' }))).words).toBe('It was moved by Dan W., and not by Eva S.')
    const amount = await correct(its.motion, as({ words: words.replace('$80', '$85'), correction: 'The receipt says so' }))
    expect(amount).toMatchObject({ words: 'What was moved is that the organization allocate $85 to the purchase of hoses, and not that the organization allocate $80 to the purchase of hoses. The receipt says so.', besides: 'The receipt says so' })
    // By five to one it was adopted: it is the count that would have to be wrong.
    await expect(correct(its.motion, as({ outcome: 'lost' }))).rejects.toEqual(wrong('outcome', 'came-adopted'))
    const lost = await correct(its.motion, as({ for: '1', against: '5', outcome: 'lost' }))
    expect(lost.words).toBe('There were 1 for and 5 against, and not 5 for and 1 against.')
    await press('settled', { item, which: lost.id, end: 'rejected' })
    await approve()
    const { motions, items } = await now(its.code)
    // It is still known as an amount.
    expect(motions[0]).toMatchObject({ mover: 'dan', outcome: 'adopted', filled: { from: 'buy', blanks: [{ is: { money: 85 } }, { is: { words: 'hoses' } }] } })
    expect(items.find(({ id }) => id === its.ids[0])!.filled!.blanks[0].is).toEqual({ money: 85, currency: 'USD' })
    expect(await reads(its.code)).toContain('Dan W. moved that the organization allocate $85 to the purchase of hoses. Adopted. 5 for, 1 against.')
  })

  it('is the same however somebody writes an amount, and so is another who writes it otherwise', async () => {
    const its = await bought()
    const { correct, approve, corrections } = await approving(its.code)
    const reads = (amount: string) => as({ words: words.replace('$80', amount) })
    await expect(correct(its.motion, reads('$80.00'))).rejects.toEqual(expect.objectContaining({ why: 'nothing-other' }))
    await correct(its.motion, reads('85'))
    await correct(its.motion, reads('$85.00'))
    expect(new Set((await corrections()).map((one) => one.words)).size).toBe(1)
    await approve()
    expect((await now(its.code)).motions[0].filled!.blanks[0].is).toEqual({ money: 85, currency: 'USD' })
  })

  it('is the same also where one from before has it as somebody typed it', async () => {
    const its = await bought()
    const { approve, item } = await approving(its.code)
    const older = (id: string, amount: string) => ({ id, about: its.motion, words: 'It was $85.', right: { of: 'motion', text: words.replace('$80', amount) } })
    await database.pool.query('update meetings_items set corrections = $1 where id = $2', [JSON.stringify([older('one', '$85.00'), older('other', '85')]), item])
    await approve()
    expect((await now(its.code)).motions[0].filled!.blanks[0].is).toEqual({ money: 85, currency: 'USD' })
  })

  it('counts who was there after all, and brings everything back where the approval is taken back', async () => {
    const its = await bought()
    const before = await now(its.code)
    const { correct, approve, code } = await approving(its.code)
    const there = before.attendees.filter((one) => wasThere(one) && one.name !== 'Finn L.').map(({ id }) => id)
    const one = await correct('people', { there, besides: 'Gia B.', 'besides-votes': 'yes' })
    expect(one).toMatchObject({ about: null, words: 'Gia B. was there, and has a vote. Finn L. was not there.' })
    await correct(its.motion, as({ for: '3', against: '3', outcome: 'lost' }))
    await approve()
    const after = await now(its.code)
    expect([after.attendees.find(({ name }) => name === 'Finn L.')!.status, after.attendees.some(({ name }) => name === 'Gia B.'), after.items.find(({ id }) => id === its.ids[0])!.outcome]).toEqual(['absent', true, 'lost'])
    expect(await reads(its.code)).toContain('Lost. 3 for, 3 against.')
    await undo(site, code, ben, (await lastDone(TENANT, code))!.revision)
    expect(await approvedOf(site, its.code)).toBeUndefined()
    const again = await now(its.code)
    const own = ({ meeting: { revision: _, ...meeting }, ...held }: Held) => ({ ...held, meeting })
    expect(own(again)).toEqual(own(before))
    // Approved once more it is all there again.
    await approve()
    expect((await now(its.code)).motions[0]).toMatchObject({ for: 3, against: 3, outcome: 'lost' })
  })

  it('can be changed by the meeting before it agrees to it, and what can’t be is said at once', async () => {
    const its = await bought()
    const { correct, corrections, press, item } = await approving(its.code)
    await expect(correct(its.motion, as())).rejects.toThrow(why('nothing-other'))
    await expect(correct(its.motion, as({ for: '40' }))).rejects.toThrow(why('too-many-votes'))
    await expect(correct(its.motion, as({ for: '' }))).rejects.toEqual(wrong('for', 'needs-count'))
    await expect(correct('else', {})).rejects.toEqual(wrong('correction', 'needs-correction'))
    await expect(correct('00000000-0000-4000-8000-000000000000', as())).rejects.toThrow(why('gone'))
    const one = await correct(its.motion, as({ for: '4' }))
    await press('settled', { item, which: one.id, end: 'agreed' })
    await correct(its.motion, as({ for: '4', against: '2' }), one.id)
    expect(await corrections()).toEqual([{ id: one.id, about: its.motion, words: 'There were 4 for and 2 against, and not 5 for and 1 against.', wordsFirst: 'There were 4 votes for it, and not 5.', right: { of: 'motion', count: { for: 4, against: 2 } } }])
    // Anything else is in words alone.
    expect(await correct('else', { correction: 'The meeting began at 7:10 PM' })).toEqual({ id: expect.any(String), about: null, words: 'The meeting began at 7:10 PM.' })
    expect(await correct(its.motion, as({ correction: 'Eva said why.' }))).toEqual({ id: expect.any(String), about: its.motion, words: 'Eva said why.' })
  })
})

describe('who was elected', () => {
  const told = () => neighbors.kept.filter(({ path }) => /results$/.test(path)).map(({ body }) => body!.spec as { revision: number; takesOffice: { account: string }[] })
  const toldOf = () => told().map(({ revision, takesOffice }) => [revision, takesOffice.map(({ account }) => account)])

  it('is told again once the meeting that put it right is over, and not before', async () => {
    const its = await begun(secretary)
    const [item] = its.ids
    await its.press('step', { step: `item:${item}` })
    await its.press('ask-names', { item })
    for (const candidate of ['Dan W.', 'Eva S.']) await its.press('nominate', { item, candidate })
    for (const { id } of (await now(its.code)).candidates) await its.press('stands', { candidate: id })
    await its.press('close-names', { item })
    const ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Cleo M.', 'teller-2': 'Finn L.' })).ballots.at(-1)!
    const of = (name: string) => ballot.choices.find((one) => one.name === name)!.id
    await its.press('count-ballot', { ballot: ballot.id, ballots: '6', blank: '0', 'not-counted': '0', [`votes-${of('Dan W.')}`]: '4', [`votes-${of('Eva S.')}`]: '2' })
    await its.press('declare-ballot', { ballot: ballot.id })
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    await its.press('tell', { seen: (await lookOver(site, its.code)).digest })
    await sendTellings(site)
    expect(toldOf()).toEqual([[1, ['dan']]])
    const { correct, approve, over } = await approving(its.code)
    const one = await correct(item, { [`votes ${ballot.id} ${of('Dan W.')}`]: '2', [`votes ${ballot.id} ${of('Eva S.')}`]: '4' })
    // The votes are in the order of the ballot, which is another each time.
    expect(one.read).toEqual(['Secretary: Eva S. was elected, and not Dan W.'])
    for (const says of ['Dan W. had 2 votes, and not 4.', 'Eva S. had 4 votes, and not 2.']) expect(one.words).toContain(says)
    await approve()
    await sendTellings(site)
    expect(toldOf()).toEqual([[1, ['dan']]])
    await over()
    await sendTellings(site)
    expect(toldOf()).toEqual([[1, ['dan']], [2, ['eva']]])
    expect(await reads(its.code)).toContain('Eva S. was elected')
    expect((await approvedOf(site, its.code))!.approved!.corrections[0]).toMatchObject({ motion: item, about: 'Secretary' })
  })

  it('is asked where they were not there, and can say yes after the approval', async () => {
    const its = await inSession(await planned(secretary))
    const [item] = its.ids
    await its.press('mark', { person: its.now.attendees.find(({ account }) => account === 'eva')!.id, as: 'absent' })
    await its.press('step', { step: `item:${item}` })
    await its.press('ask-names', { item })
    for (const candidate of ['Dan W.', 'Eva S.']) await its.press('nominate', { item, candidate })
    await its.press('stands', { candidate: (await now(its.code)).candidates.find(({ account }) => account === 'dan')!.id })
    const other = (await now(its.code)).candidates.find(({ account }) => account === 'eva')!.id
    await its.press('stands-not', { candidate: other }).catch(() => undefined)
    await its.press('close-names', { item })
    const { ballots, elections } = await now(its.code)
    expect([ballots, elections[0].state]).toBeTruthy()
    const dan = (await now(its.code)).candidates.find(({ account }) => account === 'dan')!.id
    const opened = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Cleo M.', 'teller-2': 'Finn L.' })).ballots.at(-1)!
    const choices = Object.fromEntries(opened.choices.map(({ id }) => [`votes-${id}`, id === dan ? '5' : '0']))
    await its.press('count-ballot', { ballot: opened.id, ballots: '5', blank: '0', 'not-counted': '0', ...choices })
    await its.press('declare-ballot', { ballot: opened.id })
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    await its.press('tell', { seen: (await lookOver(site, its.code)).digest })
    await sendTellings(site)
    const { correct, approve, over } = await approving(its.code)
    // Nobody can say that she was elected by those votes: she had none.
    await expect(correct(item, { elected: other })).rejects.toEqual(wrong('elected', 'came-elected'))
    const one = await correct(item, { [`votes ${opened.id} ${dan}`]: '1', [`votes ${opened.id} ${other}`]: '4' })
    expect(one).toMatchObject({ words: expect.stringContaining('Eva S. had 4 votes, and not 0.'), read: ['Secretary: Eva S. was elected, and not Dan W.'] })
    await approve()
    const [mail] = (await database.pool.query("select sub, about from meetings_emails where about->>'what' = 'elected'")).rows
    expect(mail).toMatchObject({ sub: 'eva', about: { code: its.code, candidate: other } })
    await over()
    await sendTellings(site)
    // Nobody has it until she says so.
    expect(toldOf()).toEqual([[1, ['dan']], [2, []]])
    expect(await askedOf(TENANT, 'eva')).toMatchObject([{ isElected: true, candidate: other }])
    await takeFrom(acting(eva) as never, its.code, other, 'yes')
    await sendTellings(site)
    expect(toldOf().at(-1)).toEqual([3, ['eva']])
    await expect(takeFrom(acting(eva) as never, its.code, other, 'no')).rejects.toThrow(why('not-pending'))
  })
})

describe('the words of a motion', () => {
  const put = (text: string, filled = buys(80)) => reworded(text, { filled }, 'en')
  it('keep what is in their blanks known as what it is, where only that is another', () => {
    expect(put('the organization allocate $1,250.50 to the purchase of two hoses').filled).toMatchObject({ blanks: [{ is: { money: 1250.5 } }, { is: { words: 'two hoses' } }] })
    expect(put('the organization allocate [how much] to the purchase of hoses.').filled!.blanks[0]).toMatchObject({ kind: 'money', is: null, waits: { for: 'meeting' } })
    expect(asText(put('the organization allocate $85 to the purchase of hoses.'), 'en')).toBe(words.replace('$80', '$85'))
    const day: Filled = { from: 'event', words: 'the organization hold a potluck on [when].', blanks: [{ name: 'when', kind: 'date', canWait: true, is: { date: '2027-05-15' }, waits: null }] }
    expect(put('the organization hold a potluck on May 22, 2027.', day).filled!.blanks[0].is).toEqual({ date: '2027-05-22' })
    expect(put('the organization hold a potluck on Saturday, May 22, 2027.', day).filled!.blanks[0].is).toEqual({ date: '2027-05-22' })
    // Nobody can tell which day that is.
    expect(put('the organization hold a potluck on the last Saturday in May.', day)).toEqual({ words: 'the organization hold a potluck on the last Saturday in May.', filled: null })
  })
  it('says that they are others where more than that is', () => {
    expect(put('the organization allocate $80 to the purchase of hoses, and thank Dan for his.').filled).not.toHaveProperty('isReworded')
    expect(put('up to $80 be spent on hoses.').filled).toMatchObject({ words: 'up to [how much] be spent on [what].', isReworded: true })
  })
})
