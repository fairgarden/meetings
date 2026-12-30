import { z } from 'zod'
import { ask, CouldNotAsk, SaidNo } from '../asking.ts'
import type { LanguageTag } from '../languages.ts'
import { logError } from '../log.ts'
import { serviceUrl } from '../services.ts'
import type { Site } from '../site.ts'
import { DECISION_KINDS, DOING, type Doing, type Given, type ServiceAction, type WaySays } from './kinds.ts'

/**
 * What another service of the site can do for a meeting, and that one decided
 * it: `GET /api/v1alpha1/meetingactions` and `POST …/meetingresults` there. The
 * service itself decides whether it does it, by the documents in force, and
 * says why not. Only the services this site is set up with are asked: nobody
 * types in where one is.
 */

const versionOf = (service: Doing) => `${service}.fairgarden.org/v1alpha1`
const TOKEN_TYPE = 'fg-action+jwt'
const Words = z.string().trim().min(1).max(500)

const Asked = z.object({
  name: z.string().min(1).max(200),
  kind: z.enum(['person', 'position', 'committee', 'amount', 'date', 'words', 'one-of']),
  title: Words,
  help: Words.nullish().catch(null),
  unit: Words.nullish().catch(null),
  options: z.array(z.object({ value: z.string().min(1), title: Words })).max(2000).nullish(),
  optional: z.boolean().nullish(),
})
const Action = z.object({
  id: z.string().min(1).max(200),
  title: Words,
  undo: z.boolean().default(false),
  for: z.enum(DECISION_KINDS).nullish().catch(null),
  asks: z.array(Asked).max(100),
})
// One that asks for something of a kind that is new since is left out, and the others are there.
const ActionList = z.object({ kind: z.literal('MeetingActionList'), items: z.array(z.unknown()).max(500) })

const askOne = async (site: Site, service: Doing, body: string, locale: LanguageTag): Promise<ServiceAction[]> =>
  (await ask(site, service, { path: 'meetingactions', type: TOKEN_TYPE, claims: { body }, locale, answer: ActionList })).items.flatMap((one): ServiceAction[] => {
    const read = Action.safeParse(one)
    if (!read.success) return []
    const { for: kind, asks, ...rest } = read.data
    return [
      {
        service,
        ...rest,
        ...(kind ? { for: kind } : {}),
        asks: asks.map(({ help, unit, options, optional, ...asked }) => ({ ...asked, ...(help ? { help } : {}), ...(unit ? { unit } : {}), ...(options ? { options } : {}), ...(optional ? { optional } : {}) })),
      },
    ]
  })

export interface ActionsThere {
  actions: ServiceAction[]
  /** One of the services could not be asked just now, so there may be more. */
  isUnread: boolean
}
/** Everything that a meeting of a body can have done. A service that isn't there, or has no such list, offers nothing. */
export const actionsOf = async (site: Site, body: string, locale: LanguageTag): Promise<ActionsThere> => {
  const all = await Promise.all(
    DOING.map(async (service): Promise<ActionsThere> => {
      if (!serviceUrl(site, service)) return { actions: [], isUnread: false }
      try {
        return { actions: await askOne(site, service, body, locale), isUnread: false }
      } catch (error) {
        if (error instanceof SaidNo) return { actions: [], isUnread: false }
        if (!(error instanceof CouldNotAsk)) throw error
        logError('[meetings] what can be done for a meeting could not be asked', error)
        return { actions: [], isUnread: true }
      }
    })
  )
  return { actions: all.flatMap(({ actions }) => actions), isUnread: all.some(({ isUnread }) => isUnread) }
}

export interface ActionSpec {
  uid: string
  revision: number
  meeting: { body: string; name: string; heldOn: string; url: string }
  action: string
  /** Nothing where it was not decided after all: what was done is put back then. */
  values?: Record<string, Given>
  vote?: { for: number; against: number; present: number; entitled: number }
  /** The minutes are, so it stands. */
  approved: boolean
}
const Result = z.object({
  kind: z.literal('MeetingResult'),
  status: z.object({
    state: z.enum(['Done', 'Waiting', 'Refused']),
    reason: z.string().max(100).nullish(),
    message: z.string().trim().max(5000).nullish(),
    by: z.array(z.object({ title: Words })).max(100).nullish().catch(null),
  }),
})
const STATE = { Done: 'done', Waiting: 'waiting', Refused: 'refused' } as const

/** Have it done, and read what came of it: that it doesn't do it is an answer too. Throws as `ask` does. */
export const haveDone = async (site: Site, service: Doing, spec: ActionSpec, locale: LanguageTag): Promise<WaySays> => {
  const { status } = await ask(site, service, { path: 'meetingresults', type: TOKEN_TYPE, subject: spec.uid, locale, body: { apiVersion: versionOf(service), kind: 'MeetingResult', spec }, answer: Result, patienceMs: 15_000 })
  return { state: STATE[status.state], ...(status.message ? { missing: [status.message] } : {}), ...(status.reason ? { reason: status.reason } : {}) }
}
