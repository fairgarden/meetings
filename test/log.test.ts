import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { inspect } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { logError, withoutValues, withoutValuesFrom } from '@fairgarden/meetings/lib/log'
import { ROOT, useDatabase } from './helpers/database'

describe('what is logged', () => {
  const database = useDatabase()
  afterEach(() => vi.restoreAllMocks())
  const logged = (...errors: unknown[]) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    for (const one of errors) logError('[meetings] failed', one)
    return error.mock.calls.map((call) => call.map((one) => (typeof one === 'string' ? one : inspect(one, { depth: 9, showHidden: true }))).join(' ')).join('\n')
  }

  it('of what the database refuses is whose rule it was, and nothing of the row', async () => {
    const [text, values] = ['insert into meetings_people (tenant, sub, name) values ($1, $2, $3)', ['elm.example', 'ana', 'Ana R.']] as const
    await database.pool.query(text, [...values])
    const said = logged(await database.pool.query(text, [...values]).catch((error: unknown) => error))
    expect(said).toMatch(/table meetings_people, constraint meetings_people/)
    expect(said).not.toMatch(/Ana|elm\.example/)
  })

  it('of anything else quotes nobody', () => {
    const refused = Object.assign(new Error('550 <maya@example.com>: unknown'), { rejected: ['maya@example.com'], cause: new Error('to maya@example.com') })
    let unreadable: unknown
    try {
      JSON.parse('Maya Ortiz lives at 1 Garden Way')
    } catch (error) {
      unreadable = error
    }
    const said = logged(refused, unreadable, new AggregateError([refused]), 'Maya Ortiz', { name: 'Maya' })
    expect(said).toContain('550 <(an address)>: unknown')
    expect(said).not.toMatch(/maya@|Maya|Garden/)
    expect(withoutValues(refused).cause).toBeInstanceOf(Error)
    // A word of the id service's for what is wrong, and not whatever else is where that would be.
    expect(withoutValues(Object.assign(new Error('refused'), { error: 'invalid_grant' })).message).toBe('refused (invalid_grant)')
    expect(withoutValues(Object.assign(new Error('refused'), { error: 'Maya Ortiz' })).message).toBe('refused')
  })

  it('is as little where a package logs what it is thrown', async () => {
    const run = Object.assign(async (name: string) => Promise.reject(new Error(`${name}@example.com`)), { tag: 'kept' })
    const wrapped = withoutValuesFrom(run)
    expect(wrapped.tag).toBe('kept')
    await expect(wrapped('maya')).rejects.toThrow('(an address)')
  })

  it('goes through that everywhere', () => {
    const files = ['lib', 'app', 'emails'].flatMap((folder) =>
      readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'))
        .map((file) => path.join(folder, file))
    )
    // The one command somebody runs themselves sees to its own.
    const own = ['lib/log.ts', 'lib/cli.ts']
    const direct = files.filter((file) => !own.includes(file) && /console\.(error|warn|log|info)\([^\n]*(?:\berror\b|\bfailure\b|\.cause\b)(?!\))/.test(readFileSync(path.join(ROOT, file), 'utf8').replace(/withoutValues\(error\)/g, '')))
    expect(direct).toEqual([])
  })
})
