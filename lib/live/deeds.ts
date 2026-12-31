import { Locale as LocaleWindow } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(window)/_locales'
import type { Acting, Became } from '../acting.ts'
import { askedAt, NotTaken } from '../acting.ts'
import { doSteps, toBeDone } from '../after-meeting.ts'
import { stepIn } from '../agenda-order.ts'
import { unopenedFromHome } from '../ballots/absentee.ts'
import { askWhoIsNew } from '../ballots/asked.ts'
import { mustBeTheirs, mustNotBeOthers } from '../ballots/whose.ts'
import { BALLOT_DEEDS } from '../ballots/deeds.ts'
import { tellByItself } from '../ballots/telling.ts'
import type { Did } from '../changes.ts'
import { fromElsewhere, notHad } from '../elsewhere.ts'
import { isOfBylaws, tiesOf } from '../decisions/ties.ts'
import { filledIn, type FillingContext } from '../filling.ts'
import { lineIn, oneOf, wordsIn } from '../form-fields.ts'
import { languageOf } from '../href.ts'
import { changeableAt, moverIn, MOST } from '../item-forms.ts'
import type { Effect } from '../kinds.ts'
import { copyFiles, meetingAt, timeZoneOf, wholeMeeting, type Item } from '../meetings.ts'
import { peopleToName } from '../naming.ts'
import { COMMITTEE_DEEDS } from '../referrals/deeds.ts'
import { ended } from '../motion-words.ts'
import { motionIn } from '../motion-sentences.ts'
import type { WorkedOut } from '../minutes/in-record.ts'
import { keepApproved } from '../minutes/keeping.ts'
import { correctionIn } from '../minutes/saying.ts'
import { bringSuggestions } from '../minutes/suggesting.ts'
import { mayIn, sureIn } from '../minutes/right-forms.ts'
import { manySuspended } from '../minutes/to-be-sure.ts'
import { agreedSoFar, allTogether, besideThem } from '../minutes/worked-out.ts'
import { NotDone } from '../not-done.ts'
import { notAcrossGap } from './gap.ts'
import { isCounted, isMethod, METHODS, passes, type Count } from '../order/votes.ts'
import { canStillChange, draftNow, lookAtDrafts } from '../sent.ts'
import { templateOf } from '../templates.ts'
import { wallAt } from '../times.ts'
import { boxOf, openBlanks, valueInWords } from '../blanks.ts'
import { itemOf } from './steps.ts'
import { asksOfItem, asksOfMotion } from './asks-of.ts'
import * as doing from './doing.ts'
import { countedAt, heardAt, presentAt, rollSeen, stillSo, takesNow, takingPartIn, thoseBefore, votedOnOf } from './comes.ts'
import type { Asks, Doing, Moved } from './doing.ts'
import { allOf, answersTo, countOf, isMain, isTold, isToChangeThem, notSentOf, nowOf, quorumOf, takesOf, topOf, votersOf, whyNotNow, withoutAccounts, wouldChange, type Held, type HeldMotion } from './held.ts'
import { heldAt, hold, takeNotes, undo, type Besides } from './holding.ts'
import { CORRECTED, HEARD, isTaken, type Correction, type RollAnswer, type Step } from './kinds.ts'
import { calledAfter, titleFromWords } from './moving.ts'
import type { DeedName } from './needs.ts'
import { asText, inTurn, reworded } from './rewording.ts'
import { allowsSmall, comesOf, hangsVotes, quorumFor, type Comes } from './rules.ts'
import { sayAnew } from './said-anew.ts'
import { tableAt } from './table.ts'
import { upToDate } from './up-to-date.ts'

/**
 * What whoever keeps a meeting does at it, by the button that was pressed. Each
 * reads what it takes from the form, asks the documents what they say of it,
 * and then does it: in that order, as nobody waits for them while holding the
 * meeting's row. What each is called where it can be taken back is a word that
 * the page has a sentence for.
 */

export interface Press extends Acting {
  code: string
  form: FormData
}

/** What can be undone, by what the page calls it. */
export const TAKEN_BACK = ['opened', 'called-to-order', 'step', 'agenda', 'minutes', 'motion', 'report', 'tasks', 'second', 'unseconded', 'withdrawn', 'words', 'changes', 'bylaws', 'ruling', 'purpose', 'blank', 'vote', 'decision', 'nominations', 'elected', 'break', 'adjourned'] as const
export type TakenBack = (typeof TAKEN_BACK)[number]

const text = (form: FormData, name: string): string => {
  const value = lineIn(form, name, 200)
  if (value === null) throw new NotDone('wrong')
  return value
}
const isYes = (form: FormData, name: string) => form.get(name) === 'yes'

