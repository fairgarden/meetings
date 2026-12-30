import { and, asc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { named } from '../agenda.ts'
import { amendmentAt, decidesAmendments, heldToOf, type Amendment } from '../amendments.ts'
import { ifAtAll } from '../asking.ts'
import { isBodyRef } from '../bodies.ts'
import type { Did } from '../changes.ts'
import { isPreview } from '../config.ts'
import { db, type Transaction } from '../db.ts'
import { writeTo } from '../emails.ts'
import { isToCome, type Approval, type Outcome } from '../kinds.ts'
import { logError } from '../log.ts'
import type { Item, Meeting } from '../meetings.ts'
import { isApproved } from '../minutes/approving.ts'
import { changeAgenda } from '../on-agenda.ts'
import { inSeconds, laterEachTime, lookingFor, now } from '../outbox.ts'
import { isAgendaOpen } from '../rights.ts'
import { isSame } from '../same.ts'
import { items, meetings, referrals, settings } from '../schema.ts'
import type { Site } from '../site.ts'
import { endOf } from '../waiting-notice.ts'
import { closesOn, isOpen, thisOne, type Referral } from './linking.ts'
import { letGoOf, putWithThem, takeFromThem } from './sending.ts'

/**
 * A draft of the documents goes on the members' agenda once the committee has
 * approved it that looks after what it changes. Whose approval that is, and
 * whether it is there, is for procedure to say, where they give it: it is asked
 * now and then, for as long as the meeting is ahead. All of this is for the
 * agenda alone. What the members take up at their meeting waits for nobody.
 */

/** How often procedure is asked again: whoever approves a draft doesn't wait for the agenda to have it. */
const ASKED_EVERY_S = 15 * 60
export const askedAgain = () => (isPreview() ? null : inSeconds(ASKED_EVERY_S))

/** Whether a draft that is added now waits for somebody's approval first. */
export const hasToWait = (meeting: Pick<Meeting, 'body' | 'state' | 'agendaClosesAt' | 'noticeGoesAt'>, approvals: readonly Approval[] | null | undefined, at: Date): boolean => decidesAmendments(meeting.body) && isAgendaOpen(meeting, at) && (approvals ?? []).some(({ met }) => !met)

/** What a committee is called without the word before it: a sentence has its own. */
const bare = (name: string) => name.replace(/^the\s+/i, '')
const isThis = (one: Pick<Referral, 'body'>, { from }: Approval) => one.body === from
/** They have approved it: that is all there is to say of a draft. */
const APPROVED = { recommends: { what: 'adopt' as const }, report: null }

/** Whoever is to approve it has it on their own agenda, and is told. Of those who have, nothing is asked. Gives back the codes of those of their meetings whose notice was taken back by that. */
export const askApprovals = async (tx: Transaction, meeting: Meeting, item: Pick<Item, 'id' | 'approvals'>, by: string, timeZone: string): Promise<string[]> => {
  const { tenant, code } = meeting
  const its = and(eq(referrals.tenant, tenant), eq(referrals.item, item.id), eq(referrals.what, 'approval'))
  const there = await tx.select().from(referrals).where(its)
  const taken: string[] = []
  for (const one of there) if (!one.endedAt && !item.approvals?.some((approval) => isThis(one, approval))) taken.push(...(await letGoOf(tx, one, by, { isBack: true })))
  for (const approval of item.approvals ?? []) {
    if (!isBodyRef(approval.from)) continue
    const was = there.find((one) => isThis(one, approval))
    const [says, day] = [approval.met ? APPROVED : null, closesOn(meeting, timeZone)]
    if (was && !was.endedAt && (was.says !== null) === approval.met) continue
    // Told again where it is asked for again, but where they never heard that it was not.
    const now_ = { says, by: day, waits: null, endedAt: null, toldAt: was?.endedAt && was.nextAt ? was.toldAt : null, remindedAt: null, nextAt: isPreview() ? null : now }
    const [one] = was ? await tx.update(referrals).set(now_).where(thisOne(was)).returning() : await tx.insert(referrals).values({ tenant, what: 'approval', meeting: code, item: item.id, name: bare(approval.name), body: approval.from, words: null, ...now_ }).returning()
    if (approval.met) {
      // It is open all the same: they are asked again as soon as the draft reads otherwise.
      taken.push(...(await takeFromThem(tx, one, by)))
      await tx.update(referrals).set({ nextAt: askedAgain() }).where(thisOne(one))
    } else taken.push(...(await putWithThem(tx, one, by)))
  }
  return taken
}

/** It was set aside, or taken back: whoever is to approve it is asked no more, as soon as somebody looks. */
export const lookSoon = async (tx: Transaction, { tenant, id, approvals }: Pick<Item, 'tenant' | 'id' | 'approvals'>): Promise<void> => {
  if (approvals && !isPreview()) await tx.update(referrals).set({ nextAt: now }).where(and(eq(referrals.tenant, tenant), eq(referrals.item, id), eq(referrals.what, 'approval'), isOpen))
}

/** The meeting had it: whatever it did with it is its own, and is not for a committee to approve first any more. */
const isOver = (outcome: Outcome | null) => outcome !== null && outcome !== 'unreached'

/** What procedure says of one by now is so on the agenda: it goes on it once everybody has approved it, and off it where its words are others before anybody was sent them. Afterwards it stays, and says so. */
const noted = async (site: Site, { by, ...which }: { meeting: string; item: string; by: string }, amendment: Amendment | undefined): Promise<void> => {
  const { tenant } = site
  const takenBack = await (await db()).transaction(async (tx) => {
    const taken: string[] = []
    const change = async (to: Meeting, timeZone: string): Promise<Did[]> => {
      const [item] = await tx.select().from(items).where(and(eq(items.tenant, tenant), eq(items.id, which.item)))
      if (!item) return []
      const isThere = item.state === 'on' || item.state === 'waits' || item.state === 'asked'
      const open = await tx.select().from(referrals).where(and(eq(referrals.tenant, tenant), eq(referrals.item, item.id), eq(referrals.what, 'approval'), isOpen))
      if (!isThere || (to.state === 'adjourned' && item.state === 'on' && isOver(item.outcome))) {
        for (const one of open) taken.push(...(await letGoOf(tx, one, item.askedBy, { isBack: !isThere })))
        return []
      }
      if (!amendment) return []
      const was = item.approvals ?? []
      const approvals = amendment.approvals.map((one): Approval => {
        const before = was.find(({ from }) => from === one.from)
        return { ...one, ...(!one.met && (before?.met || before?.was) ? { was: true as const } : {}) }
      })
      const at = new Date()
      const isMet = approvals.every(({ met }) => met)
      const isAhead = isToCome(to.state)
      const state = !isAhead ? item.state : item.state === 'waits' && isMet ? (isAgendaOpen(to, at) ? 'on' : 'asked') : item.state === 'on' && to.state === 'planned' && hasToWait(to, approvals, at) ? 'waits' : item.state
      const now_ = { approvals, wordForWord: amendment.wordForWord ?? null, heldTo: heldToOf(amendment), state } as const
      // Nothing changes in minutes that are approved: the next meeting has it as it is by then.
      if (!isSame(now_, { approvals: item.approvals, wordForWord: item.wordForWord, heldTo: item.heldTo, state: item.state }) && !(await isApproved(tx, tenant, to.code))) await tx.update(items).set(now_).where(and(eq(items.tenant, tenant), eq(items.id, item.id)))
      taken.push(...(await askApprovals(tx, to, { id: item.id, approvals }, item.askedBy, timeZone)))
      return state === item.state ? [] : [{ what: state === 'waits' ? 'item-waits' : 'item-approved', detail: named(item) }]
    }
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, which.meeting)))
    if (!meeting) return []
    if (isToCome(meeting.state)) {
      const code = await changeAgenda(tx, meeting, by, change)
      if (code) taken.push(code)
    } else {
      const [{ timeZone }] = await tx.select({ timeZone: settings.timeZone }).from(settings).where(eq(settings.tenant, tenant))
      await change(meeting, timeZone)
    }
    return taken
  })
  for (const one of new Set(takenBack)) await endOf(site, one)
}

