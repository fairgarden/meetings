import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { addItem, type Written } from '../agenda.ts'
import { decidesAmendments } from '../amendments.ts'
import { holdersNow } from '../ballots/serving.ts'
import { valueInWords } from '../blanks.ts'
import { isAmong, isSameName } from '../bodies.ts'
import { db, type Transaction } from '../db.ts'
import { isId } from '../ids.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { Held, HeldMotion } from '../live/held.ts'
import { heldAt } from '../live/holding.ts'
import type { Item } from '../meetings.ts'
import { nextToAsk } from '../minutes/approved-where.ts'
import type { SettledWay } from '../minutes/in-record.ts'
import { rightNow, rightsOf, type RightNow } from '../minutes/keeping.ts'
import type { Right, RightAs } from '../minutes/kinds.ts'
import { NotDone } from '../not-done.ts'
import { soon } from '../outbox.ts'
import { positionsOf } from '../planning-rules.ts'
import { keeps, may, type Who } from '../rights.ts'
import { isSame } from '../same.ts'
import { archivedDecisions, items, meetings, minutes, ways } from '../schema.ts'
import { digestOf } from '../services.ts'
import type { Site } from '../site.ts'
import { isAsTied, isDecision, kindOf, natureOf, valueFrom } from './decided.ts'
import { LATER_FIRST, type Beginning, type BeginsOn, type Does, type Doer, type Ended, type GivenAs, type Tie } from './kinds.ts'
import type { Way } from './reading.ts'
import { tiesOf } from './ties.ts'
import { thatWords } from './words.ts'
import { wasWritten } from './written.ts'

/**
 * What carries out what a meeting decided. Some of it is there as soon as the
 * meeting is over: a change that was voted on as one, what a template was tied
 * to, and somebody to buy what was to be bought. For the rest whoever keeps the
 * meeting chooses, and the chair and the secretary each say that it is what was
 * decided, and no more. What is to be told then waits in `ways` for its turn:
 * see `telling.ts`.
 */

/** The last that was adopted of an item, as what it was for. */
export const motionOf = (held: Pick<Held, 'motions'>, item: string): HeldMotion | null => held.motions.filter((one) => one.item === item && one.isItems && one.outcome === 'adopted').at(-1) ?? null

/** Which of two things of one meeting was decided first: by the agenda, where nobody wrote down when. */
export const asDecided = (held: Pick<Held, 'items' | 'motions'>) => {
  const whenOf = (item: string) => motionOf(held, item)?.decidedAt?.getTime() ?? 0
  const placeOf = (item: string) => held.items.findIndex(({ id }) => id === item)
  return ({ item: one }: Pick<Way, 'item'>, { item: other }: Pick<Way, 'item'>): number => whenOf(one) - whenOf(other) || placeOf(one) - placeOf(other)
}

type Made = Pick<Way, 'origin' | 'does' | 'isVoted'>

/** What each value of a tie is by now. Null while one of them is open. */
export const doesOf = (tie: Tie, { filled }: Pick<Item, 'filled'>): Does | null => {
  if (tie.what === 'keep') return { what: 'kept' }
  if (tie.what === 'write') return { what: 'draft', draft: null, title: null }
  if (tie.what === 'draft') return { what: 'draft', draft: tie.draft, title: tie.title }
  const inWords = (is: Parameters<typeof valueInWords>[0]) => valueInWords(is, DEFAULT_LANGUAGE)
  const from = tie.begins && valueFrom(tie.begins, filled, inWords)
  if (from === null) return null
  const begins: BeginsOn = from ? { begins: String(from.is) } : {}
  if (tie.what === 'setting') {
    const value = valueFrom(tie.value, filled, inWords)
    return value && { what: 'setting', setting: tie.setting, value, ...begins }
  }
  const values: Record<string, GivenAs> = {}
  for (const { name, optional } of tie.action.asks) {
    const given = tie.values[name]
    const value = given ? valueFrom(given, filled, inWords) : null
    if (value) values[name] = value
    else if (!optional) return null
  }
  return { what: 'service', action: tie.action, values, ...begins }
}

/** Whether the minutes put words of its own in the place of those that a value was voted on with, as procedure was told them. Nobody can say then that the value is still the same. */
const hasOtherWords = async ({ told }: Pick<Way, 'told'>, { filled }: Pick<Item, 'filled'>, motion: HeldMotion | null): Promise<boolean> => {
  const text = (told as { motion?: { text?: string } } | null)?.motion?.text
  return filled === null && motion !== null && text !== undefined && text !== (await thatWords(motion))
}

