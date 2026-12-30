import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { lineOf, named, place } from './agenda.ts'
import { atTheEnd, inLine, inSections, putAfter, type Placed } from './agenda-order.ts'
import { planElections, standAgain } from './ballots/planning.ts'
import type { Carried } from './carry-over.ts'
import type { Did } from './changes.ts'
import type { Transaction } from './db.ts'
import { isToCome } from './kinds.ts'
import { copyFiles, writeDown, type Meeting } from './meetings.ts'
import { items, meetings, settings } from './schema.ts'
import { endIn, placeFor } from './section-names.ts'
import { isWaiting, saysNow, takeBackIfOther, turnOver } from './waiting-notice.ts'

/** What goes on an agenda with nobody at a page of it: what another meeting left for it, or asks of it. */

const zoneOf = async (tx: Transaction, tenant: string): Promise<string> => (await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant)))[0].timeZone

interface Where {
  /** In a section by its name, or by what such a one is called; without one, or where there is none by that, in the one for its kind. */
  section?: string | RegExp
  /** Whose doing it is, where nobody asked for it. */
  by: string
  /** What was read beside the item it is made of. */
  filesOf?: string
}

/** Older minutes are approved before newer ones: after what those of a meeting go, where there are others. */
const besideMinutes = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, of: string, line: readonly Placed[]): Promise<string | null | undefined> => {
  const held = await tx.select({ id: items.id, code: meetings.code, startsAt: meetings.startsAt }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.minutesOf))).where(and(eq(items.tenant, tenant), eq(items.meeting, code), eq(items.kind, 'minutes')))
  const [its] = await tx.select({ startsAt: meetings.startsAt }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, of)))
  const order = inLine(line)
  const newer = order.findIndex(({ id }) => held.some((one) => one.id === id && its !== undefined && one.startsAt > its.startsAt))
  return newer >= 0 ? (order[newer - 1]?.id ?? null) : order.findLast(({ id }) => held.some((one) => one.id === id))?.id
}

/** Put something on an agenda, after what is in its section already, and give back its id. */
export const putOnAgenda = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, item: Carried, { section, by, filesOf }: Where): Promise<{ id: string; did: Did }> => {
  const line = await lineOf(tx, tenant, code)
  const whole = [...line.sections, ...line.items]
  const its = line.sections.find(({ name }) => (section instanceof RegExp ? section.test(name) : name === section))
  const isLast = item.work || item.year?.as === 'minutes'
  const beside = item.kind === 'minutes' && item.minutesOf ? await besideMinutes(tx, { tenant, code }, item.minutesOf, whole) : undefined
  const after = beside !== undefined ? beside : its ? (item.kind === 'minutes' ? its.id : isLast ? (inSections(line.sections, line.items).find((part) => part.section?.id === its.id)?.items.at(-1)?.id ?? its.id) : endIn(its.id, line.sections, line.items)) : placeFor(item.kind, line.sections, line.items)
  const id = randomUUID()
  const moved = (after !== undefined && putAfter(whole, id, after)) || [{ id, position: atTheEnd(whole) }]
  await tx.insert(items).values({ tenant, meeting: code, id, position: moved.find((one) => one.id === id)!.position, ...item, askedBy: item.askedBy ?? item.mover ?? by })
  await planElections(tx, [{ tenant, meeting: code, id, ...item }])
  if (item.kind === 'election' && item.fromItem) await standAgain(tx, tenant, item.fromItem, { meeting: code, id })
  if (moved.length > 1) await place(tx, tenant, moved)
  if (filesOf) await copyFiles(tx, tenant, filesOf, id)
  return { id, did: { what: 'item-added', detail: named(item) } }
}

/**
 * Change the agenda of a meeting that is still to be held, and write down each
 * thing that was done to it. Gives back its code where a notice of it that
 * waits for its time says something else by that, and is taken back: `endOf` is
 * for whoever called this, once the transaction is through. With `isBeside` it
 * goes as it is: what a committee says of something that everybody has is on the
 * page of that, and no other notice for it.
 */
export const changeAgenda = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, by: string, change: (to: Meeting, timeZone: string) => Promise<Did[]>, { isBeside = false }: { isBeside?: boolean } = {}): Promise<string | undefined> => {
  const which = eq(meetings.code, code)
  await turnOver(tx, tenant, which)
  const [to] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), which)).for('update')
  if (!to || !isToCome(to.state)) return undefined
  const said = isWaiting(to) && !isBeside ? await saysNow(tx, to) : undefined
  const timeZone = await zoneOf(tx, tenant)
  const did = await change(to, timeZone)
  for (const [nth, one] of did.entries()) await writeDown(tx, { ...to, revision: to.revision + nth }, by, one)
  return said && did.length > 0 && (await takeBackIfOther(tx, to, said, timeZone, { by, what: did[0].what })) ? to.code : undefined
}
