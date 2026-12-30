import * as z from 'zod/mini'
import { act, NotTaken, type Acting } from '../acting.ts'
import type { Place } from '../href.ts'
import { STAYS } from '../kept-form.ts'
import type { Ballot, Held } from '../live/held.ts'
import { heldAt } from '../live/holding.ts'
import { NotDone } from '../not-done.ts'
import { picksIn, type Casting } from './ballot-form.ts'
import { countingFor } from './casting.ts'
import type { Picks } from './kinds.ts'

/** The way of a ballot from the page to the count: it is looked over, changed, or cast. Nothing of what is on it is kept before that, and nothing of it is ever written in a log. */

const Sent = z.object({ choices: z.array(z.string().check(z.maxLength(120))).check(z.maxLength(60)), written: z.array(z.string().check(z.maxLength(120))).check(z.maxLength(60)) })
const sentIn = (form: FormData): Picks | undefined => {
  try {
    return Sent.parse(JSON.parse(String(form.get('picks'))))
  } catch {
    return undefined
  }
}

/** What a press makes of a ballot. `looks` says what is wrong with it, and `casts` why it was not taken: either gives back nothing where all is well. */
export const onBallot = async (form: FormData, { seats }: { seats: number }, looks: (picks: Picks) => Promise<string | undefined>, casts: (picks: Picks) => Promise<string | undefined>): Promise<Casting> => {
  const at = Date.now()
  const does = form.get('do')
  const sent = sentIn(form)
  if (does === 'change') return { picks: sent, at }
  if (does === 'cast' && sent) {
    const error = await casts(sent)
    return { picks: sent, isLook: true, ...(error ? { error } : {}), at }
  }
  const read = picksIn(form, { seats })
  if ('wrong' in read) return { error: read.wrong, at }
  const error = await looks(read.picks)
  return error ? { picks: read.picks, error, at } : { picks: read.picks, isLook: true, at }
}

/** Who a candidate is, for a name that somebody wrote who stands already. */
export const accountsOf =
  ({ candidates }: Pick<Held, 'candidates'>) =>
  (id: string): string | null | undefined =>
    candidates.find((one) => one.id === id)?.account

/** What is wrong with it, before it is looked over. */
export const lookedOver = (held: Pick<Held, 'attendees' | 'candidates'>, ballot: Pick<Ballot, 'seats' | 'choices' | 'motion'>, picks: Picks): void => {
  const counting = countingFor(ballot, picks, held.attendees, accountsOf(held))
  if ('wrong' in counting) throw new NotTaken(counting.wrong)
}

/** Do something with a ballot as whoever is signed in. Gives back why it was not taken. */
export const asVoter = async (place: Place, page: string, form: FormData, what: (acting: Acting) => Promise<{ to: string } | void>): Promise<string | undefined> => {
  // The ballot stays on the page whatever comes of it: what was picked is never sent back in any other way.
  form.set(STAYS, '')
  return (await act(place, page, form, what)).error
}

export const heldWith = async (tenant: string, code: string, ballot: string): Promise<{ held: Held; its: Ballot }> => {
  const held = await heldAt(tenant, code)
  const its = held?.ballots.find(({ id }) => id === ballot)
  if (!held || !its) throw new NotDone('gone')
  if (its.state !== 'open') throw new NotDone('ballot-closed')
  return { held, its }
}
