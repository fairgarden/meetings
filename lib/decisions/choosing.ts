import { readAmount } from '@fairgarden/design/forms/currency-field'
import { NotTaken } from '../acting.ts'
import { amendmentsOf, type ListedAmendment } from '../amendments.ts'
import { CouldNotAsk, SaidNo } from '../asking.ts'
import { BOARD, EXECUTIVE, isSameName, MEMBERSHIP } from '../bodies.ts'
import { CURRENCY, moneyInWords, numberTyped, valueInWords, type Blank, type BlankKind, type Filled } from '../blanks.ts'
import { lineIn } from '../form-fields.ts'
import type { Changeable, Wrong } from '../item-forms.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from '../languages.ts'
import type { Item } from '../meetings.ts'
import { personCalled, type Named } from '../naming.ts'
import { NotDone } from '../not-done.ts'
import { serviceUrl } from '../services.ts'
import type { Site } from '../site.ts'
import { isDay, isTime } from '../times.ts'
import { actionsOf, type ActionsThere } from './actions.ts'
import { givenBy, valueFrom } from './decided.ts'
import { isDoing, type AskedFor, type From, type Given, type GivenAs, type ServiceAction, type Setting, type Tie } from './kinds.ts'
import type { Way } from './reading.ts'
import { settingsOf } from './settings.ts'
import { keyOf, tiesOf } from './ties.ts'
import { valueOfSetting } from './words.ts'

/**
 * Choosing what carries something out: of a template, of a motion before
 * anybody has voted on it, and of what was adopted. The same questions in all
 * three, and the same boxes: what there is to choose from, what that asks for,
 * and from when it holds.
 */

export const HOWS = ['service', 'setting', 'write', 'draft', 'hand', 'keep'] as const
export type How = (typeof HOWS)[number] | 'people'
/** What there is to choose from in each place. */
export const HOWS_OF = {
  template: ['setting', 'service', 'write', 'keep'],
  motion: ['people', 'setting', 'draft', 'service'],
  decision: HOWS,
} as const satisfies Record<string, readonly How[]>
export type Where = keyof typeof HOWS_OF

/*
 * What there is.
 */

const OF_DOCUMENTS: ReadonlySet<How> = new Set(['setting', 'write', 'draft'])

/** What the services can do for a body; or, for a template, for any that may make a motion of it. */
export const actionsFor = async (site: Site, body: string | null, locale: LanguageTag): Promise<ActionsThere> => {
  const all = await Promise.all((body === null ? [MEMBERSHIP, BOARD, EXECUTIVE] : [body]).map((one) => actionsOf(site, one, locale)))
  const actions = all.flatMap((one) => one.actions)
  return { actions: actions.filter((one, nth) => actions.findIndex(({ service, id }) => service === one.service && id === one.id) === nth), isUnread: all.some(({ isUnread }) => isUnread) }
}

/** The ways there are to choose from: a service only where there is one that can do something, and the documents only where this site has them. */
export const howsAt = async (site: Site, where: Where, body: string | null, locale: LanguageTag): Promise<{ hows: How[]; isUnread: boolean }> => {
  const { actions, isUnread } = await actionsFor(site, body, locale)
  const hasDocuments = serviceUrl(site, 'procedure') !== undefined
  return { hows: HOWS_OF[where].filter((how) => (how === 'service' ? actions.length > 0 : hasDocuments || !OF_DOCUMENTS.has(how))), isUnread }
}

/** One setting, or one thing that a service does, by its address: `setting/dues/amount`, `service/members/put-on-hold`. */
export const settingAt = async (site: Site, path: readonly string[]): Promise<Setting | undefined> => (await settingsOf(site)).find(({ name }) => name === path.join('/'))
export const actionAt = async (site: Site, body: string | null, [service, ...id]: readonly string[], locale: LanguageTag): Promise<ServiceAction | undefined> =>
  isDoing(service) ? (await actionsFor(site, body, locale)).actions.find((one) => one.service === service && one.id === id.join('/')) : undefined

/*
 * What one asks for.
 */

export interface AskedValue extends Pick<AskedFor, 'name' | 'title' | 'help' | 'unit' | 'options'> {
  kind: AskedFor['kind'] | 'number' | 'money' | 'yes-no' | 'time'
  isOptional: boolean
  /** Of a number: the least and the most it can be, and that it is a whole one. */
  least?: number
  most?: number
  whole?: true
}

