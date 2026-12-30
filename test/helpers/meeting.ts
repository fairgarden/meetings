import { beforeAll, beforeEach } from 'vitest'
import { addItem, addSection, type Written } from '@fairgarden/meetings/lib/agenda'
import type { Named, Term } from '@fairgarden/meetings/lib/kinds'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { correctRecord, doIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { scheduleMeeting } from '@fairgarden/meetings/lib/meetings'
import { draftOf, sayRight, sendDraft } from '@fairgarden/meetings/lib/minutes/keeping'
import { putForApproval } from '@fairgarden/meetings/lib/minutes/approved-where'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './database'
import { TENANT, useNeighbors } from './neighbors'
import { ana, ben } from './people'

/** Meetings of the garden's members, held by the buttons that whoever keeps them presses. */

export const ZONE = 'America/New_York'
/** An item with nothing said of it. */
export const BLANK: Written = { kind: 'motion', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }

/** Somebody is elected to it. */
export const election = (position: Named, term: Partial<Term> = {}): Partial<Written> => ({ kind: 'election', title: position.title, effect: { what: 'office', position, how: 'elected', who: [], sits: ['officers'], seats: 1, kind: 'term', from: null, until: null, ...term } })

export const formOf = (says: Record<string, string | string[]>): FormData => {
  const form = new FormData()
  for (const [name, value] of Object.entries(says)) for (const one of [value].flat()) form.append(name, one)
  return form
}

/** Do something with a form, as somebody who reads what comes of it, where it asks them to, and ticks that. */
export const ticking = <Done>(form: FormData, what: (form: FormData) => Promise<Done>): Promise<Done> =>
  what(form).catch((error: { says?: { wrong?: Record<string, string> } }) => {
    const comes = error.says?.wrong?.comes
    if (!comes || form.has('comes')) throw error
    form.set('comes', comes)
    return what(form)
  })

export interface Meeting {
  code: string
  /** Its items, in the order they were given. */
  ids: string[]
  /** Press a button, and have the meeting as it is then. */
  press: (does: string, says?: Record<string, string | string[]>, who?: Who) => Promise<Held>
}

/** Two days from now; or today still, where that would be another month and has to be this one. */
const soon = (isThisMonth: boolean) => {
  const { day: today } = wallAt(new Date(), ZONE)
  const day = addDays(today, 2)
  return isThisMonth && day.slice(0, 7) !== today.slice(0, 7) ? { day: today, time: '23:59' } : { day, time: '18:30' }
}

/**
 * A database, the services beside this one, and a site. A file that sends a
 * notice says itself what is in the place of `lib/storage`; and one that goes
 * by what each month brings, that its meetings are planned for this one.
 */
export const useMeetings = ({ isThisMonth = false } = {}) => {
  const database = useDatabase()
  const neighbors = useNeighbors()
  const its = { site: undefined as unknown as Site }
  beforeAll(() => {
    Object.assign(process.env, { FG_MEETINGS_ID_URL: neighbors.urlOf('id'), FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
    its.site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
  })
  beforeEach(async () => {
    await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
    for (const [sub, name] of [['ana', 'Ana R.'], ['ben', 'Ben O.'], ['dan', 'Dan W.'], ['eva', 'Eva S.']]) await database.pool.query('insert into meetings_people (tenant, sub, name, member) values ($1, $2, $3, true)', [TENANT, sub, name])
  })

  const acting = (who: Who = ben) => ({ site: its.site, place: { tenant: `host~${TENANT}`, locale: 'en' }, who, roles: [], session: undefined as never })
  /** One of a body of the garden that begins in half an hour, with a section and whatever else, kept by whoever schedules it. */
  const plannedOf = async (body: BodyRef, by: Who, ...things: Partial<Written>[]): Promise<Meeting> => {
    const code = await scheduleMeeting(its.site, by, { body, kind: 'regular', title: null, purpose: null, at: soon(isThisMonth), lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await addSection(its.site, code, by, 'New business', { mayOrder: null })
    const ids: string[] = []
    for (const thing of things) ids.push((await addItem(its.site, code, by, { ...BLANK, ...thing })).id)
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
    const press: Meeting['press'] = async (does, says = {}, who = by) => {
      await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
      return (await heldAt(TENANT, code))!
    }
    return { code, ids, press }
  }
  const planned = (...things: Partial<Written>[]) => plannedOf('membership', ben, ...things)
  /** One that is in session, with everybody marked as here. */
  const inSession = async <Its extends Meeting>(one: Its): Promise<Its & { now: Held }> => {
    let now = await one.press('open')
    await one.press('step', { step: 'order' })
    for (const { id } of now.attendees) now = await one.press('mark', { person: id, as: 'here' })
    return { ...one, now }
  }
  const begun = async (...things: Partial<Written>[]) => inSession(await planned(...things))
  /** The same, of which everybody was sent the notice. */
  const noticed = async (...things: Partial<Written>[]) => {
    const one = await planned(...things)
    await sendNotice(its.site, one.code, ben)
    return inSession(one)
  }
  const now = async (code: string) => (await heldAt(TENANT, code))!
  /** Something is voted on by a count, and adopted. */
  const counted = async ({ press }: Pick<Meeting, 'code' | 'press'>, item: string, [inFavor, against]: [string, string]) => {
    await press('step', { step: `item:${item}` })
    const motion = topOf((await press('put', { item })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'counted' })
    await press('decide', { motion, adopted: 'yes', for: inFavor, against })
  }
  /** It is over, two say that its minutes are right, and everybody is sent them. */
  const overAndSent = async ({ press, code }: Pick<Meeting, 'code' | 'press'>) => {
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    const { digest } = (await draftOf(its.site, code))!
    await sayRight(its.site, code, ana, 'chair', digest)
    await sayRight(its.site, code, ben, 'secretary', digest)
    await sendDraft(its.site, code, ben, digest)
  }
  /** The next meeting, at the minutes of this one; or one of others who approve them. */
  const approving = async (of: string, body: BodyRef = 'membership') => {
    const code = await scheduleMeeting(its.site, ben, { body, kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 9), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
    const press: Meeting['press'] = async (does, says = {}, who = ben) => {
      await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
      return now(code)
    }
    if (body !== 'membership') await putForApproval(its.site, ben, of, code)
    await inSession({ code, ids: [], press })
    const item = (await now(code)).items.find(({ kind, minutesOf }) => kind === 'minutes' && minutesOf === of)!.id
    await press('step', { step: `item:${item}` })
    const corrections = async () => (await now(code)).items.find(({ id }) => id === item)!.corrections
    return {
      code,
      press,
      item,
      corrections,
      /** What the page posts of one: each box that there is, as it is by now but for `says`. What comes of it is ticked. */
      correct: async (about: string, says: Record<string, string | string[]>, which: string | null = null) => {
        await ticking(formOf(says), (form) => correctRecord({ ...acting(), code, form } as Press, item, about, which))
        return (await corrections()).at(-1)!
      },
      /** Nobody objects to any of them, and then to the minutes, once somebody has read what comes of it all. */
      approve: async (says: Record<string, string> = {}) => {
        for (const { id, end, isDone } of await corrections()) if (!end && !isDone) await press('settled', { item, which: id, end: 'agreed' })
        await ticking(formOf({ do: 'approve-minutes', item, ...says }), (form) => doIt({ ...acting(), code, form } as Press))
        return now(code)
      },
      over: async () => {
        await press('step', { step: 'adjourn' })
        await press('adjourn')
      },
      /** An hour later nothing of it can be taken back any more. */
      anHourLater: async () => {
        await database.pool.query("update meetings_meetings set adjourned_at = adjourned_at - interval '61 minutes' where code = $1", [code])
        await database.pool.query('update meetings_ways set next_at = clock_timestamp() where next_at is not null')
      },
    }
  }
  return { database, neighbors, siteOf: () => its.site, acting, planned, plannedOf, inSession, begun, noticed, counted, overAndSent, approving, now }
}
