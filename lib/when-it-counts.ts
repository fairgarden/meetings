import { decidesAmendments } from './amendments.ts'
import { draftAhead } from './decisions/ahead.ts'
import { isOfBylaws, tiesOf } from './decisions/ties.ts'
import { isToCome } from './kinds.ts'
import { aboutOf } from './live/about.ts'
import { comesOf, everybodyOf } from './live/rules.ts'
import type { HeldTo } from './matters.ts'
import type { Item, Meeting } from './meetings.ts'
import { noticeDueOn } from './planned-ahead.ts'
import { least } from './planning-rules.ts'
import type { Site } from './site.ts'
import { addDays, wallAt } from './times.ts'

/**
 * From when on a vote on something counts, where the documents want everybody
 * to have had its words for some days: a change to the bylaws takes longer than
 * the notice of a meeting does, as a rule. It is said while a meeting is
 * planned, as nothing can be done about it once everybody is there.
 */

export interface Counts {
  /**
   * - `by`: everybody has to have its words by that day.
   * - `late`: that day is over.
   * - `telling`: they are being sent, and not everybody has them yet, as far as procedure knows. All of them have to by that day.
   * - `telling-late`: the same, and that day is over. They can have had them by then all the same: when that was is known later.
   * - `from`: they have them, and a vote counts from that day on, which is after the meeting.
   */
  is: 'by' | 'late' | 'telling' | 'telling-late' | 'from'
  /** On the organization's own calendar. */
  day: string
  /** How many days it takes. 0 where nobody here can say, and a vote waits for all of them to have it. */
  days: number
  /** A draft of procedure's, which sends its words itself. Those of a motion are in the notice of the meeting. */
  isDraft: boolean
  /** Where the draft is in procedure, as far as that could be asked. */
  to?: string
}
/** Whether there is time for it still. */
export const isInTime = ({ is }: Pick<Counts, 'is'>): boolean => is === 'by' || is === 'telling'

const LONGEST = 366
/** For how many days everybody has to have had the words of a change to the bylaws. 0 where a vote on them counts whenever that was, and where the documents can't say. */
export const daysItTakes = async (site: Site, body: string): Promise<number> => {
  const everybody = everybodyOf(body)
  const counts = async (days: number) => {
    const said = await comesOf(site, everybody, { kind: 'main', takes: 'majority', told: true, about: { matters: ['bylaws'], facts: { 'members-told': true, 'voted-as-sent': true, 'change-notice': days } } }, { for: everybody.present, against: 0 })
    return said && !said.unmet
  }
  return (await least(LONGEST, counts)) ?? 0
}

type Planned = Pick<Meeting, 'body' | 'state' | 'startsAt'>
/** The same of one meeting: nothing where a vote there counts whenever everybody has the words. */
const at = (days: number, { startsAt }: Pick<Meeting, 'startsAt'>, timeZone: string, { noticedOn, voteFrom, isTelling, isDraft }: Omit<HeldTo, 'to' | 'unreached'> & Pick<Counts, 'isDraft'>, now: Date): Counts | null => {
  const heldOn = wallAt(startsAt, timeZone).day
  if (noticedOn !== undefined) {
    // Procedure leaves the day out where any does.
    const from = voteFrom ?? (isDraft ? noticedOn : addDays(noticedOn, days))
    return from > heldOn ? { is: 'from', day: from, days, isDraft } : null
  }
  const last = addDays(heldOn, -days)
  const isOver = wallAt(now, timeZone).day > last
  if (isTelling) return { is: isOver ? 'telling-late' : 'telling', day: last, days, isDraft }
  return days === 0 ? null : { is: isOver ? 'late' : 'by', day: last, days, isDraft }
}

/** Of a draft of procedure's, on the agenda or about to be: by what procedure says that a vote on it is held to. */
export const draftCounts = async (site: Site, meeting: Planned, timeZone: string, heldTo: HeldTo | null, now = new Date()): Promise<Counts | null> =>
  // One that is older doesn't say when everybody had the words.
  !heldTo?.to.includes('bylaws') || !decidesAmendments(meeting.body) ? null : at(await daysItTakes(site, meeting.body), meeting, timeZone, { ...heldTo, isDraft: true }, now)

type OnAgenda = Pick<Item, 'draft' | 'heldTo'>
/** A draft on an agenda as procedure has it now, or as it was known last. */
const nowOf = async (site: Site, { draft, heldTo }: OnAgenda): Promise<{ heldTo: HeldTo | null; to?: string }> => {
  const ahead = draft ? await draftAhead(site, draft) : null
  return { heldTo: ahead?.heldTo ?? heldTo, ...(ahead?.editUrl ? { to: ahead.editUrl } : {}) }
}

/** How many members the notice of each draft on the agenda of a meeting to come didn't get to, by the item. That is for whoever keeps the meeting. */
export const unreachedOn = async (site: Site, { meeting, items }: { meeting: Pick<Meeting, 'body' | 'state'>; items: readonly (OnAgenda & Pick<Item, 'id' | 'kind' | 'outcome'>)[] }): Promise<ReadonlyMap<string, number>> => {
  if (!isToCome(meeting.state) || !decidesAmendments(meeting.body)) return new Map()
  const all = await Promise.all(items.filter(({ kind, outcome }) => kind === 'amendment' && outcome === null).map(async (item) => [item.id, (await nowOf(site, item)).heldTo?.unreached ?? 0] as const))
  return new Map(all.filter(([, many]) => many > 0))
}

/** The same of what is on the agenda of a meeting that is still to come, by the item: only those that there is something to say of. */
export const countsOn = async (site: Site, { meeting, timeZone, items }: { meeting: Meeting; timeZone: string; items: readonly Item[] }, now = new Date()): Promise<ReadonlyMap<string, Counts>> => {
  if (!isToCome(meeting.state) || !decidesAmendments(meeting.body)) return new Map()
  const isThere = ({ kind, state, outcome }: Item) => (kind === 'amendment' || kind === 'motion') && outcome === null && (state === 'on' || state === 'asked' || state === 'waits')
  const all = await Promise.all(
    items.filter(isThere).map(async (item) => {
      if (item.kind === 'amendment') {
        const { heldTo, to } = await nowOf(site, item)
        const counts = await draftCounts(site, meeting, timeZone, heldTo, now)
        return [item.id, counts && { ...counts, ...(to ? { to } : {}) }] as const
      }
      const { matters, facts } = aboutOf({ meeting, items: [item] }, { kind: 'main', isItems: true, item: item.id, recommends: null, bylaws: item.bylaws || isOfBylaws(tiesOf(item)), filled: item.filled, template: item.filled?.from ?? null, told: false, words: item.motion, version: null }, timeZone)
      if (!matters.includes('bylaws')) return [item.id, null] as const
      const isSent = facts['voted-as-sent'] === true && meeting.noticedAt !== null
      const counts = at(await daysItTakes(site, meeting.body), meeting, timeZone, { ...(isSent ? { noticedOn: wallAt(meeting.noticedAt!, timeZone).day } : {}), isDraft: false }, now)
      // What the notice of the meeting takes care of, there is nothing to say of.
      return [item.id, counts?.is === 'by' && counts.day >= noticeDueOn(meeting, timeZone) ? null : counts] as const
    })
  )
  return new Map(all.flatMap(([id, counts]) => (counts ? [[id, counts]] : [])))
}
