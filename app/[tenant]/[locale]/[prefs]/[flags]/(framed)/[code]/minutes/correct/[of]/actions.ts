'use server'

import { after } from 'next/server'
import { act, askedAt, NotTaken } from '@fairgarden/meetings/lib/acting'
import { languageOf, type Place } from '@fairgarden/meetings/lib/href'
import { lineIn } from '@fairgarden/meetings/lib/form-fields'
import type { Answer } from '@fairgarden/meetings/lib/kept-form'
import { isOfficer } from '@fairgarden/meetings/lib/live/held'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { logError } from '@fairgarden/meetings/lib/log'
import { putElectionRight, putMotionRight, putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { startsIn } from '@fairgarden/meetings/lib/motion-sentences'
import { electionRightIn, motionRightIn, peopleRightIn } from '@fairgarden/meetings/lib/minutes/right-forms'
import type { Site } from '@fairgarden/meetings/lib/site'

const BACK = (code: string) => `/${code}/minutes/edit`
const PAGE = (code: string, of: string) => `/${code}/minutes/correct/${of}`

const whyIn = (form: FormData): string => {
  const why = lineIn(form, 'why', 300)
  if (!why) throw new NotTaken({ why: 'needs-why' })
  return why
}

/** A vote on the documents that is otherwise now is told to procedure again. */
const toldAgain = (site: Site, code: string) => after(() => tellVotes(site, code).catch((error: unknown) => logError('[meetings] a vote could not be told again', error)))

export async function correctMotion(place: Place, code: string, motion: string, about: string | null, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, motion), form, async ({ site, who }) => {
    const why = whyIn(form)
    const starts = await startsIn(languageOf(place))
    await putRight(site, code, who, { of: `motion:${motion}`, about, why }, (held, doing) => putMotionRight(held, motion, motionRightIn(form, held, motion, { locale: languageOf(place), starts }), doing))
    toldAgain(site, code)
    return { to: BACK(code) }
  })
}

export async function correctElection(place: Place, code: string, election: string, about: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, election), form, async ({ site, who }) => {
    const why = whyIn(form)
    await putRight(site, code, who, { of: `election:${election}`, about, why }, (held) => putElectionRight(held, election, electionRightIn(form, held, election)))
    return { to: BACK(code) }
  })
}

export async function correctPeople(place: Place, code: string, _before: Answer, form: FormData): Promise<Answer> {
  return act(place, PAGE(code, 'people'), form, async ({ site, who }) => {
    const why = whyIn(form)
    await askedAt('besides-another', putRight(site, code, who, { of: 'people', about: null, why }, (held, doing) => putPeopleRight(held, peopleRightIn(form), { ...doing, isOfficer })))
    return { to: BACK(code) }
  })
}