/** Ask procedure about each draft that somebody's approval is, or was, asked for: those whose time has come, or all of one meeting. */
export const seeToApprovals = async (site: Site, { of }: { of?: string } = {}): Promise<void> => {
  const { tenant } = site
  const database = await db()
  const due = await database
    .selectDistinct({ meeting: referrals.meeting, item: referrals.item, draft: items.draft, by: items.askedBy })
    .from(referrals)
    .innerJoin(items, and(eq(items.tenant, referrals.tenant), eq(items.id, referrals.item)))
    .where(and(eq(referrals.tenant, tenant), eq(referrals.what, 'approval'), isOpen, of === undefined ? lte(referrals.nextAt, now) : eq(referrals.meeting, of)))
  for (const { draft, ...which } of due) {
    const its = and(eq(referrals.tenant, tenant), eq(referrals.item, which.item), eq(referrals.what, 'approval'), isOpen)
    // Each by itself: one that can't be seen to keeps nothing from the others.
    try {
      await noted(site, which, draft ? await ifAtAll(amendmentAt(site, draft)) : undefined)
      await sayClosed(tenant, which.item)
      await database.update(referrals).set({ nextAt: askedAgain(), attempts: 0 }).where(and(its, isNotNull(referrals.toldAt)))
    } catch (error) {
      logError('[meetings] the approval of a draft could not be seen to', error)
      await database.update(referrals).set({ nextAt: laterEachTime(referrals.attempts), attempts: sql`${referrals.attempts} + 1` }).where(its)
    }
  }
}

const looking = lookingFor('approvals')
/** The same for one meeting, for whoever looks at it: nobody waits for it, and the next one has it as it is. */
export const approvalsAfter = async (site: Site, { code, items: its }: { code: string; items: readonly Pick<Item, 'state' | 'approvals'>[] }): Promise<void> => {
  if (isPreview() || !its.some(({ state, approvals }) => state === 'waits' || (state === 'on' && approvals)) || !looking.isTime(`${site.tenant} ${code}`)) return
  await seeToApprovals(site, { of: code })
}

/** The agenda closed, or everybody has it, without one that was to be approved first: whoever added it is told, once. It is asked for the next one. */
const sayClosed = async (tenant: string, item: string): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const [found] = await tx.select({ item: items, meeting: meetings }).from(items).innerJoin(meetings, and(eq(meetings.tenant, items.tenant), eq(meetings.code, items.meeting))).where(and(eq(items.tenant, tenant), eq(items.id, item))).for('update', { of: items })
    if (!found || found.item.state !== 'waits' || isAgendaOpen(found.meeting, new Date())) return
    const its = and(eq(referrals.tenant, tenant), eq(referrals.item, item), eq(referrals.what, 'approval'), isOpen, isNull(referrals.says))
    const missing = await tx.select().from(referrals).where(its).orderBy(asc(referrals.createdAt))
    if (missing.length === 0 || missing.every(({ waits }) => waits === 'closed')) return
    await tx.update(referrals).set({ waits: 'closed' }).where(its)
    if (isToCome(found.meeting.state)) await writeTo(tx, tenant, [{ sub: found.item.askedBy, about: { what: 'not-approved', code: found.meeting.code, item } }])
  })
