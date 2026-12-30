'use server'

import { act, NotTaken, orderingOf, orToNotice, type Acting } from '@fairgarden/meetings/lib/acting'
import { addItem, changeItem, describeFile, fillItem, moveLine, putBack, removeFile, reportOn, setAside, takeBack, type Written } from '@fairgarden/meetings/lib/agenda'
import { stepIn } from '@fairgarden/meetings/lib/agenda-order'
import { amendmentAt, heldToOf } from '@fairgarden/meetings/lib/amendments'
import { choiceIn } from '@fairgarden/meetings/lib/decisions/choosing'
import { PEOPLE, peopleChosen } from '@fairgarden/meetings/lib/decisions/people'
import { tiesOf, withoutTie, withTie } from '@fairgarden/meetings/lib/decisions/ties'
import { SaidNo } from '@fairgarden/meetings/lib/asking'
import { electionIn } from '@fairgarden/meetings/lib/ballots/planned-form'
import { begunFrom, CURRENCY, type Filled } from '@fairgarden/meetings/lib/blanks'
import { documentIn, filledIn, type FillingContext } from '@fairgarden/meetings/lib/filling'
import { writtenAs } from '@fairgarden/meetings/lib/kinds'
import { lineIn, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { motionIn } from '@fairgarden/meetings/lib/motion-sentences'
import { changeableAt, draftAt, moverIn, MOST, positionIn, takesIn, type Wrong } from '@fairgarden/meetings/lib/item-forms'
import { STAYS, type Answer } from '@fairgarden/meetings/lib/kept-form'
import { titleFromBlanks } from '@fairgarden/meetings/lib/live/moving'
import { asText } from '@fairgarden/meetings/lib/live/rewording'
import { NotDone, whoIs, wholeMeeting, type Item, type WholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { whatTheySay, type TheySay } from '@fairgarden/meetings/lib/motion-rules'
import { peopleToName } from '@fairgarden/meetings/lib/naming'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { positionsAsRead } from '@fairgarden/meetings/lib/planning-rules'
import { recommendedIn, saysFor } from '@fairgarden/meetings/lib/referrals/saying'
import { addWork, changeWork, tasksWritten, workWritten } from '@fairgarden/meetings/lib/referrals/working'
import { keeps, may } from '@fairgarden/meetings/lib/rights'
import { currentSession } from '@fairgarden/meetings/lib/session'
import { procedureUrl } from '@fairgarden/meetings/lib/site'
import { siteOf } from '@fairgarden/meetings/lib/site-request'
import { templateAt } from '@fairgarden/meetings/lib/templates'
import { asMonth, wallAt } from '@fairgarden/meetings/lib/times'
import { isCalledAs } from '@fairgarden/meetings/lib/year/called'
import { isWordless } from '@fairgarden/meetings/lib/year/asking'
import { couldApproveFor, handTo } from '@fairgarden/meetings/lib/year/deciding'
import { workKnown } from '@fairgarden/meetings/lib/year/known'
import { Locale } from '../../../_locales'
import { OTHER_POSITION } from '../_election/planned'
import { Locale as LocaleMeeting } from '../_locales'
import type { Asking } from './FromTemplate'

const BLANK: Written = { kind: 'motion', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }

/** The meeting as whoever sent the form has it. What they may do is looked at again as it is changed. */
const meetingOf = async ({ site, who }: Acting, code: string): Promise<{ whole: WholeMeeting; isKept: boolean }> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole) throw new NotDone('gone')
  return { whole, isKept: keeps(who, whole.meeting) }
}

/** Every box is looked at before anybody is told what is wrong with one. */
const orWrong = <Read extends object>(read: Read | { wrong: Wrong }, wrong: Wrong): Partial<Read> => {
  if (!('wrong' in read)) return read
  Object.assign(wrong, read.wrong)
  return {}
}
const refuse = (wrong: Wrong) => {
  if (Object.keys(wrong).length > 0) throw new NotTaken(wrong)
}

