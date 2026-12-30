import type { Deed, Press } from '../live/deeds.ts'
import { NotTaken } from '../acting.ts'
import type { Transaction } from '../db.ts'
import { lineIn, oneOf, wordsIn } from '../form-fields.ts'
import { languageOf } from '../href.ts'
import { MOST } from '../item-forms.ts'
import * as balloting from '../live/balloting.ts'
import { countedAt, presentAt, stillSo, takesNow, takingPartIn } from '../live/comes.ts'
import type { Doing } from '../live/doing.ts'
import { heard, lacksOf } from '../live/doing.ts'
import * as electing from '../live/electing.ts'
import { isMain, topOf, wouldChange, type Ballot, type Held } from '../live/held.ts'
import { heldAt, hold } from '../live/holding.ts'
import type { DeedName } from '../live/needs.ts'
import { upToDate } from '../live/up-to-date.ts'
import { NotDone } from '../not-done.ts'
import { digestOf } from '../services.ts'
import { digestOn, openFromHome, wordsOn } from './absentee.ts'
import { askWhoIsNew } from './asked.ts'
import { closed, counted, declared, dropped, withNames } from './counting.ts'
import { giveTurn, letIn, takeAway } from './devices.ts'
import { isBallotMethod, isCast, MOST_SEATS } from './kinds.ts'
import type { Effect } from '../kinds.ts'
import { mayServeNow, nomineeCalled } from './nominating.ts'
import { comesOfElection, wayFor } from './serving.ts'
import { lookOver, tell, tellByItself, toBeTold } from './telling.ts'
import { mustNotBeOthers } from './whose.ts'

/** What whoever keeps a meeting does at an election, and with a ballot: as in `live/deeds.ts`, by the button that was pressed. */

const text = (form: FormData, name: string): string => {
  const value = lineIn(form, name, 200)
  if (value === null) throw new NotDone('wrong')
  return value
}
const numberIn = (form: FormData, name: string): number | undefined => {
  const typed = lineIn(form, name, 6)
  return typed !== null && /^\d+$/.test(typed) ? Number(typed) : undefined
}
/** Do it, to the item or the ballot that is `about`. What can be taken back is said by `undo`: that a ballot is open or closed can't be, as people have voted on it. */
const done = ({ site, code, who, place, pressed }: Press, { undo, ...what }: { deed: DeedName; about?: string; undo?: 'nominations' | 'elected' | 'decision' }, how: (held: Held, by: Doing) => Held, besides?: (tx: Transaction, is: Held) => Promise<void>) =>
  hold(site, code, who, 'keep', { locale: languageOf(place), pressed, ...what, ...(undo ? { undo } : {}) }, how, besides)
const heldNow = async ({ site, code }: Pick<Press, 'site' | 'code'>): Promise<Held> => {
  const held = await heldAt(site.tenant, code)
  if (!held) throw new NotDone('gone')
  return held
}

/** The ballot there is, which the button was about. */
const itsBallot = (held: Held, form: FormData): Ballot => balloting.ballotAt(held, text(form, 'ballot'))

/** Which position it is that somebody is elected to. */
const electedTo = ({ items }: Held, id: string): Effect | null => items.find((one) => one.id === id)?.effect ?? null

/** The numbers of the tellers, each by the name of its box. */
const tellersIn = (form: FormData, ballot: Ballot): balloting.TellersCount | { wrong: Record<string, string> } => {
  const isHands = ballot.method === 'hands'
  const wrong: Record<string, string> = {}
  const read = (name: string, isNeeded: boolean) => {
    const value = numberIn(form, name)
    if (value === undefined && (isNeeded || lineIn(form, name, 6) !== null)) wrong[name] = 'needs-count'
    return value ?? 0
  }
  const votes = Object.fromEntries(ballot.choices.map(({ id }) => [id, read(`votes-${id}`, true)]))
  const written = isHands
    ? []
    : [1, 2, 3].flatMap((nth) => {
        const name = lineIn(form, `written-${nth}`, MOST.name)
        const many = read(`written-votes-${nth}`, name !== null)
        return name && many > 0 ? [{ name, votes: many }] : []
      })
  const count = isHands ? { ballots: 0, blank: 0, notCounted: 0 } : { ballots: read('ballots', true), blank: read('blank', false), notCounted: read('not-counted', false) }
  return Object.keys(wrong).length > 0 ? { wrong } : { ...count, whyNotCounted: lineIn(form, 'why-not-counted', MOST.note), votes, written }
}

