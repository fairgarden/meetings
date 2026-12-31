import { and, eq } from 'drizzle-orm'
import { askedAt, NotTaken, type Acting } from '../acting.ts'
import { doesOf, motionOf } from '../decisions/carrying.ts'
import { tieIn } from '../decisions/choosing.ts'
import type { Does } from '../decisions/kinds.ts'
import type { Way } from '../decisions/reading.ts'
import { db } from '../db.ts'
import { wordsIn } from '../form-fields.ts'
import { languageOf } from '../href.ts'
import { isId } from '../ids.ts'
import { changeableAt, MOST } from '../item-forms.ts'
import { peopleToName } from '../naming.ts'
import type { Held } from '../live/held.ts'
import type { Correction, InRecord, InWay } from '../live/kinds.ts'
import { timeZoneOf } from '../meetings.ts'
import type { LanguageTag } from '../languages.ts'
import { startsIn } from '../motion-sentences.ts'
import { ended } from '../motion-words.ts'
import { NotDone } from '../not-done.ts'
import { isSame } from '../same.ts'
import { ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { wallAt } from '../times.ts'
import { isCalled } from '../live/electing.ts'
import { otherOfElection, otherOfMotion, otherOfPeople } from './in-record.ts'
import { electionRightIn, motionRightIn, peopleRightIn, sureIn } from './right-forms.ts'
import { rightInWords, wayInWords } from './right-words.ts'
import { lookAt, type AsItWas } from './worked-out.ts'

/**
 * What somebody says is not right in the minutes of a meeting: before the next
 * one, as a suggestion, or at it. `of` is what of them, as an address has it: a
 * motion or an election by its id, who was there, what was made of a decision,
 * or anything else.
 */

export const PEOPLE = 'people'
export const ELSE = 'else'
const WAY = 'way-'
export const ofWay = (way: string): string => `${WAY}${way}`
export const wayOf = (of: string): string | undefined => (of.startsWith(WAY) ? of.slice(WAY.length) : undefined)
/** What one is about, as an address has it. */
export const ofCorrection = ({ about, right }: { about: string | null; right?: Correction['right'] | null }): string => (right?.of === 'way' ? ofWay(right.way) : (about ?? (right ? PEOPLE : ELSE)))

/** Whether what carries something out can be another by a correction. What everybody had to have the exact words of was voted on in those, and so was a change to the documents that was voted on as one. */
export const canBeCorrected = ({ does, further }: Pick<Way, 'does' | 'further'>): boolean =>
  further === null && (does.what === 'service' || does.what === 'draft' || does.what === 'kept' || (does.what === 'setting' && !does.setting.bylaws && does.setting.wordForWord !== true))
/** Whether what it should be is a value that somebody can fill in. Else they say it in words. */
export const hasValue = (does: Does): does is Extract<Does, { what: 'setting' | 'service' }> => does.what === 'setting' || does.what === 'service'

/** What carries out something that was decided at a meeting, by its id. */
export const wayAt = async ({ tenant }: Pick<Site, 'tenant'>, code: string, id: string): Promise<Way | undefined> =>
  isId(id) ? (await (await db()).select().from(ways).where(and(eq(ways.tenant, tenant), eq(ways.id, id), eq(ways.meeting, code))))[0] : undefined

/** The same thing with something else in it. */
const inPlace = (was: Does, is: Does): Does => (was.what === 'setting' && is.what === 'setting' ? { ...is, setting: was.setting } : is)
const isOther = (was: Does, is: Does): boolean => {
  if (!hasValue(was) || !hasValue(is) || was.begins !== is.begins) return true
  const valuesOf = (does: typeof was) => (does.what === 'setting' ? does.value.is : Object.fromEntries(Object.entries(does.values).map(([name, one]) => [name, one.is])))
  return !isSame(valuesOf(was), valuesOf(is))
}

/** With what comes of it, and of what was agreed to so far, as they read it. */
type Said = Pick<Correction, 'about' | 'words' | 'right' | 'besides' | 'read'>
type By = Pick<Acting, 'site' | 'place' | 'who'>

/**
 * What of the record somebody says is something else, as the boxes for it have
 * that; or null, where there is nothing other in them. `theirs` is what they
 * look at, and `sent` the record as everybody was sent it.
 */
export const saidIn = async (form: FormData, theirs: Held, of: string, locale: LanguageTag, sent: Held = theirs): Promise<InRecord | null> => {
  if (of === PEOPLE) {
    const said = peopleRightIn(form)
    // Most of the time it is they, and there is a box for them.
    if (said.besides.some(({ name, isAnother }) => !isAnother && isCalled(theirs.attendees, name))) throw new NotDone('same-name')
    return otherOfPeople(theirs, said)
  }
  if (theirs.elections.some(({ id }) => id === of)) return otherOfElection(theirs, of, electionRightIn(form, theirs, of), sent)
  return otherOfMotion(theirs, of, motionRightIn(form, theirs, of, { locale, starts: await startsIn(locale) }), locale, sent)
}

const valueIn = async ({ site, place }: By, form: FormData, theirs: Held, way: Way): Promise<InWay | null> => {
  const { does } = way
  if (!hasValue(does)) return null
  const { startedAt, startsAt } = theirs.meeting
  const around = { ...(await changeableAt(site)), blanks: [], people: await peopleToName(site, theirs.attendees), locale: languageOf(place), day: wallAt(startedAt ?? startsAt, (await timeZoneOf(site.tenant)) ?? 'UTC').day, isCorrection: true }
  const tie = await tieIn(form, does.what === 'setting' ? { setting: does.setting } : { action: does.action }, around)
  if ('wrong' in tie) throw new NotTaken(tie.wrong)
  const is = inPlace(does, doesOf(tie, { filled: null })!)
  return isOther(does, is) ? { of: 'way', way: way.id, does: is } : null
}

/** Read it from its form. Throws `NotTaken` for what is wrong with a box, and `NotDone` where it can't be, or says nothing that is other. `theirs` is the record they look at, and `was` how everybody was sent it, where something was put right or agreed to since. */
export const correctionIn = (by: By, form: FormData, theirs: Held | undefined, of: string, was: AsItWas = {}): Promise<Said> => askedAt('besides-another', correctionFrom(by, form, theirs, of, was))
const correctionFrom = async (by: By, form: FormData, theirs: Held | undefined, of: string, { sent = theirs, byBook }: AsItWas): Promise<Said> => {
  const locale = languageOf(by.place)
  const besides = wordsIn(form, 'correction', MOST.note)
  const own = besides ? { besides } : {}
  const id = wayOf(of)
  if (id !== undefined) {
    const way = theirs && (await wayAt(by.site, theirs.meeting.code, id))
    if (!theirs || !way) throw new NotDone('gone')
    if (!canBeCorrected(way)) throw new NotDone('is-carried-out')
    const right = await valueIn(by, form, theirs, way)
    if (!right && !besides) throw hasValue(way.does) ? new NotDone('nothing-other') : new NotTaken({ correction: 'needs-correction' })
    const words = [right?.does && (await wayInWords(way.does, right.does, locale)), besides && ended(besides)].filter(Boolean).join(' ')
    return { about: motionOf(theirs, way.item)?.id ?? null, words, right: right ?? { of: 'way', way: way.id }, ...(right ? own : {}) }
  }
  if (of === ELSE) {
    if (!besides) throw new NotTaken({ correction: 'needs-correction' })
    return { about: null, words: ended(besides) }
  }
  if (!theirs) throw new NotDone('gone')
  const about = of === PEOPLE ? null : of
  const said = await saidIn(form, theirs, of, locale, sent)
  if (!said && !besides) throw new NotDone('nothing-other')
  // What can't be is said now, and not as somebody approves them.
  const is = said && (await lookAt(by.site, theirs, { about, right: said }, { by: by.who.sub, now: new Date(), locale, sent, byBook }))
  if (is) sureIn(form)(is.sure)
  const right = is?.right ?? null
  const words = [right && (await rightInWords(theirs, about, right, locale)), besides && ended(besides)].filter(Boolean).join(' ')
  return { about, words, ...(right ? { right, ...own } : {}), ...(is && is.read.length > 0 ? { read: is.read } : {}) }
}
