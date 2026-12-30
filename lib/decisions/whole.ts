import { z } from 'zod'
import { ask, ifAtAll } from '../asking.ts'
import type { Site } from '../site.ts'
import type { TextOf } from './kinds.ts'
import { changeOf } from './looking.ts'
import type { Way } from './reading.ts'

/**
 * All of what a change does to the organization's documents, to be read as a
 * whole: every text it touches, from its first word to its last, and what the
 * apps go by from then on, each rule in words that procedure works out from the
 * rule itself, with what it answers in a few cases. The vote is about the
 * texts of `amendments.ts`; these are for whoever wants to know what they mean.
 */

const VERSION = 'procedure.fairgarden.org/v1alpha1'
const Words = z.string().trim().min(1)
const HOW = ['added', 'changed', 'removed'] as const
const How = z.enum(HOW).catch('changed')

const Text = z.object({ kind: z.string().catch('other'), title: Words, reference: Words.nullish().catch(null), change: How, before: z.string().nullable(), after: z.string().nullable() })
const Side = z.object({ words: z.string(), rego: z.string().nullish().catch(null) }).nullish()
const Rule = z.object({
  policy: z.string(),
  title: Words,
  change: How,
  /** Whether the words have everything that is other now. */
  inWords: z.boolean().catch(true),
  before: Side,
  after: Side,
  examples: z.array(z.object({ situation: Words, before: z.string().nullish(), after: z.string().nullish() })).max(100).nullish().catch(null),
})
const Read = z.object({ texts: z.array(Text).max(1000), rules: z.array(Rule).max(1000).nullish() })
const Day = z.string().regex(/^\d{4}-\d\d-\d\d$/).nullish().catch(null)

const AmendmentChange = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('AmendmentChange'), status: Read.extend({ version: z.string().nullish(), effectiveOn: Day }) })
const Correction = Read.extend({ heldOn: z.string().regex(/^\d{4}-\d\d-\d\d$/), state: z.string() })
const DecisionChange = z.object({ apiVersion: z.literal(VERSION), kind: z.literal('DecisionChange'), status: Read.extend({ effectiveOn: Day, corrections: z.array(Correction).max(1000).nullish().catch(null) }) })

export interface WholeText extends TextOf {
  /** Where it is printed: "Policy 2.1". */
  reference: string | null
  change: (typeof HOW)[number]
}
export interface RuleSide {
  words: string
  rego: string | null
}
export interface Rule {
  policy: string
  title: string
  inWords: boolean
  before: RuleSide | null
  after: RuleSide | null
  examples: { situation: string; before: string | null; after: string | null }[]
}
export interface Changed {
  texts: WholeText[]
  rules: Rule[]
}
export interface Whole extends Changed {
  /** The day it takes effect, where that isn't as soon as it is adopted. */
  effectiveOn: string | null
  /** What the minutes put right about it since, the first first, each with the day that was approved, and whether it is in force. */
  corrections: (Changed & { heldOn: string; isInForce: boolean })[]
}

const sideOf = (side: z.infer<typeof Side>): RuleSide | null => (side ? { words: side.words, rego: side.rego ?? null } : null)
const changedOf = ({ texts, rules }: z.infer<typeof Read>): Changed => ({
  texts: texts.map(({ title, reference, change, before, after }) => ({ title, reference: reference ?? null, change, before, after })),
  rules: (rules ?? []).map(({ policy, title, inWords, before, after, examples }) => ({
    policy,
    title,
    inWords,
    before: sideOf(before),
    after: sideOf(after),
    examples: (examples ?? []).map(({ situation, before: was = null, after: is = null }) => ({ situation, before: was, after: is })),
  })),
})

/** The rules are compiled for it, which takes a second or so the first time. */
const PATIENCE_MS = 15_000

/** All of what a draft changes. Throws as `ask` does. */
export const wholeOfDraft = async (site: Site, draft: string): Promise<Whole> => {
  const { effectiveOn, ...read } = (await ask(site, 'procedure', { path: `amendments/${encodeURIComponent(draft)}/change`, type: 'fg-amendment+jwt', answer: AmendmentChange, patienceMs: PATIENCE_MS })).status
  return { ...changedOf(read), effectiveOn: effectiveOn ?? null, corrections: [] }
}
const wholeOfDecision = async (site: Site, uid: string): Promise<Whole> => {
  const { effectiveOn, corrections, ...read } = (await ask(site, 'procedure', { path: `decisions/${encodeURIComponent(uid)}/change`, type: 'fg-decision+jwt', answer: DecisionChange, patienceMs: PATIENCE_MS })).status
  return {
    ...changedOf(read),
    effectiveOn: effectiveOn ?? null,
    // What nobody took any further isn't what the documents say.
    corrections: (corrections ?? []).filter(({ state }) => state !== 'given-up').map((one) => ({ ...changedOf(one), heldOn: one.heldOn, isInForce: one.state === 'in-force' })),
  }
}

/**
 * The same of what carries a decision out: undefined where that is nothing in
 * the documents, or nobody has written it, and null where it can't be had just
 * now. A value that nobody has told procedure so far has its texts alone.
 */
export const wholeOf = async (site: Site, way: Way): Promise<Whole | null | undefined> => {
  const { does, says, toldAt, id } = way
  if (does.what === 'hand' || does.what === 'kept' || does.what === 'service') return undefined
  const read = async (): Promise<Whole | null> => {
    if (does.what === 'amendment') return wholeOfDraft(site, does.draft)
    if (toldAt) return wholeOfDecision(site, id)
    const draft = does.what === 'draft' ? (says?.draft?.name ?? does.draft) : null
    if (draft) return wholeOfDraft(site, draft)
    const change = await changeOf(site, way)
    return change && { texts: change.texts.map((one) => ({ ...one, reference: null, change: one.before === null ? 'added' : one.after === null ? 'removed' : 'changed' })), rules: [], effectiveOn: change.effectiveOn, corrections: [] }
  }
  const whole = await ifAtAll(read())
  if (!whole) return null
  return whole.texts.length + whole.rules.length === 0 ? undefined : whole
}
