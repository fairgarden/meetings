import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import pg from 'pg'
import { afterAll, beforeAll } from 'vitest'
import { declaredMigrations, migrate } from '@fairgarden/distribution/migrations'
import { aheadBy } from './clock.ts'

export const ROOT = path.resolve(import.meta.dirname, '..', '..')

const SERVER = process.env.FG_MEETINGS_TEST_DATABASE_URL
/** Whether it is one on a server: only there do two wait for each other. */
export const isServer = Boolean(SERVER)

export interface TestDatabase {
  url: string
  pool: pg.Pool
}

/**
 * A fresh in-memory Postgres for one test file, reached the way production
 * reaches Neon: `FG_MEETINGS_DATABASE_URL`, through `pg`. Migrated with the real
 * migrations unless `migrated` is false.
 *
 * That is one session, whoever asks, so no two ever wait for each other in it.
 * With `FG_MEETINGS_TEST_DATABASE_URL`, a database of its own on that server,
 * which is let go of again, and as many connections as a deployment has.
 */
export const useDatabase = ({ migrated = true } = {}) => {
  const database: TestDatabase = { url: '', pool: undefined as unknown as pg.Pool }
  const name = `fg_meetings_test_${randomBytes(6).toString('hex')}`
  let pglite: PGlite | undefined
  let server: PGLiteSocketServer | undefined

  const onServer = async (said: string) => {
    const client = new pg.Client({ connectionString: SERVER })
    await client.connect()
    await client.query(said).finally(() => client.end())
  }

  /** A server goes by a clock of its own, and an embedded one by this process's: what asks it for the time is given the test's. */
  const setClock = async (url: string) => {
    if (aheadBy() === 0) return
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    const told = ['now', 'clock_timestamp'].map((which) => `create function public.${which}() returns timestamptz language sql as $$ select pg_catalog.${which}() + interval '${aheadBy()} milliseconds' $$;`)
    await client.query(`${told.join('\n')} alter database ${name} set search_path = public, pg_catalog`).finally(() => client.end())
  }

  beforeAll(async () => {
    if (SERVER) {
      await onServer(`create database ${name}`)
      database.url = Object.assign(new URL(SERVER), { pathname: `/${name}` }).href
      await setClock(database.url)
    } else {
      pglite = await PGlite.create()
      server = new PGLiteSocketServer({ db: pglite, port: 0, host: '127.0.0.1', maxConnections: 8 })
      await server.start()
      database.url = `postgres://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`
    }
    process.env.FG_MEETINGS_DATABASE_URL = database.url
    // One connection, as with the embedded database: PGlite is one session.
    process.env.FG_MEETINGS_DATABASE_POOL_SIZE = SERVER ? '10' : '1'
    database.pool = new pg.Pool({ connectionString: database.url, max: 1 })
    if (migrated) {
      const migrations = declaredMigrations(ROOT)!
      await migrate(database.pool, migrations.directory, migrations)
    }
  })

  afterAll(async () => {
    await database.pool?.end()
    const key = Symbol.for('@fairgarden/meetings/db')
    const holder = globalThis as Record<symbol, Promise<{ close(): Promise<void> }> | undefined>
    await (await holder[key]?.catch(() => undefined))?.close()
    delete holder[key]
    await server?.stop()
    await pglite?.close()
    if (SERVER) await onServer(`drop database if exists ${name} with (force)`)
  })

  return database
}

/** How many in this database wait for what somebody else has. */
const WAITING = `select count(distinct locks.pid)::int as many from pg_locks locks join pg_stat_activity theirs using (pid) where not locks.granted and theirs.datname = current_database()`
/** Have all of these begin while somebody else has the meeting's row: each has read all that it goes by and waits for that row before the next begins, and they go on in this order. */
export const atOnce = async <Came>({ pool }: TestDatabase, code: string, those: readonly (() => Promise<Came>)[]): Promise<Came[]> => {
  const client = await pool.connect()
  const all: Promise<Came>[] = []
  let over = 0
  const isOver = () => void (over += 1)
  const areWaiting = async () => {
    // Who is connected is only looked up once in a transaction, unless that is let go of.
    await client.query('select pg_stat_clear_snapshot()')
    return (await client.query(WAITING)).rows[0].many + over >= all.length
  }
  try {
    await client.query('begin')
    await client.query('select 1 from meetings_meetings where code = $1 for update', [code])
    for (const one of those) {
      const its = one()
      its.then(isOver, isOver)
      all.push(its)
      while (!(await areWaiting())) await new Promise((resolve) => setTimeout(resolve, 10))
    }
    await client.query('commit')
  } finally {
    client.release()
  }
  return Promise.all(all)
}
