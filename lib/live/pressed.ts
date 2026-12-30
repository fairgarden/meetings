import { and, eq, lt } from 'drizzle-orm'
import { db, type Transaction } from '../db.ts'
import { isId } from '../ids.ts'
import { PRESSED } from '../kept-form.ts'
import { presses } from '../schema.ts'

/**
 * A press whose answer never came can have arrived all the same. So the page
 * makes up a number for each, and sends the same one when somebody presses
 * again for want of an answer: it is written down with what the press does, and
 * what has a number that is there already is not done twice.
 */

export interface Pressed {
  id: string
  /** It was just done for the first time, or as far as it is about to be: what else belongs to it goes on. */
  isDone?: boolean
}

export const pressedIn = (form: FormData): Pressed | undefined => {
  const id = form.get(PRESSED)
  return typeof id === 'string' && isId(id) ? { id } : undefined
}

/** Nobody waits longer than this and presses again on the same page. */
const KEPT_MS = 24 * 60 * 60 * 1000

/** Whether it was done before; written down where it was not. In the transaction that does it, with the meeting's row held. */
export const isRepeated = async (tx: Transaction, { tenant, code }: { tenant: string; code: string }, { id }: Pressed): Promise<boolean> => {
  await tx.delete(presses).where(and(eq(presses.tenant, tenant), lt(presses.at, new Date(Date.now() - KEPT_MS))))
  return (await tx.insert(presses).values({ tenant, meeting: code, press: id }).onConflictDoNothing().returning({ press: presses.press })).length === 0
}
export const wasDone = async (tenant: string, { id }: Pressed): Promise<boolean> => (await (await db()).select({ press: presses.press }).from(presses).where(and(eq(presses.tenant, tenant), eq(presses.press, id)))).length > 0
