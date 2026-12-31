import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from './helpers/database'
import { TENANT } from './helpers/neighbors'
import { justNow } from './helpers/signing-in'

/** Who is looking, for the pages: as Next has it, where they can be gone before their page is made. */

const jar = new Map<string, string>()
/** Whoever asked is gone: what is put off until later begins at once, and from then on nothing of what they sent can be read. */
const asked = vi.hoisted(() => ({ isGone: false, isOver: false }))
const read = <What>(what: string, of: What) => async () => {
  if (asked.isOver) throw new Error(`Route used \`${what}()\` inside \`after()\` while rendering.`)
  return of
}
vi.mock('next/headers', () => ({
  headers: read('headers', new Headers({ host: TENANT })),
  cookies: read('cookies', { get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined), set: (name: string, value: string) => jar.set(name, value) }),
}))
vi.mock('next/server', () => ({
  after: (does: () => unknown) => {
    if (!asked.isGone) return
    asked.isOver = true
    void does()
  },
}))

const database = useDatabase()
beforeEach(() => {
  vi.stubEnv('FG_MEETINGS_DATABASE_URL', database.url)
  vi.stubEnv('FG_MEETINGS_DATABASE_POOL_SIZE', '1')
  vi.stubEnv('FG_MEETINGS_SECRET', 'session-secret')
  vi.stubEnv('FG_MEETINGS_ID_URL', 'https://id.example/{tenant}')
})

describe('who is looking', () => {
  it('is known also where they are gone before their page is made', async () => {
    const { startSession } = await import('@fairgarden/meetings/lib/session')
    const { resolveSite } = await import('@fairgarden/meetings/lib/site')
    const { viewerOf } = await import('@fairgarden/meetings/lib/viewer')
    const segment = `host~${TENANT}`
    await startSession(resolveSite(segment, new Headers({ host: TENANT }))!, { sub: 'ana', email: null, name: null, idToken: 'token', ...justNow() })
    asked.isGone = true
    expect(await viewerOf(segment)).toMatchObject({ outsider: { sub: 'ana' } })
    expect(asked.isOver).toBe(true)
  })
})
