import { rowText, type TextDiffRow, type TextDiffSegment } from '@fairgarden/design/content/text-diff'
import { compareTexts } from '../compared.ts'
import { withWhatCame } from './kinds.ts'
import type { Pieces, Screen, ShownItem, ShownText } from './screen-shape.ts'

/**
 * What is too long for one screen, in pages that the secretary turns, and how
 * large everything can be. By how much there is and not by how it comes out, so
 * that a page is the same before its script is there. The browser has this too.
 */

type Up = NonNullable<Screen['up']>

/** How many letters of the minutes are on one page. */
const LETTERS_A_PAGE = 620

/** What the minutes are corrected by, or may be: not what the meeting would not have. */
export const takenIn = <One extends Pick<Up['corrections'][number], 'end'>>(corrections: readonly One[]): One[] => corrections.filter(({ end }) => end !== 'rejected' && end !== 'new')

export type MinutesLine = { decided: string; id: string } | { correction: string; about: string | null }

/** The minutes as they are approved: what was decided, each with what was put right about it. */
export const minutesPages = ({ decided, corrections: all }: Pick<Up, 'decided' | 'corrections'>): MinutesLine[][] => {
  const corrections = takenIn(all).map(({ about, words, comes }) => ({ about, words: withWhatCame({ words, came: comes ?? undefined }) }))
  const lines: MinutesLine[] = [
    ...(decided ?? []).flatMap(({ id, reads }): MinutesLine[] => [{ decided: reads, id }, ...corrections.filter(({ about }) => about === id).map(({ words }) => ({ correction: words, about: id }))]),
    ...corrections.filter(({ about }) => about === null || !decided?.some(({ id }) => id === about)).map(({ words }) => ({ correction: words, about: null })),
  ]
  const pages: MinutesLine[][] = [[]]
  let letters = 0
  for (const line of lines) {
    // A short one takes a line as well.
    const long = Math.max(60, ('decided' in line ? line.decided : line.correction).length)
    if (letters > 0 && letters + long > LETTERS_A_PAGE) {
      pages.push([])
      letters = 0
    }
    pages.at(-1)!.push(line)
    letters += long
  }
  return pages
}

/*
 * A change to a text: only what is other in it, as that is what is decided. A
 * short one is on the screen all at once, and never made smaller to be so.
 */

/** How many letters there are to read of a comparison: what goes as well as what comes. */
export const lettersOf = (rows: readonly TextDiffRow[]): number => rows.reduce((sum, row) => sum + rowText(row).length, 0)

