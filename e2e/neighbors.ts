import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import type http from 'node:http'
import { createLocalJWKSet, decodeJwt, decodeProtectedHeader, importJWK, jwtVerify, SignJWT, type JSONWebKeySet, type JWK } from 'jose'
import { isMeeting, membersDoes, procedureDecides, startOf } from './neighbor-decisions.ts'

/**
 * Stands in for the services that this one asks something: members, procedure
 * and delivery, each under its own name, as a monolith would mount them, and
 * the id service, as far as it says who holds which position, and is told who
 * was elected. They keep what they are sent, and answer as was agreed with the
 * real ones. Nobody who signs otherwise than a service does gets anything.
 *
 * The browser tests have one of these beside the id service (`mock-id.ts`), and
 * the unit tests one of their own (`test/helpers/neighbors.ts`).
 */

export type NeighborName = 'members' | 'procedure' | 'delivery' | 'id'

export interface Person {
  account: string
  /** What the others know them by; null for one who gave no name. */
  name: string | null
  roles: string[]
  /** Every body they are on, by the name it goes by in a request. */
  bodies: string[]
  /** Those they preside over, and those whose minutes they keep. */
  chairs?: string[]
  writes?: string[]
}

const WHOLE = ['membership', 'board', 'executive']
const TOOLS = 'committee:tool'

/** Seven people of a garden. The id service signs each of them in by their first name. */
export const PEOPLE: readonly Person[] = [
  { account: 'ana', name: 'Ana R.', roles: ['President', 'officers', 'board'], bodies: WHOLE, chairs: WHOLE },
  { account: 'ben', name: 'Ben O.', roles: ['Secretary', 'officers', 'board'], bodies: WHOLE, writes: WHOLE },
  { account: 'cleo', name: 'Cleo M.', roles: ['Treasurer', 'officers', 'board'], bodies: WHOLE },
  // Who books the places: a vice president, as is usual where no document says.
  { account: 'vera', name: 'Vera K.', roles: ['Vice President', 'officers', 'board'], bodies: WHOLE },
  { account: 'dan', name: 'Dan W.', roles: ['Tool Committee Head'], bodies: ['membership', TOOLS], chairs: [TOOLS] },
  { account: 'eva', name: 'Eva S.', roles: ['Tool Committee'], bodies: ['membership', TOOLS] },
  { account: 'finn', name: 'Finn L.', roles: [], bodies: ['membership'] },
]

export interface Holder {
  account: string
  position: { id: string; title: string }
  from?: string
  until?: string
}

/** Who holds what, as the id service has it. */
export const HOLDERS: readonly Holder[] = [
  { account: 'ana', position: { id: 'president', title: 'President' }, from: '2026-01-13', until: '2027-01-12' },
  { account: 'ben', position: { id: 'secretary', title: 'Secretary' }, from: '2026-01-13', until: '2027-01-12' },
  { account: 'cleo', position: { id: 'treasurer', title: 'Treasurer' }, from: '2025-01-14' },
  { account: 'vera', position: { id: 'vice-president', title: 'Vice President' }, from: '2026-01-13', until: '2027-01-12' },
]

/** A vote on a draft at one meeting, as it was told last. */
interface VoteThere {
  revision: number
  taken: boolean
  version?: string
  inFavor?: number
  against?: number
  heldOn?: string
  meeting?: { id: string; startedAt: string }
  minutes?: string
}