/** What there is by itself for one decision: nothing where somebody has to choose. */
export const byItself = (held: Pick<Held, 'meeting' | 'motions'>, item: Item, suggested: Doer | null): Made[] => {
  const motion = motionOf(held, item.id)
  const nature = natureOf({ item, motion }, held.meeting)
  if (nature === 'documents') return item.draft ? [{ origin: 'amendment', does: { what: 'amendment', draft: item.draft }, isVoted: true }] : []
  if (nature !== 'ways') return []
  // Words that were changed at the meeting can say something else than what they were tied to.
  const isTied = motion === null || isAsTied(motion, item)
  const ties = isTied ? tiesOf(item) : []
  const made = ties.flatMap((tie, nth): Made[] => {
    const does = doesOf(tie, item)
    // A value by itself is as exact as the motion: nobody has to compare the two. What a service does, or a draft says, is for somebody to look at.
    return does ? [{ origin: `tie-${nth}`, does, isVoted: tie.what === 'setting' && isTied === true }] : []
  })
  if (made.length > 0) return made
  return kindOf({ item, motion }) === 'other' ? [] : [{ origin: 'hand', does: { what: 'hand', doer: suggested }, isVoted: false }]
}

/** Whose it may be to do something by hand: whoever keeps the money, for a purchase; whoever the motion names, for the rest. The chair and the secretary can say otherwise. */
const suggestedFor = async (site: Site, item: Item, motion: HeldMotion | null): Promise<Doer | null> => {
  const kind = kindOf({ item, motion })
  for (const { is } of item.filled?.blanks ?? []) {
    if (is && 'person' in is && is.account) return { person: is.account, name: is.person }
    if (is && 'committee' in is && is.id) return { committee: { id: is.id, title: is.committee } }
  }
  if (kind !== 'purchase') return null
  const isTreasurer = ({ id, title }: { id: string; title: string }) => id === 'treasurer' || isSameName(title, 'Treasurer')
  const found = (await positionsOf(site)).find(isTreasurer) ?? (await holdersNow(site))?.map(({ position }) => position).find(isTreasurer)
  return found ? { position: found.title } : null
}

/** What somebody looked at as they said that it is what was decided: other words of the motion, or other of this, take it again. */
export const digestOfWay = ({ does, says }: Pick<Way, 'does' | 'says'>, { motion, filled }: Pick<Item, 'motion' | 'filled'>): string =>
  digestOf(JSON.stringify([does, motion, filled?.words ?? null, filled?.blanks.map(({ is }) => is) ?? null, does.what === 'draft' ? (says?.draft?.version ?? null) : null]))

/** Whether a meeting voted on this very thing: as it was adopted, or as the minutes were put right. */
export const isByVote = ({ isVoted, corrected }: Pick<Way, 'isVoted'> & Partial<Pick<Way, 'corrected'>>): boolean => (corrected ? corrected.isValue : isVoted)
/** Whether the two have to say so before anything is told. */
export const asksForTwo = (way: Pick<Way, 'does' | 'isVoted'> & Partial<Pick<Way, 'corrected'>>): boolean => !isByVote(way) && canBeOther(way)
const canBeOther = ({ does }: Pick<Way, 'does'>) => (does.what === 'setting' || does.what === 'draft' || does.what === 'service')
export const rightOfWay = (way: Way, item: Item): RightNow => rightNow(way, digestOfWay(way, item))
export const isAgreed = (way: Way, item: Item): boolean => {
  if (!asksForTwo(way)) return true
  const { chair, secretary } = rightOfWay(way, item)
  return chair !== null && secretary !== null
}

/** Whether something is to be told before the two have said anything: that a draft is to be begun, for somebody to write in. */
export const isToBegin = ({ does, says }: Pick<Way, 'does' | 'says'>): boolean => does.what === 'draft' && does.draft === null && !says

const itsWay = (tenant: string, id: string) => and(eq(ways.tenant, tenant), eq(ways.id, id))

/**
 * Have what comes of itself be there, as the meeting's own rows are by now, and
 * have whatever another service is to know go to it. It can be done as often as
 * somebody likes: once the meeting is over, once something of it was put right,
 * and once its minutes are approved.
 */
