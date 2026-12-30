import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, putBack, setAside, type Written } from '@fairgarden/meetings/lib/agenda'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { draftOf, sayRight } from '@fairgarden/meetings/lib/minutes/keeping'
import { wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import { seeToApprovals } from '@fairgarden/meetings/lib/referrals/approving'
import { waitingReferrals } from '@fairgarden/meetings/lib/referrals/asked'
import { approversOf } from '@fairgarden/meetings/lib/referrals/heads'
import { seeToReferrals } from '@fairgarden/meetings/lib/referrals/telling'
import { BLANK, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'
import { doingAt, onIt, toCome } from './helpers/referring'

vi.mock('@fairgarden/meetings/lib/storage', () => ({ keep: async () => {}, keptAt: async () => Buffer.from('%PDF-1.7'), letGo: async () => {} }))
vi.setConfig({ testTimeout: 30_000 })

/** A draft of the documents, from when somebody puts it on an agenda until the members vote on it. */

const its = useMeetings()
const { database, neighbors, siteOf } = its
const { decided, put, over, held, referred } = doingAt(its)
/** What changes the documents is counted: everybody is for it. */
const counted = async ({ press }: Meeting, motion: string) => {
  await press('second', { motion })
  await press('put-to-vote', { motion, method: 'counted' })
  return press('decide', { motion, adopted: 'yes', for: '5', against: '0' })
}

const TOOL = { from: 'committee:tool', name: 'the Tool Committee' }
const draft = () => neighbors.drafts.get('plot-sizes')!
const DRAFT: Written = { ...BLANK, kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes', mover: 'eva' }
/** As the page has it: with what procedure says of it by then. */
const added = async (code: string, who = ana) => (await addItem(siteOf(), code, who, { ...DRAFT, approvals: draft().approvals ?? [], wordForWord: draft().wordForWord ?? null })).id
const itsItem = async (code: string, id: string): Promise<Item> => (await wholeMeeting(TENANT, code))!.items.find((one) => one.id === id)!
const reads = async (item: Item) => itemInWords(item, { locale: 'en', timeZone: ZONE, dates: new Map(), names: new Map([['eva', 'Eva S.']]), body: 'membership' })
/** A quarter of an hour later. */
const later = async () => {
  await database.pool.query('update meetings_referrals set next_at = clock_timestamp() where next_at is not null')
  await seeToReferrals(siteOf())
}
const emails = async (): Promise<{ to: string; subject: string; text: string }[]> => {
  neighbors.kept.length = 0
  await sendEmails(siteOf())
  return neighbors.kept.filter(({ to }) => to === 'delivery').map(({ body }) => ({ to: body!.spec.recipient.account, subject: body!.spec.subject, text: body!.spec.text })).sort((one, other) => one.to.localeCompare(other.to))
}
const told = async () => (await emails()).map(({ to, subject }) => [to, subject])

beforeEach(async () => {
  await database.pool.query('truncate meetings_referrals')
  Object.assign(draft(), { approvals: [{ ...TOOL, met: false }], wordForWord: false })
})

describe('a change to the documents that is added before the meeting', () => {
  it('waits for its committee, which is told, and goes on the agenda by itself once they have approved it', async () => {
    const [theirs, members] = [await toCome(siteOf(), 'committee:tool', dan, 3), await toCome(siteOf(), 'membership', ben, 9)]
    const after = await addItem(siteOf(), members, finn, { ...BLANK, title: 'A bench', motion: 'the organization buy a bench.', mover: 'finn' })
    const id = await added(members)
    expect((await itsItem(members, id)).state).toBe('waits')
    expect((await onIt(members)).map((item) => item.id)).toEqual([after.id])
    expect((await reads(await itsItem(members, id))).notes).toEqual(['The Tool Committee approves it first. It goes on the agenda once they have.'])

    const [asked] = await onIt(theirs)
    expect(asked).toMatchObject({ kind: 'amendment', draft: 'plot-sizes', asks: { what: 'approval', body: 'membership' } })
    expect((await reads(asked)).since).toMatch(/^It goes on the agenda of the members once it is approved here, by \w+ \d+$/)
    await seeToReferrals(siteOf())
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['dan', 'For the Tool Committee to approve: “Smaller plots”'], ['eva', 'For the Tool Committee to approve: “Smaller plots”']])
    expect(those[0].text).toContain('/asked/')

    // Nothing has happened by the next time somebody looks, and nobody is told again.
    await later()
    expect([await told(), (await itsItem(members, id)).state]).toEqual([[], 'waits'])

    draft().approvals![0].met = true
    await later()
    const on = await onIt(members)
    expect(on.map((item) => item.id)).toEqual([after.id, id])
    expect((await reads(on[1])).notes).toEqual(['Approved by the Tool Committee.'])
    // They have it on theirs no more, and hear nothing of it.
    expect([await onIt(theirs), await told()]).toEqual([[], []])
  })

  it('is there at once where it is approved, or nobody’s approval is asked', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals = [{ ...TOOL, met: true }]
    const approved = await added(members)
    draft().approvals = []
    const free = await added(members)
    expect((await onIt(members)).map(({ id }) => id)).toEqual([approved, free])
  })

  it('waits for nobody at a meeting of another body, or as a motion in somebody’s own words', async () => {
    const [theirs, board, members] = [await toCome(siteOf(), 'committee:tool', dan, 3), await toCome(siteOf(), 'board', ana, 4), await toCome(siteOf(), 'membership', ben, 9)]
    for (const [code, who] of [[theirs, dan], [board, ana]] as const) expect((await itsItem(code, await added(code, who))).state).toBe('on')
    const { id } = await addItem(siteOf(), members, eva, { ...BLANK, title: 'Smaller plots', motion: 'every plot be smaller.', mover: 'eva' })
    expect((await itsItem(members, id)).state).toBe('on')
    expect((await database.pool.query('select from meetings_referrals')).rowCount).toBe(0)
  })

  it('is asked for again where its words change, and says so', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals![0].met = true
    const id = await added(members)
    Object.assign(draft(), { version: 'sha256-two', approvals: [{ ...TOOL, met: false }] })
    await seeToApprovals(siteOf(), { of: members })
    const item = await itsItem(members, id)
    expect(item.state).toBe('waits')
    expect((await reads(item)).notes).toEqual(['Its words have changed since the Tool Committee approved it.', 'The Tool Committee approves it first. It goes on the agenda once they have.'])
    await later()
    expect((await told()).map(([to]) => to)).toEqual(['dan', 'eva'])
  })

  it('stays where everybody has it by then, and says so all the same', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals![0].met = true
    const id = await added(members)
    await sendNotice(siteOf(), members, ben)
    draft().approvals![0].met = false
    await seeToApprovals(siteOf(), { of: members })
    const item = await itsItem(members, id)
    expect(item.state).toBe('on')
    expect((await reads(item)).notes).toEqual(['Its words have changed since the Tool Committee approved it.'])
  })

  it('is asked for no more once somebody sets it aside, and again as it is put back', async () => {
    const [theirs, members] = [await toCome(siteOf(), 'committee:tool', dan, 3), await toCome(siteOf(), 'membership', ben, 9)]
    const id = await added(members)
    await setAside(siteOf(), members, ben, id, 'Not this month.', { mayOrder: null })
    await later()
    expect([await onIt(theirs), (await told()).filter(([to]) => to === 'dan')]).toEqual([[], []])
    await putBack(siteOf(), members, ben, id, { mayOrder: null })
    expect((await itsItem(members, id)).state).toBe('waits')
    expect(await onIt(theirs)).toHaveLength(1)
  })
})