const OF_SETTING = 'value'
const KIND: Record<Setting['type'], AskedValue['kind']> = { number: 'number', money: 'money', choice: 'one-of', 'yes-no': 'yes-no', time: 'time' }
export const askedOfSetting = ({ label, type, unit, choices, least, most, whole }: Setting): AskedValue => ({ name: OF_SETTING, title: label, kind: KIND[type], isOptional: false, ...(least === undefined ? {} : { least }), ...(most === undefined ? {} : { most }), ...(whole ? { whole } : {}), ...(unit ? { unit } : {}), ...(choices ? { options: choices.map(({ id, label: title }) => ({ value: id, title })) } : {}) })
export const askedOfAction = ({ asks }: Pick<ServiceAction, 'asks'>): AskedValue[] => asks.map(({ optional, ...one }) => ({ ...one, isOptional: optional === true }))
export const askedOf = (chosen: { setting: Setting } | { action: ServiceAction }): AskedValue[] => ('setting' in chosen ? [askedOfSetting(chosen.setting)] : askedOfAction(chosen.action))

/** Which kinds of blanks can be what is asked for. */
const TAKES: Partial<Record<AskedValue['kind'], readonly BlankKind[]>> = { person: ['person'], committee: ['committee'], amount: ['number', 'money'], number: ['number'], money: ['money'], date: ['date'], words: ['words'] }
export const blanksFor = <Its extends Pick<Blank, 'kind'>>({ kind }: Pick<AskedValue, 'kind'>, blanks: readonly Its[]): Its[] => blanks.filter((blank) => TAKES[kind]?.includes(blank.kind))

/** The boxes of one, by its name: where it comes from, and what it is where that is the same every time. */
export const boxesOf = (name: string) => ({ from: `from:${name}`, is: `is:${name}` })
export const OF_BLANK = 'blank:'
export const ALWAYS = 'always'
/** The same of the day it begins. */
export const BEGINS = { from: 'begins', on: 'begins-on' }
export const AT_ONCE = 'at-once'

/** What is in the box of one that was chosen before: what somebody would type for it. */
export const typedOf = ({ kind }: Pick<AskedValue, 'kind'>, { is, says }: GivenAs): string => (kind === 'person' || kind === 'position' || kind === 'committee' ? says : typeof is === 'boolean' ? (is ? 'yes' : 'no') : String(is))

/** What a motion that is filled in has for what is asked: what goes by its kind, each blank for one of them. Words are left to whoever chooses, as nobody can say which they are. */
export const fromMotion = (asked: readonly AskedValue[], filled: Pick<Filled, 'blanks'> | null, locale: LanguageTag): Record<string, GivenAs> => {
  const left = (filled?.blanks ?? []).filter(({ is, kind }) => is !== null && kind !== 'words')
  return Object.fromEntries(
    asked.flatMap((one) => {
      const [blank] = blanksFor(one, left)
      const is = blank?.is ? givenBy(blank.is) : null
      if (!blank?.is || is === null) return []
      left.splice(left.indexOf(blank), 1)
      return [[one.name, { is, says: valueInWords(blank.is, locale) }]]
    })
  )
}

/** What was chosen before for something that was adopted: by whoever keeps the meeting, or before the vote, with what the motion has for it by now. */
export const chosenBefore = (item: Pick<Item, 'filled' | 'changes'>, those: readonly Pick<Way, 'does'>[]): Tie[] => {
  const by = (begins: string | undefined) => (begins ? { begins: { is: begins, says: valueInWords({ date: begins }, DEFAULT_LANGUAGE) } } : {})
  const chosen = those.flatMap(({ does }): Tie[] => {
    if (does.what === 'setting') return [{ what: 'setting', setting: does.setting, value: does.value, ...by(does.begins) }]
    if (does.what === 'service') return [{ what: 'service', action: does.action, values: does.values, ...by(does.begins) }]
    return does.what === 'draft' && does.draft ? [{ what: 'draft', draft: does.draft, title: does.title ?? '' }] : []
  })
  const known = (from: From): From[] => {
    const value = valueFrom(from, item.filled, (is) => valueInWords(is, DEFAULT_LANGUAGE))
    return value ? [value] : []
  }
  const tied = tiesOf(item).flatMap((tie): Tie[] => {
    if (tie.what !== 'service' || chosen.some((one) => keyOf(one) === keyOf(tie))) return []
    const { begins, ...rest } = tie
    const [from] = begins ? known(begins) : []
    return [{ ...rest, ...(from ? { begins: from } : {}), values: Object.fromEntries(Object.entries(tie.values).flatMap(([name, value]) => known(value).map((is) => [name, is]))) }]
  })
  return [...chosen, ...tied]
}

