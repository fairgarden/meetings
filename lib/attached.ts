import { Locale } from '@fairgarden/meetings/app/_locales'
import type { LanguageTag } from './languages.ts'
import { isTalk } from './kinds.ts'
import type { File, Item } from './meetings.ts'

/**
 * What an item on an agenda has with it, in the same words wherever the agenda
 * is: on a page, in an email and on paper. A report that was written here is
 * one of its documents, and so is the change that a draft makes.
 */

type Holds = Pick<Item, 'id' | 'meeting' | 'kind' | 'report' | 'draft'>
type Its = Pick<File, 'id' | 'item' | 'name' | 'kind'>

/** One of them, or several that open together. */
export interface Attachment {
  name: string
  /** What stands between it and the one before. */
  after: string
  /** Where it opens: a path of this app's. */
  to: string
  /** It is a file by itself, and no part of a page. */
  isFile: boolean
}

export interface Attached {
  /** "Budget 2027.pdf", "Quotes.pdf", "3 photos" */
  list: readonly Attachment[]
  /** The same where there is only room for how many: "2 documents", "3 photos" */
  counts: readonly string[]
}

/** The parts of an item's page that something here opens. */
export const PART = { report: 'report', change: 'change', files: 'files', words: 'words' } as const

/** Any more are counted, and are on the item's page: but for on paper, where nobody can press that. */
const MOST_NAMED = 3

/** Whether a report is still to be written, or added as a file. What a committee is to do is told thing by thing, and so is what was done in the meantime; and what is there to be talked about is no report of anybody's. */
export const isEmptyReport = ({ id, kind, report, tasks, year }: Pick<Item, 'id' | 'kind' | 'report' | 'tasks'> & Partial<Pick<Item, 'year'>>, files: readonly Pick<Its, 'item'>[]): boolean => kind === 'report' && !report && !tasks && year?.as !== 'between' && !isTalk({ kind, year }) && !files.some(({ item }) => item === id)

/** What there is with an item, out of all the files of its meeting. Undefined where there is nothing. */
export const attachedTo = async (item: Holds, files: readonly Its[], { locale, onPaper = false, isBelow = false }: { locale: LanguageTag; onPaper?: boolean; /** What was written is printed further down the same paper. */ isBelow?: boolean }): Promise<Attached | undefined> => {
  const words = { locale }
  const page = `/${item.meeting}/items/${item.id}`
  const own = files.filter((file) => file.item === item.id)
  const photos = own.filter(({ kind }) => kind === 'photo').length
  const onPage = async (name: string | Promise<string>, part: keyof typeof PART, after = ', '): Promise<Attachment> => ({ name: await name, to: `${page}#${PART[part]}`, after, isFile: false })
  const written = async (what: string | Promise<string>) => (isBelow ? Locale.AttachedBelow.text({ what: await what }, words) : what)

  const documents: Attachment[] = [
    ...(item.report ? [await onPage(written(Locale.AttachedReport.text({}, words)), 'report')] : []),
    ...(item.kind === 'amendment' && item.draft ? [{ name: await written(Locale.AttachedChange.text({}, words)), to: `${page}/change`, after: ', ', isFile: false }] : []),
    ...own.filter(({ kind }) => kind !== 'photo').map(({ id, name }) => ({ name, to: `/files/${id}`, after: ', ', isFile: true })),
  ]
  const named = onPaper ? documents : documents.slice(0, MOST_NAMED)
  const more = documents.length - named.length
  const list = [
    ...named,
    ...(more > 0 ? [await onPage(Locale.AttachedMore.text({ count: more }, words), 'files')] : []),
    ...(photos > 0 ? [await onPage(Locale.CountPhotos.text({ count: photos }, words), 'files')] : []),
  ]
  if (list.length === 0) return undefined
  const counts = await Promise.all([...(documents.length > 0 ? [Locale.CountDocuments.text({ count: documents.length }, words)] : []), ...(photos > 0 ? [Locale.CountPhotos.text({ count: photos }, words)] : [])])
  return { list: list.map((one, nth) => (nth === 0 ? { ...one, after: '' } : one)), counts }
}