/** The day of a meeting, where the organization is. */
const dayOf = ({ meeting, timeZone }: WholeMeeting) => wallAt(meeting.startsAt, timeZone).day

/** What the blanks of a motion are filled in by. */
const fillingOf = async ({ site, place, who }: Acting, { meeting, attendees, timeZone }: WholeMeeting, { blanks }: Pick<Filled, 'blanks'>): Promise<FillingContext> => ({
  people: blanks.some(({ kind }) => kind === 'person') ? await peopleToName(site, attendees) : attendees,
  committees: (await changeableAt(site)).committees,
  locale: languageOf(place),
  day: wallAt(meeting.startsAt, timeZone).day,
  by: who.sub,
})

/** What a form for a motion, or for a report, has in it; what only whoever keeps the meeting is asked for is there from them alone. */
const writtenIn = async (acting: Acting, form: FormData, kind: 'motion' | 'report', { whole, isKept }: { whole: WholeMeeting; isKept: boolean }, from: Filled | null = null, isNew = false) => {
  const wrong: Wrong = {}
  // One that is about somebody is called after them.
  const isCalled = !from?.people
  const title = isCalled ? lineIn(form, 'title', MOST.title) : null
  const motion = kind === 'motion' && !from ? await motionIn(wordsIn(form, 'motion', MOST.motion), languageOf(acting.place)) : null
  const reporter = kind === 'report' ? lineIn(form, 'reporter', MOST.name) : null
  if (kind === 'motion' && isCalled && !title) wrong.title = 'needs-title'
  if (kind === 'motion' && !from && !motion) wrong.motion = 'needs-motion'
  let filled = from
  if (from) {
    const context = await fillingOf(acting, whole, from)
    const { filled: read = from } = orWrong(filledIn(form, from, context), wrong)
    // Where the motion is there already, its document is added on its page.
    const { document = null } = from.document ? orWrong(documentIn(form, from.document, context, { hasScript: isNew && form.has(STAYS) }), wrong) : read
    filled = { ...read, document }
  }
  if (kind === 'report' && !reporter) wrong.reporter = 'needs-reporter'
  const kept = isKept ? orWrong(takesIn(form), wrong) : {}
  refuse(wrong)
  return {
    title: isCalled || !filled ? title : await titleFromBlanks(filled, '', languageOf(acting.place)),
    ...(kind === 'motion' ? { motion, filled, about: wordsIn(form, 'about', MOST.about) } : { reporter, report: wordsIn(form, 'report', MOST.report) }),
    ...kept,
    ...(isKept ? moverIn(form, whole.attendees) : undefined),
  }
}

/** Whose change to the documents it is: nobody's, where no name was typed. */
const moversIn = (form: FormData, { whole }: { whole: WholeMeeting }): Pick<Written, 'mover' | 'moverName'> => moverIn(form, whole.attendees) ?? { mover: null, moverName: null }

const ITEMS = (code: string, id: string) => `/${code}/items/${id}`
const added = async ({ site, who }: Acting, code: string, written: Written) => {
  const { id } = await addItem(site, code, who, written)
  return { to: ITEMS(code, id), item: id }
}

/** Ask for a motion, or a report, to be on the agenda. Files follow it. */
export async function add(place: Place, code: string, kind: 'motion' | 'report', _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/add/${kind}`, form, async (acting) => {
    const meeting = await meetingOf(acting, code)
    const written = await writtenIn(acting, form, kind, meeting)
    return added(acting, code, { ...BLANK, kind, mover: acting.who.sub, ...written })
  })
}

/** Ask for a motion that is made from a template. Its document follows it, and then the other files. */
export async function addFrom(place: Place, code: string, template: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/add/${template}`, form, async (acting) => {
    const meeting = await meetingOf(acting, code)
    const from = await templateAt(acting.site, meeting.whole.meeting.body, template, languageOf(place))
    if (!from) throw new NotDone('gone')
    const written = await writtenIn(acting, form, 'motion', meeting, begunFrom(from), true)
    return added(acting, code, { ...BLANK, kind: 'motion', mover: acting.who.sub, ...written })
  })
}

