import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, type Written } from '@fairgarden/meetings/lib/agenda'
import { doIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { answerScreen } from '@fairgarden/meetings/lib/live/showing'
import { screenAnswered } from '@fairgarden/meetings/lib/live/screen-shape'
import { scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What the API says is on the screen of a meeting, and to whom. */

const database = useDatabase()
useNeighbors()
let site: Site
/** Who is signed in. */
let sub: string | undefined
vi.mock('@fairgarden/meetings/lib/session', async (original) => ({ ...(await original<object>()), currentSession: async () => (sub ? { sub, tenant: 'garden.test' } : undefined) }))

const ZONE = 'America/New_York'
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  sub = 'dan'
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  for (const [who, name, isMember] of [['ana', 'Ana R.', true], ['ben', 'Ben O.', true], ['dan', 'Dan W.', true], ['olga', 'Olga N.', false]] as const) await database.pool.query('insert into meetings_people (tenant, sub, name, member) values ($1, $2, $3, $4)', [TENANT, who, name, isMember])
})

const BENCHES: Written = { kind: 'motion', title: 'Benches', motion: 'the organization have two benches.', about: 'Ana knows whom to ask.', mover: 'dan', moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const held = async (body: 'membership' | 'board' = 'membership') => {
  const code = await scheduleMeeting(site, ben, { body, kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 2), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
  await addItem(site, code, ben, BENCHES)
  await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
  const press = (does: string, says: Record<string, string> = {}) => {
    const form = new FormData()
    for (const [name, value] of Object.entries({ do: does, ...says })) form.append(name, value)
    return doIt({ site, place: { tenant: `host~${TENANT}`, locale: 'en' }, who: ben, roles: [], session: undefined as never, code, form } as Press)
  }
  return { code, press }
}
const ask = (code: string, headers: Record<string, string> = {}, segment = `host~${TENANT}`) => answerScreen(new Request(`${SITE_URL}/api/v1alpha1/meetings/${code}/screen`, { headers: { host: TENANT, ...headers } }), segment, code)

describe('the screen from the API', () => {
  it('is what the pages read, kept by nobody on the way, and nothing but its number once they have it', async () => {
    const { code, press } = await held()
    await press('open')
    const first = await ask(code)
    expect([first.status, first.headers.get('cache-control'), first.headers.get('vary')]).toEqual([200, 'private, no-cache', 'accept-language, cookie'])
    const said = await first.json()
    expect(said).toMatchObject({ kind: 'Screen', metadata: { name: code }, status: { step: 'welcome', state: 'gathering' } })
    expect(screenAnswered(said, code)).toMatchObject({ meeting: code, step: 'welcome' })

    const etag = first.headers.get('etag')!
    const again = await ask(code, { 'if-none-match': etag })
    expect([again.status, await again.text(), again.headers.get('etag')]).toEqual([304, '', etag])
    await press('step', { step: 'order' })
    const next = await ask(code, { 'if-none-match': etag })
    expect([next.status, (await next.json()).status.step]).toEqual([200, 'order'])
    expect(next.headers.get('etag')).not.toBe(etag)
  })

  it('is for whoever may see the meeting: signed in, and one of them', async () => {
    const [general, board] = [await held(), await held('board')]
    sub = undefined
    expect((await ask(general.code)).status).toBe(401)
    // With what somebody else had of it there is no more to find out.
    expect((await ask(general.code, { 'if-none-match': '"0-en"' })).status).toBe(401)
    sub = 'dan'
    expect((await ask(general.code)).status).toBe(200)
    const none = [await ask(board.code), await ask('zzzzzz'), await ask('no code'), await ask(general.code, {}, 'elsewhere')]
    expect(none.map(({ status }) => status)).toEqual([404, 404, 404, 404])
    // One that is not theirs to see says no more than one there is not.
    expect(await none[0].text()).toBe(await none[1].text())
    sub = 'olga'
    expect((await ask(general.code)).status).toBe(404)
    sub = 'ana'
    expect((await ask(board.code)).status).toBe(200)
  })

  it('has no accounts, no reasons, no notes, and nothing of what may be done', async () => {
    const { code, press } = await held()
    await press('open')
    await database.pool.query("update meetings_attendees set status = 'excused', reason = 'At the doctor’s' where meeting = $1 and account = 'ana'", [code])
    await database.pool.query("update meetings_items set notes = 'Two were for it.' where meeting = $1", [code])
    await press('step', { step: 'order' })
    await press('step', { step: 'roll' })
    const text = await (await ask(code)).text()
    expect(text).toContain('Ana R.')
    for (const kept of [/doctor/, /Two were/, /whom to ask/, /"(ana|ben|dan)"/, /@/, /meet\.example/]) expect(text).not.toMatch(kept)
  })
})
