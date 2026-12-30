import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import { db, type Transaction } from '../db.ts'
import { waitingFor, votesOn } from '../live/balloting.ts'
import type { Ballot, Held } from '../live/held.ts'
import { isId } from '../ids.ts'
import { NotDone } from '../not-done.ts'
import { ballots, devices, meetings } from '../schema.ts'

/**
 * A device that goes round the room for one ballot. It is nobody's: it has a
 * secret in a cookie that is good for that ballot alone, and shows six digits
 * until the secretary has typed them, so that nobody else can bring one. Then
 * the secretary gives it to one person after another, and whoever has it says
 * that it is them before they have a ballot. A turn is used up in the same
 * transaction in which the vote is counted.
 */

export type Device = typeof devices.$inferSelect

/** After so many wrong ones they are new. */
const MOST_WRONG = 5
/** As many as can wait to be let in: a room has one or two, and whoever asks for more only loses their own. */
const MOST_WAITING = 8

const digest = (secret: string) => createHash('sha256').update(secret).digest('base64url')
const isSecret = (secret: string, kept: string) => timingSafeEqual(Buffer.from(digest(secret)), Buffer.from(kept))
const newDigits = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

/** What the cookie has: which device it is, and its secret. */
const COOKIE = /^([0-9a-f-]{36})\.([\w-]{43})$/

/** The ballot of a meeting that a device goes round for now, if there is one. */
export const passedBallot = async (tenant: string, code: string): Promise<Ballot | undefined> =>
  (await (await db()).select().from(ballots).where(and(eq(ballots.tenant, tenant), eq(ballots.meeting, code), eq(ballots.method, 'passed'), eq(ballots.state, 'open'))))[0]

/** Begin with one: gives back what its cookie has. */
export const bringDevice = async ({ tenant, id: ballot }: Pick<Ballot, 'tenant' | 'id'>): Promise<string> => {
  const secret = randomBytes(32).toString('base64url')
  return (await db()).transaction(async (tx) => {
    const waiting = await tx.select({ id: devices.id }).from(devices).where(and(eq(devices.tenant, tenant), eq(devices.ballot, ballot), eq(devices.isIn, false))).orderBy(asc(devices.madeAt)).for('update')
    const over = waiting.slice(0, Math.max(0, waiting.length + 1 - MOST_WAITING)).map(({ id }) => id)
    if (over.length > 0) await tx.delete(devices).where(and(eq(devices.tenant, tenant), inArray(devices.id, over)))
    const [{ id }] = await tx.insert(devices).values({ tenant, ballot, digest: digest(secret), digits: newDigits() }).returning({ id: devices.id })
    return `${id}.${secret}`
  })
}

const deviceIn = async (tx: Pick<Transaction, 'select'>, tenant: string, cookie: string | undefined): Promise<Device | undefined> => {
  const [, id, secret] = COOKIE.exec(cookie ?? '') ?? []
  if (!id || !isId(id)) return undefined
  const [row] = await tx.select().from(devices).where(and(eq(devices.tenant, tenant), eq(devices.id, id)))
  return row && isSecret(secret, row.digest) ? row : undefined
}
/** Which device this is, by its cookie: none once its ballot is over. */
export const deviceAt = async (tenant: string, cookie: string | undefined): Promise<Device | undefined> => deviceIn(await db(), tenant, cookie)

const ofBallot = (tenant: string, ballot: string) => and(eq(devices.tenant, tenant), eq(devices.ballot, ballot))
export const devicesOf = async (tenant: string, ballot: string): Promise<Device[]> => (await db()).select().from(devices).where(ofBallot(tenant, ballot)).orderBy(asc(devices.madeAt))

const held = async (tx: Transaction, tenant: string, code: string) => tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
/** The page of whoever keeps the meeting is drawn anew by that. */
const anew = async (tx: Transaction, tenant: string, code: string) => tx.update(meetings).set({ revision: sql`${meetings.revision} + 1` }).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code)))

