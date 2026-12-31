import { beforeAll, describe, expect, it, vi } from 'vitest'
import { addFile, addItem, type Written } from '@fairgarden/meetings/lib/agenda'
import { inSections } from '@fairgarden/meetings/lib/agenda-order'
import { begunFrom } from '@fairgarden/meetings/lib/blanks'
import { correctRecord, doIt, makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { takesOf, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, hold, lastDone } from '@fairgarden/meetings/lib/live/holding'
import { write } from '@fairgarden/meetings/lib/live/doing'
import { madeOf, movedIn } from '@fairgarden/meetings/lib/live/moving'
import { fillingAt } from '@fairgarden/meetings/lib/live/deeds'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { changesOf, scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import { scheduleNotice, sendNotice } from '@fairgarden/meetings/lib/notices'
import { canStillChange } from '@fairgarden/meetings/lib/sent'
import type { Site } from '@fairgarden/meetings/lib/site'
import { templatesOf } from '@fairgarden/meetings/lib/templates'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { BLANK, formOf, useMeetings, ZONE } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'

/** A whole meeting, by the buttons that whoever keeps it presses: what each reads from its form, and what comes of it. */

const { database, neighbors, siteOf, acting, planned, begun, noticed } = useMeetings()
let site: Site
const EN = 'en' as const

vi.mock('@fairgarden/meetings/lib/storage', () => {
  const kept = new Map<string, Buffer>()
  return { storage: async () => ({ upload: async (key: string, content: Buffer) => void kept.set(key, content), download: async (key: string) => new Blob([new Uint8Array(kept.get(key)!)]), delete: async (key: string) => void kept.delete(key), has: (key: string) => kept.has(key) }) }
})
beforeAll(() => void (site = siteOf()))

const top = (held: Held) => topOf(held.motions)!
const itemAt = (held: Held, id: string) => held.items.find((one) => one.id === id)!
const wrong = (says: Record<string, unknown>) => expect.objectContaining({ says })
const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
const buy = async (is: Record<string, object | null> = {}) => {
  const filled = begunFrom((await templatesOf(site, EN)).find(({ id }) => id === 'buy')!)
  return { ...filled, blanks: filled.blanks.map((blank) => ({ ...blank, is: (is[blank.name] ?? null) as never })) }
}
const FROM_BUY = async () => (await buy()).blanks.map(({ name }) => name) as [string, string]

describe('a whole meeting', () => {
  it('goes from the welcome to its end by what is pressed', async () => {
    const { code, ids, press } = await planned(benches, { kind: 'report', title: 'The water', reporter: 'Dan W.' })
    let now = await press('open')
    expect([now.meeting.state, now.meeting.step, now.meeting.quorum, now.meeting.quorumSeen]).toEqual(['gathering', 'welcome', 5, expect.objectContaining({ voters: 8, inDocuments: false })])
    now = await press('step', { step: 'order' })
    expect([now.meeting.state, (await lastDone(TENANT, code))?.what]).toEqual(['inSession', 'called-to-order'])

    now = await press('add', { title: 'Coffee', kind: 'motion', mover: 'Eva S.' })
    const coffee = now.items.find(({ title }) => title === 'Coffee')!
    expect([coffee.mover, coffee.moverName, now.items.at(-1)!.id]).toEqual(['eva', null, coffee.id])
    now = await press('move', { item: coffee.id, way: 'up' })
    now = await press('approve-agenda')
    expect(now.meeting.agendaApprovedAt).toBeInstanceOf(Date)

    // On the roll, and on a list where each button says whose it is.
    now = await press('mark', { person: now.attendees[0].id, as: 'here' })
    now = await press('mark', { mark: `online:${now.attendees[1].id}` })
    now = await press('person', { name: 'Gia B.', votes: 'yes', as: 'here' })
    for (const { id, markedAt } of now.attendees) if (!markedAt) now = await press('mark', { person: id, as: 'here' })
    expect(now.attendees.map(({ status }) => status)).toEqual(['here', 'online', ...now.attendees.slice(2).map(() => 'here')])
    expect(now.attendees.find(({ name }) => name === 'Gia B.')).toMatchObject({ account: null, votes: true })

    now = await press('step', { step: `item:${ids[0]}` })
    now = await press('put', { item: ids[0] })
    now = await press('second', { motion: top(now).id })
    now = await press('put-to-vote', { motion: top(now).id, method: 'voice' })
    now = await press('decide', { motion: top(now).id, adopted: 'yes' })
    expect([itemAt(now, ids[0]).outcome, now.meeting.over?.what]).toEqual(['adopted', 'result'])
    now = await press('step', { step: `item:${ids[1]}` })
    now = await press('step', { step: 'adjourn' })
    now = await press('adjourn')
    expect([now.meeting.state, itemAt(now, ids[1]).outcome]).toEqual(['adjourned', 'done'])
  })

  it('says which box is wrong, and does nothing then', async () => {
    const { ids, press, now } = await begun(benches)
    await expect(press('add', { title: ' ' })).rejects.toThrow(wrong({ wrong: { title: 'needs-title' } }) as never)
    await expect(press('person', { name: '' })).rejects.toThrow(wrong({ wrong: { name: 'needs-name' } }) as never)
    for (const [does, says] of [['nothing', {}], ['constructor', {}], ['mark', { person: now.attendees[0].id, as: 'gone' }], ['put', { item: '00000000-0000-4000-8000-000000000000' }], ['put-to-vote', { motion: 'x', method: 'whisper' }]] as const) await expect(press(does, says)).rejects.toThrow()
    expect((await heldAt(TENANT, now.meeting.code))!.meeting.revision).toBe(now.meeting.revision)
    for (const who of [dan, finn]) await expect(press('put', { item: ids[0] }, who)).rejects.toThrow(expect.objectContaining({ why: 'not-yours' }) as never)
  })
})

describe('what is not right in the minutes', () => {
  it('is settled one by one before they are approved', async () => {
    const { code, ids, press } = await begun({ kind: 'minutes', title: null }, benches)
    const [item] = ids
    const correct = (correction: string, of = 'else') => correctRecord({ ...acting(), code, form: formOf({ correction }) } as Press, item, of, null)
    await expect(correct('')).rejects.toThrow(wrong({ wrong: { correction: 'needs-correction' } }) as never)
    // They are of a meeting that was never here, so there is nothing in fields.
    await expect(correct('Eva S. was there.', 'people')).rejects.toThrow('gone')
    for (const words of ['Eva S. was there.', 'It was $90.']) await correct(words)
    await expect(press('approve-minutes', { item })).rejects.toThrow('corrections-open')
    const [eva, amount] = itemAt(await press('step', { step: `item:${item}` }), item).corrections.map(({ id }) => id)
    await expect(press('settled', { item, which: eva, end: 'whatever' })).rejects.toThrow('wrong')
    await expect(press('recorrect', { item, which: eva, correction: ' ' })).rejects.toThrow(wrong({ wrong: { correction: 'needs-correction' } }) as never)
    await press('recorrect', { item, which: eva, correction: 'Eva S. came at 7:20.' })
    await press('settled', { item, which: eva, end: 'voted' })
    await press('settled', { item, which: amount, end: 'agreed' })
    await press('settled', { item, which: amount, end: 'open' })
    await press('settled', { item, which: amount, end: 'rejected' })
    expect(itemAt(await press('approve-minutes', { item }), item)).toMatchObject({ outcome: 'adopted', corrections: [{ words: 'Eva S. came at 7:20.', wordsFirst: 'Eva S. was there.', end: 'voted' }, { words: 'It was $90.', end: 'rejected' }] })
  })
})

describe('a vote that is counted', () => {
  const counting = async () => {
    const its = await begun(benches)
    let now = await its.press('put', { item: its.ids[0] })
    now = await its.press('second', { motion: top(now).id })
    now = await its.press('put-to-vote', { motion: top(now).id, method: 'counted' })
    return { ...its, id: top(now).id }
  }

  it('comes to what the count says, and nobody can write down anything else', async () => {
    const { press, id, ids } = await counting()
    await expect(press('decide', { motion: id, adopted: 'yes', for: '', against: 'many' })).rejects.toThrow(wrong({ wrong: { for: 'needs-count', against: 'needs-count' } }) as never)
    await expect(press('decide', { motion: id, adopted: 'yes', for: '6', against: '3' })).rejects.toThrow(wrong({ wrong: { against: 'too-many-votes' } }) as never)
    await expect(press('decide', { motion: id, adopted: 'yes', for: '2', against: '4' })).rejects.toThrow(wrong({ error: 'differs-lost' }) as never)
    await expect(press('decide', { motion: id, adopted: 'no', for: '4', against: '2' })).rejects.toThrow(wrong({ error: 'differs-adopted' }) as never)
    // A tie is no majority.
    const now = await press('decide', { motion: id, adopted: 'no', for: '3', against: '3' })
    expect([itemAt(now, ids[0]).outcome, now.motions[0].for, now.motions[0].against]).toEqual(['lost', 3, 3])
  })

  it('by voice is taken again standing where somebody doubts it', async () => {
    const { ids, press } = await begun(benches)
    let now = await press('put', { item: ids[0] })
    const { id } = top(now)
    now = await press('second', { motion: id })
    now = await press('put-to-vote', { motion: id, method: 'voice' })
    now = await press('decide', { motion: id, adopted: 'yes' })
    now = await press('again', { motion: id, revision: String(now.meeting.revision) })
    expect([top(now).state, top(now).method, itemAt(now, ids[0]).outcome]).toEqual(['voting', 'standing', null])
  })
})

describe('a motion from a template', () => {
  it('is on the screen with what is not said yet, and called after what is, as it is filled in', async () => {
    const { code, press } = await begun()
    const [amount, what] = await FROM_BUY()
    const made = (await madeOf(site, 'membership', 'buy', EN))!
    const form = formOf({ mover: 'Eva S.' })
    const said = await movedIn(form, made, { ...(await fillingAt(acting(), code)), locale: EN, canWait: true })
    if ('wrong' in said) throw new Error('it is not wrong')
    expect([said.kind, said.title, said.filled!.blanks.map(({ is }) => is)]).toEqual(['main', 'Buy something', [null, null]])
    let now = await makeIt({ ...acting(), code, form } as Press, { ...said, mover: 'eva', moverName: null })
    const { id } = top(now)
    await press('second', { motion: id })
    await expect(press('put-to-vote', { motion: id, method: 'voice' })).rejects.toThrow(expect.objectContaining({ why: 'open-blanks' }) as never)

    // The amount comes first in it: the largest that was said is voted on first.
    await expect(press('suggest', { motion: id, [`is:${amount}`]: 'a lot' })).rejects.toThrow(wrong({ wrong: { [`is:${amount}`]: expect.any(String) } }) as never)
    now = await press('suggest', { motion: id, [`is:${amount}`]: '40', mover: 'Dan W.' })
    now = await press('suggest', { motion: id, [`is:${amount}`]: '60' })
    const [forty, sixty] = top(now).suggested
    expect([forty.by, sixty.by]).toEqual(['Dan W.', null])
    await expect(press('settle', { motion: id, which: forty.id, 'is-in': 'yes' })).rejects.toThrow(expect.objectContaining({ why: 'not-pending' }) as never)
    await press('settle', { motion: id, which: sixty.id, 'is-in': 'no' })
    now = await press('settle', { motion: id, which: forty.id, 'is-in': 'yes' })
    expect(top(now).filled!.blanks[0].is).toMatchObject({ money: 40 })
    now = await press('suggest', { motion: id, [`is:${what}`]: 'two combination locks' })
    now = await press('settle', { motion: id, which: top(now).suggested.at(-1)!.id, 'is-in': 'yes' })
    expect(top(now).title).toBe('Buy two combination locks')
    now = await press('put-to-vote', { motion: id, method: 'consent' })
    now = await press('decide', { motion: id, adopted: 'yes' })
    expect(now.items.find((one) => one.id === now.motions[0].item)).toMatchObject({ outcome: 'adopted', title: 'Buy two combination locks' })
  })

  it('has its document from whoever keeps the meeting, and from nobody else while it is held', async () => {
    const project = begunFrom((await templatesOf(site, EN)).find(({ id }) => id === 'project')!)
    const { ids, press } = await begun({ title: 'A cold frame', mover: 'eva', filled: { ...project, blanks: project.blanks.map((blank) => ({ ...blank, is: ('money' in blank || blank.kind === 'money' ? { money: 200, currency: 'USD' } : { words: 'Cold frame' }) as never })) } } as Partial<Written>)
    let now = await press('put', { item: ids[0] })
    await press('second', { motion: top(now).id })
    await expect(press('put-to-vote', { motion: top(now).id, method: 'voice' })).rejects.toThrow(expect.objectContaining({ why: 'needs-document' }) as never)
    const file = { name: 'Cold frame.pdf', bytes: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF\n')) }
    await expect(addFile(site, eva, ids[0], { ...file, isDocument: true })).rejects.toThrow(expect.objectContaining({ why: 'begun' }) as never)
    await addFile(site, ben, ids[0], { ...file, isDocument: true })
    now = await press('put-to-vote', { motion: top(now).id, method: 'voice' })
    expect([top(now).state, top(now).filled!.document!.file]).toEqual(['voting', expect.any(String)])
  })
})

describe('what a member wrote', () => {
  it('goes on the floor as they wrote it, or is out of order for the reason there is by then', async () => {
    const { code, ids, press } = await begun(benches)
    const send = (moved: Omit<Parameters<typeof write>[1], 'mover'>) => hold(site, code, dan, 'join', { locale: EN, deed: 'write' }, (held, doing) => write(held, { ...moved, mover: 'dan' }, doing))
    let now = await send({ kind: 'main', words: 'the organization have coffee.', title: 'Coffee' })
    const { id } = now.motions[0]
    now = await press('put', { item: ids[0] })
    now = await press('out-of-order', { motion: id })
    expect(now.motions.find((one) => one.id === id)).toMatchObject({ state: 'declined', why: 'something-pending' })
    now = await press('withdraw', { motion: top(now).id })
    now = await send({ kind: 'main', words: 'the organization have tea.', title: 'Tea' })
    now = await press('floor', { motion: now.motions.at(-1)!.id })
    expect(top(now)).toMatchObject({ state: 'pending', mover: 'dan', title: 'Tea', words: 'the organization have tea.' })
    now = await press('no-second', { motion: top(now).id })
    expect(now.motions.at(-1)).toMatchObject({ state: 'withdrawn', why: 'no-second' })
    now = await send({ kind: 'recess', lasts: 10 })
    now = await press('not-now', { motion: now.motions.at(-1)!.id })
    expect(now.motions.at(-1)).toMatchObject({ state: 'declined', ruling: null, why: null })
  })
})

describe('what lies on the table', () => {
  it('since the last meeting is on this agenda from when it is moved, and nowhere where it is lost', async () => {
    const before = await planned(benches)
    await database.pool.query("update meetings_meetings set state = 'adjourned', starts_at = now() - interval '30 days', ends_at = now() - interval '29 days' where code = $1", [before.code])
    await database.pool.query("update meetings_items set outcome = 'tabled' where id = $1", [before.ids[0]])
    const { code, press, now: begins } = await begun()
    expect(begins.items.some(({ title }) => title === 'Benches')).toBe(false)
    const taking = () => makeIt({ ...acting(), code, form: new FormData() } as Press, { kind: 'take-from-table', item: before.ids[0], mover: 'dan', moverName: null })
    let now = await taking()
    expect([top(now).kind, now.items.find(({ fromItem }) => fromItem === before.ids[0])?.outcome]).toEqual(['take-from-table', 'tabled'])
    now = await press('second', { motion: top(now).id })
    now = await press('put-to-vote', { motion: top(now).id, method: 'voice' })
    now = await press('decide', { motion: top(now).id, adopted: 'yes' })
    expect(now.items.find(({ fromItem }) => fromItem === before.ids[0])).toMatchObject({ title: 'Benches', outcome: null })
  })
})

describe('a change to the documents', () => {
  const plots = { kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes', mover: 'ana' } as const
  const votes = () => neighbors.kept.filter(({ path }) => path.endsWith('/votes')).map(({ body }) => body!.spec)
  const voted = async (yes = '5', no = '1') => {
    const its = await noticed(plots)
    let now = await its.press('put', { item: its.ids[0] })
    const { id } = top(now)
    now = await its.press('second', { motion: id })
    await expect(its.press('put-to-vote', { motion: id, method: 'voice' })).rejects.toThrow(wrong({ error: 'must-count' }) as never)
    await its.press('put-to-vote', { motion: id, method: 'counted' })
    now = await its.press('decide', { motion: id, adopted: 'yes', for: yes, against: no })
    return { ...its, id, now }
  }

  it('is counted, told to procedure as it was, and once', async () => {
    const { code, now } = await voted()
    expect([takesOf(now, now.motions[0]), now.motions[0].version]).toEqual(['two-thirds', 'sha256-one'])
    await tellVotes(site, code)
    await tellVotes(site, code)
    expect(votes()).toEqual([expect.objectContaining({ version: 'sha256-one', inFavor: 5, against: 1, abstained: 0, entitled: 8, body: 'membership', revision: 1, minutes: `${SITE_URL}/${code}/minutes` })])
    expect((await heldAt(TENANT, code))!.motions[0].procedure).toMatchObject({ isTold: true, counts: true })
  })

  it('is told again with a higher number where it was voted on again', async () => {
    const { code, press, id, now } = await voted()
    await tellVotes(site, code)
    // Undone as it was, with what procedure said of it, it is told as something newer than that.
    const told = (await heldAt(TENANT, code))!
    expect(told.meeting.revision).toBe(now.meeting.revision + 1)
    const last = (await lastDone(TENANT, code))!
    await press('undo', { revision: String(last.revision) })
    await press('decide', { motion: id, adopted: 'yes', for: '6', against: '0' })
    await tellVotes(site, code)
    expect(votes().map(({ revision, inFavor }) => [revision, inFavor])).toEqual([[1, 5], [2, 6]])
  })

  it('says to whoever keeps the meeting that the draft is another by now', async () => {
    const { code } = await voted()
    neighbors.drafts.get('plot-sizes')!.version = 'sha256-two'
    await tellVotes(site, code)
    expect((await heldAt(TENANT, code))!.motions[0].procedure).toMatchObject({ isTold: true, refused: 'Conflict' })
  })

  it('is told later where procedure is away', async () => {
    const { code } = await voted()
    neighbors.instead = ({ to }) => (to === 'procedure' ? { status: 503 } : undefined)
    await tellVotes(site, code)
    expect((await heldAt(TENANT, code))!.motions[0].procedure).toMatchObject({ isTold: false, revision: 1 })
    neighbors.instead = () => undefined
    await tellVotes(site, code)
    expect((await heldAt(TENANT, code))!.motions[0].procedure).toMatchObject({ isTold: true, revision: 1 })
  })

  /** Moved and seconded, with nobody asked yet how to vote. */
  const moved = async (its: Awaited<ReturnType<typeof begun>>) => {
    const { id } = top(await its.press('put', { item: its.ids[0] }))
    return { id, now: await its.press('second', { motion: id }) }
  }
  const reads = async (code: string) => (await screenAt(site, code, (await heldAt(TENANT, code))!.meeting.revision, 'en'))!.pile[0]

  it('is voted on in the words that everybody was sent, and in no others', async () => {
    const its = await noticed(plots)
    expect(itemAt(its.now, its.ids[0]).sent).toEqual({ version: 'sha256-one' })
    const { id } = await moved(its)
    // Somebody saves the draft while it is discussed.
    const draft = neighbors.drafts.get('plot-sizes')!
    draft.version = 'sha256-two'
    await expect(its.press('put-to-vote', { motion: id, method: 'counted' })).rejects.toThrow('not-sent')
    expect(await reads(its.code)).toMatchObject({ state: 'pending', notSent: 'changed' })
    // Put back as it was, it is the one that was sent.
    draft.version = 'sha256-one'
    expect(top(await its.press('put-to-vote', { motion: id, method: 'counted' }))).toMatchObject({ state: 'voting', version: 'sha256-one' })
  })

  it('says as it comes up what it reads then, and not what was read a moment ago', async () => {
    const its = await noticed(plots)
    const draft = neighbors.drafts.get('plot-sizes')!
    draft.wordForWord = false
    const step = `item:${its.ids[0]}`
    const says = async () => {
      const { isAsSent, isOtherwise } = (await screenAt(site, its.code, (await heldAt(TENANT, its.code))!.meeting.revision, 'en'))!.up!
      return [isAsSent, isOtherwise]
    }
    await its.press('step', { step })
    expect(await says()).toEqual([true, false])
    await its.press('step', { step: 'agenda' })
    draft.version = 'sha256-two'
    await its.press('step', { step })
    expect(await says()).toEqual([false, true])
    // It is no obstacle: nobody has to have had these words before.
    const { id } = await moved(its)
    expect(await reads(its.code)).toMatchObject({ notSent: null })
    expect(top(await its.press('put-to-vote', { motion: id, method: 'counted' }))).toMatchObject({ state: 'voting', version: 'sha256-two' })
  })

  it('says nothing of that where procedure doesn’t answer as it comes up', async () => {
    const its = await noticed(plots)
    const step = `item:${its.ids[0]}`
    await its.press('step', { step })
    await its.press('step', { step: 'agenda' })
    neighbors.instead = ({ to }) => (to === 'procedure' ? { status: 503 } : undefined)
    await its.press('step', { step })
    expect((await screenAt(site, its.code, (await heldAt(TENANT, its.code))!.meeting.revision, 'en'))!.up).toMatchObject({ isAsSent: false, isOtherwise: false })
  })

  it('is voted on all the same where the chair says so, by the words there are, with why', async () => {
    const its = await noticed(plots)
    neighbors.drafts.get('plot-sizes')!.version = 'sha256-two'
    const { id } = await moved(its)
    await expect(its.press('let-through', { motion: id, ruling: ' ' })).rejects.toThrow(wrong({ wrong: { ruling: 'needs-ruling' } }) as never)
    await its.press('let-through', { motion: id, ruling: 'Only a comma is another.' })
    expect(await reads(its.code)).toMatchObject({ notSent: null, letThrough: 'Only a comma is another.' })
    await its.press('put-to-vote', { motion: id, method: 'counted' })
    await its.press('decide', { motion: id, adopted: 'yes', for: '5', against: '1' })
    await tellVotes(site, its.code)
    expect(votes()).toEqual([expect.objectContaining({ version: 'sha256-two' })])
  })

  it('has no chair rule otherwise where the documents have it voted on as it was sent, but where they let it be changed for less', async () => {
    const its = await noticed(plots)
    const draft = neighbors.drafts.get('plot-sizes')!
    Object.assign(draft, { version: 'sha256-two', wordForWord: true, within: false })
    const { id } = await moved(its)
    expect(await canStillChange(site, 'plot-sizes')).toBe('as-sent')
    await expect(its.press('let-through', { motion: id, ruling: 'Only a comma is another.' })).rejects.toThrow('not-sent')
    draft.within = true
    expect(await canStillChange(site, 'plot-sizes')).toBe('no-further')
    await its.press('let-through', { motion: id, ruling: 'It goes no further than what was sent.' })
    expect(top(await its.press('put-to-vote', { motion: id, method: 'counted' }))).toMatchObject({ state: 'voting', version: 'sha256-two' })
    // Without an answer it is for the chair, as where the documents say nothing of it.
    neighbors.instead = ({ to }) => (to === 'procedure' ? { status: 503 } : undefined)
    expect(await canStillChange(site, 'plot-sizes')).toBe('ruled')
  })

  it('goes on the next agenda where it was not sent to anybody, and is moved there', async () => {
    const its = await begun(plots)
    const { id } = await moved(its)
    expect(await reads(its.code)).toMatchObject({ notSent: 'unsent' })
    const now = await its.press('bring-next', { motion: id })
    expect([itemAt(now, its.ids[0]), now.motions[0]]).toMatchObject([{ outcome: 'postponed', draft: 'plot-sizes', mover: 'ana' }, { outcome: 'postponed', why: 'unsent' }])
    await tellVotes(site, its.code)
    expect(votes()).toEqual([])
  })

  it('is taken for the one that was sent where procedure can’t say which it is by now', async () => {
    const its = await noticed(plots)
    neighbors.instead = ({ to }) => (to === 'procedure' ? { status: 503 } : undefined)
    const { id } = await moved(its)
    expect(top(await its.press('put-to-vote', { motion: id, method: 'counted' }))).toMatchObject({ version: 'sha256-one' })
  })

  it('is what a board thinks of it, where it is not for it to adopt', async () => {
    const its = await begun(plots)
    await database.pool.query("update meetings_meetings set body = 'board' where code = $1", [its.code])
    const { id } = await moved(its)
    expect(await reads(its.code)).toMatchObject({ notSent: null })
    expect(top(await its.press('put-to-vote', { motion: id, method: 'voice' })).state).toBe('voting')
  })
})

describe('a motion that would change the bylaws', () => {
  const bylaws = { title: 'Voting sooner', motion: 'the bylaws let somebody vote after one month.', mover: 'dan' }
  const own = async (code: string, words: string) => {
    const held = (await heldAt(TENANT, code))!
    const made = (await madeOf(site, 'membership', 'main', EN))!
    const said = await movedIn(formOf({ motion: words }), made, { ...(await fillingAt(acting(), code)), locale: EN, reads: undefined })
    if ('wrong' in said) throw new Error('It was not read')
    return makeIt({ ...acting(), code, form: formOf({}) } as Press, { ...said, mover: held.attendees.find(({ account }) => account === 'dan')!.account })
  }

  it('is not put to a vote where it is moved at the meeting, and goes on the next agenda with its words and its mover', async () => {
    const { code, press } = await noticed(benches)
    let now = await own(code, bylaws.motion)
    const { id } = top(now)
    expect(top(now)).toMatchObject({ bylaws: false, template: null })
    now = await press('bylaws', { motion: id, is: 'yes' })
    await press('second', { motion: id })
    await expect(press('put-to-vote', { motion: id, method: 'voice' })).rejects.toThrow('not-sent')
    now = await press('bring-next', { motion: id })
    const item = now.items.find((one) => one.id === now.motions.at(-1)!.item)!
    expect(item).toMatchObject({ outcome: 'postponed', motion: bylaws.motion, mover: 'dan', bylaws: true })
    await press('adjourn')
    const next = await scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 9), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    expect((await heldAt(TENANT, next))!.items.find(({ fromItem }) => fromItem === item.id)).toMatchObject({ motion: bylaws.motion, mover: 'dan', bylaws: true, sent: null })
  })

  it('is voted on where everybody was sent these very words', async () => {
    const { ids, press } = await noticed(bylaws)
    const { id } = top(await press('put', { item: ids[0] }))
    await press('second', { motion: id })
    await press('bylaws', { motion: id, is: 'yes' })
    await expect(makeIt({ ...acting(), code: (await heldAt(TENANT, (await lastMeeting())))!.meeting.code, form: formOf({}) } as Press, { kind: 'amend', words: 'the bylaws let somebody vote after two months.' })).rejects.toThrow('not-now:words-stand')
    expect(top(await press('put-to-vote', { motion: id, method: 'counted' })).state).toBe('voting')
    await press('stop-vote', { motion: id })
    await press('say', { motion: id, words: 'the bylaws let somebody vote after two weeks.' })
    await expect(press('put-to-vote', { motion: id, method: 'voice' })).rejects.toThrow('not-sent')
  })
  const lastMeeting = async () => (await database.pool.query('select code from meetings_meetings order by created_at desc limit 1')).rows[0].code as string

  it('is written down as it was adopted, with why the chair let it be voted on', async () => {
    const { code, press } = await noticed(benches)
    const { id } = top(await own(code, bylaws.motion))
    await press('bylaws', { motion: id, is: 'yes' })
    await press('let-through', { motion: id, ruling: 'It was read out at the last two meetings.' })
    await press('second', { motion: id })
    await press('put-to-vote', { motion: id, method: 'counted' })
    const now = await press('decide', { motion: id, adopted: 'yes', for: '5', against: '1' })
    expect(now.motions.at(-1)).toMatchObject({ outcome: 'adopted', bylaws: true, letThrough: 'It was read out at the last two meetings.', wordsAdopted: bylaws.motion, template: null })
  })
})

describe('what is left of a meeting whose next one is scheduled already', () => {
  const inDays = (days: number, kind: 'regular' | 'special' = 'regular') =>
    scheduleMeeting(site, ben, { body: 'membership', kind, title: null, purpose: kind === 'special' ? 'The gate' : null, at: { day: addDays(wallAt(new Date(), ZONE).day, days), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
  /** What is on an agenda besides minutes, in order, by its section. */
  const agendaOf = async (code: string) => {
    const { items, sections } = (await heldAt(TENANT, code))!
    return inSections(sections, items.filter(({ state }) => state === 'on')).flatMap(({ section, items: own }) => own.filter(({ kind }) => kind !== 'minutes').map((one) => [section?.name ?? null, one.kind, one.title, one.fromOutcome]))
  }

  it('goes on its agenda as this one ends, once, and nothing of what was decided or let go', async () => {
    const { code, ids, press } = await begun(benches, { title: 'A bell', motion: 'the organization buy a bell.', mover: 'eva' }, { title: 'The fence', motion: 'the organization paint the fence.', mover: 'dan' }, { kind: 'report', title: 'The water', reporter: 'Dan W.' })
    const next = await inDays(9)
    // A report that is given at every meeting is on it from the start.
    const water = ['New business', 'report', 'The water', null]
    expect(await agendaOf(next)).toEqual([water])
    const { id } = top(await press('put', { item: ids[0] }))
    await press('second', { motion: id })
    await press('put-to-vote', { motion: id, method: 'voice' })
    await press('decide', { motion: id, adopted: 'yes' })
    await press('step', { step: 'adjourn' })
    await press('let-go', { item: ids[2], is: 'yes' })
    await press('adjourn')
    expect(await agendaOf(next)).toEqual([water, ['New business', 'motion', 'A bell', 'passed']])
    expect((await changesOf(TENANT, next)).map(({ what }) => what)).toEqual(['item-added', 'scheduled'])

    // It was not over yet: the bell is decided on now, and the fence is for the next one.
    await press('undo', { revision: String((await lastDone(TENANT, code))!.revision) })
    const bell = top(await press('put', { item: ids[1] })).id
    await press('second', { motion: bell })
    await press('put-to-vote', { motion: bell, method: 'voice' })
    await press('decide', { motion: bell, adopted: 'no' })
    await press('step', { step: 'adjourn' })
    await press('let-go', { item: ids[2], is: 'no' })
    await press('adjourn')
    expect(await agendaOf(next)).toEqual([water, ['New business', 'motion', 'The fence', 'passed']])
    expect((await heldAt(TENANT, next))!.items.find(({ title }) => title === 'A bell')).toMatchObject({ state: 'aside' })
  })

  it('is with what a committee is to report on, where the meeting ended by a vote', async () => {
    const { ids, press } = await begun(benches)
    const next = await inDays(9)
    await press('put', { item: ids[0] })
    await makeIt({ ...acting(), code: (await meetingOf(ids[0])), form: formOf({}) } as Press, { kind: 'refer', committee: 'Tool Committee', mover: 'dan' })
    for (const adopted of ['refer', 'adjourn'] as const) {
      if (adopted === 'adjourn') await makeIt({ ...acting(), code: await meetingOf(ids[0]), form: formOf({}) } as Press, { kind: 'adjourn', mover: 'dan' })
      const { id } = top((await heldAt(TENANT, await meetingOf(ids[0])))!)
      await press('second', { motion: id })
      await press('put-to-vote', { motion: id, method: 'voice' })
      await press('decide', { motion: id, adopted: 'yes' })
    }
    expect(await agendaOf(next)).toEqual([['New business', 'motion', 'Benches', 'referred']])
  })

  it('has a notice taken back that waits, as it says something else by then', async () => {
    const { press } = await begun(benches)
    const next = await inDays(30)
    await scheduleNotice(site, next, ben, new Date(Date.now() + 5 * 86_400_000), async () => new Uint8Array())
    await press('adjourn')
    expect((await heldAt(TENANT, next))!.meeting).toMatchObject({ state: 'planned', noticeGoesAt: null })
    expect((await agendaOf(next)).map(([, , title]) => title)).toEqual(['Benches'])
  })

  it('goes from a special one to the next regular one, whether that is there or comes later', async () => {
    const first = await inDays(20)
    const special = await inDays(5, 'special')
    const { id } = await addItem(site, special, ben, { ...BLANK, title: 'The gate', motion: 'the organization fix the gate.', mover: 'dan' })
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [special])
    const press = async (does: string, says: Record<string, string> = {}) => doIt({ ...acting(), code: special, form: formOf({ do: does, ...says }) } as Press)
    for (const [does, says] of [['open', {}], ['step', { step: 'order' }], ['step', { step: 'adjourn' }], ['adjourn', {}]] as const) await press(does, says)
    expect((await agendaOf(first)).map(([, , title]) => title)).toEqual(['The gate'])
    await database.pool.query("update meetings_meetings set state = 'cancelled' where code = $1", [first])
    await database.pool.query("delete from meetings_items where meeting = $1", [first])
    const second = await inDays(12)
    expect((await heldAt(TENANT, second))!.items.find(({ fromItem }) => fromItem === id)).toMatchObject({ title: 'The gate', fromOutcome: 'passed' })
  })
  const meetingOf = async (id: string) => (await database.pool.query('select meeting from meetings_items where id = $1', [id])).rows[0].meeting as string
})

describe('what everybody was sent', () => {
  it('is kept with each item as the notice goes, and with none that comes later', async () => {
    const { code } = await planned(benches, { kind: 'report', title: null, reporter: 'Treasurer' })
    await sendNotice(site, code, ben)
    await addItem(site, code, ben, { ...BLANK, title: 'A bell', motion: 'the organization buy a bell.', mover: 'dan' })
    const sent = (await heldAt(TENANT, code))!.items.filter(({ kind }) => kind !== 'minutes').map((one) => one.sent)
    expect(sent).toEqual([{ motion: benches.motion, filled: null, changes: null }, null, null])
  })

  it('is kept as it is handed in where the notice waits for its time', async () => {
    const { code, ids } = await planned(benches)
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '20 days', ends_at = now() + interval '20 days 2 hours' where code = $1", [code])
    await scheduleNotice(site, code, ben, new Date(Date.now() + 3 * 86_400_000), async () => new Uint8Array())
    expect(itemAt((await heldAt(TENANT, code))!, ids[0]).sent).toEqual({ motion: benches.motion, filled: null, changes: null })
  })
})

describe('the screen from the database', () => {
  it('has the change to the documents, and says who takes part by no more than their names', async () => {
    const { code, ids, press } = await begun({ kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes', mover: 'ana' })
    const now = await press('step', { step: `item:${ids[0]}` })
    await hold(site, code, ana, 'keep', { locale: EN, deed: 'mark' }, (held) => held)
    const screen = (await screenAt(site, code, now.meeting.revision, 'en'))!
    expect(screen.up).toMatchObject({ isChange: true, change: [{ title: 'Section 2.3: Plots', rows: [{ type: 'changed', segments: expect.arrayContaining([{ type: 'deleted', text: '100' }, { type: 'inserted', text: '80' }]) }] }] })
    expect(screen.address).toMatch(new RegExp(`^[^/].*/${code}$`))
    expect(JSON.stringify(screen)).not.toMatch(/"(ana|ben|dan|eva|finn|cleo)"/)
  })
})
