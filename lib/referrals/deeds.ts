import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(window)/_locales'
import { NotTaken } from '../acting.ts'
import { lineIn } from '../form-fields.ts'
import { languageOf } from '../href.ts'
import { inTheirWords, itemInWords, namesAt, whoInSentence } from '../in-words.ts'
import { moverIn } from '../item-forms.ts'
import { asksOfItem, asksOfMotion } from '../live/asks-of.ts'
import { heardAt, presentAt, stillSo, takingPartIn } from '../live/comes.ts'
import type { Task } from '../kinds.ts'
import type { Deed, Press, TakenBack } from '../live/deeds.ts'
import * as doing from '../live/doing.ts'
import type { Held } from '../live/held.ts'
import { heldAt, hold } from '../live/holding.ts'
import type { DeedName } from '../live/needs.ts'
import { asText } from '../live/rewording.ts'
import { datesOf, timeZoneOf, type Item } from '../meetings.ts'
import { NotDone } from '../not-done.ts'
import { capital } from '../motion-words.ts'
import { isDay, wallAt } from '../times.ts'
import { recommendationMoved } from './in-words.ts'
import { recommendedIn, saysFor, tasksIn } from './saying.ts'
import { ALL_OF_IT } from './work-boxes.ts'
import { workSays } from './working.ts'

/** What whoever keeps a meeting does with what one body sends another: as in `live/deeds.ts`, by the button that was pressed. */

const text = (form: FormData, name: string): string => {
  const value = lineIn(form, name, 200)
  if (value === null) throw new NotDone('wrong')
  return value
}
/** The day of the meeting that somebody is to report to; null for the next one. */
const untilIn = (form: FormData): string | null => {
  const value = lineIn(form, 'until', 20)
  return isDay(value) ? value : null
}

const done = ({ site, code, who, place, pressed }: Press, { undo, ...what }: { deed: DeedName; about?: string; undo?: TakenBack }, how: (held: Held, by: doing.Doing) => Held) => hold(site, code, who, 'keep', { locale: languageOf(place), pressed, ...what, ...(undo ? { undo } : {}) }, how)

/** The meeting as it is just before, and the item the button is about. */
const itsItem = async ({ site, code, form }: Press): Promise<{ held: Held; item: Item }> => {
  const held = await heldAt(site.tenant, code)
  const item = held?.items.find(({ id }) => id === text(form, 'item'))
  if (!held || !item) throw new NotDone('gone')
  return { held, item }
}
/** What it is called on the agenda: a motion about it is read, and shown, by itself. */
const calledAt = async ({ site, place }: Press, { meeting, items, attendees }: Held, item: Item): Promise<string> =>
  (await itemInWords(item, { locale: languageOf(place), timeZone: (await timeZoneOf(site.tenant)) ?? 'UTC', dates: await datesOf(site.tenant, items.map(({ minutesOf }) => minutesOf)), names: namesAt(attendees), body: meeting.body, bodyName: meeting.bodyName })).title
const saidOf = ({ form, place }: Press, item: Item, isOwnMeeting: boolean) => {
  const locale = languageOf(place)
  const reads = asText({ words: item.motion, filled: item.filled }, locale) || null
  const isDraft = item.kind === 'amendment'
  return recommendedIn(form, saysFor({ hasMotion: reads !== null || isDraft, isOwnMeeting }), { reads, isDraft, locale })
}

