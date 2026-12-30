import type { KnownPlace } from '@fairgarden/meetings/lib/placing'
import { LocalePlace } from './_locales'

/** The emails to a place, for somebody's own mail to send: a link opens it with the words filled in. */

export interface Asks {
  from: Date
  to: Date
  /** How many may come. */
  count: number
  timeZone: string
  /** Who writes, and for whom, under it. */
  signed: readonly string[]
}

const linkTo = (address: string, subject: string, lines: readonly string[]): string => `mailto:${encodeURIComponent(address).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\r\n'))}`

const helloTo = (name: string | null) => (name ? LocalePlace.MailHello.text({ name }) : LocalePlace.MailHelloNobody.text())

/** Whether it would be free; what is not known of it yet, and only that; and which other time they had it for, where they did. */
export const toAsk = async ({ contactEmail, contactName, wheelchair, restroom }: KnownPlace, { from, to, count, timeZone, signed }: Asks, had: Date | null): Promise<string | undefined> => {
  if (!contactEmail) return undefined
  const [start, end] = [{ value: from, timeZone }, { value: to, timeZone }]
  const [subject, hello, ask, chair, rest, before, thanks] = await Promise.all([
    LocalePlace.MailSubject.text({ from: start }),
    helloTo(contactName),
    LocalePlace.MailAsk.text({ from: start, to: end, count }),
    wheelchair === 'unknown' ? LocalePlace.MailAskWheelchair.text() : null,
    restroom === 'unknown' ? LocalePlace.MailAskRestroom.text() : null,
    had ? LocalePlace.MailHad.text({ at: { value: had, timeZone } }) : null,
    LocalePlace.MailThanks.text(),
  ])
  return linkTo(contactEmail, subject, [hello, '', [ask, chair, rest].filter((one) => one !== null).join(' '), ...(before ? ['', before] : []), '', thanks, ...signed])
}

/** Something else about it, in their own words. */
export const toWrite = async ({ contactEmail, contactName }: KnownPlace, { from, timeZone, signed }: Pick<Asks, 'from' | 'timeZone' | 'signed'>): Promise<string | undefined> => {
  if (!contactEmail) return undefined
  const [subject, hello] = await Promise.all([LocalePlace.MailSubject.text({ from: { value: from, timeZone } }), helloTo(contactName)])
  return linkTo(contactEmail, subject, [hello, '', '', ...signed])
}

/** That nobody comes. */
export const toCancel = async ({ contactEmail, contactName }: KnownPlace, at: Date, { timeZone, signed }: Pick<Asks, 'timeZone' | 'signed'>): Promise<string | undefined> => {
  if (!contactEmail) return undefined
  const when = { value: at, timeZone }
  const [subject, hello, words] = await Promise.all([LocalePlace.MailCancelSubject.text({ at: when }), helloTo(contactName), LocalePlace.MailCancel.text({ at: when })])
  return linkTo(contactEmail, subject, [hello, '', words, '', ...signed])
}

/** The number to call, without what else is written beside it, as in "ext. 4". Undefined where there is none. */
export const toCall = (phone: string | null): string | undefined => {
  const number = /^[+\d\s().-]+/.exec(phone ?? '')?.[0].replace(/[^+\d]/g, '')
  return number && number.length >= 3 ? `tel:${number}` : undefined
}