export const settle = async (site: Site, code: string): Promise<void> => {
  const { tenant } = site
  const held = await heldAt(tenant, code)
  if (held?.meeting.state !== 'adjourned') return
  const those = held.items.filter(isDecision)
  const suggested = new Map(await Promise.all(those.filter((item) => kindOf({ item, motion: motionOf(held, item.id) }) !== 'other').map(async (item) => [item.id, await suggestedFor(site, item, motionOf(held, item.id))] as const)))
  await (await db()).transaction(async (tx) => {
    await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    const there = await tx.select().from(ways).where(and(eq(ways.tenant, tenant), eq(ways.meeting, code)))
    for (const item of those) {
      const mine = there.filter((one) => one.item === item.id)
      const made = byItself(held, item, suggested.get(item.id) ?? null)
      const motion = motionOf(held, item.id)
      const voted = new Map<string, boolean>()
      for (const { origin, does, ...one } of made) {
        const was = mine.find((there) => there.origin === origin)
        // It is voted on only as long as the words are those it was tied to. Once they are put right, somebody has to look at the two.
        const isVoted = one.isVoted && !(was && (await hasOtherWords(was, item, motion)))
        if (was) voted.set(was.id, isVoted)
        if (!was) {
          // What somebody has chosen since stands in its place, and what they took out stays out.
          if (mine.length > 0) continue
          await tx.insert(ways).values({ tenant, meeting: code, item: item.id, origin, does, isVoted, state: isVoted ? 'waiting' : 'chosen' })
        } else if (was.by === null && was.corrected === null && does.what !== 'hand' && !(isSame(was.does, does) && was.isVoted === isVoted) && !(does.what === 'draft' && was.says?.draft)) await tx.update(ways).set({ does, isVoted }).where(itsWay(tenant, was.id))
      }
      for (const one of mine) if (one.isVoted && !voted.has(one.id)) await tx.update(ways).set({ isVoted: false }).where(itsWay(tenant, one.id))
      // What the two said of it was of other words.
      const isLeftToAgree = (one: Way) => !one.replaced && !isAgreed(one.by === null || one.isVoted ? { ...one, isVoted: voted.get(one.id) ?? false } : one, item)
      for (const one of mine) if (one.state !== 'chosen' && isLeftToAgree(one)) await tx.update(ways).set({ state: 'chosen' }).where(itsWay(tenant, one.id))
    }
    const isAwake = and(eq(ways.tenant, tenant), inArray(ways.state, ['chosen', 'waiting', 'told']))
    const wake = { nextAt: soon(), attempts: 0 }
    // Each has its turn as it was decided: of two values for one thing, the later one is what holds. One that a later one went before has another, as that one can be lost by now.
    const hasTurn = and(eq(ways.tenant, tenant), eq(ways.meeting, code), or(isAwake, eq(ways.problem, LATER_FIRST)))
    const all = await tx.select({ id: ways.id, item: ways.item }).from(ways).where(hasTurn).orderBy(ways.madeAt, ways.id)
    for (const [nth, { id }] of all.sort(asDecided(held)).entries()) await tx.update(ways).set({ ...wake, nextAt: wake.nextAt && sql`${wake.nextAt} + ${nth} * interval '1 millisecond'` }).where(itsWay(tenant, id))
    // Where it approved the minutes of others, what was decided there stands from now on.
    const approved = tx.select({ code: minutes.meeting }).from(minutes).where(and(eq(minutes.tenant, tenant), eq(minutes.approvedBy, code)))
    await tx.update(ways).set(wake).where(and(isAwake, eq(ways.isApprovalTold, false), inArray(ways.meeting, approved)))
  })
  wasWritten()
}

export interface Here {
  held: Held
  item: Item
  motion: HeldMotion | null
}
/** Which meeting something is on the agenda of. */
export const meetingWith = async (tenant: string, item: string): Promise<string | undefined> =>
  isId(item) ? (await (await db()).select({ meeting: items.meeting }).from(items).where(and(eq(items.tenant, tenant), eq(items.id, item))))[0]?.meeting : undefined

