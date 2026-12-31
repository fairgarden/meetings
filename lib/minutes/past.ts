import { and, asc, eq, inArray, isNotNull, isNull, ne, or } from 'drizzle-orm'
import { db } from '../db.ts'
import { itemInWords, nameOfMeeting, nameOfWho } from '../in-words.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from '../languages.ts'
import type { Outcome } from '../kinds.ts'
import { datesOf, meetingsOver, timeZoneOf, type Item, type Meeting } from '../meetings.ts'
import type { Who } from '../rights.ts'
import { attendees, candidates, editions, items } from '../schema.ts'
import type { Minutes } from './kinds.ts'
import { wallAt } from '../times.ts'

/**
 * The meetings that are over, with what was decided at each: for whoever looks
 * for something that was decided once. What is looked for is found in motions,
 * in what they are called, and in the summaries that everybody was sent.
 */

export interface PastDecision {
  id: string
  title: string
  outcome: Outcome
  /** The words of its motion. */
  motion: string | null
  /** Who was elected to it, where it is an election: the title is the position then. */
  elected: readonly string[]
}
export interface PastMeeting {
  meeting: Meeting
  name: string
  whose: string
  /** The year it was held in, where the organization is. */
  year: number
  /** How far its minutes are: null where nobody was sent any. */
  minutes: 'approved' | 'draft' | null
  decided: PastDecision[]
  /** What was found in it, where something was looked for: the words around it, each with what it is about. */
  found: { title: string; text: string }[]
}

export const plain = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
/** As much as says what it is about, around what was found. */
const AROUND = 90
export const around = (text: string, find: string): string | undefined => {
  const at = plain(text).indexOf(plain(find))
  if (at < 0) return undefined
  // Only as good as letters and their plain ones are as many: it is where the words begin, more or less.
  const [from, to] = [Math.max(0, at - AROUND), Math.min(text.length, at + find.length + AROUND)]
  const start = from === 0 ? 0 : text.indexOf(' ', from) + 1
  const end = to === text.length ? to : text.lastIndexOf(' ', to)
  return `${start > 0 ? '… ' : ''}${text.slice(start, end > start ? end : to).trim()}${end < text.length ? ' …' : ''}`
}

const DECIDED: readonly (Outcome | null)[] = ['adopted', 'not-yet', 'lost']
const isDecision = ({ kind, outcome }: Item): boolean => (kind === 'election' ? outcome === 'done' : kind !== 'minutes' && DECIDED.includes(outcome))

/** Everything that somebody typed to look for, in any order. */
export const wordsOf = (find: string): string[] => plain(find).split(/\s+/).filter(Boolean)

export const pastMeetings = async ({ tenant }: { tenant: string }, who: Who, { find = '', locale = DEFAULT_LANGUAGE }: { find?: string; locale?: LanguageTag } = {}): Promise<PastMeeting[]> => {
  const over = await meetingsOver(tenant, who, 1000)
  if (over.length === 0) return []
  const codes = over.map(({ code }) => code)
  const database = await db()
  const looked = wordsOf(find)
  type Sent = { meeting: string; kind: 'draft' | 'approved'; minutes?: Minutes }
  const sentOnes = and(eq(editions.tenant, tenant), inArray(editions.meeting, codes))
  const [all, sent, zone, movers, serving] = await Promise.all([
    database.select().from(items).where(and(eq(items.tenant, tenant), inArray(items.meeting, codes), eq(items.state, 'on'), isNotNull(items.outcome))).orderBy(asc(items.position)),
    // The whole of them only to look for something in.
    (looked.length > 0 ? database.select({ meeting: editions.meeting, kind: editions.kind, minutes: editions.minutes }) : database.select({ meeting: editions.meeting, kind: editions.kind })).from(editions).where(sentOnes).orderBy(asc(editions.kind), asc(editions.nth)) as Promise<Sent[]>,
    timeZoneOf(tenant),
    database.selectDistinct({ account: attendees.account, name: attendees.name }).from(attendees).where(and(eq(attendees.tenant, tenant), inArray(attendees.meeting, codes), isNotNull(attendees.account), isNotNull(attendees.name))),
    database
      .select({ election: candidates.election, name: candidates.name })
      .from(candidates)
      .where(and(eq(candidates.tenant, tenant), inArray(candidates.meeting, codes), isNotNull(candidates.round), or(isNull(candidates.takes), ne(candidates.takes, 'no'))))
      .orderBy(asc(candidates.round), asc(candidates.nth)),
  ])
  const timeZone = zone ?? 'UTC'
  const names = new Map(movers.map(({ account, name }) => [account!, name!]))
  const dates = await datesOf(tenant, all.map(({ minutesOf }) => minutesOf))
  const those = await Promise.all(
    over.map(async (meeting): Promise<PastMeeting | undefined> => {
      const reading = { locale, timeZone, dates, names, body: meeting.body }
      const own = all.filter((item) => item.meeting === meeting.code)
      const inWords = await Promise.all(own.map(async (item) => ({ item, ...(await itemInWords(item, reading, { isPast: true })) })))
      const editionsHere = sent.filter((one) => one.meeting === meeting.code)
      const approved = editionsHere.find(({ kind }) => kind === 'approved')
      const last = approved ?? editionsHere.filter(({ kind }) => kind === 'draft').at(-1)
      const [name, whose] = await Promise.all([nameOfMeeting(meeting, { locale }), nameOfWho(meeting.body, meeting.bodyName, { locale })])
      const decided = inWords.filter(({ item }) => isDecision(item)).map(({ item, title, motion }) => ({ id: item.id, title, outcome: item.outcome!, motion, elected: serving.filter(({ election }) => election === item.id).map(({ name }) => name) }))
      const found: PastMeeting['found'] = []
      if (looked.length > 0) {
        const titles = new Map(inWords.map(({ item, title }) => [item.id, title]))
        const summaries = last?.minutes ? last.minutes.parts.flatMap(({ entries }) => entries.map(({ id, summary, report }) => ({ id, texts: [summary, report] }))) : []
        for (const { item, title, motion } of inWords) {
          const texts = [motion, ...(summaries.find(({ id }) => id === item.id)?.texts ?? [])].filter((text) => text !== null && text !== undefined)
          const whole = plain([title, ...texts].join(' '))
          if (!looked.every((word) => whole.includes(word))) continue
          const text = texts.map((one) => around(one, looked.find((word) => plain(one).includes(word)) ?? find)).find((one) => one !== undefined)
          found.push({ title: titles.get(item.id)!, text: text ?? motion ?? '' })
        }
        if (found.length === 0 && !looked.every((word) => plain(`${name} ${whose}`).includes(word))) return undefined
      }
      return { meeting, name, whose, year: Number(wallAt(meeting.startedAt ?? meeting.startsAt, timeZone).day.slice(0, 4)), minutes: approved ? 'approved' : last ? 'draft' : null, decided, found }
    })
  )
  return those.filter((one) => one !== undefined)
}
