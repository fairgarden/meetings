import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { Locale } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/_locales'
import { atTheEnd, inLine, putAfter } from './agenda-order.ts'
import type { AtNoCost, BlankAsked, DocumentAsked } from './blanks.ts'
import { bodiesOf, isBodyRef, nameOfBody } from './bodies.ts'
import { db, type Executor } from './db.ts'
import type { Tie } from './decisions/kinds.ts'
import { withBlanks } from './decisions/ties.ts'
import type { OfCommittee } from './effects.ts'
import type { LanguageTag } from './languages.ts'
import { NotDone } from './meetings.ts'
import { templates } from './schema.ts'
import type { Site } from './site.ts'

/**
 * What a motion can be made from: those that come with the app, and as many as
 * an organization adds. A template is only where a motion begins. What is on an
 * agenda has its own words and blanks from then on, whatever becomes of the
 * template it is from. Two of them are for a committee, which takes people in
 * and lets them go at its own meetings.
 */

/** What a template asks for, by what somebody says of it. */
export interface TemplateSaid {
  name: string
  /** What comes after "that", with each blank as its name between square brackets. */
  motion: string
  blanks: BlankAsked[]
  /** What goes with every motion that is made from it. */
  document: DocumentAsked | null
}
export interface Template extends TemplateSaid {
  id: string
  /** What is to come of a motion made from it, once that is adopted. */
  changes: Tie[]
  position: number
  /** It comes with the app: nobody changes it, as it is translated, but it can be left out. */
  isGiven: boolean
  /** Whoever adds a motion is offered it. */
  isOffered: boolean
  /** One of those that was left out. */
  isLeftOut: boolean
  /** Somebody has yet to say what its blanks are. */
  isBegun: boolean
  atNoCost: AtNoCost | null
  /** Only a committee has it, for its own people: at a meeting of one, which it is and what becomes of them. */
  people: OfCommittee | null
  isForCommittees: boolean
}

const GIVEN = ['buy', 'project', 'event', 'join', 'leave'] as const
type Given = (typeof GIVEN)[number]
const FOR_COMMITTEES = { join: 'joined', leave: 'left' } as const satisfies Partial<Record<Given, OfCommittee['how']>>
const ofCommittees = (id: Given): OfCommittee['how'] | undefined => (id === 'join' || id === 'leave' ? FOR_COMMITTEES[id] : undefined)

/** Those that come with the app, in the words of a language: `committee` is what the one that meets is called. */
const given = async (locale: LanguageTag, committee: string | undefined): Promise<Record<Given, TemplateSaid & { atNoCost?: AtNoCost }>> => {
  const words = { locale }
  const [howMuch, what, project, date, document] = await Promise.all([Locale.BlankHowMuch, Locale.BlankWhat, Locale.BlankName, Locale.BlankDate, Locale.DocumentProject].map((one) => one.text({}, words)))
  const [buy, take, event, toBuy, toHold, budget] = await Promise.all([Locale.TemplateBuy, Locale.TemplateProject, Locale.TemplateEvent, Locale.BlankWhatBuyHelp, Locale.BlankWhatEventHelp, Locale.BlankBudgetHelp].map((one) => one.text({}, words)))
  const [join, leave, who, member, itself] = await Promise.all([Locale.TemplateJoin, Locale.TemplateLeave, Locale.BlankPerson, Locale.BlankPersonHelp, Locale.ThisCommittee].map((one) => one.text({}, words)))
  const its = committee === undefined ? itself : await Locale.TheCommittee.text({ committee }, words)
  return {
    buy: {
      name: buy,
      motion: await Locale.TemplateBuyMotion.text({ howMuch, what }, words),
      blanks: [
        { name: howMuch, kind: 'money', canWait: true, isMoreThanNothing: true },
        { name: what, kind: 'words', canWait: false, help: toBuy },
      ],
      document: null,
    },
    project: {
      name: take,
      motion: await Locale.TemplateProjectMotion.text({ project, howMuch }, words),
      atNoCost: { blank: howMuch, words: await Locale.TemplateProjectFree.text({ project }, words) },
      blanks: [
        { name: project, kind: 'words', canWait: false },
        { name: howMuch, kind: 'money', canWait: true, help: budget },
      ],
      document: { name: document },
    },
    event: {
      name: event,
      motion: await Locale.TemplateEventMotion.text({ what, date }, words),
      blanks: [
        { name: what, kind: 'words', canWait: false, help: toHold },
        { name: date, kind: 'date', canWait: true, isAhead: true },
      ],
      document: null,
    },
    join: { name: join, motion: await Locale.TemplateJoinMotion.text({ who, committee: its }, words), blanks: [{ name: who, kind: 'person', canWait: false, help: member }], document: null },
    leave: { name: leave, motion: await Locale.TemplateLeaveMotion.text({ who, committee: its }, words), blanks: [{ name: who, kind: 'person', canWait: false }], document: null },
  }
}