/** A decision, for somebody who may see its meeting. */
export const decisionHere = async ({ tenant }: Pick<Site, 'tenant'>, who: Who, id: string): Promise<Here> => {
  const code = await meetingWith(tenant, id)
  const held = code ? await heldAt(tenant, code) : undefined
  const item = held?.items.find((one) => one.id === id)
  if (!held || !item || !may('see', who, held.meeting, { isExpected: held.attendees.some(({ account }) => account === who.sub) })) throw new NotDone('gone')
  if (held.meeting.state !== 'adjourned' || !isDecision(item)) throw new NotDone('gone')
  return { held, item, motion: motionOf(held, id) }
}

/** The same for whoever keeps that meeting. */
const forKeepers = async (site: Site, who: Who, id: string): Promise<Here> => {
  const here = await decisionHere(site, who, id)
  if (!keeps(who, here.held.meeting)) throw new NotDone('not-yours')
  return here
}

/** One of the ways of a decision, held for as long as something is done with it. */
const withWay = async <Done>({ tenant }: Site, item: string, id: string, what: (tx: Transaction, way: Way) => Promise<Done>): Promise<Done> => {
  const done = await (await db()).transaction(async (tx) => {
    const [way] = await tx.select().from(ways).where(and(itsWay(tenant, id), eq(ways.item, item))).for('update')
    if (!way) throw new NotDone('gone')
    return what(tx, way)
  })
  wasWritten()
  return done
}

/** Whether it can be left again, or be another: nothing has come of it, or nothing will. */
export const canLeave = ({ does, state, toldAt, says, ended, replaced }: Pick<Way, 'does' | 'state' | 'toldAt' | 'says' | 'ended' | 'replaced'>): boolean =>
  does.what === 'amendment' || replaced ? false : does.what === 'hand' ? ended === null : does.what === 'kept' || toldAt === null || state === 'refused' || says?.state === 'given-up' || says?.state === 'refused'

/**
 * Whether something else can be in it: where nobody was told of it, where what
 * it was is not what was decided any more, and until it is in force or the
 * minutes are approved. The service that has it is told what it is instead, with
 * a higher number. What was voted on as it is stays that.
 */
export const canChange = (way: Way): boolean =>
  (way.does.what === 'setting' || way.does.what === 'service') && !isByVote(way) && !way.further && !way.replaced && (canLeave(way) || way.state === 'chosen' || (!way.isApprovalTold && (way.says?.state === 'waiting' || way.says?.state === 'ready' || way.says?.state === 'done')))

/** Whether two of them do the same thing, whatever is in it. */
export const isAbout = (one: Does, other: Does): boolean => {
  if (one.what === 'setting' && other.what === 'setting') return one.setting.name === other.setting.name
  if (one.what === 'service' && other.what === 'service') return one.action.service === other.action.service && one.action.id === other.action.id
  if (one.what === 'draft' && other.what === 'draft') return one.draft === other.draft
  return one.what === 'kept' && other.what === 'kept'
}

/** What a service does it to: whom or what it asks for, or else the first that it has to have. */
const toWhomOf = ({ action: { asks }, values }: Extract<Does, { what: 'service' }>): unknown => {
  const its = asks.filter(({ kind }) => kind === 'person' || kind === 'position' || kind === 'committee')
  return (its.length > 0 ? its : asks.filter(({ kind, optional }) => kind === 'one-of' && !optional).slice(0, 1)).map(({ name }) => values[name]?.is ?? null)
}
/**
 * Whether only one of two that were decided can be what holds in the end, so
 * that it matters which comes last: another value from the same day on, the
 * same draft, or something else done to the same person.
 */
export const isAboutTheSame = (one: Does, other: Does): boolean => {
  if (one.what === 'setting' && other.what === 'setting') return isAbout(one, other) && (one.begins ?? null) === (other.begins ?? null)
  if (one.what === 'service' && other.what === 'service') return one.action.service === other.action.service && (one.begins ?? null) === (other.begins ?? null) && isSame(toWhomOf(one), toWhomOf(other))
  return one.what === 'draft' && one.draft !== null && isAbout(one, other)
}

/** Whether all that one of them does is something else once the other has, which was decided after it: a service that does another thing to somebody, or was told less, leaves some of it. */
export const isAllIn = (one: Does, later: Does): boolean => one.what !== 'service' || (later.what === 'service' && isAbout(one, later) && Object.keys(one.values).every((name) => name in later.values))

