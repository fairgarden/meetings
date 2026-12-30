import { z } from 'zod'
import { ask } from './asking.ts'
import { getConfig } from './config.ts'
import type { Site } from './site.ts'
import { isDay } from './times.ts'

/**
 * Who holds which position, from the id service, which keeps that:
 * `POST /api/v1alpha1/positionreviews` there. A meeting elects somebody to one,
 * and it is told of that: nobody is given a position here.
 */

const VERSION = 'id.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-position+jwt'

const Day = z.string().refine(isDay).nullish().catch(null)
const Holder = z.object({
  account: z.string().min(1).max(255),
  position: z.object({ id: z.string().min(1).max(100), title: z.string().trim().min(1).max(200) }),
  /** From which day, and until when their term is. They hold it until somebody else does. */
  from: Day,
  until: Day,
})
export type Holder = z.infer<typeof Holder>

const PositionReview = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('PositionReview'), status: z.object({ holders: z.array(Holder).max(5000) }) })

/** Everybody who holds one, or what these people hold. Throws as `ask` does. */
export const holdersOf = async (site: Site, accounts?: readonly string[]): Promise<Holder[]> =>
  (
    await ask(site, 'id', {
      path: 'positionreviews',
      type: TOKEN_TYPE,
      subject: getConfig().clientId,
      body: { apiVersion: VERSION, kind: 'PositionReview', spec: accounts ? { accounts } : {} },
      answer: PositionReview,
    })
  ).status.holders
