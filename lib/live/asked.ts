import { z } from 'zod'
import { answer, API_VERSION, failure, requestOf, wrongWith } from '../api.ts'
import { isCode } from '../code.ts'
import { isId } from '../ids.ts'
import { NotDone, whoIs } from '../meetings.ts'
import { standingOf } from '../people.ts'
import { may, type Who } from '../rights.ts'
import { currentSession } from '../session.ts'
import { resolveSite, type Site } from '../site.ts'
import { countedAt, presentAt } from './comes.ts'
import { heldAt, takeNotes, takeSummary } from './holding.ts'

/**
 * What a page asks for while somebody types, beside the actions its buttons
 * are for: those are sent one after another, so one of these that never has an
 * answer would hold up every button there is.
 */

/** As much as a box holds. */
const MOST = 60_000
const none = () => failure(404, 'NotFound', 'There is no such thing, or it is not for you to change.')

const whoAsks = async (request: Request, segment: string): Promise<{ site: Site; who: Who } | Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return none()
  const session = await currentSession(site)
  if (!session) return failure(401, 'Unauthorized', 'Sign in again.')
  return { site, who: await whoIs(site, await standingOf(site.tenant, session.sub)) }
}

/** What is sent of a box: what was there as somebody began to type, and what is there now. */
export const WordsSpec = z.object({ from: z.string(), to: z.string() })
const Words = requestOf('Words', WordsSpec)

const TAKES = { notes: takeNotes, summary: takeSummary } as const
/** What somebody typed about an item, as they go: for the minutes, or what these say of it. Answers with all that is there by then. */
export const takeWordsTyped = async (request: Request, { tenant, code, item, words }: { tenant: string; code: string; item: string; words: string }): Promise<Response> => {
  const site = resolveSite(tenant, request.headers)
  if (!site || !isCode(code) || !isId(item) || !Object.hasOwn(TAKES, words)) return none()
  // Only a page of this site sends it.
  if (request.headers.get('origin') !== new URL(site.url).origin) return failure(403, 'Forbidden', 'Only a page of this site can change that.')
  const asked = await whoAsks(request, tenant)
  if (asked instanceof Response) return asked
  const read = Words.safeParse(await request.json().catch(() => null))
  if (!read.success) return failure(400, 'BadRequest', wrongWith(read.error))
  const { from, to } = read.data.spec
  try {
    const text = await TAKES[words as keyof typeof TAKES](asked.site, code, asked.who, item, { from: from.slice(0, MOST), to: to.slice(0, MOST) })
    return answer({ apiVersion: API_VERSION, kind: 'Words', metadata: { name: item }, status: { text } })
  } catch (error) {
    if (error instanceof NotDone) return failure(409, 'Conflict', 'That can’t be changed any more.')
    throw error
  }
}

/** What a count comes to, as it is typed, or that nobody can have counted so many. For whoever keeps the meeting. */
export const answerCount = async (request: Request, { tenant, code, motion }: { tenant: string; code: string; motion: string }): Promise<Response> => {
  if (!isCode(code) || !isId(motion)) return none()
  const asked = await whoAsks(request, tenant)
  if (asked instanceof Response) return asked
  const held = await heldAt(asked.site.tenant, code)
  const its = held?.motions.find(({ id }) => id === motion)
  if (!held || !its || !may('keep', asked.who, held.meeting)) return none()
  const { searchParams } = new URL(request.url)
  const [yes, no] = ['for', 'against'].map((name) => (/^\d{1,4}$/.test(searchParams.get(name) ?? '') ? Number(searchParams.get(name)) : undefined))
  if (yes === undefined || no === undefined) return failure(400, 'BadRequest', 'Say how many are for it, and how many against it.')
  const tooMany = yes + no > presentAt(held).present
  const comes = tooMany ? null : ((await countedAt(asked, held, its, { for: yes, against: no })) ?? null)
  return answer({ apiVersion: API_VERSION, kind: 'Count', metadata: { name: motion }, status: { tooMany, comes } })
}
