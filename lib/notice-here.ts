import { cache } from 'react'
import { redirect } from 'next/navigation'
import { ifAtAll } from './asking'
import { standOf, type Stand } from './delivering'
import { href } from './href'
import { isToCome } from './kinds'
import type { MeetingHere } from './meeting-here'
import { besidesOf } from './joined-since'
import { serviceUrl } from './services'
import type { Site } from './site'
import { follow, noticeOf } from './waiting-notice'

/** A notice that was given a time, as the service that delivers it has it now. */
export interface LettersHere {
  /** Undefined where that service could not be asked. */
  letters?: Stand['letters']
  /** Its page there, for whoever prints and mails them. */
  url: string
}

const standHere = cache((site: Site, name: string) => ifAtAll(standOf(site, name)))

/**
 * How many letters there are of the notice of a meeting, from when it is
 * scheduled until the meeting: one can be mailed late. Undefined where it was
 * given no time. Somebody can have stopped it at that service, or have had it
 * go at another time: then it is so here from now on, and the page is drawn
 * anew.
 */
export const lettersHere = async ({ site, place, whole: { meeting, mailings }, on }: MeetingHere): Promise<LettersHere | undefined> => {
  const notice = noticeOf(mailings)
  const service = serviceUrl(site, 'delivery')
  if (!notice?.goesAt || !notice.name || !service || !isToCome(meeting.state)) return undefined
  // With those of whoever joined since.
  const those = [{ ...notice, name: notice.name }, ...besidesOf(mailings).flatMap((one) => (one.goesAt && one.name ? [{ ...one, name: one.name }] : []))]
  const stands = await Promise.all(those.map(async (one) => ({ one, stand: await standHere(site, one.name) })))
  for (const { one, stand } of stands) if (stand && (await follow(site, one, stand))) redirect(href(on.page, place))
  const isKnown = stands.every(({ stand }) => stand !== undefined)
  const sum = (of: 'toMail' | 'mailed') => stands.reduce((many, { stand }) => many + (stand?.letters[of] ?? 0), 0)
  return { ...(isKnown ? { letters: { toMail: sum('toMail'), mailed: sum('mailed') } } : {}), url: those.length > 1 || notice.name.includes(' ') ? `${service}/mailings` : `${service}/mailings/${notice.name}` }
}
