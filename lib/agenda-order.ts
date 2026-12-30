/**
 * The order of an agenda: one line of sections and items, each at a position.
 * What comes after a section is in it, as far as the next. A position is a
 * number between those of its neighbors, so that moving one thing changes one
 * row, and two people who move two things don't undo each other's.
 *
 * Free of imports: a page puts a row where it will be with the same functions.
 */

export interface Placed {
  id: string
  position: number
}

const STEP = 1024
/** Closer than this, two are too close for another between them, and the line is numbered anew. */
const CLOSEST = 1e-6

export const inLine = <One extends Placed>(line: readonly One[]): One[] => [...line].sort((one, other) => one.position - other.position || (one.id < other.id ? -1 : 1))

/** Where something new goes that is put at the end. */
export const atTheEnd = (line: readonly Placed[]): number => Math.max(0, ...line.map(({ position }) => position)) + STEP

/**
 * Put something after another, or first with null: what changes for that,
 * which is itself alone unless there is no room left where it goes. It can be
 * new to the line. Undefined where there is no such place.
 */
export const putAfter = (line: readonly Placed[], id: string, after: string | null): Placed[] | undefined => {
  const others = inLine(line).filter((one) => one.id !== id)
  const at = after === null ? 0 : others.findIndex((one) => one.id === after) + 1
  if (after !== null && at === 0) return undefined
  const [before, next] = [others[at - 1]?.position, others[at]?.position]
  const position = before === undefined ? (next === undefined ? STEP : next - STEP) : next === undefined ? before + STEP : (before + next) / 2
  if ((before === undefined || position - before >= CLOSEST) && (next === undefined || next - position >= CLOSEST)) return [{ id, position }]
  const whole = [...others.slice(0, at).map((one) => one.id), id, ...others.slice(at).map((one) => one.id)]
  return whole.map((one, place) => ({ id: one, position: (place + 1) * STEP }))
}

/** After which one goes that moves by one place: null for the first. Undefined where it is at that end already, or not in the line. */
export const stepIn = (line: readonly Placed[], id: string, way: 'up' | 'down'): string | null | undefined => {
  const ids = inLine(line).map((one) => one.id)
  const at = ids.indexOf(id)
  if (at < 0) return undefined
  return way === 'down' ? ids[at + 1] : at === 0 ? undefined : (ids[at - 2] ?? null)
}

/** Which one was moved, where only one was, and after which it is now. Undefined where nothing moved. */
export const whatMoved = (before: readonly string[], now: readonly string[]): { id: string; after: string | null } | undefined => {
  const first = before.findIndex((id, place) => id !== now[place])
  if (first < 0) return undefined
  const without = (ids: readonly string[], id: string) => ids.filter((one) => one !== id).join('\n')
  // Of two next to each other, either could have been the one that moved.
  const id = [before[first], now[first]].find((one) => without(before, one) === without(now, one))
  if (id === undefined) return undefined
  return { id, after: now[now.indexOf(id) - 1] ?? null }
}

export interface Part<Section, Item> {
  /** Missing for what comes before the first section. */
  section?: Section
  items: Item[]
}

/** The agenda as it is read: the items under each section. */
export const inSections = <Section extends Placed, Item extends Placed>(sections: readonly Section[], items: readonly Item[]): Part<Section, Item>[] => {
  const parts: Part<Section, Item>[] = [{ items: [] }, ...inLine(sections).map((section) => ({ section, items: [] }))]
  for (const item of inLine(items)) parts.findLast(({ section }) => section === undefined || section.position <= item.position)!.items.push(item)
  return parts.filter(({ section, items: own }) => section !== undefined || own.length > 0)
}