/** Do it, as whoever pressed the button: `about` is the motion or the item it is done to. */
const done = ({ site, code, who, place, pressed }: Press, { deed, about, undo: what, did, onTable, worked, besides }: { deed: DeedName; about?: string; undo?: TakenBack; did?: Did; onTable?: boolean; worked?: WorkedOut; besides?: Besides }, how: (held: Held, by: Doing) => Held) =>
  hold(site, code, who, 'keep', { locale: languageOf(place), deed, about, pressed, ...(what ? { undo: what } : {}), ...(did ? { did } : {}), ...(onTable === undefined ? {} : { onTable }), ...(worked ? { worked } : {}) }, how, besides)

/** What it left is for others, and is done as far as it can be: see `after-meeting.ts`. */
const isOver = ({ site, code, who }: Press): Promise<void> => doSteps(site, code, who.sub)

/** Everybody waits this long for what a draft reads by now, and no longer. */
const READ_WITHIN_MS = 2500

/** Everything as it is just before, to know what to ask the documents. */
const heldNow = async ({ site, code }: Pick<Press, 'site' | 'code'>): Promise<Held> => {
  const held = await heldAt(site.tenant, code)
  if (!held) throw new NotDone('gone')
  return held
}

/** What the blanks of a motion are filled in by. */
export const fillingAt = async ({ site, place, who }: Acting, code: string): Promise<FillingContext> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole) throw new NotDone('gone')
  return { people: await peopleToName(site, whole.attendees), committees: (await changeableAt(site)).committees, locale: languageOf(place), day: wallAt(whole.meeting.startedAt ?? whole.meeting.startsAt, whole.timeZone).day, by: who.sub }
}

/** Do something by which a motion is about something else, with what the documents ask of it then: they are asked of how it would be, before that. */
const asAsked = async (press: Press, how: (held: Held) => Held, which: (held: Held) => HeldMotion | undefined): Promise<(held: Held) => Held> => {
  const then = await (async () => {
    try {
      return how(await heldNow(press))
    } catch (error) {
      // What is in its way is said by whoever does it.
      if (error instanceof NotDone) return undefined
      throw error
    }
  })()
  const motion = then && which(then)
  const asks = motion && (await asksOfMotion(press.site, then, motion))
  return (held) => {
    const is = how(held)
    const its = which(is)
    return its && asks ? doing.takesNow(is, its.id, asks) : is
  }
}

const motionAt = (held: Held, id: string): HeldMotion => {
  const motion = held.motions.find((one) => one.id === id)
  if (!motion) throw new NotDone('gone')
  return motion
}

/** A number of votes, 0 as well. */
const votesIn = (form: FormData, name: string): number | undefined => {
  const typed = lineIn(form, name, 6)
  return typed !== null && /^\d+$/.test(typed) ? Number(typed) : undefined
}

/** Make a motion, with what the documents ask of one like it. */
export const makeIt = async (press: Press, moved: Moved, written?: string): Promise<Held> => {
  const { site } = press
  const held = await heldNow(press)
  await notAcrossGap(site, held.meeting, moved)
  const [asks, table] = await Promise.all([asksOfMotion(site, held, { kind: moved.kind, recommends: moved.recommends ?? null, bylaws: moved.bylaws ?? isOfBylaws(tiesOf(moved)), filled: moved.filled ?? null, template: moved.filled?.from ?? null, told: moved.told ?? false, words: moved.words ?? null }), tableAt(site, held)])
  const copied: { from?: string; to?: string } = {}
  return done(
    press,
    {
      deed: 'floor',
      undo: 'motion',
      onTable: table.length > 0,
      // What is read beside it comes with it.
      besides: async (tx) => {
        if (copied.from && copied.to) await copyFiles(tx, site.tenant, copied.from, copied.to)
      },
    },
    (now, by) => {
      const wrote = written === undefined ? undefined : now.motions.find(({ id, state }) => id === written && state === 'written')
      if (written !== undefined && !wrote) throw new NotDone('gone')
      // What lies there since the last meeting is on this agenda from when somebody would have it back.
      const from = moved.item && !now.items.some(({ id }) => id === moved.item) ? table.find(({ id }) => id === moved.item) : undefined
      if (!from) return doing.make(now, { ...moved, ...asks }, by, wrote ? { written: wrote } : {})
      const { held: withIt, id } = doing.addToAgenda(now, { ...from.says, fromItem: from.id, fromOutcome: 'tabled' }, undefined, by)
      Object.assign(copied, { from: from.id, to: id })
      const lying = { ...withIt, items: withIt.items.map((one) => (one.id === id ? { ...one, outcome: 'tabled' as const } : one)) }
      return doing.make(lying, { ...moved, ...asks, item: id }, by, wrote ? { written: wrote } : {})
    }
  )
}

