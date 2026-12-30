import { z } from 'zod'
import { ask, SaidNo, signerOf, type Signer } from './asking.ts'
import { SIGNED_LASTS_DAYS } from './client-keys.ts'
import type { Site } from './site.ts'

/**
 * Having something sent by the service that delivers for all of them. This one
 * says whose account it is for, and never where that is: it signs that it
 * writes to them, which the id service asks to see before it tells that service
 * their address, and nobody else.
 *
 * Whoever looks after deliveries can read what was sent. So an email says no
 * more than they may know, and leads to a page for the rest.
 */

const VERSION = 'delivery.fairgarden.org/v1alpha1'
const REQUEST_TYPE = 'fg-delivery+jwt'
const WRITER_TYPE = 'fg-recipient+jwt'
/** It answers once the mail server has. */
const PATIENCE_MS = 20_000

/** An email as this service writes it, whole: nothing is put around it. */
export interface Email {
  /** Who is writing, and what about in a word, which is in the address where the organization has one for each thing. */
  from?: { name?: string; mailbox?: string }
  subject: string
  html: string
  text: string
  /** `Required` is what every member has to have: nobody can turn it off. */
  category?: 'AtOnce' | 'Required'
  /** What a digest has of it, where one comes before `readBy`. */
  digest?: { summary: string; url: string }
  readBy?: Date
  /** After this it is of no use, and is not sent. */
  expiresAt?: Date
  /** When it is to go, where that is not at once; and whose time that is, as the service that delivers it says it in that. Letters of it are there to print at once. */
  goes?: { at: Date; timeZone: string }
  /** What is attached to it. */
  files?: { name: string; contentType: string; content: Uint8Array }[]
  /** This service's own address for somebody to get no more like it, with `{who}` for what says whose it is: see `ToOne`. */
  unsubscribe?: string
  /** What it is a part of, and what kind of thing it is, as whoever looks after deliveries has them together. */
  campaign?: string
  tags?: string[]
}

/** That this service writes to somebody: for as long as one may be good, as a letter can come back and go another way. */
const recipientOf = async (site: Site, sign: Signer, account: string) => ({ account, proof: await sign({ sub: account }, { type: WRITER_TYPE, audience: site.issuer, goodFor: `${SIGNED_LASTS_DAYS}d` }) })

const asSent = (kind: string, { readBy, expiresAt, goes, files = [], ...email }: Email, whom: Record<string, unknown>, idempotencyKey: string) => ({
  apiVersion: VERSION,
  kind,
  spec: { ...email, ...whom, ...(files.length > 0 ? { files: files.map(({ content, ...file }) => ({ ...file, content: Buffer.from(content).toString('base64') })) } : {}), ...(readBy ? { readBy: readBy.toISOString() } : {}), ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {}), ...(goes ? { sendAt: goes.at.toISOString(), timeZone: goes.timeZone } : {}), idempotencyKey },
})

/** What that service has it as, and is asked for it by. */
const Named = z.object({ metadata: z.object({ name: z.string().regex(/^[\w-]+$/) }) })
const common = { type: REQUEST_TYPE, patienceMs: PATIENCE_MS }

/**
 * An email for one person. Once that service has it, what becomes of it is for
 * whoever looks after deliveries to see. The same key again sends nothing twice.
 * Throws as `ask` does.
 */
export const deliver = async (site: Site, account: string, email: Email, idempotencyKey: string): Promise<void> => {
  const sign = await signerOf(site)
  await ask(site, 'delivery', { ...common, sign, path: 'deliveries', body: asSent('Delivery', email, { recipient: await recipientOf(site, sign, account), method: 'Email' }, idempotencyKey), answer: Named })
}

/** What that service takes for a blank to fill in with what is somebody's own. */
const BLANK = /\{\{\s*([a-z][a-zA-Z0-9]{0,39})\s*\}\}/g

/** One of many. */
export interface ToOne {
  account: string
  /** What `{who}` is for them, in `unsubscribe`: it lets whoever has it do that, and is kept nowhere. */
  who?: string
}

/** In one request: with more, what signs that this service writes to each is as large as what Vercel lets through, beside what is attached. */
const MOST_AT_A_TIME = 500

/** One request for many people. */
export type Request = ReturnType<typeof asSent>

/**
 * The same email for each of many people, as it is asked for: once for every
 * few hundred of them. There is no blank in what is written here, so where
 * somebody wrote what looks like one, it is filled in with itself.
 */
