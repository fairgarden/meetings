import { and, eq, inArray } from 'drizzle-orm'
import type { LastItem } from '../carry-over.ts'
import type { Executor } from '../db.ts'
import type { Meeting } from '../meetings.ts'
import { candidates, files } from '../schema.ts'

/** What the year may still change of an agenda, and what of it is somebody's own by now. */

/** Whether what the documents have still changes what is on it: nobody was told of it. */
export const isOpenToYear = ({ state, kind, noticeGoesAt }: Pick<Meeting, 'state' | 'kind' | 'noticeGoesAt'>): boolean => state === 'planned' && kind !== 'special' && noticeGoesAt === null

type AnItem = Pick<LastItem, 'id' | 'state' | 'title' | 'motion' | 'filled' | 'about' | 'report' | 'changes' | 'mover' | 'moverName' | 'draft' | 'year'> & { fromItem: string | null }
/** Which of these somebody did something with since the year brought them, or put there themselves: they are theirs by now. */
export const touchedOf = async (database: Executor, tenant: string, those: readonly AnItem[]): Promise<Set<string>> => {
  const isWritten = ({ state, fromItem, title, motion, filled = null, about, report, changes = null, mover, moverName, draft, year }: AnItem) =>
    !year?.said || state !== 'on' || fromItem !== null || title !== year.said.title || motion !== year.said.motion || [filled, about, report, changes, mover, moverName, draft].some((has) => has !== null)
  const [written, others] = [those.filter(isWritten), those.filter((one) => !isWritten(one))]
  const ids = others.map(({ id }) => id)
  if (ids.length === 0) return new Set(written.map(({ id }) => id))
  const [read, stand] = [
    await database.selectDistinct({ id: files.item }).from(files).where(and(eq(files.tenant, tenant), inArray(files.item, ids))),
    await database.selectDistinct({ id: candidates.election }).from(candidates).where(and(eq(candidates.tenant, tenant), inArray(candidates.election, ids))),
  ]
  return new Set([...written, ...read, ...stand].flatMap(({ id }) => id ?? []))
}
