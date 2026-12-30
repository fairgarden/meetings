import { cache } from 'react'
import { notFound, redirect } from 'next/navigation'
import { after } from 'next/server'
import { unopenedFromHome } from '@fairgarden/meetings/lib/ballots/absentee'
import type { Blank } from '@fairgarden/meetings/lib/blanks'
import { db } from '@fairgarden/meetings/lib/db'
import { heldAt, lastDone } from '@fairgarden/meetings/lib/live/holding'
import { itemOf, stepsOf } from '@fairgarden/meetings/lib/live/steps'
import type { Known } from '@fairgarden/meetings/app/[tenant]/[locale]/[prefs]/[flags]/(framed)/_motion/Blanks'
import { changeableAt } from '@fairgarden/meetings/lib/item-forms'
import { isThere, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import type { Step } from '@fairgarden/meetings/lib/live/kinds'
import { asksForNext } from '@fairgarden/meetings/lib/live/rules'
import type { Screen } from '@fairgarden/meetings/lib/live/screen-shape'
import { screenAt } from '@fairgarden/meetings/lib/live/showing'
import { tellVotes } from '@fairgarden/meetings/lib/live/telling'
import { href } from '@fairgarden/meetings/lib/href'
import { logError } from '@fairgarden/meetings/lib/log'
import { meetingHere, type MeetingHere } from '@fairgarden/meetings/lib/meeting-here'
import { namesOfThose, peopleToName } from '@fairgarden/meetings/lib/naming'
import type { PageProps } from '@fairgarden/meetings/lib/viewer'

/** A meeting as whoever keeps it has it before them. */
export interface Kept {
  here: MeetingHere
  held: Held
  screen: Screen
  /** Everything there is to do at it, in order. */
  steps: Step[]
  /** Which of them this page is of, and which the meeting is at. */
  looking: Step
  at: Step
  /** What on the agenda has votes from home that nobody has opened, by its id: as the meeting is about to end. */
  unopened: string[]
  /** What can be taken back. */
  last: { what: string; revision: number } | undefined
}

/** Which step an address is of: `at/roll`, or `at/item/…`. */
export const stepIn = ([kind, id]: readonly string[]): string => (id === undefined ? kind : `${kind}:${id}`)
/** The other way. */
export const pageOf = (code: string, step: string): string => `/${code}/keep/at/${step.split(':').map(encodeURIComponent).join('/')}`

/** The page of a meeting for whoever keeps it. Anybody else has a page of their own, and is taken there. */
export const keptAt = async (props: PageProps<{ code: string; part?: string[] }>, below: string, looked?: string): Promise<Kept> => {
  const here = await meetingHere(props, below)
  const { site, can, whole, place, around } = here
  const { code } = whole.meeting
  if (!can('keep') && whole.meeting.state !== 'adjourned') redirect(href(can('join') ? `/${code}/live` : `/${code}`, place))
  const held = await heldAt(site.tenant, code)
  if (!held || (!can('keep') && !can('reopen'))) notFound()
  const [screen, last, asks] = await Promise.all([screenAt(site, code, held.meeting.revision, around.locale), lastDone(site.tenant, code), asksForNext(site)])
  if (!screen) notFound()
  after(() => tellVotes(site, code).catch((error: unknown) => logError('[meetings] a vote could not be told', error)))
  const at = (held.meeting.step ?? 'welcome') as Step
  const steps = stepsOf({ ...held, hasNext: asks || at === 'next' })
  const looking = (looked ?? at) as Step
  if (looking !== at && !steps.includes(looking)) notFound()
  const isEnding = looking === 'adjourn' || topOf(held.motions)?.kind === 'adjourn'
  const unopened = isEnding && held.meeting.state === 'inSession' ? await unopenedFromHome(await db(), held) : []
  return { here, held, screen, steps, looking, at, last, unopened }
}

/** What a step is about, if that is something on the agenda. */
export const itemAt = ({ held }: Pick<Kept, 'held'>, step: string) => held.items.find(({ id }) => id === itemOf(step))

/** Which committees there are, and who can be named where one of these blanks is somebody. Once for a page. */
const committeesOf = cache(async (site: Kept['here']['site']) => (await changeableAt(site)).committees)
export const knownHere = async ({ here, held }: Pick<Kept, 'here' | 'held'>, blanks: readonly Pick<Blank, 'kind'>[]): Promise<Known> => ({
  people: blanks.some(({ kind }) => kind === 'person') ? namesOfThose(await peopleToName(here.site, held.attendees), here.around.locale) : [],
  committees: await committeesOf(here.site),
})
/** Who can move anything: whoever is there. */
export const moversHere = ({ held }: Pick<Kept, 'held'>): string[] => {
  const there = held.attendees.filter(isThere)
  return (there.length > 0 ? there : held.attendees).flatMap(({ name }) => (name ? [name] : []))
}