export interface Draft {
  title: string
  state: 'open' | 'review' | 'approved' | 'adopted' | 'closed'
  version: string
  texts: { title: string; before: string | null; after: string | null }[]
  /** The day it takes effect, where that isn't as soon as it is adopted. */
  effectiveOn?: string
  /** What the apps go by, as it would be. */
  rules?: Rule[]
  /** Everybody has to have had its words, and whether they can still be changed at the meeting. */
  wordForWord?: boolean
  within?: boolean
  bylaws?: boolean
  /** What a vote on it is held to; the day everybody had it in front of them; and the first one a vote on it counts. */
  heldTo?: ('bylaws' | 'decision' | 'again')[]
  noticedOn?: string
  voteFrom?: string
  /** How many members were not told of it. */
  unreached?: number
  /** Why not everybody has been told of it yet, in a sentence, for as long as that is so: then there are no days either. */
  untold?: string
  /** Whose approval it takes before it goes on the members' agenda. */
  approvals?: { from: string; name: string; met: boolean }[]
}
/** One rule of the documents, in words and as it is, and what it answers. */
export interface Rule {
  policy: string
  title: string
  change: 'added' | 'changed' | 'removed'
  inWords: boolean
  before: { words: string; rego: string | null } | null
  after: { words: string; rego: string | null } | null
  examples: { situation: string; from: 'documents' | 'worked-out'; before: string | null; after: string | null }[]
}
/** The texts of a change as they are read whole. */
export const readWhole = (texts: Draft['texts']) => texts.map(({ title, before, after }) => ({ kind: 'section', name: null, title: title.replace(/^Section [\d.]+: /, ''), ...(/^Section [\d.]+/.test(title) ? { reference: /^Section [\d.]+/.exec(title)![0] } : {}), change: before === null ? 'added' : after === null ? 'removed' : 'changed', before, after }))

/** One request that one of them was sent. */
export interface Kept {
  to: NeighborName
  method: string
  /** What comes after `/api/v1alpha1/`. */
  path: string
  body?: { kind?: string; metadata?: { name?: string }; spec: Record<string, any> }
}

/** One mailing as delivery has it: to each by email, or in a letter that somebody prints and mails. */
export interface Mailing {
  name: string
  subject: string
  /** Everybody it is for, and those of them who get a letter. */
  to: string[]
  letters: string[]
  mailed: string[]
  cancelled: string[]
  /** When its emails go; undefined where that was at once. */
  sendAt?: number
  timeZone?: string
  /** It is of no use from then on. */
  before?: number
  /** Until when each proof is good, the first that is not. */
  provenUntil: number
}

/** How each request is signed, so that one for something else is of no use. */
const TYPES: [path: RegExp, type: string][] = [
  [/^members rosterreviews$/, 'fg-roster+jwt'],
  [/^members availabilityreviews$/, 'fg-availability+jwt'],
  [/^procedure amendments(?:\/[^/]+(?:\/(?:votes|change))?)?$/, 'fg-amendment+jwt'],
  [/^procedure (?:settings|decisions(?:\/[^/]+(?:\/(?:approval|change))?)?)$/, 'fg-decision+jwt'],
  [/^members committeeresults$/, 'fg-committee+jwt'],
  [/^members meeting(?:actions|results)$/, 'fg-action+jwt'],
  [/^id positionreviews$/, 'fg-position+jwt'],
  [/^id electionresults$/, 'fg-election+jwt'],
  [/^delivery (?:deliveries|mailings|mailings\/[^/]+)$/, 'fg-delivery+jwt'],
]