export const requestsFor = async (site: Site, to: readonly ToOne[], { unsubscribe, ...email }: Email, idempotencyKey: string): Promise<Request[]> => {
  const sign = await signerOf(site)
  const values = Object.fromEntries([email.subject, email.html, email.text].flatMap((words) => [...words.matchAll(BLANK)].map(([blank, name]) => [name, blank])))
  let own = 'who'
  while (own in values) own += 'Else'
  const requests: Request[] = []
  for (let from = 0; from < to.length; from += MOST_AT_A_TIME) {
    const recipients = await Promise.all(to.slice(from, from + MOST_AT_A_TIME).map(async ({ account, who }) => ({ ...(await recipientOf(site, sign, account)), values: { ...values, ...(unsubscribe ? { [own]: who ?? '' } : {}) } })))
    const whom = { recipients, ...(unsubscribe ? { unsubscribe: unsubscribe.replace('{who}', `{{${own}}}`), secretValues: [own] } : {}) }
    requests.push(asSent('Mailing', email, whom, from === 0 ? idempotencyKey : `${idempotencyKey}-${from / MOST_AT_A_TIME + 1}`))
  }
  return requests
}

/** Hand one in. It is taken, and not sent yet: what that service calls it is what to ask it by. The same one again is the same mailing. */
export const handIn = async (site: Site, request: Request): Promise<string> => (await ask(site, 'delivery', { ...common, path: 'mailings', body: request, answer: Named })).metadata.name

/** What it calls each of the mailings that are one here, in one word: see `each`. */
export const asOne = (names: readonly string[]): string => names.join(' ')
const each = (name: string): string[] => name.split(' ')

/** The same email for each of many people, now. Gives back what the service that delivers it calls it. */
export const deliverToMany = async (site: Site, to: readonly ToOne[], email: Email, idempotencyKey: string): Promise<string> => {
  const names: string[] = []
  for (const request of await requestsFor(site, to, email, idempotencyKey)) {
    try {
      names.push(await handIn(site, request))
    } catch (error) {
      // It has one by this key, which said something else by then: they have been written to, and are not again.
      if (!(error instanceof SaidNo && error.code === 409)) throw error
    }
  }
  return asOne(names)
}

const count = z.number().int().nonnegative()
const Letters = z.object({ toMail: count, mailed: count })
const Known = z.object({
  spec: z.object({ sendAt: z.iso.datetime({ offset: true }).optional() }).optional(),
  status: z.object({ waiting: count, sent: count, delivered: count, cancelled: count, letters: Letters.optional() }),
})

/** How a mailing stands. */
export interface Stand {
  /** How many it has yet to go to, and how many it went to, by email or as a letter that was mailed. The rest it can't be sent to, or was not to be. */
  waiting: number
  sent: number
  cancelled: number
  /** When it goes, where it was given a time. */
  goesAt?: Date
  /** How many letters there are of it still to print and mail, and how many were mailed. Whose they are nobody here is told. */
  letters: { toMail: number; mailed: number }
}

/** How one stands. Throws as `ask` does. */
export const standOf = async (site: Site, name: string): Promise<Stand> => {
  const all = await Promise.all(each(name).map((one) => ask(site, 'delivery', { type: REQUEST_TYPE, path: `mailings/${one}`, answer: Known })))
  const sum = (of: (status: z.infer<typeof Known>['status']) => number) => all.reduce((many, { status }) => many + of(status), 0)
  const times = all.flatMap(({ spec }) => (spec?.sendAt ? [Date.parse(spec.sendAt)] : []))
  return {
    waiting: sum(({ waiting }) => waiting),
    sent: sum(({ sent, delivered }) => sent + delivered),
    cancelled: sum(({ cancelled }) => cancelled),
    ...(times.length > 0 ? { goesAt: new Date(Math.min(...times)) } : {}),
    letters: { toMail: sum(({ letters }) => letters?.toMail ?? 0), mailed: sum(({ letters }) => letters?.mailed ?? 0) },
  }
}

const Anything = z.object({})
/** Have one that waits for its time go at another, or now, where that has passed. Its letters stay as they are. Throws as `ask` does: a 409 where it waits no more. */
export const moveTo = async (site: Site, name: string, at: Date): Promise<void> => {
  // One after the other: with the first that says no, the rest stay as they are.
  for (const one of each(name)) await ask(site, 'delivery', { ...common, method: 'PATCH', path: `mailings/${one}`, body: { metadata: { name: one }, spec: { sendAt: at.toISOString() } }, answer: Anything })
}

const TakenBack = z.object({ status: z.object({ gone: count, letters: Letters.optional() }) })
/** Take back what has not gone of one: how many had it by then, and how many of those in a letter. Asked twice, it says the same. Throws as `ask` does. */
export const takeBackAll = async (site: Site, name: string): Promise<{ gone: number; mailed: number }> => {
  const all = await Promise.all(each(name).map((one) => ask(site, 'delivery', { ...common, method: 'DELETE', path: `mailings/${one}`, answer: TakenBack })))
  return { gone: all.reduce((many, { status }) => many + status.gone, 0), mailed: all.reduce((many, { status }) => many + (status.letters?.mailed ?? 0), 0) }
}