/** The digits that the secretary read off one. False where no device shows those: after a few of them every one that waits shows new ones. */
export const letIn = async (tenant: string, code: string, ballot: string, digits: string): Promise<boolean> =>
  (await db()).transaction(async (tx) => {
    await held(tx, tenant, code)
    const waiting = (await tx.select().from(devices).where(and(ofBallot(tenant, ballot), eq(devices.isIn, false)))).filter((one) => one.wrong < MOST_WRONG)
    const found = waiting.filter((one) => one.digits === digits)
    if (found.length === 1) {
      await tx.update(devices).set({ isIn: true }).where(and(eq(devices.tenant, tenant), eq(devices.id, found[0].id)))
      await anew(tx, tenant, code)
      return true
    }
    for (const { id, wrong } of waiting) await tx.update(devices).set(wrong + 1 >= MOST_WRONG ? { wrong: 0, digits: newDigits() } : { wrong: wrong + 1 }).where(and(eq(devices.tenant, tenant), eq(devices.id, id)))
    return false
  })

/** One that was brought is taken away again. */
export const takeAway = async (tenant: string, code: string, ballot: string, device: string): Promise<void> =>
  (await db()).transaction(async (tx) => {
    await held(tx, tenant, code)
    await tx.delete(devices).where(and(ofBallot(tenant, ballot), eq(devices.id, device)))
    await anew(tx, tenant, code)
  })

/** It is the turn of one person in the room: of nobody who has voted, or who has another device. Null takes it back, as long as it was not used. */
export const giveTurn = async (tx: Transaction, is: Held, ballot: Ballot, device: string, person: string | null): Promise<void> => {
  const { tenant } = ballot
  const all = await tx.select().from(devices).where(ofBallot(tenant, ballot.id)).for('update')
  const its = all.find((one) => one.id === device && one.isIn)
  if (!its) throw new NotDone('gone')
  if (person !== null) {
    if (!waitingFor(is, ballot).some((one) => one.id === person && votesOn(ballot, one) === 'passed')) throw new NotDone('already-voted')
    if (all.some((one) => one.id !== device && one.person === person)) throw new NotDone('already-voted')
  }
  // Whoever had it may be picking just now, and is told on the device itself.
  await tx.update(devices).set({ person, isThem: false, isNotThem: false, isUsed: false, isTakenBack: person === null && (its.person !== null || its.isTakenBack) }).where(and(eq(devices.tenant, tenant), eq(devices.id, device)))
}

/** Whoever has it says whether it is them. Whom it was the turn of goes with it, so that nobody says so for somebody else later. */
export const sayWho = async (tenant: string, code: string, cookie: string | undefined, person: string, isThem: boolean): Promise<void> =>
  (await db()).transaction(async (tx) => {
    await held(tx, tenant, code)
    const device = await deviceIn(tx, tenant, cookie)
    if (!device?.isIn || device.person !== person) throw new NotDone('moved-on')
    await tx.update(devices).set(isThem ? { isThem: true } : { person: null, isThem: false, isNotThem: true }).where(and(eq(devices.tenant, tenant), eq(devices.id, device.id)))
    await anew(tx, tenant, code)
  })

/** Their turn is used up, in the transaction that counts their vote. */
export const useTurn = async (tx: Transaction, tenant: string, cookie: string | undefined, ballot: string, person: string): Promise<void> => {
  const device = await deviceIn(tx, tenant, cookie)
  if (!device || device.ballot !== ballot) throw new NotDone('ballot-closed')
  if (!device.isIn || device.person !== person || !device.isThem) throw new NotDone(device.isTakenBack ? 'turn-gone' : 'already-voted')
  await tx.update(devices).set({ person: null, isThem: false, isNotThem: false, isUsed: true }).where(and(eq(devices.tenant, tenant), eq(devices.id, device.id)))
}
