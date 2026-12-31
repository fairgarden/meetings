'use server'

import { act, NotTaken } from '@fairgarden/meetings/lib/acting'
import { amendmentAt } from '@fairgarden/meetings/lib/amendments'
import { orNothing } from '@fairgarden/meetings/lib/asking'
import { wordsIn } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { sureIn } from '@fairgarden/meetings/lib/minutes/right-forms'
import { correctionIn, wayAt, wayOf } from '@fairgarden/meetings/lib/minutes/saying'
import { putTogether, suggest, takeBack, takeIn, wordFor } from '@fairgarden/meetings/lib/minutes/suggesting'
import { recordOf } from '@fairgarden/meetings/lib/minutes/worked-out'
import type { Site } from '@fairgarden/meetings/lib/site'
import { NONE } from './none'
import { pageOf, type From } from './pages'

const LIST = (code: string) => `/${code}/minutes#suggested`

/** A policy that somebody has written in procedure by now is the very words of what is suggested about it. */
const draftIn = async (site: Site, code: string, of: string, form: FormData) => {
  const picked = form.get('draft')
  const id = wayOf(of)
  if (typeof picked !== 'string' || !picked || picked === NONE || id === undefined || !(await wayAt(site, code, id))) return undefined
  const draft = await orNothing(amendmentAt(site, picked))
  if (!draft) throw new NotTaken({ draft: 'gone' })
  const { title, version, editUrl } = draft
  return { of: 'way' as const, way: id, does: { what: 'draft' as const, draft: picked, title }, draft: { name: picked, title, version, editUrl } }
}

/** Suggest one, or have one that is there say what the meeting is to vote on. */
export async function suggestOne(place: Place, code: string, of: string, id: string | null, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, `/${code}/minutes/suggest/${encodeURIComponent(of)}/right${id ? `/${id}` : ''}`, form, async (acting) => {
    const { site, who } = acting
    const its = await recordOf(site.tenant, code)
    const said = await correctionIn(acting, form, its?.record, of, its)
    if (id === null) await suggest(site, who, code, { ...said, why: wordsIn(form, 'why', MOST.note) })
    else await wordFor(site, who, code, id, { words: said.words, right: (await draftIn(site, code, of, form)) ?? said.right })
    return { to: LIST(code) }
  })
}

export async function takeItBack(place: Place, code: string, from: From, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, pageOf(code, from), form, ({ site, who }) => takeBack(site, who, code, id))
}

/** What there is no box for, they have put right by hand, and only say so. What comes of the rest they read before it is in the record. */
export async function putItRight(place: Place, code: string, from: From, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, pageOf(code, from), form, ({ site, who }) => takeIn(site, who, code, id, { locale: languageOf(place), is: sureIn(form) }))
}

export async function together(place: Place, code: string, from: From, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, pageOf(code, from), form, async ({ site, who }) => {
    const into = form.get('into')
    if (typeof into !== 'string' || !into) throw new NotTaken({ into: 'needs-which' })
    await putTogether(site, who, code, id, into)
  })
}
