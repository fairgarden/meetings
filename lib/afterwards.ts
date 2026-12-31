import { after } from 'next/server'
import { and, eq, lte } from 'drizzle-orm'
import { seeToSteps, stepsAfter } from './after-meeting.ts'
import { forgetUnopened } from './ballots/absentee.ts'
import { sendTellings, tellAfter } from './ballots/telling.ts'
import { isPreview } from './config.ts'
import { db } from './db.ts'
import { decisionsAfter, sendDecisions } from './decisions/telling.ts'
import { sendAfter, sendEmails } from './emails.ts'
import { logError } from './log.ts'
import { keepMailing, mailAfter, sendMailings } from './mailings.ts'
import { now } from './outbox.ts'
import { referralsAfter, seeToReferrals } from './referrals/telling.ts'
import { emails, mailings, referrals, steps, tellings, ways } from './schema.ts'
import { lookAtDrafts, withDrafts } from './sent.ts'
import { resolveSite, siteToDo, type Site } from './site.ts'

/** Once whoever came by has their answer, what is to be sent goes: see `outbox.ts`. */
export const afterwards = (site: Site): void => {
  after(async () => {
    // Whoever finds that some of it can't be sent goes on with what can't wait, beside all the rest.
    const isLeft = await mailAfter(site)
    if (isLeft) after(() => keepMailing(site))
    await sendAfter(site)
    await tellAfter(site)
    await stepsAfter(site)
    await decisionsAfter(site)
    // Before the emails of the next one who comes by: this only writes them.
    await referralsAfter(site)
    await each(forgetUnopened)
  })
}

/** Each by itself: that one can't be sent keeps nothing from the others. */
const each = (what: () => Promise<unknown>): Promise<unknown> => what().catch((error: unknown) => logError('[meetings] what was due could not be done', error))

/** The same on every site there is, as far as anything is due there. */
export const doAllThatIsDue = async (at: Site | undefined): Promise<void> => {
  await each(forgetUnopened)
  const database = await db()
  // Nobody hears from a preview of what was decided.
  for (const [table, tell] of isPreview() ? ([[steps, seeToSteps]] as const) : ([[steps, seeToSteps], [tellings, sendTellings], [ways, sendDecisions], [referrals, seeToReferrals]] as const)) {
    const waiting = await database.selectDistinct({ tenant: table.tenant }).from(table).where(lte(table.nextAt, now))
    for (const { tenant } of waiting) {
      const site = siteToDo(at, tenant)
      if (site) await each(() => tell(site))
    }
  }
  for (const [table, send] of [
    [emails, sendEmails],
    [mailings, sendMailings],
  ] as const) {
    const waiting = await database
      .selectDistinct({ tenant: table.tenant })
      .from(table)
      .where(and(eq(table.preview, isPreview()), lte(table.nextAt, now)))
    for (const { tenant } of waiting) {
      const site = siteToDo(at, tenant)
      if (site) await each(() => send(site))
    }
  }
  if (isPreview()) return
  for (const [tenant, codes] of await withDrafts()) {
    const site = siteToDo(at, tenant)
    if (site) await each(() => lookAtDrafts(site, codes, { isNow: true }))
  }
}

/**
 * `/api/webhooks/due`: that, for a schedule to call now and then, so that
 * nothing waits for somebody to come by. Who asks is nothing to it: it is told
 * nothing, and nothing is done sooner than its time.
 */
export const doWhatIsDue = (request: Request, segment: unknown): Response => {
  const at = resolveSite(segment, request.headers)
  after(() => each(() => doAllThatIsDue(at)))
  return new Response(null, { status: 202 })
}