/** A change of a few paragraphs in two texts, of which most stays as it is. */
const PLOT_CARE: Draft = {
  title: 'Caring for a plot',
  state: 'review',
  version: 'sha256-care',
  texts: [
    {
      title: 'Section 2.4: Caring for a plot',
      before: [
        'Planting',
        'A plot is planted by May 15. The garden committee writes to a member whose plot is not planted by then. After two weeks it may give the plot to the next person on the waiting list.',
        'Watering',
        'Each member waters their own plot. A member who is away asks somebody else to do it, and tells the garden committee who that is.',
        'Paths',
        'Members keep the path beside their plot free of weeds, tools, and hoses. The paths are wide enough for a wheelchair, and stay so.',
      ].join('\n\n'),
      after: [
        'Planting',
        'A plot is planted by June 1. The garden committee writes to a member whose plot is not planted by then, and offers help. After four weeks it may give the plot to the next person on the waiting list.',
        'Watering',
        'Each member waters their own plot, before 9 in the morning or after 6 in the evening. A member who is away asks somebody else to do it, and tells the garden committee who that is.',
        'Paths',
        'Members keep the path beside their plot free of weeds, tools, and hoses. The paths are wide enough for a wheelchair, and stay so.',
      ].join('\n\n'),
    },
    {
      title: 'Section 5.1: Work days',
      before: 'There is a work day on the first Saturday of each month from April to October. Every member comes to three of them.',
      after: 'There is a work day on the first Saturday of each month from April to October. Every member comes to four of them, or does as many hours at another time. The garden committee keeps a list of what can be done alone.',
    },
  ],
  rules: [
    {
      policy: 'plot-use',
      title: 'When a plot is given to somebody else',
      change: 'changed',
      inWords: true,
      before: { words: 'A plot may be given to the next person on the waiting list if all of these are true:\n(a) it is after May 15;\n(b) the plot is not planted; and\n(c) the committee wrote to its member at least 2 weeks ago.', rego: 'package handbook.policies["plot-use"]\n\ndefault may_give := false\n\nmay_give if {\n\tinput.today > "05-15"\n\tnot input.plot.planted\n\tinput.plot.days_since_letter >= 14\n}' },
      after: { words: 'A plot may be given to the next person on the waiting list if all of these are true:\n(a) it is after June 1;\n(b) the plot is not planted; and\n(c) the committee wrote to its member at least 4 weeks ago.', rego: 'package handbook.policies["plot-use"]\n\ndefault may_give := false\n\nmay_give if {\n\tinput.today > "06-01"\n\tnot input.plot.planted\n\tinput.plot.days_since_letter >= 28\n}' },
      examples: [
        { situation: 'It is May 30, the plot is not planted, and the committee wrote 15 days ago.', from: 'documents', before: 'The plot may be given to somebody else.', after: 'The member keeps the plot.' },
        { situation: 'It is June 20, the plot is not planted, and the committee wrote 30 days ago.', from: 'documents', before: 'The plot may be given to somebody else.', after: 'The plot may be given to somebody else.' },
      ],
    },
  ],
}

const digestOf = (text: string) => createHash('sha256').update(text).digest('base64url')
const keyNamed = (kid: string): JWK => ({ ...(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }) as JWK), kid, alg: 'ES256', use: 'sig' })
const published = ({ d: _, ...jwk }: JWK) => jwk

export interface Around {
  /** Where these are. */
  url: () => string
  /** Where the service that asks is, and the keys it publishes. */
  asker: () => string
  keys: () => Promise<JSONWebKeySet>
  /** Where the id service is, and what it knows the service that asks as. */
  id: () => string
  client?: string
}