describe('several that approve it, and several drafts', () => {
  it('goes on the agenda once all of them have', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals = [{ ...TOOL, met: false }, { from: 'committee:garden', name: 'the Garden Committee', met: false }]
    const id = await added(members)
    draft().approvals![0].met = true
    await later()
    expect((await itsItem(members, id)).state).toBe('waits')
    expect((await reads(await itsItem(members, id))).notes).toEqual(['The Garden Committee approves it first. It goes on the agenda once they have.', 'Approved by the Tool Committee.'])
    draft().approvals![1].met = true
    await later()
    expect((await itsItem(members, id)).state).toBe('on')
  })

  it('is set aside, also once the committee that had it approved those minutes, and nobody else waits for that', async () => {
    const [first, second, members] = [await toCome(siteOf(), 'committee:tool', dan, 3), await toCome(siteOf(), 'committee:tool', dan, 6), await toCome(siteOf(), 'membership', ben, 25)]
    const id = await added(members)
    await later()
    await emails()
    await over(await held(first, dan))
    const next = await held(second, dan)
    const { digest } = (await draftOf(siteOf(), first))!
    await sayRight(siteOf(), first, dan, 'chair', digest)
    const minutes = (await its.now(second)).items.find(({ kind, minutesOf }) => kind === 'minutes' && minutesOf === first)!
    await next.press('step', { step: `item:${minutes.id}` })
    await next.press('approve-minutes', { item: minutes.id })
    const was = await onIt(first)

    await setAside(siteOf(), members, ben, id, 'Not this month.', { mayOrder: null })
    // Something else is sent to them, from another meeting.
    const one = await its.begun({ title: 'Cold frame', motion: 'the organization build a cold frame.', moverName: 'Rosa P.' })
    await referred(one, one.ids[0])
    await over(one)
    await later()
    expect((await told()).filter(([to]) => to === 'dan')).toEqual([['dan', 'Sent to the Tool Committee by the members: “Cold frame”']])
    await later()
    expect((await told()).filter(([to]) => to === 'dan')).toEqual([['dan', 'Taken back from the Tool Committee: “Smaller plots”']])
    expect(await onIt(first)).toEqual(was)
  })

  it('has one that can’t be seen to keep nothing from the others, and tries that later and later', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const members = await toCome(siteOf(), 'membership', ben, 25)
    const broken = await added(members)
    const id = await added(members)
    // The database takes nothing of the first.
    await database.pool.query("create function not_this() returns trigger language plpgsql as $$ begin raise exception 'not this one'; end $$")
    await database.pool.query(`create trigger not_this before update on meetings_items for each row when (old.id = '${broken}') execute function not_this()`)
    try {
      draft().approvals![0].met = true
      await later()
      expect([(await itsItem(members, broken)).state, (await itsItem(members, id)).state]).toEqual(['waits', 'on'])
      const waits = async () => (await database.pool.query("select attempts, round(extract(epoch from next_at - now()) / 60)::int as minutes from meetings_referrals where item = $1", [broken])).rows[0]
      expect(await waits()).toEqual({ attempts: 1, minutes: 10 })
      await later()
      await later()
      expect(await waits()).toEqual({ attempts: 3, minutes: 40 })
    } finally {
      await database.pool.query('drop trigger not_this on meetings_items; drop function not_this()')
      quiet.mockRestore()
    }
    await later()
    expect((await itsItem(members, broken)).state).toBe('on')
  })
})

