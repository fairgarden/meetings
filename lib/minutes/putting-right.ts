import { doSteps, OF_RECORD, toBeDone } from '../after-meeting.ts'
import { askWhoIsNew } from '../ballots/asked.ts'
import { putWaysRight } from '../decisions/carrying.ts'
import { DEFAULT_LANGUAGE } from '../languages.ts'
import type { Doing } from '../live/doing.ts'
import type { Held } from '../live/held.ts'
import { heldAt, hold, recordBefore } from '../live/holding.ts'
import { tellVotes } from '../live/telling.ts'
import { NotDone } from '../not-done.ts'
import type { Who } from '../rights.ts'
import { isSame } from '../same.ts'
import type { Site } from '../site.ts'
import { settledWays } from './in-record.ts'
import { isOtherSince } from './since-in-words.ts'
import { notBeingApproved, noteSince, type OfRecord } from './since-sent.ts'

/** What is wrong with the record: of what, about what, by its title, and what was wrong with it. */
export interface Wrong {
  of: OfRecord
  about: string | null
  why: string
}

/** Put right what was written down at a meeting, for as long as its minutes are not approved. What another service was told of it, and is otherwise now, it is told again. */
export const putRight = async (site: Site, code: string, who: Who, { of, about, why }: Wrong, how: (held: Held, doing: Doing) => Held): Promise<void> => {
  let was: Held | undefined
  await hold(
    site,
    code,
    who,
    'write-minutes',
    { locale: DEFAULT_LANGUAGE, deed: 'put-right', did: { what: 'record-corrected', detail: { about, why } } },
    (held, doing) => {
      was = held
      const is = how(held, doing)
      if (isSame(is, held)) throw new NotDone('nothing-other')
      return is
    },
    async (tx, is) => {
      await notBeingApproved(tx, is.meeting)
      await noteSince(tx, is.meeting, of, recordBefore(was!, is), (before) => isOtherSince(is, of, before, DEFAULT_LANGUAGE), { by: who.sub, why, now: new Date() })
      await askWhoIsNew(tx, was!, is)
      await toBeDone(tx, is.meeting, who.sub, OF_RECORD)
    }
  )
  await doSteps(site, code, who.sub, OF_RECORD)
}

/**
 * What a meeting did with the minutes of others: whatever was carried out from
 * those, or passed on to anybody, is as they are by then, also where the
 * approval was taken back. It goes once that meeting is over.
 */
export const carryRight = async (site: Site, code: string, by: string): Promise<void> => {
  const held = await heldAt(site.tenant, code)
  const problems: unknown[] = []
  for (const { kind, outcome, minutesOf, corrections } of held?.items ?? []) {
    if (kind !== 'minutes' || !minutesOf) continue
    // Those of one meeting keep nothing from those of another.
    try {
      await putWaysRight(site, minutesOf, outcome === 'adopted' ? settledWays(corrections) : [], code)
      await tellVotes(site, minutesOf)
    } catch (error) {
      problems.push(error)
    }
    await doSteps(site, minutesOf, by, OF_RECORD)
  }
  if (problems.length > 0) throw problems[0]
}