/** Fill in, as the group had it, and what is called after what is in it with that. */
const settled = async (press: Press, id: string, which: string, isIn: boolean) => {
  const { site, place } = press
  const locale = languageOf(place)
  const { filled } = motionAt(await heldNow(press), id)
  const name = filled ? (await templateOf(site, filled.from, locale))?.name : undefined
  const now = await done(press, { deed: 'settle', undo: 'blank' }, (held, by) => doing.settleBlank(held, id, which, isIn, by))
  const motion = motionAt(now, id)
  if (!isIn || !motion.filled || !filled) return
  const title = await calledAfter({ title: motion.title, filled }, motion.filled, name, locale)
  if (title && title !== motion.title) await done(press, { deed: 'say' }, (held) => doing.say(held, id, { title }))
}

/** How many it takes where the members who made no account have no vote, as the documents may have it: nobody here can say whether they do. */
const withoutThem = async (site: Press['site'], those: Awaited<ReturnType<typeof thoseBefore>>['those'], count: number): Promise<number | undefined> => {
  const voters = those.voters - count
  return count > 0 && voters > 0 && (await hangsVotes(site)) ? (await quorumFor(site, { ...those, voters })).needed : undefined
}

export type Deed = (press: Press) => Promise<Became>
const DEEDS: Record<string, Deed> = {
  /** From when people come in. How many have to be there is asked once, and stands. */
  open: async (press) => {
    const { site } = press
    // Everybody can have been told of a draft since somebody last looked, or not all of them after all.
    await lookAtDrafts(site, [press.code], { isNow: true, patienceMs: READ_WITHIN_MS })
    const held = await heldNow(press)
    const { body } = held.meeting
    const { those, seen: known } = await thoseBefore(site, held)
    const [{ needed, ...seen }, small, elsewhere, fewest] = await Promise.all([quorumFor(site, those), allowsSmall(site), fromElsewhere(site, body), withoutThem(site, those, withoutAccounts(held))])
    const besides = notHad(elsewhere, held.meeting)
    await done(press, { deed: 'open', undo: 'opened', did: { what: 'opened', detail: {} } }, (now) => doing.open(now, { needed, seen: { voters: those.voters, ...seen, ...known, ...(small ? {} : { notSmall: true as const }), ...(besides ? { elsewhere: besides } : {}), ...(fewest && fewest < needed ? { fewest } : {}) } }))
    // From now on somebody says it here.
    await bringSuggestions(site, press.code, press.who, languageOf(press.place))
  },
  step: async (press) => {
    const step = text(press.form, 'step') as Step
    const { meeting, items } = await heldNow(press)
    const begins = meeting.state === 'gathering' && step !== 'welcome'
    const next = items.find(({ id }) => id === itemOf(step))
    // As everybody is about to read it, what it said a while ago is not enough.
    const version = next?.kind === 'amendment' && next.outcome === null ? (await draftNow(press.site, next.draft, { patienceMs: READ_WITHIN_MS })).sent.version : undefined
    await done(press, { deed: 'step', undo: begins ? 'called-to-order' : 'step', ...(begins ? { did: { what: 'called-to-order', detail: {} } } : {}) }, (held, by) => doing.goTo(held, step, { ...by, version }))
    return { to: `/${press.code}/keep` }
  },
  'go-on': async (press) => void (await done(press, { deed: 'go-on', undo: 'break' }, doing.goOn)),
  photo: async (press) => {
    const photo = votesIn(press.form, 'photo')
    await done(press, { deed: 'photo' }, (held) => doing.show(held, { photo }))
  },
  page: async (press) => {
    const page = votesIn(press.form, 'page') ?? 0
    await done(press, { deed: 'page' }, (held) => doing.show(held, { page }))
  },

  mark: async (press) => {
    // On a list each button says whose it is as well: "here:" and who.
    const [as, person = ''] = press.form.has('mark') ? text(press.form, 'mark').split(':') : [text(press.form, 'as'), text(press.form, 'person')]
    if (!(doing.MARKS as readonly string[]).includes(as)) throw new NotDone('wrong')
    await done(press, { deed: 'mark' }, (held, by) => doing.mark(held, person, as as doing.Mark, by))
  },
  call: async (press) => void (await done(press, { deed: 'call' }, (held) => doing.call(held, text(press.form, 'person')))),
  'has-vote': async (press) => void (await done(press, { deed: 'has-vote' }, (held) => doing.setVote(held, text(press.form, 'person'), isYes(press.form, 'votes')))),
  suspended: async (press) => {
    const count = votesIn(press.form, 'suspended')
    if (count === undefined) throw new NotTaken({ suspended: 'needs-count' })
    // A slip of the finger makes a vote lost that was won, and it is hard to see why.
    const says = await manySuspended(await heldNow(press), count, languageOf(press.place))
    if (says && press.form.get('suspended-sure') !== says) throw new NotTaken({ 'suspended-sure': says })
    await done(press, { deed: 'suspended' }, (held) => doing.setSuspended(held, count))
  },
  person: async (press) => {
    const name = lineIn(press.form, 'name', MOST.name)
    if (!name) throw new NotTaken({ name: 'needs-name' })
    await askedAt('another', done(press, { deed: 'person' }, (held, by) => doing.addPerson(held, { name, votes: isYes(press.form, 'votes'), status: press.form.get('as') === 'online' ? 'online' : 'here', isAnother: isYes(press.form, 'another') }, by)))
  },
  'hand-over': async (press) => {
    const part = oneOf(press.form, 'part', ['chair', 'secretary'] as const)
    if (!part) throw new NotDone('wrong')
    const to = text(press.form, 'to')
    const name = (await heldNow(press)).attendees.find(({ account }) => account === to)?.name ?? ''
    await done(press, { deed: 'hand-over', did: { what: 'handed', detail: { part, to: name } } }, (held) => doing.handOver(held, part, to))
  },
  lower: async (press) => {
    const kind = oneOf(press.form, 'kind', ['speak', 'motion'] as const)
    const account = text(press.form, 'account')
    if (kind) await done(press, { deed: 'lower' }, (held) => doing.lower(held, account, kind))
  },

  add: async (press) => {
    const { form } = press
    const title = lineIn(form, 'title', MOST.title)
    if (!title) throw new NotTaken({ title: 'needs-title' })
    const isReport = form.get('kind') === 'report'
    await done(press, { deed: 'add', undo: 'agenda' }, (held, by) => {
      const mover = moverIn(form, held.attendees) ?? { mover: null, moverName: null }
      const name = mover.moverName ?? held.attendees.find(({ account }) => account === mover.mover && account !== null)?.name ?? null
      return doing.addToAgenda(held, isReport ? { kind: 'report', title, reporter: name } : { kind: 'motion', title, ...mover }, undefined, by).held
    })
  },
  'take-on': async (press) => void (await done(press, { deed: 'take-on', undo: 'agenda' }, (held) => doing.takeOn(held, text(press.form, 'item')))),
  'take-off': async (press) => void (await done(press, { deed: 'take-off', undo: 'agenda' }, (held) => doing.takeOff(held, text(press.form, 'item')))),
  move: async (press) => {
    const { form } = press
    const item = text(form, 'item')
    await done(press, { deed: 'move', undo: 'agenda' }, (held) => {
      if (form.has('after')) return doing.moveOnAgenda(held, item, lineIn(form, 'after', 60))
      const after = stepIn([...held.sections, ...held.items.filter(({ state }) => state === 'on')], item, form.get('way') === 'up' ? 'up' : 'down')
      return after === undefined ? held : doing.moveOnAgenda(held, item, after)
    })
  },
  /** At its end: nothing was decided about it, and it is not for the next meeting either; or it is. */
  'let-go': async (press) => void (await done(press, { deed: 'let-go', undo: 'agenda' }, (held) => doing.letGo(held, text(press.form, 'item'), isYes(press.form, 'is')))),
  'approve-agenda': async (press) => void (await done(press, { deed: 'approve-agenda', undo: 'agenda' }, doing.approveAgenda)),

  /** What became of one of them: each is settled by itself. */
  settled: async (press) => {
    const end = press.form.get('end') === 'open' ? null : oneOf(press.form, 'end', CORRECTED)
    if (end === undefined) throw new NotDone('wrong')
    const [item, which] = [text(press.form, 'item'), text(press.form, 'which')]
    const how = end === 'voted' ? await howOn(press, item, which) : {}
    await done(press, { deed: 'settled', about: item, undo: 'minutes' }, (held) => doing.settle(held, item, which, end, how))
  },
  recorrect: async (press) => {
    const words = wordsIn(press.form, 'correction', MOST.note)
    if (!words) throw new NotTaken({ correction: 'needs-correction' })
    const item = text(press.form, 'item')
    await done(press, { deed: 'recorrect', about: item, undo: 'minutes' }, (held) => doing.recorrect(held, item, text(press.form, 'which'), { words }))
  },
  uncorrect: async (press) => {
    const item = text(press.form, 'item')
    await done(press, { deed: 'uncorrect', about: item, undo: 'minutes' }, (held) => doing.uncorrect(held, item, text(press.form, 'which')))
  },
  /** What was put right with that is so in the record from then on. */
  'approve-minutes': async (press) => {
    const item = text(press.form, 'item')
    // What was put right as the meeting opened is before it as well.
    await bringSuggestions(press.site, press.code, press.who, languageOf(press.place))
    const held = await heldNow(press)
    const { minutesOf, corrections = [] } = held.items.find(({ id }) => id === item) ?? {}
    // Until each is settled there is nothing to work out: that is said below.
    const all = minutesOf && doing.openCorrections({ corrections }).length === 0 ? await allTogether(press.site, minutesOf, corrections, { by: press.who.sub, now: new Date(), locale: languageOf(press.place), may: mayIn(press.form) }) : undefined
    // What comes of it all is read here once: what whoever said one of them read already, as it was with the others, is not asked again.
    const read = new Set(corrections.filter(({ end }) => isTaken(end)).flatMap((one) => one.read ?? []))
    sureIn(press.form)((all?.comes ?? []).flatMap(({ named }) => (read.has(named) ? [] : [named])).join(' '))
    // Somebody in another window can have settled one otherwise while the documents were asked.
    const isSo = stillSo((now) => now.items.find(({ id }) => id === item)?.corrections, held, 'corrections-changed')
    const besides: Besides = async (tx, _, theirs) => {
      for (const { was, is } of theirs) {
        if (all) stillSo(({ meeting }) => meeting.revision, all.record, 'corrections-changed')(was)
        await askWhoIsNew(tx, was, is, { isSoon: true })
      }
    }
    const now = await done(press, { deed: 'approve-minutes', about: item, undo: 'minutes', ...(all ? { worked: all.worked } : {}), besides }, (still) => {
      isSo(still)
      return doing.approveMinutes(still, item, besideThem(all?.comes ?? [], corrections))
    })
    const of = now.items.find(({ id }) => id === item)?.minutesOf
    if (of) await keepApproved(press.site, of)
  },

  /** The motion that is on the agenda, as it is there. */
  put: async (press) => {
    const { form } = press
    const held = await heldNow(press)
    const id = text(form, 'item')
    const item = held.items.find((one) => one.id === id)
    if (!item) throw new NotDone('gone')
    const asks = await asksOfItem(press.site, held, item)
    await done(press, { deed: 'put', about: id, undo: 'motion' }, (now, by) => doing.putItem(now, id, moverIn(form, now.attendees) ?? {}, by, asks))
  },
  /** What a member wrote, which the chair lets them move. */
  floor: async (press) => {
    const id = text(press.form, 'motion')
    const written = motionAt(await heldNow(press), id)
    const { kind, on, title, words, filled, mover, moverName, committee, until, lasts, item } = written
    const isAgain = kind === 'take-from-table'
    await makeIt(press, { kind, on: kind === 'reconsider' ? on : null, title, words, filled, mover, moverName, committee, until, lasts, ...(isAgain ? { item } : {}) }, id)
  },
  'not-now': async (press) => void (await done(press, { deed: 'not-now' }, (held) => doing.decline(held, text(press.form, 'motion'), null))),
  'out-of-order': async (press) => {
    const { site } = press
    const table = await tableAt(site, await heldNow(press))
    await done(press, { deed: 'out-of-order' }, (held) => {
      const motion = motionAt(held, text(press.form, 'motion'))
      const quorum = quorumOf(held)
      // As it is by now, and not as it was when they looked.
      return doing.decline(held, motion.id, whyNotNow(held, motion.kind, nowOf(held, { ...(quorum ? { quorum } : {}), onTable: table.length > 0 })) ?? null)
    })
  },

  /** It would change the bylaws, or it does not after all: whoever writes it down says so, where nothing else does. */
  bylaws: async (press) => {
    const id = text(press.form, 'motion')
    const how = await asAsked(press, (held) => doing.touchesBylaws(held, id, isYes(press.form, 'is')), ({ motions }) => motions.find((one) => one.id === id))
    await done(press, { deed: 'bylaws', undo: 'bylaws' }, how)
  },
  'let-through': async (press) => {
    const why = wordsIn(press.form, 'ruling', MOST.note)
    if (!why) throw new NotTaken({ ruling: 'needs-ruling' })
    const now = await heldNow(press)
    const motion = motionAt(now, text(press.form, 'motion'))
    const draft = now.items.find(({ id }) => id === motion.item)?.draft
    // No ruling of the chair's lets the words of one be others, where the documents have it voted on as it was sent.
    if (draft && notSentOf(now, motion) === 'changed' && (await canStillChange(press.site, draft)) === 'as-sent') throw new NotDone('not-sent')
    await done(press, { deed: 'let-through', undo: 'ruling' }, (held) => doing.letThrough(held, text(press.form, 'motion'), why))
  },
  /** Something that the notice of a special meeting did not have. */
  belongs: async (press) => {
    const item = text(press.form, 'item')
    await done(press, { deed: 'belongs', undo: 'purpose' }, (held, by) => doing.belongs(held, item, isYes(press.form, 'is'), by))
  },
  'bring-next': async (press) => void (await done(press, { deed: 'bring-next', undo: 'decision' }, (held, by) => doing.bringNext(held, text(press.form, 'motion'), by))),

  second: async (press) => void (await done(press, { deed: 'second', undo: 'second' }, (held) => doing.second(held, text(press.form, 'motion')))),
  'no-second': async (press) => void (await done(press, { deed: 'no-second', undo: 'unseconded' }, (held, by) => doing.withdraw(held, text(press.form, 'motion'), by, { unseconded: true }))),
  withdraw: async (press) => void (await done(press, { deed: 'withdraw', undo: 'withdrawn' }, (held, by) => doing.withdraw(held, text(press.form, 'motion'), by))),
  /** The words of it, whose it is, and what else there is to say, put right with nobody voting on that. */
  say: async (press) => {
    const { form, place } = press
    const locale = languageOf(place)
    const id = text(form, 'motion')
    const was = motionAt(await heldNow(press), id)
    const typedWords = wordsIn(form, 'words', MOST.motion)
    const words = isMain(was.kind) || was.kind === 'amend' ? await motionIn(typedWords, locale) : typedWords
    if (form.has('words') && !words) throw new NotTaken({ words: 'needs-words' })
    const typed = lineIn(form, 'title', MOST.title)
    const isRenamed = words !== null && isMain(was.kind) && !typed && !was.filled && (was.title === null || (was.words !== null && was.title === (await titleFromWords(was.words, locale))))
    const title = typed ?? (isRenamed ? await titleFromWords(words, locale) : undefined)
    await done(press, { deed: 'say', undo: 'words' }, (held) => {
      const motion = motionAt(held, id)
      const mover = form.has('mover') ? (moverIn(form, held.attendees) ?? { mover: null, moverName: null }) : {}
      return doing.say(held, id, { ...mover, ...(words && words !== asText(motion, locale) ? reworded(words, motion, locale) : {}), ...(title ? { title } : {}) })
    })
    return { to: `/${press.code}/keep` }
  },

  suggest: async (press) => {
    const { form } = press
    const id = text(form, 'motion')
    const context = await fillingAt(press, press.code)
    const { filled } = motionAt(await heldNow(press), id)
    const [blank] = filled ? openBlanks(filled) : []
    if (!filled || !blank) throw new NotDone('gone')
    // The one box there is, read as it is on the form of a motion.
    const read = filledIn(form, { ...filled, blanks: [{ ...blank, canWait: false, waits: null }] }, context)
    if ('wrong' in read) throw new NotTaken(read.wrong)
    const is = read.filled.blanks[0].is
    if (!is) throw new NotTaken({ [boxOf(blank.name).is]: `needs-${blank.kind}` })
    await done(press, { deed: 'suggest', undo: 'blank' }, (held) => {
      const whose = moverIn(form, held.attendees)
      const by = whose?.moverName ?? held.attendees.find(({ account }) => account !== null && account === whose?.mover)?.name ?? null
      return doing.suggest(held, id, blank.name, is, by)
    })
  },
  unsuggest: async (press) => void (await done(press, { deed: 'unsuggest', undo: 'blank' }, (held) => doing.unsuggest(held, text(press.form, 'motion'), text(press.form, 'which')))),
  turn: async (press) => void (await done(press, { deed: 'turn', undo: 'blank' }, (held) => doing.turnRound(held, text(press.form, 'motion'), text(press.form, 'blank')))),
  settle: async (press) => settled(press, text(press.form, 'motion'), text(press.form, 'which'), isYes(press.form, 'is-in')),

  'put-to-vote': async (press) => {
    if (press.form.get('method') === 'ballot') return { to: `/${press.code}/keep/ballot` }
    const { form } = press
    const id = text(form, 'motion')
    const method = isMethod(form.get('method')) ? (form.get('method') as (typeof METHODS)[number]) : undefined
    if (!method || method === 'ballot') throw new NotDone('wrong')
    const held = await heldNow(press)
    const motion = motionAt(held, id)
    await mustNotBeOthers(press.site, held.meeting.body, wouldChange(held, motion))
    // Somebody can have changed the draft since it was moved, or since it was sent.
    const ready = await upToDate(press, held, id)
    const takes = await takesNow(press.site, ready, motionAt(ready, id))
    await done(press, { deed: 'put-to-vote', about: id, undo: 'vote' }, (now) => {
      const is = doing.putToVote(now, id, method, takes?.needs ?? null)
      if (!isCounted(method) && (isTold(is, motionAt(is, id)) || (takes?.mustCount && method !== 'consent'))) throw new NotTaken('must-count')
      return is
    })
  },
  'stop-vote': async (press) => {
    const id = text(press.form, 'motion')
    await done(press, { deed: 'stop-vote', about: id, undo: 'vote' }, (held) => doing.stopVote(held, id))
  },
  answer: async (press) => {
    const as = oneOf(press.form, 'as', ['yes', 'no', 'abstain', 'none'] as const)
    if (!as) throw new NotDone('wrong')
    const answer: RollAnswer | null = as === 'none' ? null : as
    const id = text(press.form, 'motion')
    await done(press, { deed: 'answer', about: id }, (held) => doing.answerRoll(held, id, text(press.form, 'person'), answer))
  },
  /** What the chair said came of it. A count says that by itself, and one that says something else is not written down. */
  decide: async (press) => {
    const { site, form } = press
    const id = text(form, 'motion')
    const held = await heldNow(press)
    const motion = motionAt(held, id)
    const adopted = isYes(form, 'adopted')
    if (motion.method === 'ballot') throw new NotDone('ballot-open')
    if (adopted) await mustNotBeOthers(site, held.meeting.body, wouldChange(held, motion))
    const [yes, no] = [votesIn(form, 'for'), votesIn(form, 'against')]
    if (motion.method === 'counted') {
      const wrong = { ...(yes === undefined ? { for: 'needs-count' } : {}), ...(no === undefined ? { against: 'needs-count' } : {}) }
      if (Object.keys(wrong).length > 0) throw new NotTaken(wrong as Record<string, string>)
      if (yes! + no! > presentAt(held).present) throw new NotTaken({ against: 'too-many-votes' })
    }
    const typed = motion.method === 'counted' ? { for: yes!, against: no! } : undefined
    const countIn = (now: Held) => (motion.method === 'roll-call' ? countOf(answersTo(now, id).values()) : typed)
    const count = countIn(held)
    if (count && motion.method === 'roll-call' && form.has('seen') && form.get('seen') !== rollSeen(held, id)) throw new NotDone('counts-changed')
    const comes = count && (await countedAt(press, held, motion, count))
    if (comes && comes.adopted !== adopted) throw new NotTaken(!comes.adopted ? 'differs-lost' : comes.unmet ? 'differs-not-yet' : 'differs-adopted')
    // Nobody counted, and somebody can have come or gone since it was put to a vote.
    const heard = !count && adopted && motion.state === 'voting' ? await heardAt(site, held, motion, { isConsent: motion.method === 'consent' }) : undefined
    if (heard === null) throw new NotTaken('must-count')
    if (heard && !heard.adopted) throw new NotTaken('not-enough-here')
    const { unmet } = comes ?? heard ?? {}
    const isSo = stillSo((now) => {
      const { method, takes, told } = motionAt(now, id)
      return [method, takes, told, countIn(now), (count || heard) && presentAt(now, id)]
    }, held)
    const back = (motion.kind === 'take-from-table' || motion.kind === 'discharge-committee') && adopted ? held.items.find((one) => one.id === motion.item) : undefined
    const [table, asks] = [motion.kind === 'take-from-table' ? await tableAt(site, held) : [], back && (await asksOfItem(site, held, back))]
    const adjourns = motion.kind === 'adjourn' && adopted
    await done(press, { deed: 'decide', about: id, undo: 'decision', onTable: table.length > 0, ...(adjourns ? { did: { what: 'adjourned', detail: {} }, besides: (tx, { meeting }) => toBeDone(tx, meeting, press.who.sub) } : {}) }, (now, by) => {
      isSo(now)
      return doing.decide(now, id, { adopted, ruling: wordsIn(form, 'ruling', MOST.note), takingPart: takingPartIn(now, id), ...(unmet ? { unmet } : {}), ...(typed ? { count: typed } : {}), ...(asks ? { asks } : {}) }, by)
    })
    if (adjourns) await isOver(press)
  },
  /** Somebody doubts what was heard: it is voted on once more, and everybody can see it. */
  again: async (press) => {
    const { site, code, who, form, pressed } = press
    const id = text(form, 'motion')
    const back = await undo(site, code, who, votesIn(form, 'revision') ?? -1, { pressed })
    const motion = topOf(back.motions)
    if (motion?.id !== id || motion.state !== 'voting' || isCounted(motion.method!)) return
    await done(press, { deed: 'again', about: id, undo: 'vote' }, (held) => doing.putToVote(held, id, 'standing', motion.needs))
  },
  /** What was sent from home and nobody opened is not counted then: whoever presses has read that. */
  adjourn: async (press) => {
    let was: Held | undefined
    const besides: Besides = async (tx, { meeting }) => {
      if (!isYes(press.form, 'unopened') && (await unopenedFromHome(tx, was!)).length > 0) throw new NotDone('home-unopened')
      await toBeDone(tx, meeting, press.who.sub)
    }
    await done(press, { deed: 'adjourn', undo: 'adjourned', did: { what: 'adjourned', detail: {} }, besides }, (held, by) => {
      was = held
      return doing.adjourn(held, by)
    })
    await isOver(press)
  },
  undo: async ({ site, code, who, form, pressed }) => {
    const { meeting } = await undo(site, code, who, votesIn(form, 'revision') ?? -1, { pressed })
    // It was something said since the meeting was over.
    if (meeting.state === 'adjourned') await tellByItself(site, code)
  },

  notes: async ({ site, code, who, form }) => {
    const item = text(form, 'item')
    await takeNotes(site, code, who, item, { from: String(form.get('from') ?? ''), to: wordsIn(form, 'notes', 60_000) ?? '' })
    return { to: `/${code}/keep` }
  },
}

