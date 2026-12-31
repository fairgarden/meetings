import { z } from 'zod'
import { ask } from './asking.ts'
import type { Approval } from './kinds.ts'
import { OF_A_DRAFT, type HeldTo } from './matters.ts'
import type { Meeting } from './meetings.ts'
import type { Site } from './site.ts'

/**
 * A change to the organization's documents that a meeting votes on. It is a
 * draft in procedure, which has its words: this service reads them there, and
 * tells procedure what the members decided. The vote is about one version of
 * it, by its digest, so that nothing changed since is taken for adopted.
 */

const VERSION = 'procedure.fairgarden.org/v1alpha1'
const TOKEN_TYPE = 'fg-amendment+jwt'

/** Whose approval of these words it takes before it goes on the members' agenda, and whether that is there. */
const Approvals = z.array(z.object({ from: z.string().min(1).max(200), name: z.string().trim().min(1).max(200), met: z.boolean() })).max(50).default([]).catch([]) satisfies z.ZodType<Approval[]>
const Day = z.string().regex(/^\d{4}-\d\d-\d\d$/).nullish().catch(null)
/** What a vote on it is held to, by the names that the documents' own policies have for that. Something new among them that this service has never heard of can't be asked about. */
export const Matters = z.array(z.enum(OF_A_DRAFT)).min(1).nullish().catch(null)
const wordsAsked = {
  /** It changes the bylaws, which take their own notice and vote. */
  bylaws: z.boolean().nullish().catch(null),
  heldTo: Matters,
  /** The day everybody who votes got these words in front of them; and the first one on which a vote on them counts, where the bylaws ask for a notice. */
  noticedOn: Day,
  voteFrom: Day,
  /** How many members their notice didn't get to. */
  unreached: z.number().int().nonnegative().nullish().catch(null),
}
const Amendment = z.object({
  apiVersion: z.literal(VERSION),
  kind: z.literal('Amendment'),
  metadata: z.object({ name: z.string().min(1) }),
  status: z.object({
    title: z.string().trim().min(1),
    state: z.enum(['open', 'review', 'approved', 'adopted', 'closed']),
    /** Which words these are: the digest of them all. */
    version: z.string().min(1).max(200),
    /** Everybody has to have had its exact words before the meeting that votes on it; and where that is so, whether they can still be changed there, as long as that goes no further than what was sent. */
    wordForWord: z.boolean().nullish().catch(null),
    within: z.boolean().nullish().catch(null),
    ...wordsAsked,
    approvals: Approvals,
    /** Each text it changes, as it is and as it would be. One that is new was nothing before, and one that goes is nothing after. */
    texts: z.array(z.object({ title: z.string().trim().min(1), before: z.string().nullable(), after: z.string().nullable() })),
    /** The day it takes effect, where that isn't as soon as it is adopted: a part of what is voted on. */
    effectiveOn: Day,
    /** Where in procedure it is changed. */
    editUrl: z.url({ protocol: /^https?$/ }),
  }),
})
export type Amendment = z.infer<typeof Amendment>['status'] & { draft: string }

const Listed = z.object({
  metadata: z.object({ name: z.string().min(1).max(200) }),
  status: z.object({ title: z.string().trim().min(1), state: z.enum(['open', 'review']), version: z.string().min(1).max(200).nullish().catch(null), wordForWord: z.boolean().nullish().catch(null), ...wordsAsked, approvals: Approvals, editUrl: z.url({ protocol: /^https?$/ }) }),
})
const AmendmentList = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('AmendmentList'), items: z.array(Listed).max(1000) })

/** One of the drafts there are to vote on. An `open` one can go on an agenda, and nobody can adopt it before it is sent for review. */
export interface ListedAmendment {
  draft: string
  title: string
  state: 'open' | 'review'
  version?: string | null
  approvals: Approval[]
  bylaws?: boolean | null
  wordForWord?: boolean | null
  heldTo?: HeldTo['to'] | null
  noticedOn?: string | null
  voteFrom?: string | null
  unreached?: number | null
  editUrl: string
}

/** What a vote on it is held to, as an item keeps it. Null where procedure doesn't say, as one that is older than that. */
export const heldToOf = ({ state, heldTo, noticedOn, voteFrom, unreached }: Pick<ListedAmendment, 'heldTo' | 'noticedOn' | 'voteFrom' | 'unreached'> & Pick<Amendment, 'state'>): HeldTo | null =>
  heldTo ? { to: heldTo, ...(noticedOn ? { noticedOn } : state === 'review' ? { isTelling: true } : {}), ...(voteFrom ? { voteFrom } : {}), ...(unreached ? { unreached } : {}) } : null

