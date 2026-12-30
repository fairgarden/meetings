'use server'

import { after } from 'next/server'
import { act, askedAt, NotTaken, type Acting } from '@fairgarden/meetings/lib/acting'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { lineIn, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import { MOST } from '@fairgarden/meetings/lib/item-forms'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { logError } from '@fairgarden/meetings/lib/log'
import { putFactsRight, type Wrong } from '@fairgarden/meetings/lib/minutes/putting-right'
import { sureIn } from '@fairgarden/meetings/lib/minutes/right-forms'
import { PEOPLE, saidIn } from '@fairgarden/meetings/lib/minutes/saying'
import { suggest } from '@fairgarden/meetings/lib/minutes/suggesting'
import { ended } from '@fairgarden/meetings/lib/motion-words'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import type { Site } from '@fairgarden/meetings/lib/site'

const BACK = (code: string) => `/${code}/minutes/edit`
const PAGE = (code: string, of: string) => `/${code}/minutes/correct/${of}`

const whyIn = (form: FormData): string | null => lineIn(form, 'why', 300)
/** What the boxes say is put into the record. With other votes something else can have come of it than whoever counts them again has in mind: that is said beside them, and they say that they mean it. What somebody says of it in their own words besides, nobody can put into it: the meeting that approves the minutes has that before it, as it has whatever anybody suggests. */
const putBoxesRight = async ({ site, who, place }: Pick<Acting, 'site' | 'who' | 'place'>, code: string, which: string, { of, about }: Pick<Wrong, 'of' | 'about'>, form: FormData): Promise<void> => {
  const [words, locale] = [wordsIn(form, 'correction', MOST.note), languageOf(place)]
  try {
    await askedAt('besides-another', putFactsRight(site, code, who, { of, about, why: whyIn(form) }, (record, sent) => saidIn(form, record, which, locale, sent), { locale, is: sureIn(form) }))
  } catch (error) {
    // Everything that is missing is said at once: somebody who has yet to say that they mean it has to say why they change it as well.
    if (error instanceof NotTaken && error.says.wrong && whyIn(form) === null) throw new NotTaken({ ...error.says.wrong, why: 'needs-why' })
    if (!(words && error instanceof NotDone && error.why === 'nothing-other')) throw error
  }
  if (words) await suggest(site, who, code, { about: which === PEOPLE ? null : which, words: ended(words), why: null })
}

/** A vote on the documents that is otherwise now is told to procedure again. */
const toldAgain = (site: Site, code: string) => after(() => tellVotes(site, code).catch((error: unknown) => logError('[meetings] a vote could not be told again', error)))

export async function correctMotion(place: Place, code: string, motion: string, about: string | null, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, motion), form, async (acting) => {
    await putBoxesRight(acting, code, motion, { of: `motion:${motion}`, about }, form)
    toldAgain(acting.site, code)
    return { to: BACK(code) }
  })
}

export async function correctElection(place: Place, code: string, election: string, about: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, election), form, async (acting) => {
    await putBoxesRight(acting, code, election, { of: `election:${election}`, about }, form)
    return { to: BACK(code) }
  })
}

export async function correctPeople(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, PEOPLE), form, async (acting) => {
    await putBoxesRight(acting, code, PEOPLE, { of: 'people', about: null }, form)
    return { to: BACK(code) }
  })
}