/** What can't have any motion take other than it did: what is looked at, and whose turn it is. */
const NOTHING_TO_SAY: ReadonlySet<string> = new Set(['photo', 'page', 'call', 'lower', 'hand-over', 'answer', 'notes'])

/** Do what the button says. */
export const doIt = async (press: Press): Promise<Became> => {
  const does = String(press.form.get('do'))
  const deed = [DEEDS, BALLOT_DEEDS, COMMITTEE_DEEDS].find((those) => Object.hasOwn(those, does))?.[does]
  if (!deed) throw new NotDone('wrong')
  const became = await deed(press)
  if (!NOTHING_TO_SAY.has(does)) await sayAnew(press)
  return became
}

/**
 * Something is not right in the minutes of the last meeting: `of` is what, and
 * `which` a correction that is there and is to say something else. Where it is
 * about something there is a field for, that is put right in the record as the
 * minutes are approved, and what it says comes of itself.
 */
export const correctRecord = async (press: Press, item: string, of: string, which: string | null): Promise<void> => {
  const its = (await heldNow(press)).items.find(({ id, kind }) => id === item && kind === 'minutes')
  if (!its) throw new NotDone('gone')
  const others = its.corrections.filter(({ id }) => id !== which)
  const so = its.minutesOf ? await agreedSoFar(press.site, its.minutesOf, others, { by: press.who.sub, now: new Date(), locale: languageOf(press.place) }) : undefined
  const correction = await correctionIn(press, press.form, so?.now, of, so)
  await done(press, { deed: which ? 'recorrect' : 'correct', about: item, undo: 'minutes' }, (held) => (which ? doing.recorrect(held, item, which, correction) : doing.correct(held, item, correction)))
}