/** What the organization's documents say about a motion, as somebody fills it in. Nothing to whoever may not see its meeting. */
export async function ask(place: Place, code: string, template: string, { money, date }: Asking): Promise<TheySay | undefined> {
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  if (!session) return undefined
  const [standing, whole] = await Promise.all([standingOf(site.tenant, session.sub), wholeMeeting(site.tenant, code)])
  if (!whole || !may('see', await whoIs(site, standing), whole.meeting, { isExpected: whole.attendees.some(({ account }) => account === session.sub) })) return undefined
  const day = typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) ? date : null
  const blanks = [
    { name: 'money', kind: 'money' as const, canWait: true, waits: null, is: typeof money === 'number' && money > 0 && money < 1e9 ? { money, currency: CURRENCY } : null },
    { name: 'date', kind: 'date' as const, canWait: true, waits: null, is: day ? { date: day } : null },
  ]
  return whatTheySay(site, { from: template, blanks }, whole.meeting, whole.timeZone)
}

/** Fill in what was left open of a motion. */
export async function fill(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const { whole } = await meetingOf(acting, code)
    const context = await fillingOf(acting, whole, itemOf(whole, id).filled ?? { blanks: [] })
    await fillItem(acting.site, code, acting.who, id, (filled, says) => {
      const read = filledIn(form, filled, { ...context, says }, { openOnly: true })
      if ('wrong' in read) throw new NotTaken(read.wrong)
      return read.filled
    })
  })
}

/** What a committee says of something that an earlier meeting sent it to. */
export async function report(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const { whole } = await meetingOf(acting, code)
    const { kind, motion, filled } = itemOf(whole, id)
    const locale = languageOf(place)
    const [reads, isDraft] = [asText({ words: motion, filled }, locale) || null, kind === 'amendment']
    const read = await recommendedIn(form, saysFor({ hasMotion: isDraft || reads !== null }), { reads, isDraft, canBeNothing: true, locale })
    if ('wrong' in read) throw new NotTaken(read.wrong)
    await reportOn(acting.site, code, acting.who, id, read.says)
  })
}

/** Put a draft of Procedure's on the agenda, for the group to vote on. */
export async function addAmendment(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/add/amendment`, form, async (acting) => {
    const { site } = acting
    const wrong: Wrong = {}
    const picked = lineIn(form, 'draft', 200)
    const address = lineIn(form, 'address', MOST.address)
    const procedure = procedureUrl(site)
    const draft = picked && picked !== 'other' ? picked : address && procedure ? draftAt(address, procedure) : undefined
    if (!draft) wrong.address = address ? 'no-such-draft' : 'needs-draft'
    const { minutes = null } = orWrong(takesIn(form), wrong)
    refuse(wrong)
    const amendment = await amendmentAt(site, draft!).catch((error: unknown) => {
      throw error instanceof SaidNo ? new NotTaken({ address: 'no-such-draft' }) : new NotTaken('not-asked')
    })
    const { title, approvals, wordForWord = null } = amendment
    return added(acting, code, { ...BLANK, kind: 'amendment', title: title.slice(0, MOST.title), draft: draft!, approvals, wordForWord, heldTo: heldToOf(amendment), about: wordsIn(form, 'about', MOST.about), minutes, ...moversIn(form, await meetingOf(acting, code)) })
  })
}

/** Have a committee's work go before the group: with what is there for others already, by one motion. */
export async function askForWork(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/add/work`, form, async (acting) => {
    const { site, who } = acting
    const { committees } = await changeableAt(site)
    const typed = lineIn(form, 'committee', MOST.name)
    const committee = committees.length > 0 ? committees.find(({ name }) => name === typed)?.name : typed
    const { tasks, wrong } = tasksWritten(form, '')
    if (!committee) wrong.committee = 'needs-committee'
    if (tasks.length === 0) wrong['what:new-1-'] = 'needs-title'
    refuse(wrong)
    const { whole } = await meetingOf(acting, code)
    const known = form.has('again') ? undefined : (await workKnown(site, whole.meeting.body, whole.timeZone)).find(({ title }) => tasks.some((task) => isCalledAs(task.title, title)))
    if (known) throw new NotTaken({ again: await LocaleMeeting.WorkKnown.text({ policy: known.policy, task: known.title, date: asMonth(known.month) }, { locale: languageOf(place) }) })
    let id = ''
    const became = await orToNotice(acting, code, async () => {
      ;({ id } = await addWork(site, code, who, { committee: committee!, tasks }, languageOf(place)))
    })
    return became ?? { to: ITEMS(code, id) }
  })
}