export const COMMITTEE_DEEDS: Record<string, Deed> = {
  /** At their own meeting: what they would say of it, for them to vote on. What they only found out is written down. */
  recommend: async (press) => {
    const { site, form, place } = press
    const { held, item } = await itsItem(press)
    const read = await saidOf(press, item, true)
    if ('wrong' in read) throw new NotTaken(read.wrong)
    const { recommends, report } = read.says
    if (!recommends) return void (await done(press, { deed: 'recommend', about: item.id, undo: 'report' }, (now) => doing.foundOut(now, item.id, report)))
    const locale = languageOf(place)
    const [words, asks] = await Promise.all([whoInSentence(held.meeting, locale), asksOfMotion(site, held, { kind: 'main', recommends })])
    const moved = await recommendationMoved(recommends, { committee: words, title: await calledAt(press, held, item) }, locale)
    await done(press, { deed: 'recommend', about: item.id, undo: 'motion' }, (now, by) => doing.recommend(now, item.id, { recommends: { ...recommends, ...(report ? { report } : {}) }, words: moved, ...moverIn(form, now.attendees), ...asks }, by))
  },
  /** How what they are to do stands. */
  tasks: async (press) => {
    const { item } = await itsItem(press)
    const today = wallAt(new Date(), (await timeZoneOf(press.site.tenant)) ?? 'UTC').day
    const read = tasksIn(press.form, item.tasks ?? [], today)
    if ('wrong' in read) throw new NotTaken(read.wrong)
    await done(press, { deed: 'tasks', about: item.id, undo: 'tasks' }, (now) => doing.sayTasks(now, item.id, read.tasks))
  },

  /** At the meeting that has it back: whoever speaks for them says it there. */
  reported: async (press) => {
    const { item } = await itsItem(press)
    const read = await saidOf(press, item, false)
    if ('wrong' in read) throw new NotTaken(read.wrong)
    await done(press, { deed: 'reported', about: item.id, undo: 'report' }, (now) => doing.reportNow(now, item.id, read.says))
  },
  /** They haven't, and the meeting would take it up all the same. */
  'take-up': async (press) => {
    const { held, item } = await itsItem(press)
    const locale = languageOf(press.place)
    const words = await Locale.TakeUpWithout.text({ title: await calledAt(press, held, item), committee: inTheirWords(item.fromCommittee ?? '', locale) }, { locale })
    await done(press, { deed: 'take-up', about: item.id, undo: 'motion' }, (now, by) => doing.dischargeCommittee(now, item.id, { words, ...moverIn(press.form, now.attendees) }, by))
  },
  'more-time': async (press) => {
    const item = text(press.form, 'item')
    await done(press, { deed: 'more-time', about: item, undo: 'motion' }, (now, by) => doing.giveMoreTime(now, item, { until: untilIn(press.form), ...moverIn(press.form, now.attendees) }, by))
  },
  /** To which of their meetings a committee reports, said of the motion that sends it there. */
  'report-by': async (press) => {
    const motion = text(press.form, 'motion')
    await done(press, { deed: 'report-by', about: motion, undo: 'words' }, (now) => doing.reportOn(now, motion, untilIn(press.form)))
  },
  /** All that goes to committees, by one question. */
  'no-objection': async (press) => {
    const { site, who, place } = press
    const { held, item } = await itsItem(press)
    const asks = await asksOfItem(site, held, item)
    const { up, motion } = doing.askForAll(held, item.id, { by: who.sub, now: new Date(), locale: languageOf(place) }, asks)
    // That nobody objects is everybody here for it, and they can ask for more than that.
    const comes = await heardAt(site, up, motion, { isConsent: true })
    if (comes && !comes.adopted) throw new NotTaken('few-for-all')
    const isSo = stillSo((now) => presentAt(now), held)
    await done(press, { deed: 'no-objection', about: item.id, undo: 'decision' }, (now, by) => {
      isSo(now)
      return doing.noObjection(now, item.id, by, asks, { takingPart: takingPartIn(now), ...(comes?.unmet ? { unmet: comes.unmet } : {}) })
    })
  },
  /** What somebody objects to or asks about: each of these is a motion of its own, and the others are still asked for at once. All of it is moved as it is. */
  'by-itself': async (press) => {
    const { held, item } = await itsItem(press)
    const [chosen, locale, was] = [new Set(press.form.getAll('task')), languageOf(press.place), item.work ?? []]
    if (chosen.size === 0) throw new NotTaken({ task: 'needs-objected' })
    const isChosen = ({ id }: Task) => chosen.has(ALL_OF_IT) || chosen.has(id)
    const those = was.flatMap(({ committee, tasks }) => tasks.filter(isChosen).map((task) => ({ committee, task })))
    const left = was.map((one) => ({ ...one, tasks: one.tasks.filter((task) => !isChosen(task)) })).filter(({ tasks }) => tasks.length > 0)
    if (those.length === 0) throw new NotDone('gone')
    if (left.length === 0) {
      const asks = await asksOfItem(press.site, held, item)
      await done(press, { deed: 'put', about: item.id, undo: 'motion' }, (now, by) => doing.putItem(now, item.id, {}, by, asks))
      return
    }
    const alone = async ({ committee, task }: (typeof those)[number]): Promise<doing.NewItem> => {
      const { said: _, ...year } = task.year ?? { routine: '', line: 'by-itself', months: [] }
      return { kind: 'motion', ...(await workSays([{ committee, tasks: [task] }], locale)), title: capital(task.title, locale), year: { ...year, as: 'motion' } }
    }
    const [rest, ones] = await Promise.all([workSays(left, locale), Promise.all(those.map(alone))])
    await done(press, { deed: 'by-itself', about: item.id, undo: 'agenda' }, (now, by) => doing.byItself(now, item.id, { was: item.work, rest, ones }, by))
  },
}