/**
 * How they voted for a correction. Of what was made of a decision, as many have
 * to be for it as that decision took, so that nobody has by a correction what
 * they could not have by a motion: so there is a count. Of what was moved, and
 * what came of it, the way they voted goes to whatever goes by that. Of any
 * other there is nothing to ask.
 */
const howOn = async (press: Press, item: string, which: string): Promise<Pick<Correction, 'count' | 'method'>> => {
  const { site, form } = press
  const held = await heldNow(press)
  const its = held.items.find(({ id }) => id === item)
  const one = its?.corrections.find(({ id }) => id === which)
  if (one?.right?.of === 'motion') {
    const method = oneOf(form, 'method', HEARD)
    if (!method) throw new NotTaken({ method: 'needs-how' })
    return { method }
  }
  if (one?.right?.of !== 'way') return {}
  const [inFavor, against] = [votesIn(form, 'for'), votesIn(form, 'against')]
  if (inFavor === undefined || against === undefined) throw new NotTaken({ [inFavor === undefined ? 'for' : 'against']: 'needs-count' })
  if (inFavor + against > votersOf(held).length) throw new NotDone('too-many-votes')
  const theirs = its?.minutesOf ? await heldAt(site.tenant, its.minutesOf) : undefined
  const motion = theirs?.motions.find(({ id }) => id === one.about)
  const count = { for: inFavor, against }
  const comes: Pick<Comes, 'adopted' | 'unmet'> | undefined = theirs && motion ? await comesOf(site, presentAt(held, undefined, inFavor + against), votedOnOf(theirs, motion, (await timeZoneOf(site.tenant)) ?? 'UTC'), count) : { adopted: passes('majority', count) === true }
  if (comes && !comes.adopted) throw new NotTaken({ for: 'too-few-for-it' })
  // Enough votes are not all that the documents ask of some.
  if (comes?.unmet) throw new NotTaken({ for: 'way-not-yet' })
  return { count }
}

