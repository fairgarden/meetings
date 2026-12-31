import { z } from 'zod'
import { ask } from './asking.ts'
import type { BodyRef } from './bodies.ts'
import type { Site } from './site.ts'

/**
 * Who is on a body, from the members service: `POST /api/v1alpha1/rosterreviews`
 * there. It tells of members alone, and only what a meeting needs: what to call
 * them, what they do, and whether they vote. No address, and of whoever is
 * suspended only how many they are.
 */

const VERSION = 'members.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-roster+jwt'

const Person = z.object({
  /** Their account, as the id service signs them in. */
  account: z.string().min(1).max(255),
  /** The name they show others; null for one who gave none, whom a page calls a member. */
  name: z.string().trim().min(1).max(200).nullable(),
  positions: z.array(z.string().trim().min(1).max(200)),
  /** Whether they chair this body. */
  chairs: z.boolean(),
  /** Whether they keep its minutes. */
  keepsMinutes: z.boolean(),
  /** Whether they vote there. */
  votes: z.boolean(),
})
export type RosterPerson = z.infer<typeof Person>

const RosterReview = z.object({
  apiVersion: z.literal(VERSION),
  kind: z.literal('RosterReview'),
  status: z.object({
    people: z.array(Person).max(20_000),
    /** How many are on it who have no account, and so are nobody anything can be sent to. */
    withoutAccount: z.number().int().nonnegative().optional(),
    /** Of the members, how many are suspended: they are members, and none of `people`. Not there where the members service can't say it yet. */
    suspended: z.number().int().nonnegative().optional(),
  }),
})
export type Roster = z.infer<typeof RosterReview>['status']

/** Everybody on a body, as the members service has it now. Throws as `ask` does. */
export const rosterOf = async (site: Site, body: BodyRef): Promise<Roster> =>
  (await ask(site, 'members', { path: 'rosterreviews', type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'RosterReview', spec: { body } }, answer: RosterReview })).status
