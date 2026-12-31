import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { doAllThatIsDue } from '@fairgarden/meetings/lib/afterwards'
import { amendmentAt, heldToOf } from '@fairgarden/meetings/lib/amendments'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { lookAtDrafts } from '@fairgarden/meetings/lib/sent'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { BLANK, useMeetings, ZONE } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** When everybody was told of a draft is known days after it was put on an agenda, as letters take that long: the meeting has it right by the time that it is opened. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const { neighbors, siteOf, planned, database, now } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
const draft = () => neighbors.drafts.get('plot-sizes')!
const inDays = (many: number) => addDays(wallAt(new Date(), ZONE).day, many)
/** Up for review, and not everybody has it yet. */
beforeEach(() => void Object.assign(draft(), { state: 'review', version: 'sha256-one', bylaws: true, heldTo: ['bylaws'], noticedOn: undefined, voteFrom: undefined, unreached: undefined }))
/** Everybody has it by now, and had it some days ago already. */
const told = () => void Object.assign(draft(), { noticedOn: inDays(-3), voteFrom: inDays(11), unreached: 2 })
const TOLD = { to: ['bylaws'], noticedOn: inDays(-3), voteFrom: inDays(11), unreached: 2 }
const TELLING = { to: ['bylaws'], isTelling: true }

/** A meeting that a draft was put on the agenda of in the first minute. */
const withDraft = async () => {
  const one = await planned()
  const now_ = await amendmentAt(site, 'plot-sizes')
  await addItem(site, one.code, ben, { ...BLANK, kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes', heldTo: heldToOf(now_) })
  return one
}
const kept = async (code: string) => (await now(code)).items.find((one) => one.draft === 'plot-sizes')!
const asked = () => neighbors.kept.filter(({ to, path }) => to === 'procedure' && path === 'amendments').length

describe('what a vote on a draft is held to', () => {
  it('is known once everybody has been told, whether or not anybody comes by: the schedule asks for it', async () => {
    const { code } = await withDraft()
    expect((await kept(code)).heldTo).toEqual(TELLING)
    await doAllThatIsDue(site)
    expect((await kept(code)).heldTo).toEqual(TELLING)
    told()
    await doAllThatIsDue(site)
    expect((await kept(code)).heldTo).toEqual(TOLD)
  })

  it('is asked for once for all the drafts there are, and not where none is on an agenda to come', async () => {
    await planned()
    await doAllThatIsDue(site)
    expect(asked()).toBe(0)
    await withDraft()
    await withDraft()
    const before = asked()
    await doAllThatIsDue(site)
    expect(asked() - before).toBe(1)
    await database.pool.query("update meetings_meetings set state = 'cancelled'")
    await doAllThatIsDue(site)
    expect(asked() - before).toBe(1)
  })

  it('is right by the time that the meeting is opened, though nobody looked at it since', async () => {
    const one = await withDraft()
    told()
    await one.press('open')
    expect((await kept(one.code)).heldTo).toEqual(TOLD)
  })

  it('has no day any more where the notice goes out after all', async () => {
    told()
    const one = await withDraft()
    expect((await kept(one.code)).heldTo).toEqual(TOLD)
    Object.assign(draft(), { noticedOn: undefined, voteFrom: undefined, unreached: undefined })
    await one.press('open')
    expect((await kept(one.code)).heldTo).toEqual(TELLING)
  })

  it('stays as it was where procedure can’t say, and the meeting is opened all the same', async () => {
    told()
    const one = await withDraft()
    Object.assign(draft(), { noticedOn: undefined, voteFrom: undefined, unreached: undefined })
    vi.stubEnv('FG_MEETINGS_PROCEDURE_URL', 'http://127.0.0.1:1')
    await one.press('open')
    vi.unstubAllEnvs()
    expect((await now(one.code)).meeting.state).toBe('gathering')
    expect((await kept(one.code)).heldTo).toEqual(TOLD)
  })

  it('is looked at with a page of the meeting too, which is planned still: of its words only that they are those which everybody was sent', async () => {
    const { code } = await withDraft()
    told()
    draft().version = 'sha256-two'
    await lookAtDrafts(site, [code])
    expect(await kept(code)).toMatchObject({ heldTo: TOLD, version: null })
    await database.pool.query("update meetings_items set sent = '{\"version\": \"sha256-one\"}' where tenant = $1", [TENANT])
    await lookAtDrafts(site, [code], { isNow: true })
    expect((await kept(code)).version).toBe('sha256-two')
  })
})
