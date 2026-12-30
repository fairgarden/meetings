import { z } from 'zod'
import { ask } from './asking.ts'
import type { Site } from './site.ts'
import { DAYS } from './times.ts'

/**
 * When people are free, from the members service:
 * `POST /api/v1alpha1/availabilityreviews` there. It says how many of those who
 * are asked about are free at each time of the week, and never who. Where fewer
 * than three of them have said when, it says only that.
 */

const VERSION = 'members.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-availability+jwt'

/** A time of day where the organization is, as it reads on a clock there. `24:00` is where a day ends. */
const Time = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/)
const count = z.number().int().nonnegative()

const AvailabilityReview = z.object({
  apiVersion: z.literal(VERSION),
  kind: z.literal('AvailabilityReview'),
  status: z.object({
    /** How many were asked about who are members. */
    of: count,
    /** How many of them have said when they are free. */
    answered: count,
    /** Each time it could start, with how many are free for all of it. */
    slots: z.array(z.object({ day: z.enum(DAYS), starts: Time, free: count })).default([]),
    /** The best few. */
    suggested: z.array(z.object({ day: z.enum(DAYS), starts: Time, ends: Time, free: count })).default([]),
    /** Why there are no slots: `TooFew` have said; or, next to the last count, this one would tell when somebody is free. */
    reason: z.string().max(60).optional(),
  }),
})
export type Availability = z.infer<typeof AvailabilityReview>['status']

export interface AskedOfTheWeek {
  /** `WorkDay` is of those who are free to volunteer. */
  purpose: 'Meeting' | 'WorkDay'
  accounts: readonly string[]
  /** How long it takes. */
  minutes: number
  /** Between which times of day. */
  from: string
  to: string
}

/** How many are free, and when. Throws as `ask` does. */
export const whenFree = async (site: Site, spec: AskedOfTheWeek): Promise<Availability> =>
  (await ask(site, 'members', { path: 'availabilityreviews', type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'AvailabilityReview', spec }, answer: AvailabilityReview })).status
