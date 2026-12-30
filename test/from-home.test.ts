import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendFromHome, digestOn } from '@fairgarden/meetings/lib/ballots/absentee'
import { openAtHome } from '@fairgarden/meetings/lib/ballots/offered-at-home'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import type { Site } from '@fairgarden/meetings/lib/site'
import { election, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** Whoever can't come is told what they can vote on from home: where the documents have that, and nowhere else. */

const documents = vi.hoisted(() => ({ matters: [] as string[] | undefined }))
vi.mock('@fairgarden/meetings/lib/policy', async (original) => ({
  ...(await original<typeof import('@fairgarden/meetings/lib/policy')>()),
  askRules: async (_: unknown, question: string, facts: { matter?: string }) =>
    documents.matters === undefined ? undefined : question === 'absentee-voting' ? { answered: true, allow: documents.matters.includes(facts.matter ?? '') } : { answered: false },
}))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const { siteOf, planned, inSession, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
beforeEach(() => void (documents.matters = []))

const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
const secretary = election({ id: 'secretary', title: 'Secretary' })
const nobodys = { kind: 'report' as const, title: 'Compost', reporter: 'The compost crew' }
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const offered = async (code: string, account = 'eva') => (await openAtHome(site, (await whole(code)).meeting, account)).map(({ item, isSent }) => [item.title, isSent])
const notice = async (code: string, what: 'notice' | 'reminder' | 'cancellation' = 'notice') => (await written(site, await whole(code), what)).text.replace(/\s+/g, ' ')

describe('voting from home', () => {
  it('is in the notice, the reminder, and before whoever may, by what the documents let be voted on', async () => {
    const { code } = await planned(benches, secretary, nobodys)
    documents.matters = ['election']
    expect(await notice(code)).toMatch(/you can vote from home on “Secretary”\. The page of the meeting has the way to it, until the meeting votes on it on \w+, \w+ \d+\./)
    // Nobody has the notice so far, and can't know what they would vote on.
    expect(await offered(code)).toEqual([])
    await sendNotice(site, code, ben)
    expect(await offered(code)).toEqual([['Secretary', false]])
    documents.matters = ['election', 'other']
    expect(await offered(code)).toEqual([['Benches', false], ['Secretary', false]])
    for (const what of ['notice', 'reminder'] as const) expect(await notice(code, what)).toContain('you can vote from home on “Benches” and “Secretary”.')
    expect(await notice(code, 'cancellation')).not.toContain('from home')
  })

  it('is nowhere where the documents don’t have it, or can’t be read', async () => {
    const { code } = await planned(benches, secretary)
    await sendNotice(site, code, ben)
    for (const matters of [[], ['bylaws-amendment'], undefined]) {
      documents.matters = matters
      expect(await offered(code)).toEqual([])
      expect(await notice(code)).not.toContain('from home')
    }
  })

  it('says what somebody has voted on, and nothing to whoever is there, or after the vote', async () => {
    const one = await planned(benches)
    documents.matters = ['other']
    await sendNotice(site, one.code, ben)
    await sendFromHome(site, one.code, { account: 'eva', item: one.ids[0], digest: digestOn(await now(one.code), one.ids[0])!, picks: { choices: ['yes'], written: [] } })
    expect([await offered(one.code), await offered(one.code, 'finn')]).toEqual([[['Benches', true]], [['Benches', false]]])
    await inSession(one)
    expect(await offered(one.code)).toEqual([])
    await one.press('mark', { person: (await now(one.code)).attendees.find(({ account }) => account === 'eva')!.id, as: 'absent' })
    expect(await offered(one.code)).toEqual([['Benches', true]])
    await one.press('step', { step: `item:${one.ids[0]}` })
    const held = await one.press('put', { item: one.ids[0] })
    await one.press('second', { motion: held.motions.at(-1)!.id })
    await one.press('open-ballot', { method: 'own-devices' })
    expect(await offered(one.code)).toEqual([])
  })
})
