import type { Named } from '../kinds.ts'
import type { InsteadOf } from '../live/kinds.ts'
import type { Matter } from '../matters.ts'

/**
 * What there is of a decision: what it is, what carries it out, and how far
 * that has come. Free of what only a server has: the tables, the pages, and the
 * browser all have these.
 */

/** What somebody looks for one by. The first three are of the templates that come with the app. */
export const DECISION_KINDS = ['purchase', 'project', 'event', 'other'] as const
export type DecisionKind = (typeof DECISION_KINDS)[number]

/** What a setting or a service can be given. */
export type Given = string | number | boolean
/** Where that comes from: a blank of the motion, or what somebody gave it as the two were tied, with what that reads as. */
export type From = { blank: string } | { is: Given; says: string }

/** Something in the documents that a motion can change by a value alone, as procedure had it when somebody chose it. */
export interface Setting {
  name: string
  /** What the policy is called, and what of it this is: "Dues", "How much are they for a year?" */
  title: string
  label: string
  type: 'number' | 'money' | 'choice' | 'yes-no' | 'time'
  value: Given
  unit?: string
  choices?: { id: string; label: string }[]
  /** It takes the notice and the vote of the bylaws. */
  bylaws: boolean
  /** Everybody who votes has to have the exact words before the meeting, as of the bylaws: this group asks for that. */
  wordForWord?: true
  /** What a vote on it is held to, as procedure said it. */
  heldTo?: Matter[]
  /** Of a number: what the documents take for it. */
  least?: number
  most?: number
  whole?: true
  url?: string
}

/** What a service asks for, to do something. */
export interface AskedFor {
  name: string
  kind: 'person' | 'position' | 'committee' | 'amount' | 'date' | 'words' | 'one-of'
  title: string
  help?: string
  unit?: string
  options?: { value: string; title: string }[]
  optional?: boolean
}
/** Something a service can do for a meeting. */
export interface ServiceAction {
  service: Doing
  id: string
  title: string
  /** It can be taken back. What can't be is only done once the minutes are approved. */
  undo: boolean
  asks: AskedFor[]
  /** The kind of decision it is for, where it is for all of those. */
  for?: DecisionKind
}
/** The services that do something for a meeting, where they are there. */
export const DOING = ['members'] as const
export type Doing = (typeof DOING)[number]
export const isDoing = (value: unknown): value is Doing => (DOING as readonly unknown[]).includes(value)

/** The day something holds from: one that is in the motion, or that somebody picked. As soon as it is adopted, where there is none. */
export interface Beginning {
  begins?: From
}
/** What is to come of a motion once it is adopted, as somebody said before the vote. */
export type Tie =
  | ({ what: 'setting'; setting: Setting; value: From } & Beginning)
  | ({ what: 'service'; action: ServiceAction; values: Record<string, From> } & Beginning)
  /** A policy that is in a draft in procedure already, with the day it takes effect. */
  | { what: 'draft'; draft: string; title: string; /** It changes the bylaws, or something else that everybody has to have been sent word for word. */ bylaws?: true; heldTo?: Matter[] }
  /** Kept with the decisions, in its own words. */
  | { what: 'keep' }
  /** Somebody writes the policy afterwards. */
  | { what: 'write' }

/** Whose it is to do something by hand: whoever has a position, one person, or a committee. */
export type Doer = { position: string } | { person: string; name: string } | { committee: Named }

/** One value a service is given, and what it reads as beside what was asked for. */
export interface GivenAs {
  is: Given
  says: string
}

/** The day it holds from, as `2027-03-01`. None where that is as soon as it is adopted. */
export interface BeginsOn {
  begins?: string
}
/** What carries a decision out, or is to. */
export type Does =
  /** A change to the documents that was voted on as one: its draft in procedure. */
  | { what: 'amendment'; draft: string }
  | ({ what: 'setting'; setting: Setting; value: GivenAs } & BeginsOn)
  /** A policy that somebody writes in procedure: a draft that is there, or one that is begun for it. */
  | { what: 'draft'; draft: string | null; title: string | null }
  /** The service is told on the day it begins, as it does it at once. */
  | ({ what: 'service'; action: ServiceAction; values: Record<string, GivenAs> } & BeginsOn)
  | { what: 'hand'; doer: Doer | null }
  | { what: 'kept' }

/**
 * How far telling another service has come.
 *
 * - `chosen`: somebody has yet to say that it is what was decided.
 * - `waiting`: it is to be told, as soon as it can be.
 * - `told`: it was, and what came of it is in `says`.
 * - `refused`: it was turned away, by `problem`.
 */
export type WayState = 'chosen' | 'waiting' | 'told' | 'refused'

/** One text of the documents, as it is and as it would be. */
export interface TextOf {
  title: string
  before: string | null
  after: string | null
}
/** What a decision goes against, that is in force. */
export interface Against {
  title: string
  says: string
}

/** What was decided after it is carried out already, and doesn't have all of this in it: somebody has to say whether this still holds. */
export const LATER_FIRST = 'LaterFirst'

/** What the service says of it, as it was last asked. */
export interface WaySays {
  state: 'to-write' | 'waiting' | 'ready' | 'in-force' | 'something-else' | 'given-up' | 'done' | 'refused' | 'asked'
  /** What it waits for, or why it is not done: sentences of that service's, shown as they are. */
  missing?: string[]
  /** That service's own word for why it said no; or `LATER_FIRST`, where nobody was asked. */
  reason?: string
  /** The item of the same meeting that was decided after it, and was told first. */
  later?: string
  since?: string | null
  /** It was in force until then, when something adopted later took its place: of that name, there. Where only a part of it says something else since, the rest is in force. */
  replaced?: { since: string; title?: string; partly?: true }
  /** The day it takes effect, where that isn't as soon as somebody puts it into force. */
  effectiveOn?: string
  /** Where the draft is written, what it is called, and which words it has. */
  draft?: { name: string; title: string; version: string; editUrl: string }
  /** The vote of another meeting is the one that counts. */
  instead?: InsteadOf
  /** Each text that isn't as it was decided: how it should read, and how it does. */
  differs?: { title: string; decided: string | null; says: string | null }[]
  /** It is in force as it was decided at first, and what the minutes put right about it is not. */
  isBeingCorrected?: true
  /** Of what somebody does by hand: what in force it goes against, or is about the same. */
  against?: Against[]
  /** Where to read it there. */
  url?: string
}

/** That something done by hand was done, or won't be. */
export interface Ended {
  how: 'done' | 'wont'
  /** The day it was. */
  on: string
  why: string | null
  by: string
  at: string
}
/** That it doesn't go against anything any more, though the documents still say so: why, and who said it. */
export interface Settled {
  why: string
  by: string
  at: string
}
/** A meeting said, as it approved the minutes, that this is not what was decided. `isValue` where it said what is; else the two look for what that takes. */
export interface CorrectedAt {
  /** That meeting, by its code. */
  by: string
  isValue: boolean
  /** What it was before that, for as long as the approval can be taken back. */
  was: Does
}
/** Something decided later took the place of it: nothing of it is carried out any more. */
export interface Replaced {
  /** Whoever keeps the meeting said so. Nobody did where the same meeting decided it, and that was told before this one could be. */
  by?: string
  at: string
  /** What did, by the item it was decided at: null where they said that it is none that was there to pick. */
  later?: string | null
}
/** One of the two said that it goes further than what was decided: it is on the agenda of that meeting, for everybody there to vote on. */
export interface Further {
  meeting: string
  item: string
  by: string
  at: string
}
