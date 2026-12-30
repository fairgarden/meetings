import { randomUUID } from 'node:crypto'
import { importJWK, SignJWT } from 'jose'
import type { z } from 'zod'
import { signingKey } from './client-keys.ts'
import { getConfig } from './config.ts'
import { logError } from './log.ts'
import { digestOf, serviceUrl, type ServiceName } from './services.ts'
import type { Site } from './site.ts'

/**
 * Asking another service of the site something: signed, by a time, and with an
 * answer that is what it should be.
 *
 * There are two ways for it not to work out, and nobody may take the one for
 * the other. `CouldNotAsk` is no answer: there is no such service, or it is
 * away, slow, or says something else than was agreed. It may be otherwise a
 * minute later, and whatever it was for goes on without. `SaidNo` is an answer,
 * and asking again changes nothing.
 */

/** Whoever can be asked. The id service is one that everybody is signed in with, and knows this one by its client's name and not by where it is. */
export type Askable = ServiceName | 'id'

/** It could not be asked. Whoever wanted to know goes on without. */
export class CouldNotAsk extends Error {
  readonly service: Askable
  constructor(service: Askable, why: string, cause?: unknown) {
    super(`The ${service} service ${why}`, cause === undefined ? undefined : { cause })
    this.name = 'CouldNotAsk'
    this.service = service
  }
}

/** It was asked, and said no: by which status, and for which reason in a word, as every service's API has one. */
export class SaidNo extends Error {
  readonly service: Askable
  readonly code: number
  readonly reason: string
  constructor(service: Askable, code: number, reason: string) {
    super(`The ${service} service said no: ${code} ${reason}`)
    this.name = 'SaidNo'
    this.service = service
    this.code = code
    this.reason = reason
  }
}

/** Signs for a site, with the key this service signs in to the id service with. */
export type Signer = (claims: Record<string, unknown>, as: { type: string; audience: string; goodFor: string }) => Promise<string>
export const signerOf = async (site: Site): Promise<Signer> => {
  const jwk = await signingKey(site.tenant)
  const key = await importJWK(jwk, jwk.alg)
  return (claims, { type, audience, goodFor }) =>
    new SignJWT({ iss: site.url, ...claims }).setProtectedHeader({ alg: jwk.alg, kid: jwk.kid, typ: type }).setAudience(audience).setJti(randomUUID()).setIssuedAt().setExpirationTime(goodFor).sign(key)
}

/** How long anybody waits for an answer, where nothing else is said: somebody is looking at a page. */
const PATIENCE_MS = 5_000
/** What says that a request was not taken for what it is, and not that the answer to it is no. */
const NOT_AN_ANSWER = new Set([401, 408, 421, 425, 429])

export interface Asked<Answer> {
  /** What comes after `/api/v1alpha1/`. */
  path: string
  /** What the token is typed as, so that one for another purpose is none for this. */
  type: string
  /** What is sent, where it is not only to look something up. */
  body?: unknown
  /** What is done with what is at `path`, where that is neither to look it up nor to have something new. */
  method?: 'PATCH' | 'DELETE'
  /** What the answer has to be. */
  answer: z.ZodType<Answer>
  patienceMs?: number
  /** Whom or what the token is about, where the service that is asked wants to have that. */
  subject?: string
  /** What else the token says, where that is asked for. */
  claims?: Record<string, string>
  /** What the answer is to be read in, where it has words. */
  locale?: string
  /** For somebody who signs more than the request. */
  sign?: Signer
}

/** Ask one of them something, and have its answer, checked. Throws `CouldNotAsk` or `SaidNo`, and nothing else. */
export const ask = async <Answer>(site: Site, service: Askable, { path, type, body, method, answer, patienceMs = PATIENCE_MS, subject, claims, locale, sign }: Asked<Answer>): Promise<Answer> => {
  const url = service === 'id' ? site.issuer : serviceUrl(site, service)
  if (!url) throw new CouldNotAsk(service, 'is not there')
  const sent = body === undefined ? undefined : JSON.stringify(body)
  // With nothing sent it is what is asked that is signed: a token to look something up is none to do away with it.
  const about = sent ?? (method ? `${method} ${path}` : path)
  let response: Response
  let said: unknown
  try {
    const token = await (sign ?? (await signerOf(site)))({ ...claims, digest: digestOf(about), ...(service === 'id' ? { iss: getConfig().clientId } : {}), ...(subject === undefined ? {} : { sub: subject }) }, { type, audience: url, goodFor: '60s' })
    response = await fetch(`${url}/api/v1alpha1/${path}`, {
      method: method ?? (sent === undefined ? 'GET' : 'POST'),
      headers: { accept: 'application/json', ...(locale ? { 'accept-language': locale } : {}), authorization: `Bearer ${token}`, ...(sent === undefined ? {} : { 'content-type': 'application/json' }) },
      body: sent,
      signal: AbortSignal.timeout(patienceMs),
      redirect: 'error',
      cache: 'no-store',
    })
    const text = await response.text()
    said = text === '' ? undefined : JSON.parse(text)
  } catch (error) {
    throw new CouldNotAsk(service, 'could not be asked', error)
  }
  if (!response.ok) {
    // Nothing of its message: it may quote what it was sent. And a page of an older release's, which has no such thing to ask, is no answer.
    const reason = reasonIn(said)
    if (response.status >= 500 || NOT_AN_ANSWER.has(response.status) || reason === undefined) throw new CouldNotAsk(service, `answered ${response.status}`)
    throw new SaidNo(service, response.status, reason)
  }
  const read = answer.safeParse(said)
  // Only where it is wrong: what is there may be somebody's.
  if (!read.success) throw new CouldNotAsk(service, `answered something else than was agreed, at ${[...new Set(read.error.issues.map((issue) => issue.path.join('.') || 'its start'))].slice(0, 5).join(', ')}`)
  return read.data
}

/** The reason in a `Status`, which is what every service of the site says no with. */
const reasonIn = (said: unknown): string | undefined => {
  const { kind, reason } = (typeof said === 'object' && said !== null ? said : {}) as { kind?: unknown; reason?: unknown }
  return kind === 'Status' && typeof reason === 'string' && /^[A-Za-z]{1,60}$/.test(reason) ? reason : undefined
}

/** For whatever goes on without an answer that could not be had: undefined then, and a no is still thrown. */
export const orNothing = async <Answer>(asked: Promise<Answer>): Promise<Answer | undefined> => {
  try {
    return await asked
  } catch (error) {
    if (error instanceof CouldNotAsk) return undefined
    throw error
  }
}

/** An answer that only helps on a page, which is there without it: whatever came instead. */
export const ifAtAll = async <Answer>(asked: Promise<Answer>): Promise<Answer | undefined> => {
  try {
    return await asked
  } catch (error) {
    // There is no such thing, or nobody to ask. Anything else is for somebody to look into.
    if (!(error instanceof CouldNotAsk || (error instanceof SaidNo && error.code === 404))) logError('[meetings] something could not be looked up', error)
    return undefined
  }
}