/** Every draft there is to vote on, those last worked on first. Throws as `ask` does. */
export const amendmentsOf = async (site: Site, { patienceMs }: { patienceMs?: number } = {}): Promise<ListedAmendment[]> =>
  (await ask(site, 'procedure', { path: 'amendments', type: TOKEN_TYPE, answer: AmendmentList, ...(patienceMs ? { patienceMs } : {}) })).items.map(({ metadata, status }) => ({ draft: metadata.name, ...status }))

/**
 * The body whose vote decides about the documents: everybody who votes in the
 * organization, also where that is a board without other members. Any other can
 * have a draft on its agenda and vote on what it thinks of it. That is written
 * in its minutes and adopts nothing, so procedure is not told.
 */
const DECIDES = 'membership'

/** Whether what a meeting of this body votes about the documents is told to procedure. */
export const decidesAmendments = (body: string): boolean => body === DECIDES

/** Which meeting it was: by its code, which it keeps for good, and by when it was called to order, which says which of two was the later one. */
export interface MeetingToldOf {
  id: string
  startedAt: string
}
export const meetingToldOf = ({ code, startedAt, startsAt }: Pick<Meeting, 'code' | 'startedAt' | 'startsAt'>): MeetingToldOf => ({ id: code, startedAt: (startedAt ?? startsAt).toISOString() })

/** What a meeting decided about one. */
export interface AmendmentVote {
  /** The version that was on the screen. */
  version: string
  /** Which telling of this meeting's vote on it: 1 at first, and one more each time that it is put right, or taken again. */
  revision: number
  /** Whose meeting it was, of those `decidesAmendments` is true of: any other is refused. */
  body: string
  /** The day of the meeting, as `2027-03-09`. */
  heldOn: string
  meeting: MeetingToldOf
  inFavor: number
  against: number
  abstained?: number
  /** How many could have voted. */
  entitled: number
  /** `false` where there was no vote after all: it is as it was before that. */
  taken?: false
  /** Where the minutes are. */
  minutes: string
}

const Recorded = z.object({
  apiVersion: z.literal(VERSION),
  kind: z.literal('AmendmentVote'),
  /** What is written down there by now, which is not what was sent where something newer was told before. */
  spec: z.object({ revision: z.number().int(), taken: z.boolean().catch(true) }),
  status: z.object({
    /** Whether it decides what it was about: enough took part, and enough were for it. */
    counts: z.boolean(),
    /** Whether an officer can put it into force now. */
    ready: z.boolean(),
    /** What it still needs, or why it does not count: sentences for the chair and the secretary, shown as they are. */
    missing: z.array(z.string().trim().min(1)).max(100),
    /** Where another meeting's vote is the one that counts: that one. The two before are of the draft with it then. */
    instead: z.object({ heldOn: z.iso.date(), minutes: z.url({ protocol: /^https?$/ }).optional().catch(undefined) }).optional(),
  }),
})
/** What procedure makes of a vote. It is written down there either way. */
export type VoteRecorded = z.infer<typeof Recorded>['status'] & z.infer<typeof Recorded>['spec']

const pathOf = (draft: string) => `amendments/${encodeURIComponent(draft)}`

/** A draft as it is now. Throws as `ask` does: `SaidNo` with 404 where there is none. */
export const amendmentAt = async (site: Site, draft: string, { patienceMs }: { patienceMs?: number } = {}): Promise<Amendment> => ({
  draft,
  ...(await ask(site, 'procedure', { path: pathOf(draft), type: TOKEN_TYPE, answer: Amendment, ...(patienceMs ? { patienceMs } : {}) })).status,
})

/** Tell procedure how the vote went, and read what comes of it. Throws as `ask` does: `SaidNo` with 409 where the draft is another by now, and with 422 `AnotherBody` where the vote was not the members', or `Finished` where it is in force, or given up. */
export const recordVote = async (site: Site, draft: string, spec: AmendmentVote): Promise<VoteRecorded> => {
  const said = await ask(site, 'procedure', { path: `${pathOf(draft)}/votes`, type: TOKEN_TYPE, body: { apiVersion: VERSION, kind: 'AmendmentVote', spec }, answer: Recorded, patienceMs: 15_000 })
  return { ...said.status, ...said.spec }
}
