import { BOARD, bodiesOf, EXECUTIVE, isCommitteeCalled, isSameBody, isSameName, MEMBERSHIP, seatsByName, type Body } from '../bodies.ts'
import type { Effect, Named } from '../kinds.ts'
import { NotDone } from '../not-done.ts'
import { positionsAsRead, type Position } from '../planning-rules.ts'
import type { Site } from '../site.ts'

/**
 * Whose it is to say who does what. The members elect anybody to anything. A
 * committee has its own people: its head, whoever else the documents have on
 * it, and its members. The board has whoever presides over it and writes down
 * what it does; and it does all of it for the members where the documents have
 * no meetings of theirs. Where the documents don't say who elects somebody to a
 * position, the members do.
 */

/** What that goes by, as the documents have it. */
export interface Whose {
  positions: readonly Position[]
  bodies: readonly Pick<Body, 'ref'>[]
}
/** Undefined where they could not be read, so that nobody can tell. */
export const whoseAt = async (site: Site): Promise<Whose | undefined> => {
  const [positions, bodies] = await Promise.all([positionsAsRead(site), bodiesOf(site)])
  return positions && { positions, bodies }
}

/** Whether a body elects anybody at all. Whoever is on the executive committee is so by what else they are. */
export const electsAnybody = (body: string): boolean => body !== EXECUTIVE

/** Whether a position is one of a body's own, by what it is called: the chair of the board, the head of the Tool Committee. */
const isOwnByName = (body: string, title: string): boolean => {
  const { chairs, keepsMinutes, bodies } = seatsByName([title])
  return [...chairs, ...keepsMinutes, ...(body === BOARD ? [] : bodies)].some((one) => isSameBody(one, body))
}
/** Whether a body says who has this position. */
export const isPositionOf = (body: string, { id, title }: Named, { positions, bodies }: Whose): boolean => {
  if (body === MEMBERSHIP) return true
  if (!electsAnybody(body)) return false
  const position = positions.find((one) => one.id === id) ?? positions.find((one) => isSameName(one.title, title))
  if (body !== BOARD) return position ? position.on.some((on) => isCommitteeCalled(body, on.replace(/^committee:/, ''))) : isOwnByName(body, title)
  const isForAll = bodies.length > 0 && !bodies.some(({ ref }) => ref === MEMBERSHIP)
  return isForAll || (!position?.on.includes('officers') && isOwnByName(body, title))
}

/** Whether a body begins committees: the members do, and the board. */
export const createsCommittees = (body: string): boolean => body !== EXECUTIVE && !body.startsWith('committee:')

/** The same of a committee's own people: a committee takes somebody in, or lets somebody go. */
export const isCommitteeOf = (body: string, { committee: { id, name }, how }: Pick<Extract<Effect, { what: 'committee' }>, 'committee' | 'how'>): boolean =>
  how === 'created' ? createsCommittees(body) : !body.startsWith('committee:') || (id === undefined ? isCommitteeCalled(body, name) : isSameBody(body, `committee:${id}`))

/** Whether what an item changes about who does what is its body's to change. Undefined where nobody can tell. */
export const isTheirs = async (site: Site, body: string, effect: Effect | null): Promise<boolean | undefined> => {
  if (!effect || body === MEMBERSHIP) return true
  if (effect.what === 'committee') return isCommitteeOf(body, effect)
  const whose = await whoseAt(site)
  return whose && isPositionOf(body, effect.position, whose)
}
/** Throws where it is somebody else's to say, or nobody can tell whose. */
export const mustBeTheirs = async (site: Site, body: string, effect: Effect | null): Promise<void> => {
  const is = await isTheirs(site, body, effect)
  if (!is) throw new NotDone(is === undefined ? 'not-asked' : 'not-theirs')
}
/** The same as people vote, or have voted: that waits for nobody who can't be reached, as it was looked at when it was put on the agenda, and is once more before anybody is told. */
export const mustNotBeOthers = async (site: Site, body: string, effect: Effect | null): Promise<void> => {
  if ((await isTheirs(site, body, effect)) === false) throw new NotDone('not-theirs')
}