const SENTENCES = /[^]*?(?:[.!?]["'”’)\]]*(?=\s|$)\s*|[。！？]\s*|\n+|$)/gu
const ENDS = /(?:[.!?]["'”’)\]]*\s*|[。！？]\s*|\n)$/u
type Sentence = TextDiffSegment[]
/** A paragraph by its sentences. What goes at the end of one and what comes for it are in the same. */
const sentencesOf = (row: TextDiffRow): Sentence[] => {
  const all: Sentence[] = [[]]
  let isOver = false
  const segments: readonly TextDiffSegment[] = row.type === 'changed' ? row.segments : [row]
  segments.forEach(({ type, text }, nth) => {
    const parts = (text.match(SENTENCES) ?? []).filter((part) => part !== '')
    parts.forEach((part, at) => {
      if (isOver) all.push([])
      all.at(-1)!.push({ type, text: part })
      isOver = ENDS.test(part) && !(type === 'deleted' && at === parts.length - 1 && segments[nth + 1]?.type === 'inserted')
    })
  })
  return all
}
const isChanged = (sentence: Sentence | undefined): boolean => sentence?.some(({ type }) => type !== 'equal') === true
/** Which of them are to be read: each that is other, with the one before it and the one after. */
const toRead = (sentences: readonly Sentence[]): number[] => sentences.flatMap((_, nth) => ([nth - 1, nth, nth + 1].some((one) => isChanged(sentences[one])) ? [nth] : []))
/** Some of the sentences of a paragraph, with dots where others are: the space before those is at the end of the sentence they follow. */
const partOf = (sentences: readonly Sentence[], which: readonly number[]): TextDiffRow => ({
  type: 'changed',
  segments: [
    ...which.flatMap((nth, at): Sentence => [...(nth === (which[at - 1] ?? -1) + 1 ? [] : [{ type: 'equal' as const, text: '… ' }]), ...sentences[nth]]),
    ...(which.at(-1) === sentences.length - 1 ? [] : [{ type: 'equal' as const, text: '…' }]),
  ],
})
/** A paragraph in as many parts as it takes, each with something other in it. */
const partsOf = (row: TextDiffRow, most: number): TextDiffRow[] => {
  if (rowText(row).length <= most) return [row]
  const sentences = sentencesOf(row)
  const parts: number[][] = []
  let used = Infinity
  for (const nth of toRead(sentences)) {
    const long = lettersOf([{ type: 'changed', segments: sentences[nth] }])
    if (used + long > most) {
      parts.push([])
      used = 0
    }
    parts.at(-1)!.push(nth)
    used += long
  }
  return parts.filter((which) => which.some((nth) => isChanged(sentences[nth]))).map((which) => partOf(sentences, which))
}

/** How much room they take, in letters: a short line of its own takes about as much as this. */
const LETTERS_A_SHORT_ONE = 60
const roomOf = (rows: readonly TextDiffRow[]): number => rows.reduce((sum, row) => sum + Math.max(LETTERS_A_SHORT_ONE, rowText(row).length), 0)
const HEADING = /^[^\n]{1,90}[^\n.!?;:,]$/u

/** A text that changes, or a part of one. */
export interface Passage {
  title: string
  rows: readonly TextDiffRow[]
}

/** What a change does to each of its texts: the paragraphs that are other, each under the heading right before it. */
export const changeOf = (texts: readonly { title: string; before: string; after: string }[]): ShownText[] =>
  texts.flatMap(({ title, before, after }) => {
    const all = compareTexts(before, after)
    const rows = all.flatMap((row, nth): TextDiffRow[] => {
      const over = all[nth - 1]
      return row.type === 'equal' ? [] : over?.type === 'equal' && HEADING.test(over.text) ? [over, row] : [row]
    })
    return rows.length > 0 ? [{ title, rows: rows.map((row) => (row.type === 'changed' ? { ...row, segments: [...row.segments] } : row)) }] : []
  })

/*
 * How high a change is, in fifths of a line, at the smallest size that is read
 * from the back of a room. What a screen has room for beside who moved it and
 * how it is voted on is the title of a text and five lines of it.
 */
const LETTERS_A_CHANGED_LINE = 84
const LINE = 5
const BETWEEN = 2
const highOf = (change: readonly Passage[]): number =>
  change.reduce((sum, { rows }) => sum + LINE + rows.reduce((own, row) => own + BETWEEN + LINE * Math.ceil(rowText(row).length / LETTERS_A_CHANGED_LINE), 0), 0)
const FITS = 34
/** What there is room for beside a count. */
const FITS_RESULT = 22

/** All of a short change, for the screen to have while the meeting talks and votes: null for one that is too long for that. Of long paragraphs it is the sentences that are other, where that will do. */
export const atOnce = (change: readonly Passage[]): readonly Passage[] | null => {
  if (highOf(change) <= FITS) return change
  const near = change.map(({ title, rows }) => ({
    title,
    rows: rows.map((row) => {
      if (row.type !== 'changed') return row
      const sentences = sentencesOf(row)
      return partOf(sentences, toRead(sentences))
    }),
  }))
  return highOf(near) <= FITS ? near : null
}
/** The same once it was voted on, where there is room for it beside the count. */
export const atOnceWithCount = (change: readonly Passage[]): readonly Passage[] | null => {
  const all = atOnce(change)
  return all && highOf(all) <= FITS_RESULT ? all : null
}

/** How many letters of a long one are on one page. */
const LETTERS_A_PASSAGE = 380
/** A long change in pages, for the secretary to turn to. */
export const changePages = (change: readonly Passage[]): Passage[] =>
  change.flatMap(({ title, rows }) => {
    const pages: TextDiffRow[][] = []
    let used = Infinity
    const put = (those: readonly TextDiffRow[]) => {
      const long = roomOf(those)
      if (used + long > LETTERS_A_PASSAGE) {
        pages.push([])
        used = 0
      }
      pages.at(-1)!.push(...those)
      used += long
    }
    rows.forEach((row, nth) => {
      if (row.type === 'equal') return
      const over = rows[nth - 1]
      const heading = over?.type === 'equal' ? [over] : []
      const [first, ...more] = partsOf(row, LETTERS_A_PASSAGE - lettersOf(heading))
      put([...heading, first])
      for (const part of more) put([part])
    })
    return pages.map((those) => ({ title, rows: those }))
  })

/** More than this of a motion is no more than what is other in it, where it is to be read across a room. */
const LETTERS_OF_A_MOTION = 560
/** How a motion reads and how it would, one word after another. */
export const amendedRows = ({ before, after }: { before: string; after: string }, { isWhole = false }: { isWhole?: boolean } = {}): TextDiffRow[] => {
  const rows = compareTexts(before, after)
  if (isWhole || lettersOf(rows) <= LETTERS_OF_A_MOTION) return rows
  return rows.flatMap((row) => {
    if (row.type === 'equal') return []
    const sentences = sentencesOf(row)
    return [partOf(sentences, toRead(sentences))]
  })
}

/** What is up where that is a change which is too long to be there at once. */
const longIn = ({ change }: Pick<Up, 'change'>): readonly Passage[] | null => (change !== null && atOnce(change) === null ? change : null)
/** How many pages there are of what is up, and which of them is there: none of a long change before the secretary turns to one, as the screen has what it is about. */
export const pagesOf = (up: Up): { page: number | null; pages: number } => {
  const long = longIn(up)
  if (long) {
    const pages = changePages(long).length
    return { page: up.page === 0 ? null : Math.min(up.page, pages) - 1, pages }
  }
  const pages = up.decided ? minutesPages(up).length : 1
  return { page: Math.min(up.page, pages - 1), pages }
}
/** What a meeting's `page` is for one of those. */
export const turnedTo = (up: Up, page: number | null): number => (longIn(up) ? (page === null ? 0 : page + 1) : (page ?? 0))

/** How large words are in the room: a sentence as large as there is space for, and a long one so that all of it is there. */
export type Large = 'xl' | 'l' | 'm' | 's'
export const largeFor = (letters: number): Large => (letters <= 70 ? 'xl' : letters <= 170 ? 'l' : letters <= 420 ? 'm' : 's')

/** A motion that is no larger than text while the names are beside the vote on it. */
export const isLongByName = (words: string): boolean => words.length > 240

/** The same of words that change, with those that go, in one text or in some. Beside whoever is called in a vote there is room for fewer. */
export const largeForChange = (texts: readonly Pick<Passage, 'rows'>[], { isByName = false }: { isByName?: boolean } = {}): Large => {
  const room = texts.reduce((sum, { rows }) => sum + roomOf(rows), (texts.length - 1) * LETTERS_A_SHORT_ONE)
  const [most, many, some] = isByName ? [40, 120, 360] : [90, 200, 480]
  return room <= most ? 'xl' : room <= many ? 'l' : room <= some ? 'm' : 's'
}

/** The words of a motion as one text. */
export const textOf = (pieces: Pieces): string => pieces.map((piece) => (typeof piece === 'string' ? piece : piece.says)).join('')

/** Whether what a motion is called says anything that its words don't: a title that was made from them says it twice. */
export const saysMore = (title: string | null, words: string): title is string => title !== null && !words.toLowerCase().includes(title.replace(/…$/, '').trim().toLowerCase())

/** How a list is laid out by how many lines it takes. */
export const crowdOf = (lines: number): 'few' | 'some' | 'many' | 'most' => (lines <= 7 ? 'few' : lines <= 16 ? 'some' : lines <= 34 ? 'many' : 'most')

/** How many lines of a list are as high as what is under a title, and how much of one each committee's name takes. */
const HIGH = 9
const A_NAME = 1.5
/** What is over that list, or under it: each a sentence of so many letters a line, with the room around it. */
const LETTERS_BESIDE = 85
const AROUND = 0.6
/** Several things in one sentence. Where one of them has a comma of its own, as "raking the leaves, in January", a semicolon is what tells them apart. */
export const oneByOne = (things: readonly string[], locale: string): string => (things.length > 1 && things.some((one) => one.includes(',')) ? things.join('; ') : new Intl.ListFormat(locale).format(things))
/** How many lines what is said beside the work of committees takes: what was taken out of it, since when it is there, how it is voted on, what became of it, and what there is to read. */
export const linesBesideWork = ({ apart, since, isAtOnce, item: { outcome, documents, photos } }: Pick<Up, 'apart' | 'since' | 'isAtOnce'> & { item: Pick<ShownItem, 'outcome' | 'documents' | 'photos'> }): number =>
  [apart, since].reduce((sum, said) => sum + (said ? Math.ceil(said.length / LETTERS_BESIDE) + AROUND : 0), 0) + [isAtOnce && outcome === null, outcome !== null, documents + photos > 0].filter(Boolean).length * (1 + AROUND)
/** How large a list is of what committees are to do, where each has its name and columns of its own under that. `beside` is how many lines there are besides. */
export const crowdOfWork = (work: readonly { tasks: readonly string[] }[], beside = 0): ReturnType<typeof crowdOf> => {
  const rest = HIGH - beside
  const high = (columns: number, letters: number) =>
    work.reduce((sum, { tasks }) => {
      const lines = tasks.map((task) => Math.ceil(task.length / letters))
      return sum + A_NAME + Math.max(...lines, Math.ceil(lines.reduce((all, one) => all + one, 0) / columns))
    }, 0)
  return high(1, 80) <= rest ? 'few' : high(2, 40) <= rest ? 'some' : high(3, 36) <= rest + 2 ? 'many' : 'most'
}

/** How many names there is room for at most on one screen, and beside whoever is called in a vote. */
export const NAMES = { roll: 36, vote: 33 } as const
/** A long list of names in parts: the one with whoever is called now, and the last once everybody was. */
export const namesAt = <Name>(names: readonly Name[], called: number, most: number): { names: readonly Name[]; page: number; pages: number } => {
  const pages = Math.max(1, Math.ceil(names.length / most))
  const each = Math.ceil(names.length / pages)
  const page = called < 0 ? pages - 1 : Math.floor(called / each)
  return { names: names.slice(page * each, (page + 1) * each), page, pages }
}

/** How large an agenda is with what waits for it under it: one list as large as the other. */
export const crowdOfAgenda = ({ items, asked }: Pick<Screen, 'items' | 'asked'>): ReturnType<typeof crowdOf> => crowdOf(linesOf(items) + (asked.length > 0 ? 1 + linesOf(asked.map((one) => ({ ...one, section: null }))) : 0))

const LETTERS_A_LINE = 44
/** How many lines the agenda takes, with a line for each section. */
export const linesOf = (items: readonly Pick<ShownItem, 'title' | 'section' | 'by'>[]): number =>
  items.reduce((sum, { title, section }, nth) => sum + Math.ceil(title.length / LETTERS_A_LINE) + (section !== (items[nth - 1]?.section ?? null) ? 1 : 0), 0)
