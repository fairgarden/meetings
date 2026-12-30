import { createsCommittees, electsAnybody, fillsOf, isPositionOf, type Whose } from './ballots/whose.ts'
import { bodiesOf, isBodyRef, isSameBody, nameOfBody, type Body } from './bodies.ts'
import { lineIn, numberIn, wordsIn } from './form-fields.ts'
import type { Effect, Named } from './kinds.ts'
import type { Attendee } from './meetings.ts'
import { personCalled, type Named as Person } from './naming.ts'
import { positionsAsRead } from './planning-rules.ts'
import type { Site } from './site.ts'

/** What somebody writes of something for an agenda, as a form posts it. What is wrong is a word for each box, which the page has a sentence for. */

/** How many characters each box takes. */
export const MOST = { title: 160, motion: 2_000, about: 20_000, report: 60_000, name: 120, note: 500, address: 2_000 }
/** The longest anything is planned to take, in minutes. */
const LONGEST = 600

export type Wrong = Record<string, string>

type Moved = { mover: string | null; moverName: string | null }
const same = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0
/** Whose motion it is: somebody on the meeting's list by their name there, or a name on its own. Undefined where nothing was typed. */
export const moverIn = (form: FormData, attendees: readonly Pick<Attendee, 'account' | 'name'>[]): Moved | undefined => {
  const typed = lineIn(form, 'mover', MOST.name)
  if (!typed) return undefined
  const found = attendees.filter(({ name }) => name !== null && same(name, typed))
  // Of two with the same name nobody knows which.
  return found.length === 1 && found[0].account ? { mover: found[0].account, moverName: null } : { mover: null, moverName: typed }
}

/** How long it may take. */
export const takesIn = (form: FormData): { minutes: number | null } | { wrong: Wrong } => {
  const minutes = numberIn(form, 'minutes', LONGEST)
  return minutes === undefined ? { wrong: { minutes: 'not-minutes' } } : { minutes }
}

/** The name of a draft in Procedure, from the address of any page of it. */
export const draftAt = (address: string, procedure: string): string | undefined => {
  const whole = /^https?:/i.test(address) ? address : `https://${address}`
  if (!URL.canParse(whole)) return undefined
  const [there, base] = [new URL(whole), new URL(procedure)]
  if (there.host !== base.host) return undefined
  const found = /\/drafts\/([^/]+)/.exec(there.pathname)?.[1]
  return found && decodeURIComponent(found).slice(0, 200)
}

/** What the documents know nothing of has an id from what it is called. */
const idFrom = (title: string): string =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)

/** A position, picked by its id or typed in by its name. */
export const positionIn = (form: FormData, name: string, known: readonly Named[]): Named | undefined => {
  const said = lineIn(form, name, MOST.name)
  if (!said) return undefined
  const { id, title } = known.find((one) => one.id === said) ?? { id: idFrom(said), title: said }
  return id ? { id, title } : undefined
}

/** What a motion can change about who does what. An election has a form of its own. */
export const EFFECTS = ['joined', 'left', 'created', 'filled', 'resigned', 'removed'] as const
export type EffectHow = (typeof EFFECTS)[number]
export const isOfOffice = (how: EffectHow): how is 'filled' | 'resigned' | 'removed' => how === 'filled' || how === 'resigned' || how === 'removed'

/** What the documents have that something can be changed about. */
export interface Changeable extends Whose {
  /** The committees there are, by the id each has in the documents. */
  committees: { id: string; name: string }[]
  /** They can't be read just now, so there may be positions that are not in this. */
  isUnread?: true
}
const OF_COMMITTEE = 'committee:'
const committeesOf = (bodies: readonly Body[]) => bodies.flatMap(({ ref }) => (ref.startsWith(OF_COMMITTEE) ? [{ id: ref.slice(OF_COMMITTEE.length), name: nameOfBody(ref, bodies) ?? ref }] : []))
export const changeableAt = async (site: Site): Promise<Changeable> => {
  const [read, bodies] = await Promise.all([positionsAsRead(site), bodiesOf(site)])
  const positions = read ?? []
  return { positions, bodies, fills: await fillsOf(site, positions), committees: committeesOf(bodies), ...(read ? {} : { isUnread: true }) }
}

/** What of all that is a body's own to change, and in which ways: see `ballots/whose.ts`. */
export interface TheirsToChange extends Pick<Changeable, 'committees'> {
  hows: EffectHow[]
  /** That something can be said of in the way it is asked for: a body can fill what it elects nobody to. */
  positions: Named[]
}
export const theirsOf = (body: string, there: Changeable, how?: EffectHow): TheirsToChange => {
  const isOne = body.startsWith(OF_COMMITTEE)
  const own = there.committees.filter(({ id }) => isSameBody(`${OF_COMMITTEE}${id}`, body))
  const itself = isBodyRef(body) ? { id: body.slice(OF_COMMITTEE.length), name: nameOfBody(body, there.bodies as Body[]) ?? body } : undefined
  return {
    hows: EFFECTS.filter((one) => (one === 'created' ? createsCommittees(body) : !isOfOffice(one) || electsAnybody(body) || there.positions.some((position) => isPositionOf(body, position, there, one)))),
    positions: there.positions.filter((one) => isPositionOf(body, one, there, how && isOfOffice(how) ? how : undefined)),
    committees: !isOne ? there.committees : own.length > 0 || !itself ? own : [itself],
  }
}

/** Everybody who is named: one in a box to pick from, and any others under each other. */
const whoIn = (form: FormData, people: readonly Person[]): { who: string[]; names: Record<string, string> } | { wrong: Wrong } => {
  const wrong: Wrong = {}
  const names: Record<string, string> = {}
  const say = (box: string, typed: string) => {
    const found = personCalled(people, typed)
    if (typeof found === 'string') wrong[box] ??= found
    else names[found.account] = found.name
  }
  const first = lineIn(form, 'who', MOST.name)
  if (first) say('who', first)
  for (const line of (wordsIn(form, 'others', MOST.about) ?? '').split('\n')) if (line.trim()) say('others', line.trim())
  return Object.keys(wrong).length > 0 ? { wrong } : { who: Object.keys(names), names }
}

/** One of those changes, as somebody fills it in. */
export const effectIn = (form: FormData, how: EffectHow, { positions, committees, people }: TheirsToChange & { people: readonly Person[] }): { effect: Effect } | { wrong: Wrong } => {
  const those = whoIn(form, people)
  const wrong: Wrong = 'wrong' in those ? those.wrong : those.who.length === 0 && how !== 'created' ? { who: 'needs-who' } : {}
  const who = 'wrong' in those ? { who: [] } : those
  if (isOfOffice(how)) {
    const position = positionIn(form, 'position', positions)
    if (!position) wrong.position = 'needs-position'
    return Object.keys(wrong).length > 0 ? { wrong } : { effect: { what: 'office', position: position!, how, ...who } }
  }
  const said = lineIn(form, 'committee', MOST.name)
  // One that has only itself is not asked which.
  const known = how !== 'created' && committees.length === 1 && !said ? committees[0] : committees.find(({ id, name }) => (how === 'created' ? same(name, said ?? '') : id === said))
  if (!known && !said) wrong.committee = 'needs-committee'
  return Object.keys(wrong).length > 0 ? { wrong } : { effect: { what: 'committee', committee: known ?? { name: said! }, how, ...who } }
}
