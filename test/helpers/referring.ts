import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { doIt, makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { NotDone, scheduleMeeting, wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import type { Who } from '@fairgarden/meetings/lib/rights'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { formOf, ZONE, type Meeting, type useMeetings } from './meeting'
import { TENANT } from './neighbors'
import { ben } from './people'

export const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
/** One that is to come, with nobody at it yet: by default in the evening, some days from now. */
export const toCome = (site: Site, body: BodyRef, by: Who, days: number): Promise<string> =>
  scheduleMeeting(site, by, { body, kind: 'regular', title: null, purpose: null, at: { day: inDays(days), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
/** What is on its agenda, in order, but for minutes, which nobody put there. */
export const onIt = async (code: string): Promise<Item[]> => (await wholeMeeting(TENANT, code))!.items.filter(({ kind, state }) => kind !== 'minutes' && state === 'on')
export const theOne = async (code: string): Promise<Item> => {
  const all = await onIt(code)
  if (all.length !== 1) throw new Error(`${all.length} are on it`)
  return all[0]
}

/** What people do with one thing and another at a meeting, by the buttons. */
export const doingAt = ({ acting, now, inSession, database }: Pick<ReturnType<typeof useMeetings>, 'acting' | 'now' | 'inSession' | 'database'>) => {
  /** Something that is on top: seconded where that is asked, and decided as they say. */
  const decided = async ({ code, press }: Meeting, adopted = true) => {
    const motion = topOf((await now(code)).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'voice' })
    return press('decide', { motion, adopted: adopted ? 'yes' : 'no' })
  }
  const put = async ({ press }: Meeting, item: string) => {
    await press('step', { step: `item:${item}` })
    const motion = topOf((await press('put', { item })).motions)
    if (!motion) throw new NotDone('gone')
    return motion.id
  }
  /** The members have a committee look at it. */
  const referred = async (one: Meeting, item: string, { committee = 'Tool Committee', words = 'look at this, and at what others pay.', until = null as string | null, who = ben } = {}) => {
    await put(one, item)
    await makeIt({ ...acting(who), code: one.code, form: new FormData() } as Press, { kind: 'refer', committee, words, until, mover: 'cleo' })
    return decided(one)
  }
  const over = async ({ press }: Meeting) => {
    await press('step', { step: 'adjourn' })
    return press('adjourn')
  }
  /** One that was scheduled is held now, with everybody there, kept by one of them: each a little later than the one before. */
  let later = 0
  const held = async (code: string, by: Who = ben): Promise<Meeting> => {
    later += 1
    await database.pool.query("update meetings_meetings set starts_at = now() + make_interval(mins => 30, secs => $2), ends_at = now() + interval '3 hours' where code = $1", [code, later])
    const press: Meeting['press'] = async (does, says = {}, who = by) => {
      await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
      return now(code)
    }
    return inSession({ code, ids: [], press })
  }
  return { decided, put, referred, over, held }
}
