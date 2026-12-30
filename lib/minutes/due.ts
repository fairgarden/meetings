import { z } from 'zod'
import { db } from '../db.ts'
import { takeBackEmails, writeTo } from '../emails.ts'
import { timeZoneOf, type Meeting } from '../meetings.ts'
import { termsIn } from '../planning-rules.ts'
import { askRules } from '../policy.ts'
import type { Site } from '../site.ts'
import { addDays, instantAt, wallAt } from '../times.ts'

/**
 * What the organization's documents say of its minutes: how soon a draft of
 * them goes out, when whoever writes them is reminded, and whether they say by
 * name who was there. Where they say nothing nobody is late, and nobody is
 * reminded.
 */

const MOST_DAYS = 365
const days = z.coerce.number().int().min(0).max(MOST_DAYS).nullable().catch(null)
const MinutesTerms = z.object({ 'draft-due': days, remind: days, 'list-names': z.boolean().catch(false) })

export interface MinutesRules {
  /** How many days after the meeting. */
  due: number | null
  /** How many days before that. */
  remind: number | null
  listNames: boolean
}

export const minutesRules = async (site: Site): Promise<MinutesRules> => {
  const terms = termsIn(await askRules(site, 'minutes', {}, { purpose: 'Show' }), MinutesTerms)
  return { due: terms?.['draft-due'] ?? null, remind: terms?.remind ?? null, listNames: terms?.['list-names'] ?? false }
}

/** The day by which a draft of them is to be sent. */
export const minutesDueOn = ({ startsAt, startedAt }: Pick<Meeting, 'startsAt' | 'startedAt'>, due: number, timeZone: string): string => addDays(wallAt(startedAt ?? startsAt, timeZone).day, due)

/** When whoever writes them is reminded, on a clock there. */
const IN_THE_MORNING = '09:00'
/** After they were due it is once a week, for as long as that is of use. */
const WEEKS_AFTER = 8

/** On which days: some before they are due, on the day, and each week after. */
export const remindedOn = (dueOn: string, remind: number | null): string[] => [...(remind ? [addDays(dueOn, -remind)] : []), dueOn, ...Array.from({ length: WEEKS_AFTER }, (_, nth) => addDays(dueOn, 7 * (nth + 1)))]

/** Once a meeting is over: whoever ran it and whoever kept its minutes are reminded of them. Each of those emails says nothing where the draft was sent by then. */
export const remindOfMinutes = async (site: Site, { code, startsAt, startedAt, chair, secretary }: Pick<Meeting, 'code' | 'startsAt' | 'startedAt' | 'chair' | 'secretary'>, now = new Date()): Promise<void> => {
  const { tenant } = site
  const [{ due, remind }, timeZone] = await Promise.all([minutesRules(site), timeZoneOf(tenant)])
  const zone = timeZone ?? 'UTC'
  const times = due === null ? [] : remindedOn(minutesDueOn({ startsAt, startedAt }, due, zone), remind).map((day) => instantAt({ day, time: IN_THE_MORNING }, zone)).filter((at) => at > now)
  const whom = [...new Set([chair, secretary])].filter((sub) => sub !== null)
  await (await db()).transaction(async (tx) => {
    // It can have been ended before, and gone on with.
    await takeBackEmails(tx, tenant, 'minutes-due', code)
    await writeTo(tx, tenant, times.flatMap((at) => whom.map((sub) => ({ sub, at, about: { what: 'minutes-due', code } }))))
  })
}