/** Choose what carries a decision out, besides what there is. What was only for want of something better goes. */
export const choose = async (site: Site, who: Who, id: string, does: Does): Promise<string> => {
  const { tenant } = site
  const { held, motion, item } = await forKeepers(site, who, id)
  if (natureOf({ item, motion }, held.meeting) !== 'ways') throw new NotDone('wrong')
  const way = await (await db()).transaction(async (tx) => {
    await tx.select({ code: meetings.code }).from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, item.meeting))).for('update')
    const there = await tx.select().from(ways).where(and(eq(ways.tenant, tenant), eq(ways.item, id)))
    const same = there.find((one) => isSame(one.does, does) && one.state !== 'refused')
    if (same) return same.id
    // There is one who does it by hand; a service that does it does it in their place; and the same with something else in it takes the place of what nobody was told of.
    const goes = (one: Way) => (one.does.what === 'hand' ? one.ended === null && (does.what === 'hand' || does.what === 'service') : !isByVote(one) && canLeave(one) && isAbout(one.does, does))
    const stays = there.find((one) => !goes(one) && isAbout(one.does, does) && !one.further && !one.replaced && one.state !== 'refused' && one.says?.state !== 'given-up')
    if (stays) {
      if (!canChange(stays)) throw new NotDone('is-carried-out')
      await tx.update(ways).set({ does, by: who.sub, state: 'chosen', chair: null, secretary: null, problem: null, attempts: 0, nextAt: null }).where(itsWay(tenant, stays.id))
      return stays.id
    }
    // What a meeting is to correct names it by its id, so the same with something else in it is still that one.
    const itself = does.what === 'hand' ? undefined : there.find((one) => goes(one) && isAbout(one.does, does))
    for (const one of there) if (goes(one) && one !== itself) await tx.delete(ways).where(itsWay(tenant, one.id))
    const anew = { does, by: who.sub, state: 'chosen' as const, nextAt: isToBegin({ does, says: null }) || does.what === 'hand' ? soon() : null }
    if (itself) {
      await tx.update(ways).set({ ...anew, chair: null, secretary: null, problem: null, attempts: 0, told: null, says: null }).where(itsWay(tenant, itself.id))
      return itself.id
    }
    const [made] = await tx
      .insert(ways)
      .values({ tenant, meeting: item.meeting, item: id, ...anew })
      .returning({ id: ways.id })
    return made.id
  })
  wasWritten()
  return way
}

/**
 * What a meeting said is to carry something out instead, as it approved the
 * minutes that have it: `by` is that meeting. Where it said so in words alone,
 * the two look for what that takes. What it no longer says, as the approval was
 * taken back and given again, is as it was.
 */
export const putWaysRight = async ({ tenant }: Pick<Site, 'tenant'>, code: string, corrections: readonly SettledWay[], by: string): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const there = await tx.select().from(ways).where(and(eq(ways.tenant, tenant), eq(ways.meeting, code))).for('update')
    const again = { problem: null, attempts: 0, nextAt: soon() }
    const unsaid = { state: 'chosen' as const, chair: null, secretary: null }
    for (const one of there) {
      const right = corrections.findLast(({ right: { way } }) => way === one.id)?.right
      if (!right) {
        if (one.corrected?.by === by) await tx.update(ways).set({ ...again, ...(one.corrected.isValue ? {} : unsaid), does: one.corrected.was, corrected: null }).where(itsWay(tenant, one.id))
        continue
      }
      const { does, draft } = right
      const was = one.corrected?.by === by ? one.corrected.was : one.does
      if (one.corrected?.by === by && one.corrected.isValue === Boolean(does) && (!does || isSame(one.does, does))) continue
      // That it changes something after all is for somebody to choose, in the place of nothing.
      if (!does && one.does.what === 'kept') await tx.delete(ways).where(itsWay(tenant, one.id))
      else if (does) await tx.update(ways).set({ ...again, state: 'waiting', does, corrected: { by, isValue: true, was }, ...(draft && one.says ? { says: { ...one.says, draft } } : {}) }).where(itsWay(tenant, one.id))
      else await tx.update(ways).set({ ...again, ...unsaid, corrected: { by, isValue: false, was } }).where(itsWay(tenant, one.id))
    }
  })
  wasWritten()
}

