import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm'
import { tellByItself } from './ballots/telling.ts'
import { isPreview } from './config.ts'
import { db, type Transaction } from './db.ts'
import { settle } from './decisions/carrying.ts'
import { remindOfLeft } from './decisions/left.ts'
import { writeTo } from './emails.ts'
import { AFTER_STEPS, type AfterStep } from './kinds.ts'
import { logError } from './log.ts'
import { meetingAt, type Meeting } from './meetings.ts'
import { remindOfMinutes } from './minutes/due.ts'
import { carryRight } from './minutes/putting-right.ts'
import { carryOn } from './next-agenda.ts'
import { inSeconds, laterEachTime, lookingFor, now } from './outbox.ts'
import { reportBack } from './referrals/reporting.ts'
import { sendToCommittees } from './referrals/sending.ts'
import { meetings, steps } from './schema.ts'
import { siteToDo, type Site } from './site.ts'

/**
 * What a meeting that is over left for others: the next one has what it did not
 * get to, a committee what it was sent, and whoever asked that something what
 * it said; what was decided is carried out, and its minutes are to be written.
 * The same again where its record was put right.
 *
 * Each step is by itself. That one can't be done keeps nothing from the others:
 * which are still to be done is written down with the meeting's end, and those
 * are tried again later, less and less often.
 */

type Step = (site: Site, code: string, by: string) => Promise<void>
const whileOver =
  (how: (site: Site, meeting: Meeting) => Promise<void>): Step =>
  async (site, code) => {
    const meeting = await meetingAt(site.tenant, code)
    if (meeting?.state === 'adjourned') await how(site, meeting)
  }

const STEPS: Record<AfterStep, Step> = {
  'next-agenda': (...what) => carryOn(...what),
  committees: (...what) => sendToCommittees(...what),
  reports: (...what) => reportBack(...what),
  elected: (site, code) => tellByItself(site, code),
  decided: (site, code) => settle(site, code),
  approved: (...what) => carryRight(...what),
  minutes: whileOver((...what) => remindOfMinutes(...what)),
  left: whileOver((...what) => remindOfLeft(...what)),
}
/** Those that go on from what its record says, wherever that is put right. */
export const OF_RECORD = ['next-agenda', 'committees', 'reports', 'elected', 'decided'] as const satisfies readonly AfterStep[]

/** Whoever ended the meeting is doing them just now: nobody else does for as long as that can take. */
const TAKES_S = 5 * 60
/** Once one has failed so often, over some hours, somebody is told. */
const TOLD_AFTER = 6

const ofMeeting = (tenant: string, code: string) => and(eq(steps.tenant, tenant), eq(steps.meeting, code))
const thisStep = (tenant: string, code: string, step: AfterStep) => and(ofMeeting(tenant, code), eq(steps.step, step))

/** In the transaction in which that comes about: these are to be done, whatever happens next. */
export const toBeDone = async (tx: Transaction, { tenant, code }: Pick<Meeting, 'tenant' | 'code'>, by: string, which: readonly AfterStep[] = AFTER_STEPS): Promise<void> => {
  const again = { by, attempts: 0, nextAt: inSeconds(TAKES_S) }
  for (const step of which) await tx.insert(steps).values({ tenant, meeting: code, step, ...again }).onConflictDoUpdate({ target: [steps.tenant, steps.meeting, steps.step], set: again })
}

/** It could not be done just now. Whoever ran the meeting hears of it once it has gone on like that, and once of all of them. */
const notDone = async (tenant: string, code: string, step: AfterStep, by: string): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const [meeting] = await tx.select().from(meetings).where(and(eq(meetings.tenant, tenant), eq(meetings.code, code))).for('update')
    if (!meeting) return
    await tx
      .insert(steps)
      .values({ tenant, meeting: code, step, by, attempts: 1, nextAt: laterEachTime(sql`0`) })
      .onConflictDoUpdate({ target: [steps.tenant, steps.meeting, steps.step], set: { attempts: sql`${steps.attempts} + 1`, nextAt: laterEachTime(steps.attempts) } })
    const all = await tx.select().from(steps).where(ofMeeting(tenant, code))
    if (all.find((one) => one.step === step)?.attempts !== TOLD_AFTER || all.some((one) => one.step !== step && one.attempts >= TOLD_AFTER)) return
    await writeTo(tx, tenant, [...new Set([meeting.chair, meeting.secretary])].flatMap((sub) => (sub ? [{ sub, about: { what: 'steps-left', code } }] : [])))
  })

/** Do these, one after the other, and all of them whatever becomes of any. It never throws. */
export const doSteps = async (site: Site, code: string, by: string, which: readonly AfterStep[] = AFTER_STEPS): Promise<void> => {
  for (const step of which) {
    try {
      await STEPS[step](site, code, by)
      await (await db()).delete(steps).where(thisStep(site.tenant, code, step))
    } catch (error) {
      logError(`[meetings] what comes after a meeting could not be done yet: ${step}`, error)
      await notDone(site.tenant, code, step, by).catch((problem: unknown) => logError('[meetings] what is still to be done could not be written down', problem))
    }
  }
}

const looking = lookingFor('steps')
/** What is still to be done of the meetings of this deployment, whose time has come. Where one is held again it is all done once more as that ends. */
const take = async (tenant: string) =>
  (await db()).transaction(async (tx) => {
    const due = await tx
      .select({ step: steps, state: meetings.state })
      .from(steps)
      .innerJoin(meetings, and(eq(meetings.tenant, steps.tenant), eq(meetings.code, steps.meeting)))
      .where(and(eq(steps.tenant, tenant), eq(meetings.preview, isPreview()), lte(steps.nextAt, now)))
      .orderBy(asc(steps.nextAt))
      .limit(50)
      .for('update', { of: steps, skipLocked: true })
    for (const { step: { meeting, step }, state } of due) await (state === 'adjourned' ? tx.update(steps).set({ nextAt: inSeconds(TAKES_S) }).where(thisStep(tenant, meeting, step)) : tx.delete(steps).where(thisStep(tenant, meeting, step)))
    return due.flatMap(({ step, state }) => (state === 'adjourned' ? [step] : []))
  })
export const seeToSteps = async (of: Site): Promise<void> => {
  const site = siteToDo(of, of.tenant)
  if (!site) return
  const due = await take(site.tenant)
  for (const code of new Set(due.map(({ meeting }) => meeting))) {
    const those = due.filter(({ meeting }) => meeting === code)
    await doSteps(site, code, those[0].by, AFTER_STEPS.filter((step) => those.some((one) => one.step === step)))
  }
}
/** The same as somebody comes by, once they have their answer. It never throws. */
export const stepsAfter = async (site: Site): Promise<void> => {
  if (!looking.isTime(site.tenant)) return
  await seeToSteps(site).catch((error: unknown) => logError('[meetings] what comes after a meeting could not be seen to', error))
}
/** Which of them have failed, for whoever is told so. */
export const stepsLeft = async (tenant: string, code: string): Promise<AfterStep[]> => {
  const those = await (await db()).select({ step: steps.step }).from(steps).where(and(ofMeeting(tenant, code), inArray(steps.step, [...AFTER_STEPS]), sql`${steps.attempts} > 1`))
  return AFTER_STEPS.filter((step) => those.some((one) => one.step === step))
}
