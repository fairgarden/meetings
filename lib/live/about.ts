import { decidesAmendments } from '../amendments.ts'
import { kindOf, valueFrom } from '../decisions/decided.ts'
import type { Tie } from '../decisions/kinds.ts'
import { isOfBylaws, tiesOf } from '../decisions/ties.ts'
import type { Matter } from '../matters.ts'
import type { Item } from '../meetings.ts'
import { MOTIONS, type MotionKind, type Takes } from '../order/motions.ts'
import { isSame } from '../same.ts'
import { daysBetween, wallAt } from '../times.ts'
import { isMain, wouldChange, type Held, type HeldMotion } from './held.ts'

/**
 * What a vote on a motion is about, as the documents' own policies ask it: all
 * that holds at once, and what is known of it besides. Free of what reads
 * anything: whatever has to be known is in the rows already.
 */

export interface About {
  /** Nothing, where it is about how the meeting is held: that is for the rules of order. */
  matters: Matter[]
  /** By the names that the documents' standards have for them. What nobody knows is not in it. */
  facts: Record<string, boolean | number | string>
  /** A draft that can be a group's first bylaws, by what procedure says of it: a vote counts from the day that everybody had it. */
  couldBeFirst?: true
}

/** What the rules of order ask of each of these, where the documents don't say. */
export const BY_THE_BOOK = {
  decision: MOTIONS.main.takes,
  again: MOTIONS['change-adopted'].takes,
  bylaws: 'two-thirds',
  // An officer who has a position until somebody else has it can be removed as any decision can be changed.
  'removing-an-officer': MOTIONS['change-adopted'].takes,
  'ending-a-membership': 'two-thirds',
} as const satisfies Record<Matter, Takes>

/** Those that go back on something that was decided, whatever they say. */
const GOES_BACK: readonly MotionKind[] = ['rescind', 'change-adopted', 'discharge-committee']

/** What procedure says it is held to; and of one that is older than that, by what it is. */
const ofTie = (tie: Tie): readonly Matter[] => {
  if (tie.what === 'setting') {
    const { heldTo, bylaws, wordForWord } = tie.setting
    return heldTo ?? (bylaws ? ['bylaws'] : wordForWord ? ['decision', 'again'] : ['decision'])
  }
  if (tie.what === 'draft') return tie.heldTo ?? (tie.bylaws ? ['bylaws'] : ['decision'])
  return tie.what === 'service' && tie.action.service === 'members' && tie.action.id === 'end-membership' ? ['ending-a-membership'] : ['decision']
}

/** One that is moved, or is about to be. */
export type OfMotion = Pick<HeldMotion, 'kind' | 'isItems' | 'item' | 'recommends' | 'bylaws' | 'filled' | 'template' | 'told' | 'words' | 'version'>

const mattersOf = (held: Pick<Held, 'meeting' | 'items'>, motion: OfMotion, item: Item | undefined): Matter[] => {
  // What a committee would say of something is a decision like any other, and so is what it or a board thinks of a change to the documents.
  if (motion.recommends) return ['decision']
  const isOurs = decidesAmendments(held.meeting.body)
  const isBack = GOES_BACK.includes(motion.kind) ? (['again'] as const) : []
  if (item?.kind === 'amendment') return isOurs ? [...(item.heldTo?.to ?? ['bylaws' as const]), ...isBack] : ['decision', ...isBack]
  const ties = tiesOf({ changes: item?.changes, filled: motion.filled })
  const all = ties.flatMap(ofTie).filter((one) => isOurs || (one !== 'bylaws' && one !== 'again'))
  // Whoever keeps the meeting said so, where nothing else does.
  const isSaid = isOurs && motion.bylaws && !isOfBylaws(ties)
  const effect = wouldChange(held, motion)
  const isRemoved = effect?.what === 'office' && effect.how === 'removed'
  const those = new Set<Matter>([...(isSaid ? [...all.filter((one) => one !== 'decision'), 'bylaws' as const] : all), ...isBack, ...(isRemoved ? (['removing-an-officer'] as const) : [])])
  return those.size > 0 ? [...those] : ['decision']
}

