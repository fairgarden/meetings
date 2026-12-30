import { BOARD, bodiesOf, EXECUTIVE, isCommitteeCalled, isSameBody, isSameName, MEMBERSHIP, seatsByName, type Body } from '../bodies.ts'
import type { Effect, Named } from '../kinds.ts'
import { NotDone } from '../not-done.ts'
import { positionsAsRead, type Position } from '../planning-rules.ts'
import { askRules } from '../policy.ts'
import type { Site } from '../site.ts'

/**
 * Whose it is to say who does what. The members elect anybody to anything. A
 * committee has its own people: its head, whoever else the documents have on
 * it, and its members. The board has whoever presides over it and writes down
 * what it does; and it does all of it for the members where the documents have
 * no meetings of theirs. Where the documents don't say who elects somebody to a
 * position, the members do.
 *
 * An office that is empty before its term is over is another matter: the
 * documents can have the executive committee fill it, or the board, for the
 * rest of that term. Nobody is elected then, and the members can still do it.
 */

/** What that goes by, as the documents have it. */
export interface Whose {
  positions: readonly Position[]
  bodies: readonly Pick<Body, 'ref'>[]
  /** Which body fills a position that is empty, by the position's id. Of one where the documents don't say, or have somebody else move up to it, there is nothing. */
  fills?: Readonly<Record<string, string>>
}
const FILLS: readonly string[] = [EXECUTIVE, BOARD]
export const fillsOf = async (site: Site, positions: readonly Pick<Position, 'id'>[]): Promise<Record<string, string>> => {
  const all = await Promise.all(
    positions.map(async ({ id }): Promise<[string, string][]> => {
      const said = await askRules(site, 'filling-an-office', { position: id }, { purpose: 'Show' })
      return said?.answered && said.authority && FILLS.includes(said.authority) ? [[id, said.authority]] : []
    })
  )
  return Object.fromEntries(all.flat())
}
/** Undefined where they could not be read, so that nobody can tell. */
export const whoseAt = async (site: Site): Promise<Whose | undefined> => {
  const [positions, bodies] = await Promise.all([positionsAsRead(site), bodiesOf(site)])
  return positions && { positions, bodies, fills: await fillsOf(site, positions) }
}

/** Whether a body elects anybody at all. The executive committee doesn't: whoever is on it is so by what else they are. */
export const electsAnybody = (body: string): boolean => body !== EXECUTIVE

/** Whether a position is one of a body's own, by what it is called: the chair of the board, the head of the Tool Committee. */
const isOwnByName = (body: string, title: string): boolean => {
  const { chairs, keepsMinutes, bodies } = seatsByName([title])
  return [...chairs, ...keepsMinutes, ...(body === BOARD ? [] : bodies)].some((one) => isSameBody(one, body))
}
type HowOffice = Extract<Effect, { what: 'office' }>['how']
/** Whether a body says who has this position: by electing them, where it isn't said how else. */
export const isPositionOf = (body: string, { id, title }: Named, { positions, bodies, fills = {} }: Whose, how: HowOffice = 'elected'): boolean => {
  if (body === MEMBERSHIP) return true
  const position = positions.find((one) => one.id === id) ?? positions.find((one) => isSameName(one.title, title))
  // Whoever fills it is told that it is empty, too. Nobody is removed by that.
  if ((how === 'filled' || how === 'resigned') && position && fills[position.id] === body) return true
  if (!electsAnybody(body)) return false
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
  return whose && isPositionOf(body, effect.position, whose, effect.how)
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