export const BALLOT_DEEDS: Record<string, Deed> = {
  /** The chair asks for nominations, at first or once more. Whether one takes a second is for the documents to say. */
  'ask-names': async (press) => {
    const id = text(press.form, 'item')
    const held = await heldNow(press)
    const its = electing.electionAt(held, id)
    await mustNotBeOthers(press.site, held.meeting.body, electedTo(held, id))
    // Asked once more, whoever keeps the meeting has said by then what the documents could not.
    const [way, may] = await Promise.all([wayFor(press.site, its.position), its.state === 'planned' ? mayServeNow(press.site, held, id) : new Map<string, never>()])
    await done(press, { deed: 'ask-names', undo: 'nominations' }, (now) => electing.askForNames(electing.judgeAnew(now, may), id, way))
  },
  'close-names': async (press) => void (await done(press, { deed: 'close-names', undo: 'nominations' }, (held) => electing.closeNominations(held, text(press.form, 'item')))),
  nominate: async (press) => {
    const { form } = press
    const id = text(form, 'item')
    const name = lineIn(form, 'candidate', MOST.name)
    if (!name) throw new NotTaken({ candidate: 'needs-name' })
    const held = await heldNow(press)
    const one = await nomineeCalled(press.site, held, id, name)
    const by = lineIn(form, 'mover', MOST.name)
    const whose = by ? electing.personNamed(held.attendees, by) : undefined
    const isThere = held.attendees.some(({ account, status }) => account !== null && account === one.account && (status === 'here' || status === 'online'))
    // Whoever is there and says nothing against it stands: they are asked aloud.
    await done(press, { deed: 'nominate', undo: 'nominations' }, (now) => electing.nominate(now, id, { ...one, by: whose?.account ?? null, byName: whose?.account ? null : by, accepts: isThere ? 'yes' : null }), (tx, is) => askWhoIsNew(tx, held, is, { isSoon: true }))
  },
  'second-name': async (press) => void (await done(press, { deed: 'second-name', undo: 'nominations' }, (held) => electing.secondFor(held, text(press.form, 'candidate')))),
  'stand-down': async (press) => void (await done(press, { deed: 'stand-down', undo: 'nominations' }, (held) => electing.standDown(held, text(press.form, 'candidate'), true))),
  /** They say that they would, also where they had said no. */
  stands: async (press) => void (await done(press, { deed: 'stands', undo: 'nominations' }, (held) => electing.answer(held, text(press.form, 'candidate'), 'yes'))),
  /** Whether somebody may serve, where the documents can't tell from what is known here. */
  'may-serve': async (press) => void (await done(press, { deed: 'may-serve', undo: 'nominations' }, (held) => electing.judge(held, text(press.form, 'candidate'), press.form.get('is') === 'yes', null))),
  'declare-alone': async (press) => {
    const id = text(press.form, 'item')
    const was = await heldNow(press)
    await mustNotBeOthers(press.site, was.meeting.body, electedTo(was, id))
    const way = await wayFor(press.site, electing.electionAt(was, id).position)
    await done(press, { deed: 'declare-alone', about: id, undo: 'elected' }, (held, by) => electing.declareAlone(held, id, way, by), (tx, is) => askWhoIsNew(tx, was, is, { isSoon: true }))
  },
  /** Somebody who was elected and was not there was asked. */
  'takes-it': async (press) => {
    const takes = oneOf(press.form, 'takes', ['yes', 'no'] as const)
    if (!takes) throw new NotDone('wrong')
    const { site, code, who, place, form, pressed } = press
    const { state } = (await heldNow(press)).meeting
    await hold(site, code, who, state === 'adjourned' ? 'reopen' : 'keep', { locale: languageOf(place), deed: 'takes-it', undo: 'elected', pressed }, (held) => electing.takesIt(held, text(form, 'candidate'), takes))
    if (state === 'adjourned') await tellByItself(site, code)
  },

  /** Open a ballot: on what is before the meeting, or for the election it is at. Who may vote and the words are settled by that. */
  'open-ballot': async (press) => {
    const { form, place } = press
    const { method } = Object.fromEntries(form) as { method?: string }
    if (!isBallotMethod(method)) throw new NotTaken({ method: 'needs-method' })
    const locale = languageOf(place)
    const before = await heldNow(press)
    const motion = topOf(before.motions)
    const election = electing.electionUp(before)
    await mustNotBeOthers(press.site, before.meeting.body, motion ? wouldChange(before, motion) : election ? electedTo(before, election.id) : null)
    const tellers = [lineIn(form, 'teller-1', MOST.name), lineIn(form, 'teller-2', MOST.name)].filter((one) => one !== null)
    if (method === 'paper' && new Set(tellers).size < 2) throw new NotTaken({ 'teller-2': 'needs-tellers' })
    const by = new Set(tellers.map((one) => one.toLocaleLowerCase()))
    const ready = motion && (await upToDate(press, before, motion.id))
    const up = ready?.motions.find(({ id }) => id === motion?.id)
    const needs = ready && up && (await takesNow(press.site, ready, up))?.needs
    const opened: { id?: string } = {}
    const how = (now: Held, doing: Doing): Held => {
      if (motion) {
        const its = now.motions.find(({ id }) => id === motion.id)
        if (!its) throw new NotDone('gone')
        const lacks = lacksOf(its, now)
        if (lacks) throw new NotDone(lacks)
        // What everybody votes on is what the page had before them that this was pressed on.
        if (topOf(now.motions)?.id !== its.id) throw new NotDone('not-pending')
        const isIts = its.isItems && its.item !== null && isMain(its.kind)
        const words = (isIts ? wordsOn(now, its.item!, locale) : undefined) ?? its.words ?? its.title ?? its.kind
        const digest = (isIts ? digestOn(now, its.item!, its.version) : undefined) ?? digestOf(words)
        const is = balloting.openOnMotion(now, its.id, { method, words, digest, tellers, needs }, doing)
        opened.id = is.ballots.at(-1)!.id
        return is
      }
      const election = electing.electionUp(now)
      if (!election) throw new NotDone('not-pending')
      const standing = electing.standing(now, election.id)
      if (standing.some(({ name }) => by.has(name.toLocaleLowerCase()))) throw new NotTaken({ 'teller-1': 'teller-stands' })
      if (electing.seatsLeft(now, election) > MOST_SEATS) throw new NotDone('too-far')
      const is = balloting.openOnElection(now, election.id, { method, words: election.title, digest: digestOn(now, election.id)!, choices: standing.map(({ id, name }) => ({ id, name })), tellers }, doing)
      opened.id = is.ballots.at(-1)!.id
      return is
    }
    await done(press, { deed: 'open-ballot' }, how, async (tx, is) => void (await openFromHome(tx, is, balloting.ballotAt(is, opened.id!))))
    return { to: `/${press.code}/keep` }
  },
  'close-ballot': async (press) => {
    const id = text(press.form, 'ballot')
    await done(press, { deed: 'close-ballot', about: id }, (held, by) => balloting.close(held, id, by), (tx, is) => closed(tx, is, id))
  },
  'count-ballot': async (press) => {
    const id = text(press.form, 'ballot')
    const held = await heldNow(press)
    const its = itsBallot(held, press.form)
    const count = tellersIn(press.form, its)
    if ('wrong' in count) throw new NotTaken(count.wrong)
    const wrong = balloting.wrongWith(held, its, withNames(held, its, count))
    // Of hands there is no box for how many there were in all.
    if (Object.keys(wrong).length > 0) throw new NotTaken('ballots' in wrong && its.method === 'hands' ? wrong.ballots : wrong)
    await done(press, { deed: 'count-ballot', about: id }, (now, by) => balloting.takeCount(now, id, withNames(now, its, count), by), (tx, is) => counted(tx, is, id, withNames(is, its, count)))
  },
  'drop-ballot': async (press) => {
    const why = wordsIn(press.form, 'why', MOST.note)
    if (!why) throw new NotTaken({ why: 'needs-why' })
    const id = text(press.form, 'ballot')
    await done(press, { deed: 'drop-ballot', about: id }, (held) => balloting.drop(held, id, why), (tx, is) => dropped(tx, is, id))
  },
  /** What the chair said came of it. */
  'declare-ballot': async (press) => {
    const { site, form } = press
    const held = await heldNow(press)
    const ballot = itsBallot(held, form)
    const { id } = ballot
    if (ballot.state !== 'closed') throw new NotDone('not-pending')
    // Whoever declares it does so from the count that they looked at.
    if (form.has('seen') && form.get('seen') !== balloting.seenOf(held, id)) throw new NotDone('counts-changed')
    const count = (now: Held) => [balloting.seenOf(now, id), presentAt(now)]
    if (ballot.motion !== null) {
      const adopted = oneOf(form, 'adopted', ['yes', 'no'] as const)
      if (!adopted) throw new NotDone('wrong')
      const motion = held.motions.find((one) => one.id === ballot.motion)
      if (motion && adopted === 'yes') await mustNotBeOthers(site, held.meeting.body, wouldChange(held, motion))
      const comes = motion && (await countedAt(press, held, motion, balloting.countOfMotion(ballot, held.counts)))
      if (comes && comes.adopted !== (adopted === 'yes')) throw new NotTaken(!comes.adopted ? 'differs-lost' : comes.unmet ? 'differs-not-yet' : 'differs-adopted')
      const isSo = stillSo((now) => {
        const its = now.motions.find((one) => one.id === ballot.motion)
        return [count(now), its?.takes, its?.told]
      }, held)
      const { for: inFavor, against, abstained } = balloting.countOfMotion(ballot, held.counts)
      const declare = (now: Held, by: Doing) => {
        isSo(now)
        return balloting.declareMotion(now, id, { adopted: adopted === 'yes', ...(comes?.unmet ? { unmet: comes.unmet } : {}), takingPart: takingPartIn(now, ballot.motion!, inFavor + against + abstained) }, by)
      }
      await done(press, { deed: 'declare-ballot', about: id, undo: 'decision' }, declare, (tx, is) => declared(tx, is, id))
      return
    }
    const its = electing.electionAt(held, ballot.election)
    await mustNotBeOthers(site, held.meeting.body, electedTo(held, its.id))
    const way = await wayFor(site, its.position)
    // Somebody whom others wrote in, and who may serve, is for the secretary to say where nothing else does.
    const may = Object.fromEntries([...form.entries()].flatMap(([name, value]) => (name.startsWith('may:') && (value === 'yes' || value === 'no') ? [[name.slice(4), value === 'yes']] : [])))
    const came = await comesOfElection(site, held, ballot, way, may)
    if (came.elected.some((one) => came.tally.some((line) => line.id === one && !line.candidate && may[one] === undefined))) throw new NotTaken('needs-may')
    const isSo = stillSo((now) => [count(now), electing.candidatesOf(now, its.id).map(({ id: one, mayServe }) => [one, mayServe])], held)
    const declare = (now: Held, by: Doing) => {
      isSo(now)
      return electing.declareElected(now, id, came, by)
    }
    await done(press, { deed: 'declare-ballot', about: id, undo: 'elected' }, declare, async (tx, is) => {
      await declared(tx, is, id)
      await askWhoIsNew(tx, held, is, { isSoon: true })
    })
  },

  /** The six digits that a device shows. */
  'let-in': async (press) => {
    const digits = (lineIn(press.form, 'digits', 20) ?? '').replace(/\D/g, '')
    if (digits.length !== 6) throw new NotTaken({ digits: 'needs-digits' })
    const ballot = itsBallot(await keptBallot(press, 'let-in'), press.form)
    if (ballot.method !== 'passed' || ballot.state !== 'open') throw new NotDone('ballot-closed')
    if (!(await letIn(press.site.tenant, press.code, ballot.id, digits))) throw new NotTaken({ digits: 'wrong-digits' })
  },
  'take-away': async (press) => {
    const ballot = itsBallot(await keptBallot(press, 'take-away'), press.form)
    await takeAway(press.site.tenant, press.code, ballot.id, text(press.form, 'device'))
  },
  /** Whose turn it is on one. */
  'give-turn': async (press) => {
    const { form } = press
    const person = lineIn(form, 'person', 60)
    const id = text(form, 'ballot')
    const isOpen = (held: Held) => {
      const ballot = balloting.ballotAt(held, id)
      if (ballot.state !== 'open' || !isCast(ballot.method)) throw new NotDone('ballot-closed')
      return ballot
    }
    // Nothing of the meeting is other by it but whose turn it is, so it is drawn anew by its number alone.
    await done(press, { deed: 'give-turn', about: id }, (held) => ({ ...held, meeting: { ...held.meeting, calling: isOpen(held) && person } }), (tx, is) => giveTurn(tx, is, isOpen(is), text(form, 'device'), person))
  },

  /** Have the other apps told what the meeting decided, as it was looked over just now. */
  tell: async ({ site, code, who, form }) => {
    const decided = await lookOver(site, code)
    if (decided.digest !== form.get('seen')) throw new NotDone('moved-on')
    await tell(site, code, who, toBeTold(decided))
  },

  /** Somebody gives up what they have, which nobody votes on. */
  heard: async (press) => void (await done(press, { deed: 'heard', undo: 'decision' }, (held) => heard(held, text(press.form, 'item')))),
}

/** The meeting, for whoever keeps it alone: what is done with a device goes round `hold`. */
const keptBallot = async (press: Press, deed: DeedName): Promise<Held> => hold(press.site, press.code, press.who, 'keep', { locale: languageOf(press.place), deed }, (held) => held)
