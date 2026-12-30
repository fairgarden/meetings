import { setTimeout as wait } from 'node:timers/promises'
import { sql, type SQL } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'
import { isPreview } from './config.ts'

/**
 * What another service is told of, once whoever brought it about has their
 * answer: an email to one person (`emails.ts`), or one to everybody a meeting
 * is of (`mailings.ts`). Each is written in the transaction in which it comes
 * about, so there is the one exactly where there is the other. Nobody waits for
 * a service that is slow, and nothing they did fails with one that is down. What
 * was not taken is tried again as anybody comes by, or as a schedule calls,
 * less and less often. For what is of no use by then, whoever brought it about
 * goes on for some minutes: see `keepAt`.
 */

/** While one is being sent nobody else sends it: far longer than any service is waited for. */
export const LEASE_S = 90
export const MOST_AT_ONCE = 10
/** Tried again right away, once, in case it was only a moment; then after this, and twice as long each time. */
export const RIGHT_AWAY_S = 2
const FIRST_WAIT_S = 30
const LONGEST_WAIT_S = 60 * 60
export const waitAfter = (attempts: number) => (attempts === 1 ? RIGHT_AWAY_S : Math.min(FIRST_WAIT_S * 2 ** (attempts - 2), LONGEST_WAIT_S))

export const now = sql`clock_timestamp()`
export const inSeconds = (seconds: number) => sql`clock_timestamp() + ${seconds} * interval '1 second'`
/** When another app is told of what a meeting decided: at once. On a preview it never is, whoever looks at it from where. */
export const soon = (): SQL | null => (isPreview() ? null : now)
/** When something is tried again that could not be done, by how often that was tried before: ten minutes, twice as long each time, and then once a day. */
export const laterEachTime = (attempts: PgColumn | SQL): SQL => sql`clock_timestamp() + least(600 * power(2, least(${attempts}, 10)), 86400) * interval '1 second'`
export const inDays = (days: number) => sql`clock_timestamp() + ${days} * interval '1 day'`

/** How long one that comes by goes on at it. What is left is somebody else's. */
const WORKS_FOR_MS = 45_000

/**
 * Send what there is to send now, a few at a time. `take` takes some on, so
 * that nobody else has them; `send` says what was in the way, if anything; and
 * `untilNext` how many seconds it is until there is more.
 */
export const sendAll = async <Row>({ what, take, send, untilNext }: { /** For the log: "an email". */ what: string; take: () => Promise<Row[]>; send: (row: Row) => Promise<Error | undefined>; untilNext: () => Promise<number | null> }): Promise<void> => {
  const until = Date.now() + WORKS_FOR_MS
  while (Date.now() < until) {
    const problem = (await Promise.all((await take()).map(send))).find((one) => one !== undefined)
    if (problem) console.warn(`[meetings] ${what} has not been sent yet`, problem)
    const next = await untilNext()
    if (next === null || next > RIGHT_AWAY_S) return
    // What somebody else is just writing is not to be had yet.
    if (next > 0 || problem) await wait(Math.max(0.2, next) * 1000)
  }
}

/** How long it is gone on with what can't wait: for as long as it takes to try after half a minute, one, and two. A page may take longer than that in all: see `maxDuration`. */
const KEPT_AT_MS = 4 * 60 * 1000
/** How often it is looked whether that is still to do: anybody else may have done it. */
const LOOKED_AT_MS = 15_000

/**
 * Once something could not be sent, go on with what can't wait for whoever
 * comes by next. Nothing is held on to in between: each is due again by its own
 * time, for whoever is there first. `untilNext` is how many seconds it is until
 * one is, and null where there is none, or none that would be of use by then. A
 * server that is being stopped isn't kept up by it.
 */
export const keepAt = async ({ untilNext, send }: { untilNext: () => Promise<number | null>; send: () => Promise<unknown> }): Promise<void> => {
  const since = performance.now()
  const stopped = new AbortController()
  const stop = () => stopped.abort()
  // Where nothing listens to a signal it ends the process by itself, and with a listener it would not.
  const signals = (['SIGINT', 'SIGTERM'] as const).filter((one) => process.listenerCount(one) > 0)
  for (const one of signals) process.once(one, stop)
  try {
    while (!stopped.signal.aborted) {
      const next = await untilNext()
      const ms = Math.max(1, next ?? 0) * 1000
      if (next === null || performance.now() - since + ms > KEPT_AT_MS) return
      await wait(Math.min(ms, LOOKED_AT_MS), undefined, { signal: stopped.signal })
      if (ms <= LOOKED_AT_MS) await send()
    }
  } catch (error) {
    if (!stopped.signal.aborted) throw error
  } finally {
    for (const one of signals) process.off(one, stop)
  }
}

/** What this process remembers of it, once for all: a build has this module more than once, in its pages and in its routes. */
interface Remembered {
  /** When something was last written. Whoever did may not be done yet as somebody else looks, so it is looked for a while longer. */
  writtenAt: number
  /** When it was last looked for what is left from before, by the tenant. */
  looked: Map<string, number>
}
const LOOKED_FOR_MS = 30_000
/** How often it is looked for what is left from before, for each tenant. */
const LOOK_AGAIN_MS = 15_000

/** When to look for what is to be sent, as somebody comes by: for what they brought about, and now and then for what is left from others. */
export const lookingFor = (what: string) => {
  const key = Symbol.for(`@fairgarden/meetings/${what}`)
  const remembered = ((globalThis as Record<symbol, Remembered | undefined>)[key] ??= { writtenAt: -Infinity, looked: new Map() })
  return {
    wasWritten: (): void => {
      remembered.writtenAt = Date.now()
    },
    isTime: (tenant: string): boolean => {
      const at = Date.now()
      const { writtenAt, looked } = remembered
      if (at - writtenAt > LOOKED_FOR_MS && at - (looked.get(tenant) ?? 0) < LOOK_AGAIN_MS) return false
      if (looked.size > 1000) looked.clear()
      looked.set(tenant, at)
      return true
    },
  }
}