describe('one whose committee nobody heads', () => {
  const POND = { from: 'committee:pond', name: 'the Pond Committee' }
  const people = [...neighbors.people]
  beforeEach(() => {
    neighbors.people = [...people]
  })

  it('says who approves it first, and whether they know of that', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals = [{ ...TOOL, met: false }, { ...POND, met: false }]
    const id = await added(members, ben)
    const now = async () => approversOf(siteOf(), await itsItem(members, id))
    expect(await now()).toEqual([{ is: 'not-told', names: [TOOL.name] }, { is: 'no-committee', names: [POND.name] }])
    await later()
    expect(await now()).toEqual([{ is: 'told', names: [TOOL.name] }, { is: 'no-committee', names: [POND.name] }])
    draft().approvals = [{ ...TOOL, met: true }, { ...POND, met: false }]
    await later()
    expect(await now()).toEqual([{ is: 'no-committee', names: [POND.name] }])
  })

  it('has whoever added it know, beside whoever keeps the meeting, as something that is to come', async () => {
    const members = await toCome(siteOf(), 'membership', ben, 9)
    draft().approvals = [{ ...POND, met: false }]
    const id = await added(members, ben)
    await later()
    const those = await emails()
    expect(those.map(({ to, subject }) => [to, subject])).toEqual([['ana', 'There is no Pond Committee yet'], ['ben', 'There is no Pond Committee yet']])
    for (const { text } of those) {
      expect(text).toMatch(/The Pond Committee approves this before it goes on the agenda of the members for \w+ \d+: “Smaller plots”\./)
      expect(text).not.toContain('at the meeting on')
    }
    expect([those[0].text.includes('/agenda'), those[1].text.includes(`/items/${id}`)]).toEqual([true, true])
    const waiting = async (who: typeof dan) => (await waitingReferrals(TENANT, who)).map(({ item, why }) => [item.title, why])
    expect(await Promise.all([ana, ben, finn].map(waiting))).toEqual([[['Smaller plots', 'nobody']], [['Smaller plots', 'nobody']], []])
  })
})

