import { and, eq, inArray, sql } from 'drizzle-orm'
import { getConfig } from './config.ts'
import { db } from './db.ts'
import { people } from './schema.ts'
import { seal, unseal } from './sealing.ts'
import type { Site } from './site.ts'

/**
 * Whether somebody is written to the day before a meeting: they are, until they
 * say that they would rather not be. The notice itself nobody can turn off.
 *
 * A mail program has a button for it too, which asks `/api/webhooks/reminders`
 * with what says whose it is. That was made for this alone, and whoever has it
 * can do no more with it than that.
 */

const PURPOSE = 'reminders'

/** What says whose reminders these are, in the address a mail program asks. */
export const tokenFor = (tenant: string, sub: string): Promise<string> => seal(getConfig().secrets, PURPOSE, tenant, sub)

/** Whose it is; undefined for one that is not of this site's, or too old for any secret there is. */
export const readToken = async (tenant: string, token: string): Promise<string | undefined> => {
  try {
    return await unseal(getConfig().secrets, PURPOSE, tenant, token)
  } catch {
    return undefined
  }
}

/** Somebody who was never here can be on a body all the same, and so be written to. */
export const setReminders = async (tenant: string, sub: string, reminders: boolean): Promise<void> => {
  await (await db())
    .insert(people)
    .values({ tenant, sub, reminders })
    .onConflictDoUpdate({ target: [people.tenant, people.sub], set: { reminders, forgetAt: null, updatedAt: sql`now()` } })
}

export const getsReminders = async (tenant: string, sub: string): Promise<boolean> => (await turnedOff(tenant, [sub])).size === 0

/** Those of these who turned them off. */
export const turnedOff = async (tenant: string, subs: readonly string[]): Promise<Set<string>> => {
  if (subs.length === 0) return new Set()
  const rows = await (await db()).select({ sub: people.sub }).from(people).where(and(eq(people.tenant, tenant), eq(people.reminders, false), inArray(people.sub, [...subs])))
  return new Set(rows.map(({ sub }) => sub))
}

/** The address of that button, with `{who}` where the token goes. */
export const unsubscribeAt = ({ url }: Pick<Site, 'url'>): string => `${url}/api/webhooks/reminders?who={who}`
