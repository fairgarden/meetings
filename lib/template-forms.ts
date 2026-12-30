import { BLANK_KINDS, namesIn, readBlanks, type BlankAsked, type DocumentAsked, type Miswritten } from './blanks.ts'
import { lineIn, oneOf, wordsIn } from './form-fields.ts'
import { ended, motionFrom, type Starts } from './motion-words.ts'

/** What somebody says of a template, as a form posts it. */

export const MOST_OF_TEMPLATE = { name: 80, motion: 600, help: 160, document: 80 }

/** The boxes of one blank, by its name in the motion. */
export const askedBox = (name: string) => ({ kind: `kind:${name}`, help: `help:${name}`, waits: `waits:${name}` })

/** What is wrong with the brackets, and which name that is about. */
export interface WrongMotion {
  why: Miswritten | 'needs-words'
  name?: string
}

/** What it is called, and its words. `starts` is what some type before a motion all the same, and what its box had in it. What is wrong with either is for the page to say in a sentence. */
export const wordsOfTemplate = (form: FormData, starts: Starts): { name: string | null; motion: string; wrong?: WrongMotion } => {
  const typed = motionFrom((wordsIn(form, 'motion', MOST_OF_TEMPLATE.motion) ?? '').replace(/\s+/g, ' '), starts)
  const { wrong, name: about } = readBlanks(typed)
  // As each is kept: with a name that has nothing around it.
  const motion = typed.replace(/[[［]\s*([^\]］]*?)\s*[\]］]/g, '[$1]')
  return { name: lineIn(form, 'name', MOST_OF_TEMPLATE.name), motion: motion && ended(motion), ...(typed ? wrong && { wrong: { why: wrong, ...(about === undefined ? {} : { name: about }) } } : { wrong: { why: 'needs-words' as const } }) }
}

/** What each blank of a motion asks for: as the form has it, and else as it was. `isWhole` where the form asked of every one. */
export const blanksIn = (form: FormData, motion: string, was: readonly BlankAsked[]): { blanks: BlankAsked[]; isWhole: boolean } => {
  const names = namesIn(motion)
  const asked = names.map((name) => form.has(askedBox(name).kind))
  return {
    isWhole: asked.every(Boolean),
    blanks: names.map((name, nth) => {
      const box = askedBox(name)
      const before = was.find((one) => one.name.toLowerCase() === name.toLowerCase())
      if (!asked[nth]) return { name, kind: before?.kind ?? 'words', help: before?.help ?? null, canWait: before?.canWait ?? false }
      return { name, kind: oneOf(form, box.kind, BLANK_KINDS) ?? 'words', help: lineIn(form, box.help, MOST_OF_TEMPLATE.help), canWait: form.has(box.waits) }
    }),
  }
}

/** The document that goes with it. Undefined where one does, and nobody said what it is. */
export const documentOf = (form: FormData): DocumentAsked | null | undefined => {
  if (!form.has('document')) return null
  const name = lineIn(form, 'document-name', MOST_OF_TEMPLATE.document)
  return name ? { name } : undefined
}