/*
 * What somebody chose, as a form posts it.
 */

export interface Around extends Changeable {
  /** The blanks of the motion that a value can come from. None where they are filled in for good. */
  blanks: readonly Pick<Blank, 'name' | 'kind'>[]
  /** Everybody who can be named. */
  people: readonly Named[]
  locale: LanguageTag
  /** The day of the meeting. Nothing holds before it. */
  day: string | null
  /** It is for motions that nobody has made so far: what there is to pick from by then can stay open. */
  isTemplate?: boolean
  /** It is what something should have been: what the documents have by now is no reason against it. */
  isCorrection?: boolean
}

const MOST_WORDS = 300
/** What was typed for one. */
const typedIn = (form: FormData, name: string): string => lineIn(form, name, MOST_WORDS) ?? ''
const MOST = 1_000_000_000

/** What is typed for one, or a word for what is wrong with it. */
const valueIn = async (typed: string, { kind, unit, options, least = 0, most = MOST, whole }: AskedValue, { people, positions, committees, locale }: Around): Promise<GivenAs | string> => {
  if (kind === 'words') return { is: typed, says: typed }
  if (kind === 'date') return isDay(typed) ? { is: typed, says: valueInWords({ date: typed }, locale) } : 'not-date'
  if (kind === 'time') return isTime(typed) ? { is: typed, says: await valueOfSetting(typed, { type: 'time' }, locale) } : 'not-time'
  if (kind === 'yes-no') return { is: typed === 'yes', says: await valueOfSetting(typed === 'yes', { type: 'yes-no' }, locale) }
  if (kind === 'one-of') {
    const found = options?.find(({ value }) => value === typed)
    return found ? { is: found.value, says: found.title } : 'needs-value'
  }
  if (kind === 'person') {
    const found = personCalled(people, typed)
    return typeof found === 'string' ? found : { is: found.account, says: found.name }
  }
  if (kind === 'position') {
    const found = positions.find(({ title }) => isSameName(title, typed))
    return found ? { is: found.id, says: found.title } : 'needs-position'
  }
  if (kind === 'committee') {
    const found = committees.find(({ id, name }) => id === typed || isSameName(name, typed))
    return found ? { is: found.id, says: found.name } : 'needs-committee'
  }
  // Without a script an amount is posted as it was typed.
  const number = kind === 'money' ? (readAmount(typed, locale, CURRENCY) ?? undefined) : numberTyped(typed, locale)
  if (number === undefined || !(number >= 0 && number <= MOST)) return kind === 'money' ? 'not-money' : 'not-number'
  if (number < least || number > most) return 'not-taken-there'
  if (whole && !Number.isInteger(number)) return 'not-whole'
  if (kind === 'money') return { is: number, says: moneyInWords(number, CURRENCY, locale) }
  return { is: number, says: await valueOfSetting(number, { type: 'number', unit }, locale) }
}

/** The blank somebody picked for something, where it is one that can be it. */
const blankPicked = (form: FormData, name: string, blanks: Around['blanks']): string | undefined => {
  const picked = form.get(name)
  return typeof picked === 'string' && picked.startsWith(OF_BLANK) ? blanks.find((blank) => `${OF_BLANK}${blank.name}` === picked)?.name : undefined
}

/** Every value that is asked for: where it comes from, with everything there is wrong with it by the name of its box. */
const valuesIn = async (form: FormData, asked: readonly AskedValue[], around: Around, wrong: Wrong): Promise<Record<string, From>> => {
  const values: Record<string, From> = {}
  for (const one of asked) {
    const box = boxesOf(one.name)
    const blank = blankPicked(form, box.from, blanksFor(one, around.blanks))
    if (blank !== undefined) {
      values[one.name] = { blank }
      continue
    }
    const typed = typedIn(form, box.is)
    if (typed === '') {
      // What a service is given can be for each motion to say.
      if (!one.isOptional && !(around.isTemplate && one.name !== OF_SETTING)) wrong[box.is] = NEEDS[one.kind] ?? 'needs-value'
      continue
    }
    const is = await valueIn(typed, one, around)
    if (typeof is === 'string') wrong[box.is] = is
    else values[one.name] = is
  }
  return values
}
const NEEDS: Partial<Record<AskedValue['kind'], string>> = { person: 'needs-person', position: 'needs-position', committee: 'needs-committee', date: 'needs-date', money: 'needs-money-now', number: 'needs-number', amount: 'needs-number' }