describe('one that nobody has approved as the agenda closes', () => {
  it('goes on no agenda by itself where it is approved after that: whoever keeps it is asked', async () => {
    const code = await toCome(siteOf(), 'membership', ben, 9)
    const id = await added(code)
    await sendNotice(siteOf(), code, ben)
    draft().approvals![0].met = true
    await later()
    expect((await itsItem(code, id)).state).toBe('asked')
    expect((await onIt(code)).map((item) => item.id)).not.toContain(id)
  })

  it('is not on it, whoever added it is told once, and it is asked for the next one', async () => {
    const first = await toCome(siteOf(), 'membership', ben, 9)
    const id = await added(first)
    await seeToReferrals(siteOf())
    await emails()
    await sendNotice(siteOf(), first, ben)
    await later()
    const [mine, ...others] = await emails()
    expect(others).toEqual([])
    expect([mine.to, mine.subject]).toEqual(['ana', '“Smaller plots” is not on the agenda'])
    expect(mine.text).toContain('closed before the Tool Committee approved it')
    expect(mine.text).toContain('Anybody who votes can still move it at the meeting.')
    await later()
    expect(await told()).toEqual([])
    expect((await onIt(first)).map((item) => item.id)).not.toContain(id)

    const meeting = await held(first)
    await over(meeting)
    const second = await toCome(siteOf(), 'membership', ben, 30)
    const [carried] = (await wholeMeeting(TENANT, second))!.items.filter(({ kind }) => kind === 'amendment')
    expect(carried).toMatchObject({ state: 'waits', askedBy: 'ana', fromItem: id })
    draft().approvals![0].met = true
    await later()
    expect((await onIt(second)).map((item) => item.id)).toEqual([carried.id])
  })

  it('can be taken up by the meeting all the same, and voted on', async () => {
    const code = await toCome(siteOf(), 'membership', ben, 9)
    const id = await added(code)
    const meeting = await held(code)
    await meeting.press('take-on', { item: id })
    const now = await counted(meeting, await put(meeting, id))
    expect(now.items.find((item) => item.id === id)).toMatchObject({ state: 'on', outcome: 'adopted' })
  })

  it('is not voted on there where the documents ask for its words before the meeting', async () => {
    draft().wordForWord = true
    const code = await toCome(siteOf(), 'membership', ben, 9)
    const id = await added(code)
    const meeting = await held(code)
    await meeting.press('take-on', { item: id })
    const motion = await put(meeting, id)
    await meeting.press('second', { motion })
    await expect(meeting.press('put-to-vote', { motion, method: 'voice' })).rejects.toThrow('not-sent')
    // As procedure has it by the vote, and not as it was when somebody added it.
    draft().wordForWord = false
    await counted(meeting, motion)
  })

  it('is the meeting’s own after that: where it was put off, no committee is asked before the next one', async () => {
    const code = await toCome(siteOf(), 'membership', ben, 9)
    const id = await added(code)
    const meeting = await held(code)
    await meeting.press('take-on', { item: id })
    await put(meeting, id)
    await makeIt({ ...its.acting(), code, form: new FormData() } as Press, { kind: 'postpone', until: 'next', mover: 'eva' })
    await decided(meeting)
    await over(meeting)
    const next = await toCome(siteOf(), 'membership', ben, 30)
    await later()
    expect(await onIt(next)).toMatchObject([{ kind: 'amendment', fromOutcome: 'postponed' }])
    expect((await database.pool.query('select from meetings_referrals where ended_at is null')).rowCount).toBe(0)
  })
})
