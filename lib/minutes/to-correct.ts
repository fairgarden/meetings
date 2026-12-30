import { and, asc, eq } from 'drizzle-orm'
import { meaningOf } from '../decisions/meaning.ts'
import type { Way } from '../decisions/reading.ts'
import { db } from '../db.ts'
import type { LanguageTag } from '../languages.ts'
import type { Held } from '../live/held.ts'
import { ways } from '../schema.ts'
import type { Site } from '../site.ts'
import { draftOf } from './keeping.ts'
import { canBeCorrected, ofWay } from './saying.ts'
import { writtenMinutes, type Paragraph } from './written.ts'

/** Something in the minutes of a meeting that can be put right: `of` is what an address calls it. */
export interface ToCorrect {
  of: string
  /** What on the agenda it is of, where that is one thing. */
  item: string | null
  title: string
  /** What there is of it now, in a sentence or two. */
  says: string
  /** What the minutes have of it. */
  said?: Paragraph
  /** What was made of what was decided. */
  way?: Way
}
export interface AllToCorrect {
  theirs: Held
  all: ToCorrect[]
  /** Who was there, as they have it. */
  people: string
}

/** Everything in the minutes of a meeting that somebody can say is not right, in the order they have it. Undefined where the meeting is not over. */
export const toCorrect = async (site: Site, code: string, locale: LanguageTag): Promise<AllToCorrect | undefined> => {
  const draft = await draftOf(site, code)
  if (!draft) return undefined
  const its = await (await db()).select().from(ways).where(and(eq(ways.tenant, site.tenant), eq(ways.meeting, code))).orderBy(asc(ways.madeAt), asc(ways.id))
  const { opening, first, parts } = await writtenMinutes(draft.minutes, locale)
  const after = ({ end, more }: Paragraph, before: string | null) => [before, end?.says, ...more].filter(Boolean).join(' ')
  const all = await Promise.all([
    ...first.flatMap((said) => (said.motion ? [{ of: said.motion, item: null, title: said.says, says: after(said, null), said }] : [])),
    ...parts.flatMap(({ entries }) =>
      entries.flatMap(({ id, title, said }) => [
        ...said.flatMap((one) => (one.motion ? [{ of: one.motion, item: id, title, says: after(one, one.says), said: one }] : one.key === 'election' ? [{ of: id, item: id, title, says: after(one, one.says), said: one }] : [])),
        ...its.filter((way) => way.item === id && canBeCorrected(way)).map(async (way): Promise<ToCorrect> => ({ of: ofWay(way.id), item: id, title, says: await meaningOf(way, locale), way })),
      ])
    ),
  ])
  // How many were there is said in the second paragraph, and by name in the third.
  return { theirs: draft.held, all, people: opening.slice(1).join(' ') }
}