export const neighborsOf = ({ url, asker, keys, id, client = 'meetings' }: Around) => {
  const own: Record<Exclude<NeighborName, 'id'>, JWK> = { members: keyNamed('members'), procedure: keyNamed('procedure'), delivery: keyNamed('delivery') }
  const seen = new Set<string>()
  const mailings = new Map<string, Mailing>()
  const known = new Map<string, string>()
  /** What meetings decided, by what each decision goes by, with how everything was before it. */
  const elected = new Map<string, { revision: number; before: Holder[] }>()
  const joined = new Map<string, { revision: number; before: Person[] }>()
  const decides = procedureDecides({ drafts: () => neighbors.drafts, urlOf: () => neighbors.urlOf('procedure') })
  const does = membersDoes()
  /** Who has it by now. */
  const goneOf = ({ to, letters, mailed, cancelled, sendAt }: Mailing): string[] => to.filter((account) => !cancelled.includes(account) && (letters.includes(account) ? mailed.includes(account) : sendAt === undefined || sendAt <= Date.now()))
  const neighbors = {
    /** Everything they were sent and took, the first first. */
    kept: [] as Kept[],
    people: [...PEOPLE],
    holders: [...HOLDERS],
    /** When each person is free, by the day, from which hour until which; none for whoever has not said. */
    free: {} as Record<string, Record<string, [from: number, to: number]>>,
    /** The vote on each draft at each meeting, by the name of the one and the minutes of the other, as it was told last. */
    votes: new Map<string, VoteThere>(),
    drafts: new Map<string, Draft>([
      ['plot-sizes', { title: 'Smaller plots', state: 'review', version: 'sha256-one', texts: [{ title: 'Section 2.3: Plots', before: 'A plot is 100 square feet.', after: 'A plot is 80 square feet.' }] }],
      ['plot-care', PLOT_CARE],
    ]),
    /** What procedure makes of what a meeting decided, and what members does for one. */
    decides,
    does,
    /** Whose notice delivery mails to them, by their accounts, in place of an email. */
    byLetter: [] as string[],
    /** How many members are suspended, where members says that: it doesn't yet. */
    suspended: undefined as number | undefined,
    mailings,
    /** Somebody mailed that many of its letters. */
    mail: (name: string, many: number) => {
      const { letters, mailed, cancelled } = mailings.get(name)!
      mailed.push(...letters.filter((one) => !mailed.includes(one) && !cancelled.includes(one)).slice(0, many))
    },
    /** Whatever has not gone of it doesn't: taken back by whoever sent it, or stopped by somebody who looks after deliveries. */
    stop: (name: string) => {
      const one = mailings.get(name)!
      one.cancelled = one.to.filter((account) => !goneOf(one).includes(account))
    },
    /** What one of them answers instead, where it is not itself: the status, and what comes with it. */
    instead: (() => undefined) as (kept: Kept) => { status: number; body?: string; afterMs?: number } | undefined,
    /** What one of them does as it is asked to, and its answer never gets there. */
    loses: (() => false) as (kept: Kept) => boolean,
    urlOf: (name: NeighborName) => (name === 'id' ? id() : `${url()}/${name}`),
    keyOf: (name: keyof typeof own) => own[name],
    /** What one of them signs, as when it says that something has changed. */
    sign: async (name: keyof typeof own, claims: Record<string, unknown>, { type, audience = asker(), goodFor = '60s' }: { type: string; audience?: string; goodFor?: string }) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'ES256', kid: name, typ: type })
        .setIssuer(neighbors.urlOf(name))
        .setAudience(audience)
        .setJti(randomUUID())
        .setIssuedAt()
        .setExpirationTime(goodFor)
        .sign(await importJWK(own[name], 'ES256')),
    /** Answers a request that is for one of them, and leaves any other alone. */
    handle: async (request: http.IncomingMessage, response: http.ServerResponse): Promise<boolean> => {
      const { pathname } = new URL(request.url ?? '/', 'http://localhost')
      const idApi = `${new URL(id()).pathname.replace(/\/$/, '')}/api/v1alpha1/`
      const [, name, rest = ''] = pathname.startsWith(idApi) ? [undefined, 'id', pathname.slice(idApi.length)] : (/^\/(members|procedure|delivery)\/(.+)$/.exec(pathname) ?? [])
      if (!name) return false
      const to = name as NeighborName
      const says = (status: number, what: unknown) => void response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(what))
      const no = (code: number, reason: string, message: string) => says(code, { apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message })
      if (rest === 'auth/jwks' && to !== 'id') {
        says(200, { keys: [published(own[to])] })
        return true
      }
      let text = ''
      for await (const chunk of request) text += chunk
      const path = rest.replace(/^api\/v1alpha1\//, '')
      const type = TYPES.find(([asked]) => asked.test(`${to} ${path}`))?.[1]
      if (!type) {
        no(404, 'NotFound', 'There is nothing at this address.')
        return true
      }
      const kept: Kept = { to, method: request.method ?? 'GET', path, ...(text ? { body: JSON.parse(text) as Kept['body'] } : {}) }
      const instead = neighbors.instead(kept)
      if (instead) {
        if (instead.afterMs) await new Promise((resolve) => setTimeout(resolve, instead.afterMs))
        response.writeHead(instead.status, { 'content-type': 'application/json' }).end(instead.body ?? '')
        return true
      }
      const { uid } = kept.body?.spec ?? {}
      if (!(await isSigned(request, { to, type, ...(path === 'electionresults' || path === 'meetingresults' ? { subject: String(uid) } : {}), about: text || (kept.method === 'DELETE' ? `DELETE ${path}` : path) }))) {
        no(401, 'Unauthorized', 'Sign it as a service of this site does.')
        return true
      }
      neighbors.kept.push(kept)
      const [status, body] = path === 'meetingactions' ? does.list(String(decodeJwt(String(request.headers.authorization).replace('Bearer ', '')).body)) : answers[to](path, kept.body?.spec ?? {}, kept)
      if (neighbors.loses(kept)) response.writeHead(502).end()
      else if (status >= 400) no(status, body as string, 'Not that.')
      else says(status, body)
      return true
    },
  }

  /** Whether a request is this service's, for that one alone, about just this, and new. */
  const isSigned = async (request: http.IncomingMessage, { to, type, about, subject }: { to: NeighborName; type: string; about: string; subject?: string }): Promise<boolean> => {
    const token = String(request.headers.authorization ?? '').replace('Bearer ', '')
    try {
      const { payload } = await jwtVerify(token, createLocalJWKSet(await keys()), {
        // The id service knows its clients by their names, and has them say what it is about.
        issuer: to === 'id' ? client : asker(),
        audience: neighbors.urlOf(to),
        typ: type,
        ...(subject === undefined ? {} : { subject }),
        maxTokenAge: '2m',
        requiredClaims: ['jti', 'exp', 'digest', ...(to === 'id' ? ['sub'] : [])],
      })
      if (payload.digest !== digestOf(about) || seen.has(payload.jti!)) return false
      seen.add(payload.jti!)
      return decodeProtectedHeader(token).alg === 'ES256'
    } catch {
      return false
    }
  }

  type Said = [status: number, body: unknown]
  const isResult = ({ uid, revision, meeting }: Record<string, any>) => /^[\w.:-]{1,100}$/.test(uid) && Number.isSafeInteger(revision) && revision > 0 && meeting?.body && meeting.name && /^\d{4}-\d\d-\d\d$/.test(meeting.heldOn) && String(meeting.url).startsWith(asker())
  /** Who holds a position by what a meeting decided. What it said last takes the place of all that it said before. */
  const electedBy = (spec: Record<string, any>): Said => {
    const { uid, revision, position, takesOffice, leavesOffice } = spec
    if (!isResult(spec) || !position?.id || !position.title) return [422, 'Invalid']
    const of = (one: Holder) => one.position.id === position.id
    const was = elected.get(uid)
    const answer = (status: number): Said => [status, { apiVersion: ID, kind: 'ElectionResult', spec, status: { revision: elected.get(uid)!.revision, holders: neighbors.holders.filter(of).map(({ position: _, from = null, until = null, account }) => ({ account, from, until })) } }]
    if (was && was.revision >= revision) return answer(200)
    if ([...takesOffice, ...leavesOffice].some(({ account }) => !neighbors.people.some((one) => one.account === account))) return [422, 'AccountNotHere']
    const before = was?.before ?? neighbors.holders.filter(of)
    const goes = new Set([...takesOffice, ...leavesOffice].map(({ account }: { account: string }) => account))
    elected.set(uid, { revision, before })
    neighbors.holders = [...neighbors.holders.filter((one) => !of(one)), ...before.filter(({ account }) => !goes.has(account)), ...takesOffice.map(({ account, from, until }: Record<string, any>) => ({ account, position, from, ...(until ? { until } : {}) }))]
    return answer(201)
  }
  /** Who is on a committee by what a meeting decided. */
  const joinedBy = ({ uid, revision, meeting, committee, created, joined: come, left: gone, ...others }: Record<string, any>): Said => {
    if (!isResult({ uid, revision, meeting }) || !committee?.name || (created !== undefined && created !== true) || Object.keys(others).length > 0 || come.some((account: string) => gone.includes(account))) return [422, 'Invalid']
    const id: string = committee.id ?? committee.name.toLowerCase().replace(/ committee$/, '').replace(/\W+/g, '-')
    const body = `committee:${id}`
    const was = joined.get(uid)
    const isTaken = !was || was.revision < revision
    if (isTaken) {
      const before = was?.before ?? neighbors.people
      const is = (all: string[], account: string) => all.includes(account)
      joined.set(uid, { revision, before })
      neighbors.people = neighbors.people.map((one) => {
        const had = before.find(({ account }) => account === one.account)?.bodies.includes(body) ?? false
        return { ...one, bodies: [...one.bodies.filter((each) => each !== body), ...((had || is(come, one.account)) && !is(gone, one.account) ? [body] : [])] }
      })
    }
    const notMembers = [...come, ...gone].filter((account: string) => !neighbors.people.some((one) => one.account === account))
    return [isTaken ? 201 : 200, { apiVersion: MEMBERS, kind: 'CommitteeResult', status: { revision: joined.get(uid)!.revision, notMembers, ...(does.leavesNobody ? { reason: 'NobodyLeft', message: 'Nobody can let new members in now. Give somebody a position in the id service.' } : {}), committee: { id, name: committee.name } } }]
  }
  const ID = 'id.fairgarden.org/v1alpha1'
  const MEMBERS = 'members.fairgarden.org/v1alpha1'
  const rosterOf = ({ body }: Record<string, any>): Said => [
    201,
    {
      apiVersion: MEMBERS,
      kind: 'RosterReview',
      spec: { body },
      status: {
        people: neighbors.people
          .filter(({ bodies }) => bodies.includes(body))
          .map(({ account, name, roles, chairs = [], writes = [] }) => ({ account, name, positions: roles.filter((role) => /^[A-Z]/.test(role)), chairs: chairs.includes(body), keepsMinutes: writes.includes(body), votes: true })),
        ...(body === 'membership' ? { withoutAccount: 2, suspended: neighbors.suspended } : {}),
      },
    },
  ]

  const at = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  const weekOf = ({ accounts, minutes, from, to }: Record<string, any>): Said => {
    const asked = neighbors.people.filter(({ account }) => (accounts as string[]).includes(account))
    const weeks = asked.flatMap(({ account }) => (neighbors.free[account] ? [neighbors.free[account]] : []))
    const counted = { of: asked.length, answered: weeks.length }
    const answer = (status: object): Said => [201, { apiVersion: MEMBERS, kind: 'AvailabilityReview', status: { ...counted, ...status } }]
    if (weeks.length < 3) return answer({ slots: [], suggested: [], reason: 'TooFew' })
    const slots = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].flatMap((day) => {
      const found = []
      for (let starts = inMinutes(from); starts + minutes <= inMinutes(to); starts += 30) {
        const free = weeks.filter((week) => week[day] && week[day][0] * 60 <= starts && starts + minutes <= week[day][1] * 60).length
        if (free > 0) found.push({ day, starts: at(starts), free })
      }
      return found
    })
    const best = [...slots].sort((one, other) => other.free - one.free).slice(0, 1)
    return answer({ slots, suggested: best.map(({ day, starts, free }) => ({ day, starts, ends: at(inMinutes(starts) + minutes), free })) })
  }

  /** What delivery refuses. */
  const isWrong = ({ category = 'AtOnce', digest, readBy, unsubscribe, files = [], html, text, subject }: Record<string, any>): boolean =>
    !html || !text || !subject || /[\r\n]/.test(subject) || (digest && (files.length > 0 || category === 'AtOnce')) || (readBy && !digest) || (unsubscribe && category !== 'AtOnce') || files.length > 10

  const DELIVERY = 'delivery.fairgarden.org/v1alpha1'
  const DAY_MS = 24 * 60 * 60 * 1000
  const isZone = (name: string) => {
    try {
      return Boolean(new Intl.DateTimeFormat('en', { timeZone: name }))
    } catch {
      return false
    }
  }
  /** Whether it takes a time for something to go at: not too far away, while it is still of use, and while whoever sends it may write to everybody. */
  const canGoAt = (sendAt: number, { before = Infinity, provenUntil }: Pick<Mailing, 'before' | 'provenUntil'>): boolean =>
    sendAt <= Date.now() || (sendAt <= Date.now() + 40 * DAY_MS && sendAt < before && provenUntil >= Math.min(sendAt + DAY_MS, before))
  const asMailing = (one: Mailing, more: object = {}) => {
    const { name, to, letters, mailed, cancelled, sendAt, timeZone } = one
    const sent = goneOf(one).length
    const left = letters.filter((account) => !mailed.includes(account) && !cancelled.includes(account)).length
    return {
      apiVersion: DELIVERY,
      kind: 'Mailing',
      metadata: { name },
      spec: sendAt === undefined ? {} : { sendAt: new Date(sendAt).toISOString(), timeZone },
      status: { total: to.length, waiting: to.length - sent - cancelled.length, sent, delivered: 0, failed: 0, cancelled: cancelled.length, ...(sendAt === undefined ? {} : { letters: { toMail: left, mailed: mailed.length } }), ...more },
    }
  }
  /** What is done with one that is there. */
  const withMailing = (one: Mailing | undefined, { method, body }: Kept): Said => {
    if (!one) return [404, 'NotFound']
    if (method === 'GET') return [200, asMailing(one)]
    if (method === 'DELETE') {
      neighbors.stop(one.name)
      return [200, asMailing(one, { takenBack: one.cancelled.length, gone: goneOf(one).length })]
    }
    const { spec = {}, metadata } = body ?? {}
    if (Object.keys(spec).join() !== 'sendAt' || metadata?.name !== one.name) return [422, 'Invalid']
    if (one.sendAt === undefined || one.sendAt <= Date.now() || one.cancelled.length > 0) return [409, 'Conflict']
    const sendAt = Date.parse(spec.sendAt)
    if (!canGoAt(sendAt, one)) return [422, 'Invalid']
    one.sendAt = Math.max(sendAt, Date.now())
    return [200, asMailing(one)]
  }

  const PROCEDURE = 'procedure.fairgarden.org/v1alpha1'
  const answers: Record<NeighborName, (path: string, spec: Record<string, any>, kept: Kept) => Said> = {
    members: (path, spec) => (path === 'rosterreviews' ? rosterOf(spec) : path === 'meetingresults' ? does.take(spec) : path === 'committeeresults' ? joinedBy(spec) : weekOf(spec)),
    id: (path, { accounts, ...spec }) => {
      if (path === 'electionresults') return electedBy(spec)
      const holders = neighbors.holders.filter(({ account }) => !accounts || (accounts as string[]).includes(account))
      return [201, { apiVersion: ID, kind: 'PositionReview', status: { holders } }]
    },
    procedure: (path, spec, kept) => {
      if (!path.startsWith('amendments')) return decides.answer(path, spec, kept)
      const [, id, part] = path.split('/')
      if (id === undefined) {
        const listed = [...neighbors.drafts].filter(([, { state }]) => state === 'open' || state === 'review')
        return [200, { apiVersion: PROCEDURE, kind: 'AmendmentList', metadata: {}, items: listed.map(([name, { title, state, version, approvals = [], bylaws, wordForWord, heldTo, noticedOn, voteFrom, unreached }]) => ({ apiVersion: PROCEDURE, kind: 'Amendment', metadata: { name }, status: { title, state, version, approvals, bylaws, wordForWord, heldTo, noticedOn, voteFrom, unreached, editUrl: `${neighbors.urlOf('procedure')}/drafts/${name}` } })) }]
      }
      const draft = neighbors.drafts.get(decodeURIComponent(id))
      if (!draft) return [404, 'NotFound']
      if (part === 'change') return [200, { apiVersion: PROCEDURE, kind: 'AmendmentChange', metadata: { name: id }, status: { version: draft.version, ...(draft.effectiveOn ? { effectiveOn: draft.effectiveOn } : {}), texts: readWhole(draft.texts), rules: draft.rules ?? [] } }]
      if (part === undefined) return [200, { apiVersion: PROCEDURE, kind: 'Amendment', metadata: { name: id }, status: { ...draft, editUrl: `${neighbors.urlOf('procedure')}/drafts/${id}` } }]
      // Only everybody who votes decides about the documents. A committee's vote is what it thinks of them.
      if (spec.body !== 'membership') return [422, 'AnotherBody']
      const { revision, taken = true } = spec as { revision: number; taken?: boolean }
      if (!isMeeting(spec.meeting)) return [422, 'Invalid']
      // One vote is one draft at one meeting, whatever its day and its address.
      const its = `${decodeURIComponent(id)} `
      const vote = its + spec.meeting.id
      const known = neighbors.votes.get(vote)
      const { version, inFavor, against, heldOn, meeting, minutes } = spec
      /** The votes there are on what it says now, the one that counts last: of each meeting its own, and the latest meeting's counts. */
      const standing = () => [...neighbors.votes].flatMap(([name, one]) => (name.startsWith(its) && one.taken && one.version === draft.version ? [one] : [])).sort((a, b) => startOf(a.meeting) - startOf(b.meeting))
      const answer = (status: 200 | 201): Said => {
        const is = standing().at(-1)
        const mine = neighbors.votes.get(vote)!
        // Procedure asks the documents. Here more for it than against it is enough.
        const isEnough = is !== undefined && is.inFavor! > is.against!
        const instead = is && is !== mine ? { heldOn: is.heldOn, meeting: is.meeting, minutes: is.minutes } : undefined
        const isEarly = is !== undefined && draft.voteFrom !== undefined && is.heldOn! < draft.voteFrom
        const ready = isEnough && !isEarly && !draft.untold && draft.state !== 'open'
        // On its way to the repository, and not ready any more: it is back where people look at it.
        if (draft.state === 'approved' && !ready) draft.state = 'review'
        return [
          status,
          {
            apiVersion: PROCEDURE,
            kind: 'AmendmentVote',
            spec: { ...spec, revision: mine.revision, ...(mine.taken ? {} : { taken: false, inFavor: 0, against: 0, abstained: 0, entitled: 0 }) },
            status: { counts: mine.taken && !instead && ready, ready, missing: [...(instead && mine.taken ? [`They voted on it again on ${instead.heldOn}, and that is the vote on it now.`] : []), ...(is && !isEnough ? ['It did not get enough votes.'] : []), ...(isEarly ? [`A vote on it counts from ${draft.voteFrom} on.`] : []), ...(draft.untold ? [draft.untold] : [])], ...(instead ? { instead } : {}) },
          },
        ]
      }
      // What was held up on its way changes nothing, and has what is written down as its answer.
      if (known && revision <= known.revision) return answer(200)
      const write = (): Said => {
        neighbors.votes.set(vote, { revision, taken, version, inFavor, against, heldOn, meeting, minutes })
        return answer(201)
      }
      if (!taken) return draft.state === 'adopted' ? [422, 'Finished'] : write()
      if (spec.inFavor + spec.against + (spec.abstained ?? 0) > spec.entitled) return [422, 'Invalid']
      // Changed since they voted: those are not the words they decided on.
      if (spec.version !== draft.version) return [409, 'Conflict']
      if (draft.state === 'adopted' || draft.state === 'closed') return [422, 'Finished']
      // Nobody has been sent it, unless they have voted on the same words before.
      if (draft.state === 'open' && standing().length === 0) return [422, 'NotInReview']
      return write()
    },
    delivery: (path, spec, kept) => {
      const [kind, name] = path.split('/')
      if (name !== undefined) return withMailing(mailings.get(name), kept)
      const { recipient, recipients = [recipient], ...words } = spec
      const { sendAt, timeZone, category, readBy, expiresAt, subject } = spec
      const before = readBy ?? expiresAt
      const one: Mailing = {
        name: digestOf(String(spec.idempotencyKey)).replace(/[^\w-]/g, '').slice(0, 20),
        subject,
        to: recipients.map(({ account }: { account: string }) => account),
        letters: neighbors.byLetter.filter((account) => recipients.some((whom: { account: string }) => whom.account === account)),
        mailed: [],
        cancelled: [],
        ...(sendAt ? { sendAt: Date.parse(sendAt), timeZone: timeZone ?? 'UTC' } : {}),
        ...(before ? { before: Date.parse(before) } : {}),
        provenUntil: Math.min(...recipients.map(({ proof }: { proof: string }) => decodeJwt(proof).exp! * 1000)),
      }
      if (isWrong(spec) || (timeZone && (!sendAt || !isZone(timeZone))) || (sendAt && (category === 'CanWait' || !canGoAt(one.sendAt!, one)))) return [422, 'Invalid']
      // By the same key it is the same thing: sent once, and something else with it is refused.
      const said = digestOf(JSON.stringify([words, recipients.map(({ proof: _, ...whom }: { proof: string }) => whom)]))
      if (known.has(one.name) && known.get(one.name) !== said) return [409, 'Conflict']
      const isThere = known.has(one.name)
      known.set(one.name, said)
      if (kind === 'mailings' && !isThere) mailings.set(one.name, one)
      return [isThere ? 200 : 201, { apiVersion: DELIVERY, kind: kind === 'mailings' ? 'Mailing' : 'Delivery', metadata: { name: one.name } }]
    },
  }
  return neighbors
}
export type Neighbors = ReturnType<typeof neighborsOf>