/** Whether something decided later can have taken its place: it was told, and is not in force; or it wasn't, as the later one went first. */
export const canBeReplaced = ({ does, toldAt, state, says, replaced, further, problem }: Way): boolean =>
  (problem === LATER_FIRST && !replaced) ||
  ((does.what === 'setting' || does.what === 'draft') && toldAt !== null && state !== 'refused' && !replaced && !further && (says?.state === 'to-write' || says?.state === 'waiting' || says?.state === 'ready'))

/** *It Took Its Place*: nothing of it is carried out any more, and procedure, where it was told, hears that it is as if it had not been adopted. `later` is what did, where somebody said. */
export const takeItsPlace = async (site: Site, who: Who, id: string, way: string, later?: string | null): Promise<void> => {
  await forKeepers(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (was.replaced) return
    if (!canBeReplaced(was)) throw new NotDone('is-carried-out')
    await tx.update(ways).set({ replaced: { by: who.sub, at: new Date().toISOString(), ...(later === undefined ? {} : { later }) }, state: 'waiting', problem: null, attempts: 0, nextAt: soon() }).where(itsWay(site.tenant, way))
  })
}

/** Leave one of them again. */
export const leave = async (site: Site, who: Who, id: string, way: string): Promise<void> => {
  await forKeepers(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (!canLeave(was)) throw new NotDone('over')
    await tx.delete(ways).where(itsWay(site.tenant, way))
  })
}

/** For which of the two somebody can say now that it is what was decided. */
export const canAgree = (who: Who, held: Pick<Held, 'meeting' | 'attendees'>, way: Way, item: Item): RightAs[] => {
  if (!asksForTwo(way) || way.further || way.replaced || way.says?.state === 'to-write' || (way.does.what === 'draft' && !way.says?.draft && way.does.draft === null)) return []
  const right = rightOfWay(way, item)
  if ([right.chair, right.secretary].some((one) => one?.account === who.sub)) return []
  return rightsOf(who, held).filter((as) => right[as] === null)
}

/** *This Is What Was Decided*, as one of the two, of what they looked at. Once both have said it, it goes. */
export const agree = async (site: Site, who: Who, id: string, way: string, as: RightAs, digest: string): Promise<void> => {
  const { held, item } = await decisionHere(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (digestOfWay(was, item) !== digest) throw new NotDone('changed-since')
    if (!canAgree(who, held, was, item).includes(as)) throw new NotDone(rightsOf(who, held).includes(as) ? 'same-person' : 'not-yours')
    const name = held.attendees.find(({ account }) => account === who.sub)?.name ?? null
    const right: Right = { account: who.sub, name, digest, at: new Date().toISOString() }
    const isBoth = isAgreed({ ...was, [as]: right }, item)
    await tx.update(ways).set({ [as]: right, ...(isBoth ? { state: 'waiting' as const, problem: null, attempts: 0, nextAt: soon() } : {}) }).where(itsWay(site.tenant, way))
  })
}

const written: Written = { kind: 'motion', title: null, motion: null, filled: null, about: null, moverName: null, mover: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
/** *It Goes Further*: what it would change is for the next meeting of the same people to vote on, in those very words. */
export const goFurther = async (site: Site, who: Who, id: string, way: string, words: { title: string; motion: string; about: string }): Promise<{ meeting: string }> => {
  const { tenant } = site
  const { held } = await decisionHere(site, who, id)
  if (rightsOf(who, held).length === 0) throw new NotDone('not-yours')
  const [was] = await (await db()).select().from(ways).where(and(itsWay(tenant, way), eq(ways.item, id)))
  if (!was) throw new NotDone('gone')
  const { does, says } = was
  const draft = does.what === 'draft' ? (says?.draft?.name ?? does.draft) : null
  if (was.further || (does.what !== 'setting' && !draft)) throw new NotDone('wrong')
  const next = await nextToAsk(tenant, who, held.meeting)
  if (!next) throw new NotDone('no-next')
  const isAmendment = draft !== null && decidesAmendments(held.meeting.body)
  const beginning: Beginning = 'begins' in does && does.begins ? { begins: { is: does.begins, says: valueInWords({ date: does.begins }, DEFAULT_LANGUAGE) } } : {}
  const tie: Tie | null = does.what === 'setting' ? { what: 'setting', setting: does.setting, value: does.value, ...beginning } : draft && !isAmendment ? { what: 'draft', draft, title: words.title } : null
  const { id: item } = await addItem(site, next.code, who, isAmendment ? { ...written, kind: 'amendment', title: words.title, draft, about: words.about, mover: who.sub } : { ...written, title: words.title, motion: words.motion, about: words.about, mover: who.sub, changes: tie ? [tie] : null })
  await withWay(site, id, way, async (tx) => tx.update(ways).set({ further: { meeting: next.code, item, by: who.sub, at: new Date().toISOString() }, nextAt: null }).where(itsWay(tenant, way)))
  return { meeting: next.code }
}

/** Ask a service that said no once more, as it is. What waited for somebody to look at it, as a later one went first, goes all the same then. */
export const askAgain = async (site: Site, who: Who, id: string, way: string): Promise<void> => {
  await forKeepers(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (was.state !== 'refused' && was.says?.state !== 'refused') return
    await tx.update(ways).set({ state: 'waiting', problem: null, told: null, says: null, attempts: 0, nextAt: soon(), ...(was.problem === LATER_FIRST ? { settled: { why: '', by: who.sub, at: new Date().toISOString() } } : {}) }).where(itsWay(site.tenant, way))
  })
}