/** Whether it is about something else than what the organization owns, as far as a program can tell: one in somebody's own words can be about that. */
const isOfNoAssets = (motion: OfMotion, item: Item | undefined): boolean =>
  item?.kind === 'amendment' || Boolean(item?.effect) || Boolean(item?.work) || kindOf({ item: item ?? motion, motion }) !== 'other' || tiesOf({ changes: item?.changes, filled: motion.filled }).some(({ what }) => what === 'setting' || what === 'service' || what === 'draft')

/** The day everybody was sent these very words, on the organization's own calendar. */
const sentOn = ({ meeting: { noticedAt } }: Pick<Held, 'meeting'>, item: Item | undefined, motion: OfMotion, timeZone: string): string | undefined => {
  const sent = item?.sent
  if (!noticedAt || !sent || !('motion' in sent)) return undefined
  return isSame([sent.motion, sent.filled, sent.changes ?? null], [motion.words, motion.filled, item!.changes ?? null]) ? wallAt(noticedAt, timeZone).day : undefined
}

/** What an app that does something for a meeting asks because the documents do has their name for it, after this. */
const FACT = 'fact.'
/** What somebody said of those: how many days before they were told, or that they were heard. */
const saidOfThem = (ties: readonly Tie[], { filled }: Pick<OfMotion, 'filled'>): About['facts'] => {
  const said: About['facts'] = {}
  for (const tie of ties) {
    if (tie.what !== 'service') continue
    for (const { name, kind } of tie.action.asks) {
      const from = name.startsWith(FACT) ? tie.values[name] : undefined
      const is = from && valueFrom(from, filled, String)?.is
      if (is !== undefined) said[name.slice(FACT.length)] = kind === 'amount' ? Number(is) : kind === 'one-of' && (is === 'yes' || is === 'no') ? is === 'yes' : is
    }
  }
  return said
}

/** Whether everybody had the reasons in writing before somebody is removed. Nobody had, where nobody was told that it was coming. That they were is not that they had those: whoever keeps the meeting is to make sure of it. */
const hadReasons = ({ meeting: { noticedAt } }: Pick<Held, 'meeting'>, item: Item | undefined, isTold: boolean): false | undefined => (isTold || noticedAt === null || item?.sent ? undefined : false)

/** What a vote on it is about, and what is known of that by now. */
export const aboutOf = (held: Pick<Held, 'meeting' | 'items'>, motion: OfMotion, timeZone: string): About => {
  if (!isMain(motion.kind)) return { matters: [], facts: {} }
  const { meeting } = held
  const item = motion.isItems ? held.items.find(({ id }) => id === motion.item) : undefined
  const matters = mattersOf(held, motion, item)
  const heldOn = wallAt(meeting.startedAt ?? meeting.startsAt, timeZone).day
  const isDraft = item?.kind === 'amendment'
  // Of a draft procedure says it, as it has to be the same day there. An older one doesn't.
  const noticedOn = isDraft ? item.heldTo?.noticedOn : sentOn(held, item, motion, timeZone)
  const isKnown = !isDraft || item.heldTo !== null
  const sent = item?.sent && 'version' in item.sent ? item.sent.version : null
  const asSent = !isDraft ? noticedOn !== undefined : motion.version === null || sent === null ? undefined : motion.version === sent
  const effect = wouldChange(held, motion)
  const isTold = motion.told || (noticedOn !== undefined && noticedOn < heldOn)
  const isGiven = matters.includes('removing-an-officer') ? hadReasons(held, item, isTold) : undefined
  const couldBeFirst = isDraft && noticedOn !== undefined && item.heldTo?.voteFrom === noticedOn
  return {
    matters,
    ...(couldBeFirst ? { couldBeFirst: true as const } : {}),
    facts: {
      ...(isGiven === undefined ? {} : { 'notice-given': isGiven }),
      ...saidOfThem(tiesOf({ changes: item?.changes, filled: motion.filled }), motion),
      'members-told': isTold,
      ...(matters.includes('bylaws') && isKnown ? { 'change-notice': noticedOn === undefined ? 0 : Math.max(0, daysBetween(noticedOn, heldOn)) } : {}),
      ...(matters.includes('bylaws') && asSent !== undefined ? { 'voted-as-sent': asSent } : {}),
      ...(matters.includes('removing-an-officer') && effect?.what === 'office' ? { position: effect.position.id } : {}),
      ...(isOfNoAssets(motion, item) ? { 'all-assets': false } : {}),
    },
  }
}