/** The motion that an item is, while it is before the meeting. */
const pendingOn = (item: string) => ({ motions }: Held) => motions.findLast((one) => one.isItems && one.item === item && one.state === 'pending')

/** Something is said, or taken back, about what a motion changes once it is adopted: before they vote on it. */
export const tieTo = async (press: Press, item: string, how: Parameters<typeof doing.tieTo>[2]): Promise<void> => {
  await done(press, { deed: 'tie', undo: 'changes' }, await asAsked(press, (held) => doing.tieTo(held, item, how), pendingOn(item)))
}

/** Who joins a committee or leaves it, or who holds a position, once it is adopted: null for nobody any more. */
export const sayPeople = async (press: Press, item: string, effect: Effect | null): Promise<void> => {
  const { meeting } = await heldNow(press)
  await mustBeTheirs(press.site, meeting.body, effect)
  await done(press, { deed: 'tie', undo: 'changes' }, await asAsked(press, (held) => doing.sayPeople(held, item, effect), pendingOn(item)))
}

/** The order in which what was said for a blank is voted on, with what each reads as. */
export const saidFor = (motion: HeldMotion, blank: string, locale: string) => inTurn(motion.suggested, blank, motion.turned.includes(blank)).map((one) => ({ ...one, says: valueInWords(one.is, locale) }))