/*
 * What somebody does by hand.
 */

/** Whether it is theirs, by what they are here: a committee's is its head's. */
export const isTheirs = ({ sub, seats }: Who, roles: readonly string[], doer: Doer | null): boolean => {
  if (!doer) return false
  if ('person' in doer) return doer.person === sub
  if ('position' in doer) return roles.some((role) => isSameName(role, doer.position))
  return isAmong(seats.chairs, `committee:${doer.committee.id}`)
}

/** Say whose it is to do. */
export const giveTo = async (site: Site, who: Who, id: string, way: string, doer: Doer): Promise<void> => {
  await forKeepers(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (was.does.what !== 'hand' || was.ended) throw new NotDone('over')
    await tx.update(ways).set({ does: { what: 'hand', doer } }).where(itsWay(site.tenant, way))
  })
}

/** *It's Done*, or *It Won't Happen*: by whoever does it, or whoever keeps the meeting. Null takes that back. */
export const end = async (site: Site, who: Who, roles: readonly string[], id: string, way: string, ended: Pick<Ended, 'how' | 'on' | 'why'> | null): Promise<void> => {
  const { held } = await decisionHere(site, who, id)
  await withWay(site, id, way, async (tx, was) => {
    if (was.does.what !== 'hand') throw new NotDone('wrong')
    if (!keeps(who, held.meeting) && !isTheirs(who, roles, was.does.doer)) throw new NotDone('not-yours')
    if (ended && was.says?.against?.length && !was.settled) throw new NotDone('against-first')
    await tx.update(ways).set({ ended: ended && { ...ended, by: who.sub, at: new Date().toISOString() } }).where(itsWay(site.tenant, way))
  })
}

/** What it went against is settled, and how: from then on somebody can do it. */
export const settleAgainst = async (site: Site, who: Who, id: string, way: string, why: string): Promise<void> => {
  await forKeepers(site, who, id)
  await withWay(site, id, way, async (tx) => tx.update(ways).set({ settled: { why, by: who.sub, at: new Date().toISOString() } }).where(itsWay(site.tenant, way)))
}

/*
 * The archive.
 */

export const mayArchive = (who: Who, roles: readonly string[], { held }: { held: Pick<Held, 'meeting'> }, those: readonly Pick<Way, 'does'>[]): boolean => keeps(who, held.meeting) || those.some(({ does }) => does.what === 'hand' && isTheirs(who, roles, does.doer))

/** Put a decision among those that are archived, or have it back among the current ones. */
export const archive = async (site: Site, who: Who, roles: readonly string[], id: string, is: { why: string | null } | null): Promise<void> => {
  const { tenant } = site
  const { held } = await decisionHere(site, who, id)
  const database = await db()
  const those = await database.select({ does: ways.does }).from(ways).where(and(eq(ways.tenant, tenant), eq(ways.item, id)))
  if (!mayArchive(who, roles, { held }, those)) throw new NotDone('not-yours')
  if (is) await database.insert(archivedDecisions).values({ tenant, item: id, by: who.sub, why: is.why }).onConflictDoNothing()
  else await database.delete(archivedDecisions).where(and(eq(archivedDecisions.tenant, tenant), eq(archivedDecisions.item, id)))
}
