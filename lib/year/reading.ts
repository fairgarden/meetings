import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../db.ts'
import type { Item } from '../meetings.ts'
import { may, type Who } from '../rights.ts'
import { meetings } from '../schema.ts'

/** Where the minutes are of what another body did in the meantime, by the code of its meeting: of those that somebody may read. */
export const minutesOfDone = async (tenant: string, who: Who, items: readonly Pick<Item, 'year'>[]): Promise<Map<string, string>> => {
  const codes = [...new Set(items.flatMap(({ year }) => year?.did?.map(({ meeting }) => meeting) ?? []))]
  if (codes.length === 0) return new Map()
  const those = await (await db()).select().from(meetings).where(and(eq(meetings.tenant, tenant), inArray(meetings.code, codes)))
  return new Map(those.filter((one) => may('see', who, one)).map(({ code }) => [code, `/${code}/minutes`]))
}