/** From when it holds. Somebody has to say so either way: a day in the motion that nobody looks for is lost. A draft has its own, in procedure. */
const beginsIn = (form: FormData, { blanks, day, locale }: Around, wrong: Wrong): Pick<Extract<Tie, { what: 'setting' }>, 'begins'> => {
  const blank = blankPicked(form, BEGINS.from, blanks.filter(({ kind }) => kind === 'date'))
  if (blank !== undefined) return { begins: { blank } }
  const picked = form.get(BEGINS.from)
  if (picked === AT_ONCE) return {}
  if (picked !== ALWAYS) {
    wrong[BEGINS.from] = 'needs-begins'
    return {}
  }
  const on = typedIn(form, BEGINS.on)
  if (!isDay(on) || (day !== null && on < day)) {
    wrong[BEGINS.on] = isDay(on) ? 'begins-before' : 'needs-date'
    return {}
  }
  return { begins: { is: on, says: valueInWords({ date: on }, locale) } }
}

export type Chosen = { setting: Setting } | { action: ServiceAction } | { drafts: readonly Pick<ListedAmendment, 'draft' | 'title' | 'bylaws' | 'wordForWord' | 'heldTo'>[] } | { what: 'write' | 'keep' }

/** What there is at an address that somebody posts to, as it is by now. */
const chosenAt = async (site: Site, body: string | null, where: Where, [how, ...rest]: readonly string[], locale: LanguageTag): Promise<Chosen | undefined> => {
  const which = (HOWS_OF[where] as readonly How[]).find((one) => one === how)
  if (which === 'setting') {
    const setting = await settingAt(site, rest)
    return setting && { setting }
  }
  if (which === 'service') {
    const action = await actionAt(site, body, rest, locale)
    return action && { action }
  }
  if (which === 'draft') return { drafts: await amendmentsOf(site) }
  return which === 'write' || which === 'keep' ? { what: which } : undefined
}

/** What somebody chose at an address, with everything that asks for. Where that isn't there any more, or something is wrong with it, it says so as a form's answer. */
export const choiceIn = async (site: Site, form: FormData, { body, where, path }: { body: string | null; where: Where; path: string }, around: Around): Promise<Tie> => {
  const chosen = await chosenAt(site, body, where, path.split('/'), around.locale).catch((error: unknown) => {
    throw error instanceof CouldNotAsk || error instanceof SaidNo ? new NotTaken('not-asked') : error
  })
  if (!chosen) throw new NotDone('gone')
  const tie = await tieIn(form, chosen, around)
  if ('wrong' in tie) throw new NotTaken(tie.wrong)
  return tie
}

/** What somebody chose, with everything that asks for; or what is wrong with it. */
export const tieIn = async (form: FormData, chosen: Chosen, around: Around): Promise<Tie | { wrong: Wrong }> => {
  const wrong: Wrong = {}
  const tie = await (async (): Promise<Tie> => {
    if ('setting' in chosen) {
      const { setting } = chosen
      const { [OF_SETTING]: value } = await valuesIn(form, [askedOfSetting(setting)], around, wrong)
      if (!around.isTemplate && !around.isCorrection && value && 'is' in value && value.is === setting.value) wrong[boxesOf(OF_SETTING).is] = 'is-already'
      return { what: 'setting', setting, value: value ?? { is: setting.value, says: '' }, ...beginsIn(form, around, wrong) }
    }
    if ('action' in chosen) return { what: 'service', action: chosen.action, values: await valuesIn(form, askedOfAction(chosen.action), around, wrong), ...beginsIn(form, around, wrong) }
    if ('drafts' in chosen) {
      const picked = lineIn(form, 'draft', 200)
      const found = chosen.drafts.find(({ draft }) => draft === picked)
      if (!found) wrong.draft = 'needs-draft'
      return { what: 'draft', draft: found?.draft ?? '', title: found?.title ?? '', ...(found?.bylaws || found?.wordForWord ? { bylaws: true } : {}), ...(found?.heldTo ? { heldTo: found.heldTo } : {}) }
    }
    return { what: chosen.what }
  })()
  return Object.keys(wrong).length > 0 ? { wrong } : tie
}

/** What was given for something, as the box for it takes it. */
export const givenIn = (from: From | undefined): GivenAs | undefined => (from && 'is' in from ? { is: from.is as Given, says: from.says } : undefined)
