'use server'

import { act, NotTaken, orderingOf } from '@fairgarden/meetings/lib/acting'
import { addSection, moveLine, removeSection, renameSection, takeUp } from '@fairgarden/meetings/lib/agenda'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { askAllTheSame, decideSame } from '@fairgarden/meetings/lib/year/deciding'

const PAGE = (code: string) => `/${code}/agenda`

/** Put a line of the agenda after another, or first. */
export async function moveTo(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await moveLine(acting.site, code, acting.who, { id: String(form.get('line')), after: lineIn(form, 'after', 40) }, await orderingOf(acting, code))
  })
}

const nameIn = (form: FormData): string => {
  const name = lineIn(form, 'name', MOST.name)
  if (!name) throw new NotTaken({ name: 'needs-name' })
  return name
}
export async function newSection(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await addSection(acting.site, code, acting.who, nameIn(form), await orderingOf(acting, code))
  })
}
/** Call it something else, or take its name away. */
export async function changeSection(place: Place, code: string, id: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    const ordering = await orderingOf(acting, code)
    if (form.get('do') === 'remove') await removeSection(acting.site, code, acting.who, id, ordering)
    else await renameSection(acting.site, code, acting.who, id, nameIn(form), ordering)
  })
}

export async function takeItUp(place: Place, code: string, tabled: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await takeUp(acting.site, code, acting.who, tabled, await orderingOf(acting, code))
  })
}

/** Ask a committee for something that is late by now, and that nobody asked for in time. */
export async function askLate(place: Place, code: string, task: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await askAllTheSame(acting.site, code, acting.who, task, languageOf(place))
  })
}

/** Say whether what the year brought is what somebody asked for. */
export async function sayWhether(place: Place, code: string, brought: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code), form, async (acting) => {
    await decideSame(acting.site, code, acting.who, brought, form.get('is') === 'one', await orderingOf(acting, code))
  })
}
