import { afterEach, describe, expect, it, vi } from 'vitest'
import { openConnection } from '@fairgarden/meetings/lib/db'
import { declaredMigrations, migrate, readMigrations, rollback } from '@fairgarden/distribution/migrations'
import { ROOT, useDatabase } from './helpers/database'

describe('the database', () => {
  // Not migrated: as a preview's is, when its build does not migrate it.
  useDatabase({ migrated: false })
  afterEach(() => vi.restoreAllMocks())

  it('says once why a query fails on a table it does not have, and still fails it', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const connection = await openConnection({ autoMigrate: false })
    try {
      await expect(connection.pool.query('select * from meetings_nowhere')).rejects.toMatchObject({ code: '42P01' })
      await expect(connection.pool.query('select nowhere from pg_class')).rejects.toMatchObject({ code: '42703' })
      const hints = logged.mock.calls.filter(([message]) => /has not been migrated/.test(String(message)))
      expect(hints).toHaveLength(1)
      expect(String(hints[0][0])).toMatch(/^\[meetings\] .*Postgres 42P01.*pnpm dist env preview-migrations on/)
    } finally {
      await connection.close()
    }
  })

  it('says nothing of any other error', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const connection = await openConnection({ autoMigrate: false })
    try {
      await expect(connection.pool.query('select 1/0')).rejects.toMatchObject({ code: '22012' })
      expect(logged).not.toHaveBeenCalled()
    } finally {
      await connection.close()
    }
  })
})

describe('its migrations', () => {
  const database = useDatabase()
  const tables = async () => (await database.pool.query("select table_name from information_schema.tables where table_name like 'meetings_%' and table_name <> 'meetings_migrations' order by 1")).rows.map(({ table_name: name }) => name)
  const columns = async () => (await database.pool.query("select table_name, column_name, data_type, is_nullable from information_schema.columns where table_name like 'meetings_%' order by 1, 2")).rows

  it('go back one at a time, leave nothing of theirs, and go on again to the same', async () => {
    const migrations = declaredMigrations(ROOT)!
    const [before, all] = [await columns(), await tables()]
    expect(all).toEqual(expect.arrayContaining(['meetings_meetings', 'meetings_items', 'meetings_mailings']))
    for (let left = readMigrations(migrations.directory).length; left > 0; left -= 1) {
      expect((await tables()).length, `${left} to go back`).toBeGreaterThan(0)
      await rollback(database.pool, migrations.directory, migrations)
    }
    expect(await tables()).toEqual([])
    await migrate(database.pool, migrations.directory, migrations)
    expect(await columns()).toEqual(before)
  })

  it('leave of a motion what comes after “that”, and put its start back', async () => {
    const migrations = declaredMigrations(ROOT)!
    const ask = async (words: string, values: unknown[] = []) => (await database.pool.query(words, values)).rows
    const said = async () => (await ask('select motion from meetings_items order by position')).map(({ motion }) => motion)
    /** To before it, and anything that came after. */
    const goBack = async () => {
      const all = readMigrations(migrations.directory)
      for (let nth = all.length; nth > 2; nth -= 1) await rollback(database.pool, migrations.directory, migrations)
    }
    await goBack()
    await ask("insert into meetings_meetings (tenant, code, body, kind, starts_at, ends_at, notice_days, notice_in_documents, scheduled_by) values ('oak.example', 'k7m2qp', 'membership', 'regular', now(), now(), 7, false, 'ben')")
    const typed = ['I move that the organization buy two hoses.', 'i move that  we meet on Mondays.', 'We have a seed swap.', null]
    for (const [position, motion] of typed.entries()) await ask("insert into meetings_items (tenant, meeting, position, kind, motion, asked_by, state) values ('oak.example', 'k7m2qp', $1, 'motion', $2, 'ben', 'on')", [position, motion])
    await migrate(database.pool, migrations.directory, migrations)
    expect(await said()).toEqual(['the organization buy two hoses.', 'we meet on Mondays.', 'We have a seed swap.', null])
    await goBack()
    expect(await said()).toEqual(['I move that the organization buy two hoses.', 'I move that we meet on Mondays.', 'I move that We have a seed swap.', null])
    await migrate(database.pool, migrations.directory, migrations)
    expect((await said())[0]).toBe('the organization buy two hoses.')
  })

  it('have a place that was there already for any meeting and open to anybody, and keep it on the way back', async () => {
    const migrations = declaredMigrations(ROOT)!
    const ask = async (words: string, values: unknown[] = []) => (await database.pool.query(words, values)).rows
    const listed = () => ask('select name, address, ours, used_for, openers from meetings_places order by position')
    const goBack = async () => {
      const all = readMigrations(migrations.directory)
      for (let nth = all.length; nth > 6; nth -= 1) await rollback(database.pool, migrations.directory, migrations)
    }
    await goBack()
    await ask("insert into meetings_places (tenant, position, name, address, ours, added_by) values ('oak.example', 1, 'The town hall', '1 Main Street', false, 'ben'), ('oak.example', 2, 'The tool shed', null, true, 'ben')")
    await migrate(database.pool, migrations.directory, migrations)
    const both = [
      { name: 'The town hall', address: '1 Main Street', ours: false, used_for: [], openers: [] },
      { name: 'The tool shed', address: null, ours: true, used_for: [], openers: [] },
    ]
    expect(await listed()).toEqual(both)
    await ask("update meetings_places set used_for = '[\"annual\"]', openers = '[{\"account\": \"dan\", \"name\": \"Dan W.\"}]' where name = 'The tool shed'")
    await goBack()
    expect(await ask('select name, address, ours from meetings_places order by position')).toEqual(both.map(({ name, address, ours }) => ({ name, address, ours })))
    await migrate(database.pool, migrations.directory, migrations)
    expect(await listed()).toEqual(both)
  })
})
