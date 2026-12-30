'use server'

import { act, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import { stepIn } from '@fairgarden/meetings/lib/agenda-order'
import { beginningFrom } from '@fairgarden/meetings/lib/decisions/beginning'
import { choiceIn } from '@fairgarden/meetings/lib/decisions/choosing'
import { withBlanks, withoutTie, withTie } from '@fairgarden/meetings/lib/decisions/ties'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import type { LanguageTag } from '@fairgarden/meetings/lib/languages'
import { NotDone } from '@fairgarden/meetings/lib/meetings'
import { startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { keepsTemplates } from '@fairgarden/meetings/lib/rights'
import { blanksIn, documentOf, wordsOfTemplate, type WrongMotion } from '@fairgarden/meetings/lib/template-forms'
import { beginTemplate, changeTemplate, moveTemplate, offerTemplate, removeTemplate, templateOf, templatesOf, tieTemplate, type TemplateSaid } from '@fairgarden/meetings/lib/templates'
import { Locale } from '../../_locales'
import { LocaleTemplates } from './_locales'

const LIST = '/templates'
const PAGE = (id: string) => `${LIST}/${id}`

const forKeepers = ({ who }: Acting) => {
  if (!keepsTemplates(who)) throw new NotDone('not-yours')
}

/** What is wrong with the words, with the name it is about. */
const sentenceOf = ({ why, name }: WrongMotion, locale: LanguageTag): string | Promise<string> => {
  const [words, about] = [{ locale }, { name: name ?? '' }]
  if (why === 'needs-words') return LocaleTemplates.NeedsWords.text({}, words)
  if (why === 'not-closed') return name ? LocaleTemplates.NotClosed.text(about, words) : LocaleTemplates.NotClosedEmpty.text({}, words)
  if (why === 'not-opened') return LocaleTemplates.NotOpened.text({}, words)
  if (why === 'no-name') return LocaleTemplates.NoName.text({}, words)
  if (why === 'long-name') return LocaleTemplates.LongName.text(about, words)
  if (why === 'twice') return LocaleTemplates.Twice.text(about, words)
  return LocaleTemplates.TooMany.text({}, words)
}

/** What a form says of one, every box looked at. */
const saidIn = async ({ place }: Acting, form: FormData, was: Pick<TemplateSaid, 'blanks' | 'document'>, { isNew }: { isNew: boolean }): Promise<{ said: TemplateSaid; isReady: boolean }> => {
  const locale = languageOf(place)
  const words = { locale }
  const { name, motion, wrong: at } = wordsOfTemplate(form, await startsIn(locale))
  const { blanks, isWhole } = blanksIn(form, motion, was.blanks)
  const document = isNew ? was.document : documentOf(form)
  const wrong: Record<string, string> = {
    ...(name ? {} : { name: await LocaleTemplates.NeedsName.text({}, words) }),
    ...(at ? { motion: await sentenceOf(at, locale) } : {}),
    ...(document === undefined ? { 'document-name': await LocaleTemplates.NeedsDocumentName.text({}, words) } : {}),
  }
  if (Object.keys(wrong).length > 0) throw new NotTaken(wrong)
  return { said: { name: name!, motion, blanks, document: document! }, isReady: isWhole && !isNew }
}

/** Begin one of their own: from nothing, from what another has, or from a motion that was made without one, as `decision/{item}`. */
export async function begin(place: Place, from: string | null, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, from ? `${LIST}/new/${from}` : `${LIST}/new`, form, async (acting) => {
    forKeepers(acting)
    const { site, who } = acting
    const locale = languageOf(place)
    const before = from ? await beginningFrom(site, who, from.split('/'), locale) : undefined
    const { said } = await saidIn(acting, form, before ?? { blanks: [], document: null }, { isNew: true })
    // What came of the one goes with it, by whatever its blanks are called now.
    const changes = withBlanks(before?.changes ?? [], before?.blanks ?? [], said.blanks.map(({ name }) => name))
    return { to: PAGE(await beginTemplate(site, { ...said, ...(changes.length > 0 ? { changes } : {}) }, who.sub, locale)) }
  })
}

export async function change(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    forKeepers(acting)
    const was = await templateOf(acting.site, id, languageOf(place))
    if (!was || was.isGiven) throw new NotDone('gone')
    const { said, isReady } = await saidIn(acting, form, was, { isNew: false })
    await changeTemplate(acting.site, id, said, { isReady })
    // Now it is one of the list.
    if (was.isBegun && isReady) return { to: LIST }
  })
}

/** What is to come of a motion that is made from it: `path` is what was chosen, as its address has it. */
export async function tie(place: Place, id: string, path: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `${PAGE(id)}/adopted/${path}`, form, async (acting) => {
    forKeepers(acting)
    const { site } = acting
    const locale = languageOf(place)
    const one = await templateOf(site, id, locale)
    if (!one || one.isForCommittees) throw new NotDone('gone')
    const chosen = await choiceIn(site, form, { body: null, where: 'template', path }, { ...(await changeableAt(site)), blanks: one.blanks, people: [], locale, day: null, isTemplate: true })
    await tieTemplate(site, id, (ties) => withTie(ties, chosen), locale)
    return { to: PAGE(id) }
  })
}
export async function untie(place: Place, id: string, key: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    forKeepers(acting)
    await tieTemplate(acting.site, id, (ties) => withoutTie(ties, key), languageOf(place))
  })
}

/** Put one after another, or first. */
export async function moveTo(place: Place, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, LIST, form, async (acting) => {
    forKeepers(acting)
    await moveTemplate(acting.site, String(form.get('line')), lineIn(form, 'after', 40), languageOf(place))
  })
}
/** One place up or down from where it is, of those that aren't left out. */
export async function step(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    forKeepers(acting)
    const line = (await templatesOf(acting.site, languageOf(place))).filter(({ isLeftOut }) => !isLeftOut)
    const after = stepIn(line, id, form.get('way') === 'up' ? 'up' : 'down')
    if (after !== undefined) await moveTemplate(acting.site, id, after, languageOf(place))
  })
}

/** Leave one that comes with the app out of what is offered, or put it back. `page` is where that is asked for. */
export async function offer(place: Place, page: string, id: string, isOffered: boolean, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, page, form, async (acting) => {
    forKeepers(acting)
    await offerTemplate(acting.site, id, isOffered, languageOf(place))
  })
}

export async function takeAway(place: Place, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(id), form, async (acting) => {
    forKeepers(acting)
    await removeTemplate(acting.site, id)
    return { to: LIST }
  })
}