/** Have somebody elected at the meeting: to the position that is in the address, or to one by the name that was typed. */
export async function addElection(place: Place, code: string, which: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/add/election/${encodeURIComponent(which)}`, form, async (acting) => {
    const wrong: Wrong = {}
    const [read, { whole }] = await Promise.all([positionsAsRead(acting.site), meetingOf(acting, code)])
    if (!read && which !== OTHER_POSITION) throw new NotDone('not-asked')
    const positions = read ?? []
    const position = which === OTHER_POSITION ? positionIn(form, 'position', positions) : positions.find(({ id }) => id === which)
    if (!position && which !== OTHER_POSITION) throw new NotDone('gone')
    if (!position) wrong.position = 'needs-position'
    const { effect = null } = orWrong(electionIn(form, position ?? { id: '', title: '' }, { sits: positions.find(({ id }) => id === position?.id)?.on ?? [], day: dayOf(whole) }), wrong)
    const { minutes = null } = orWrong(takesIn(form), wrong)
    refuse(wrong)
    return added(acting, code, { ...BLANK, kind: 'election', about: wordsIn(form, 'about', MOST.about), minutes, effect })
  })
}

const itemOf = ({ items }: WholeMeeting, id: string): Item => {
  const item = items.find((one) => one.id === id)
  if (!item) throw new NotDone('gone')
  return item
}

/** Change what one says. */
export async function change(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const { site, who } = acting
    const meeting = await meetingOf(acting, code)
    const item = itemOf(meeting.whole, id)
    const { kind, filled, effect: was, work } = item
    const as = writtenAs(item)
    if (work) {
      const { work: now, off, wrong } = workWritten(form, work)
      const { minutes = null } = orWrong(takesIn(form), wrong)
      const isNothing = now.length === 0
      // All of it by the year: it is off this agenda as a whole. What somebody typed in is taken away on its own.
      if (isNothing && off.some(({ task }) => !task.year)) wrong[`what:${work[0].tasks[0].id}`] = 'needs-title'
      refuse(wrong)
      if (isNothing) {
        const ordering = await orderingOf(acting, code)
        return orToNotice(acting, code, () => setAside(site, code, who, id, [...new Set(off.flatMap(({ why }) => why ?? []))].join(' ') || null, ordering))
      }
      return orToNotice(acting, code, () => changeWork(site, code, who, { id, work }, now, languageOf(place), { off, minutes, about: wordsIn(form, 'about', MOST.about) }))
    }
    if (item.year?.as === 'minutes') {
      const picked = lineIn(form, 'to', MOST.name)
      const to = (await couldApproveFor(site, meeting.whole.meeting, { ref: item.year.to })).find(({ ref }) => ref === picked)
      if (!to) throw new NotDone('wrong')
      return orToNotice(acting, code, () => handTo(site, code, who, id, to, languageOf(place)))
    }
    if (as === 'motion' || as === 'report') {
      const written = await writtenIn(acting, form, as, meeting, filled)
      // What the year has somebody bring is theirs once they say what it is. After everybody was told that there is nothing to vote on, it is a motion again by that.
      const isBrought = isWordless(item) && !meeting.isKept
      return orToNotice(acting, code, () => changeItem(site, code, who, id, { ...written, ...(as === kind ? {} : { kind: as }), ...(isBrought ? { mover: who.sub, moverName: null } : {}) }))
    }
    const wrong: Wrong = {}
    if (as === 'talk') {
      const title = lineIn(form, 'title', MOST.title)
      if (!title) wrong.title = 'needs-title'
      const kept = meeting.isKept ? orWrong(takesIn(form), wrong) : {}
      refuse(wrong)
      return orToNotice(acting, code, () => changeItem(site, code, who, id, { title, about: wordsIn(form, 'about', MOST.about), ...kept }))
    }
    const { minutes = null } = orWrong(takesIn(form), wrong)
    // Which position it is for stays: for another there is another election.
    const elects = kind === 'election' && was?.what === 'office' ? orWrong(electionIn(form, was.position, { sits: was.sits ?? [], day: dayOf(meeting.whole) }), wrong) : {}
    refuse(wrong)
    return orToNotice(acting, code, () => changeItem(site, code, who, id, { minutes, ...(kind === 'minutes' ? {} : { about: wordsIn(form, 'about', MOST.about) }), ...(kind === 'amendment' ? moversIn(form, meeting) : {}), ...elects }))
  })
}

/** Say what a motion changes once it is adopted: `path` is what was chosen, after the page it is chosen on. */
export async function tieItem(place: Place, code: string, id: string, path: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `${ITEMS(code, id)}/changes/${path}`, form, async (acting) => {
    const { site, who } = acting
    const { whole } = await meetingOf(acting, code)
    const item = itemOf(whole, id)
    const { body } = whole.meeting
    const people = await peopleToName(site, whole.attendees)
    const effect = await peopleChosen(site, form, { body, path, people })
    // It is one or the other: what it does about people, or what it changes besides.
    if (item.filled?.people || (effect ? tiesOf(item).length > 0 : item.effect)) throw new NotDone('gone')
    const changes = async () => withTie(tiesOf(item), await choiceIn(site, form, { body, where: 'motion', path }, { ...(await changeableAt(site)), blanks: item.filled?.blanks ?? [], people, locale: languageOf(place), day: dayOf(whole) }))
    const written = effect ? { effect } : { changes: await changes() }
    const became = await orToNotice(acting, code, () => changeItem(site, code, who, id, written))
    return became ?? { to: ITEMS(code, id) }
  })
}
export async function untieItem(place: Place, code: string, id: string, key: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const { whole } = await meetingOf(acting, code)
    const written = key === PEOPLE ? { effect: null } : { changes: withoutTie(tiesOf(itemOf(whole, id)), key) }
    return orToNotice(acting, code, () => changeItem(acting.site, code, acting.who, id, written))
  })
}

/** Move one up or down the agenda by one place, over the header of a section too. */
export async function move(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const { whole } = await meetingOf(acting, code)
    const line = [...whole.sections, ...whole.items.filter(({ state, id: one }) => state === 'on' || one === id)]
    const after = stepIn(line, id, form.get('way') === 'up' ? 'up' : 'down')
    if (after === undefined) return
    const ordering = await orderingOf(acting, code)
    return orToNotice(acting, code, () => moveLine(acting.site, code, acting.who, { id, after }, ordering))
  })
}

export async function aside(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const ordering = await orderingOf(acting, code)
    return orToNotice(acting, code, () => setAside(acting.site, code, acting.who, id, wordsIn(form, 'note', MOST.note), ordering))
  })
}
export async function back(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, async (acting) => {
    const ordering = await orderingOf(acting, code)
    return orToNotice(acting, code, () => putBack(acting.site, code, acting.who, id, ordering))
  })
}
export async function takeItBack(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, id), form, (acting) => orToNotice(acting, code, () => takeBack(acting.site, code, acting.who, id)))
}

/** Say what is on a photo; or take a file away. */
export async function changeFile(place: Place, code: string, item: string, file: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, ITEMS(code, item), form, (acting) => {
    const { site, who } = acting
    return orToNotice(acting, code, () =>
      form.get('do') === 'remove' ? removeFile(site, code, who, { item, id: file }) : describeFile(site, code, who, { item, id: file, caption: lineIn(form, 'caption', 300), alt: lineIn(form, 'alt', 300) })
    )
  })
}
