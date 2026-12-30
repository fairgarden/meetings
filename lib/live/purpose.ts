import type { Belongs } from '../kinds.ts'
import type { Item, Meeting } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { isMain, type Held, type HeldMotion } from './held.ts'

/**
 * A special meeting decides on what it was called for, and on nothing else:
 * that is what everybody has a notice of. Whether something else belongs to
 * that no program can tell. So whoever keeps the meeting is asked it of each
 * thing that the notice did not have, before anybody votes on it, and it is
 * kept who said so. What does not belong to it is for the next meeting.
 */

const VOTED_ON: ReadonlySet<Item['kind']> = new Set(['motion', 'amendment', 'election'])

/** Whether everybody had it with the notice; or, where the meeting was held without one, on the agenda before it began. */
const wasTold = ({ noticedAt, startedAt }: Meeting, { kind, sent, askedAt }: Item): boolean => {
  if (noticedAt === null) return startedAt === null || askedAt < startedAt
  return kind === 'election' ? askedAt <= noticedAt : sent !== null
}

/** Whether somebody still has to say that it belongs to what the meeting was called for. */
export const isToAsk = ({ meeting }: Pick<Held, 'meeting'>, item: Item): boolean =>
  meeting.kind === 'special' && item.state === 'on' && item.outcome === null && item.belongs === null && VOTED_ON.has(item.kind) && !wasTold(meeting, item)

/** The item that a motion is, where that is one of those. */
export const itemToAsk = (held: Held, { isItems, kind, item }: Pick<HeldMotion, 'isItems' | 'kind' | 'item'>): Item | undefined => {
  const its = isItems && isMain(kind) ? held.items.find(({ id }) => id === item) : undefined
  return its && isToAsk(held, its) ? its : undefined
}

/** Kept with it. The name is the one everybody at the meeting has for them. */
export const belongsBy = ({ attendees }: Pick<Held, 'attendees'>, { by, now }: { by: string; now: Date }): Belongs => ({ by, name: attendees.find(({ account }) => account === by)?.name ?? null, at: now.toISOString() })

export const askedIfItBelongs = (held: Held, id: string): Item => {
  const item = held.items.find((one) => one.id === id)
  if (!item || !isToAsk(held, item)) throw new NotDone('gone')
  return item
}
