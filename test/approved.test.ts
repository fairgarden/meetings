import { beforeEach, describe, expect, it, vi } from 'vitest'
import { draftsSent } from '@fairgarden/meetings/lib/minutes/keeping'
import { TENANT } from './helpers/neighbors'
import { useMeetings } from './helpers/meeting'

/** What the next meeting approves is what the record says, and stays so. */

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

const { database, begun, counted, approving } = useMeetings()
beforeEach(() => {
  store.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

const HOSES = { title: 'Two new hoses', motion: 'the organization buy two hoses.', mover: 'dan' } as const
const approvedRow = async (code: string) => (await database.pool.query("select minutes, approved from meetings_minutes_editions where meeting = $1 and kind = 'approved'", [code])).rows[0]

describe('minutes that nobody was sent', () => {
  it('are kept as they are from the moment they are approved, and not from when somebody reads them', async () => {
    const its = await begun(HOSES)
    await counted(its, its.ids[0], ['4', '1'])
    await its.press('step', { step: 'adjourn' })
    await its.press('adjourn')
    const next = await approving(its.code)
    expect(await draftsSent(TENANT, its.code)).toEqual([])
    await next.approve()
    const row = await approvedRow(its.code)
    expect(JSON.stringify(row?.minutes)).toContain('Two new hoses')
    expect(row?.approved).toMatchObject({ by: next.code, corrections: [] })
    // Taken back, there are none again.
    await next.press('undo', { revision: String((await database.pool.query('select max(revision) as revision from meetings_undoes where meeting = $1', [next.code])).rows[0].revision) })
    expect(await approvedRow(its.code)).toBeUndefined()
  })
})
