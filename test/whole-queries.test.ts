import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import pg from 'pg'
import { afterEach, expect, it } from 'vitest'
import { wholeQueries } from '@fairgarden/meetings/lib/whole-queries'

/** The embedded database is one session, however many connect to it. */

const over: (() => Promise<unknown>)[] = []
afterEach(async () => {
  for (const what of over.splice(0).reverse()) await what()
})

it('gives each connection the answer to its own query, where several waited for one transaction', async () => {
  const database = wholeQueries(await PGlite.create())
  over.push(() => database.close())
  const server = new PGLiteSocketServer({ db: database, port: 0, host: '127.0.0.1', maxConnections: 8 })
  await server.start()
  over.push(() => server.stop())
  const [first, ...others] = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const client = new pg.Client({ connectionString: `postgres://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable` })
      await client.connect()
      over.push(() => client.end())
      return client
    })
  )
  for (let round = 0; round < 10; round += 1) {
    await first.query('begin')
    await first.query('select 1')
    const waiting = others.map((client, place) => client.query('select $1::text as said', [`${round} ${place}`]))
    await new Promise((resolve) => setTimeout(resolve, 5))
    await first.query('commit')
    expect((await Promise.all(waiting)).map(({ rows }) => rows[0].said)).toEqual(others.map((_, place) => `${round} ${place}`))
  }
})