const its = (tenant: string, id: string) => and(eq(templates.tenant, tenant), eq(templates.id, id))
const allIn = async (database: Executor, tenant: string, locale: LanguageTag, committee?: OfCommittee['committee']): Promise<Template[]> => {
  const [rows, those] = await Promise.all([database.select().from(templates).where(eq(templates.tenant, tenant)), given(locale, committee?.name)])
  const usual = GIVEN.map((id, nth): Template => {
    const [row, how] = [rows.find((one) => one.id === id), ofCommittees(id)]
    return { atNoCost: null, ...those[id], people: how && committee ? { how, committee } : null, isForCommittees: how !== undefined, id, changes: row?.changes ?? [], position: row?.position ?? (nth + 1) * 1024, isGiven: true, isOffered: row?.listed ?? true, isLeftOut: row?.listed === false, isBegun: false }
  })
  const own = rows.flatMap(({ id, position, ready, name, motion, blanks, document, changes }): Template[] =>
    name === null || motion === null ? [] : [{ id, position, name, motion, blanks, document, changes: changes ?? [], atNoCost: null, people: null, isForCommittees: false, isGiven: false, isOffered: ready, isLeftOut: false, isBegun: !ready }]
  )
  return inLine([...usual, ...own])
}

/** Every template there is, in the order they are offered in, with those that were left out or are not finished. */
export const templatesOf = async ({ tenant }: Pick<Site, 'tenant'>, locale: LanguageTag): Promise<Template[]> => allIn(await db(), tenant, locale)
export const templateOf = async (site: Pick<Site, 'tenant'>, id: string, locale: LanguageTag): Promise<Template | undefined> => (await templatesOf(site, locale)).find((one) => one.id === id)

const OF_COMMITTEE = 'committee:'
/** What a motion can be made from at a meeting of these, in order. */
export const templatesAt = async (site: Site, body: string, locale: LanguageTag): Promise<Template[]> => {
  const committee = isBodyRef(body) && body.startsWith(OF_COMMITTEE) ? { id: body.slice(OF_COMMITTEE.length), name: nameOfBody(body, await bodiesOf(site))! } : undefined
  return (await allIn(await db(), site.tenant, locale, committee)).filter(({ isOffered, isForCommittees }) => isOffered && (committee !== undefined || !isForCommittees))
}
export const templateAt = async (site: Site, body: string, id: string, locale: LanguageTag): Promise<Template | undefined> => (await templatesAt(site, body, locale)).find((one) => one.id === id)

/** Begin one of their own: nobody is offered it until somebody has said what its blanks are. */
export const beginTemplate = async ({ tenant }: Site, said: TemplateSaid & { changes?: Tie[] }, by: string, locale: LanguageTag): Promise<string> =>
  (await db()).transaction(async (tx) => {
    const id = randomUUID()
    await tx.insert(templates).values({ tenant, id, position: atTheEnd(await allIn(tx, tenant, locale)), ready: false, ...said, addedBy: by })
    return id
  })

/** What somebody says of one of their own from now on. `isReady` where every blank was asked about: with one that wasn't, nobody is offered it. */
export const changeTemplate = async ({ tenant }: Site, id: string, said: TemplateSaid, { isReady }: { isReady: boolean }): Promise<void> => {
  await (await db()).transaction(async (tx) => {
    const [was] = await tx.select({ blanks: templates.blanks, changes: templates.changes }).from(templates).where(its(tenant, id)).for('update')
    if (!was) throw new NotDone('gone')
    // What is to come of it goes by the same blanks, whatever they are called from now on.
    const changes = was.changes && withBlanks(was.changes, was.blanks, said.blanks.map(({ name }) => name))
    await tx.update(templates).set({ ...said, changes, ready: isReady }).where(its(tenant, id))
  })
}

/** Say what is to come of what is made from one, also of one that comes with the app: `change` is given what was said of that so far. */
export const tieTemplate = async ({ tenant }: Site, id: string, change: (ties: readonly Tie[]) => Tie[], locale: LanguageTag): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const one = (await allIn(tx, tenant, locale)).find((each) => each.id === id)
    if (!one) throw new NotDone('gone')
    const changes = change(one.changes)
    await note(tx, tenant, one, { changes: changes.length > 0 ? changes : null })
  })

/** Write something down of one, which one that comes with the app may have no row for yet. */
const note = async (database: Executor, tenant: string, { id, position }: Pick<Template, 'id' | 'position'>, now: { position?: number; listed?: boolean; changes?: Tie[] | null }): Promise<void> => {
  await database.insert(templates).values({ tenant, id, position, ...now }).onConflictDoUpdate({ target: [templates.tenant, templates.id], set: now })
}

/** Put one after another, or first with null. */
export const moveTemplate = async ({ tenant }: Site, id: string, after: string | null, locale: LanguageTag): Promise<void> =>
  (await db()).transaction(async (tx) => {
    const line = await allIn(tx, tenant, locale)
    const moved = line.some((one) => one.id === id) ? putAfter(line, id, after) : undefined
    if (!moved) throw new NotDone('gone')
    for (const { id: which, position } of moved) await note(tx, tenant, { id: which, position }, { position })
  })

/** Leave one that comes with the app out of what is offered, or put it back. */
export const offerTemplate = async ({ tenant }: Site, id: string, listed: boolean, locale: LanguageTag): Promise<void> => {
  const one = await templateOf({ tenant }, id, locale)
  if (!one?.isGiven) throw new NotDone('gone')
  await note(await db(), tenant, one, { listed })
}

/** Take one of their own away. What was made from it stays as it is. */
export const removeTemplate = async ({ tenant }: Site, id: string): Promise<void> => {
  if (GIVEN.some((one) => one === id)) throw new NotDone('gone')
  const [gone] = await (await db()).delete(templates).where(its(tenant, id)).returning({ id: templates.id })
  if (!gone) throw new NotDone('gone')
}
