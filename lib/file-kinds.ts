/** Which files can be put beside an item. Free of imports: the browser has this too. */

/** What Vercel lets through in one request, less what is around it. */
export const LARGEST_FILE = 4 * 1024 * 1024
export const MOST_FILES = 12
/** The documents that are taken, by how their names end: only what everybody can open, on whatever they have. */
export const DOCUMENTS: Record<string, string> = { pdf: 'application/pdf' }
export const PHOTOS = ['jpg', 'jpeg', 'png', 'webp', 'gif']
/** What a file input takes. */
export const ACCEPTED = [...Object.keys(DOCUMENTS), ...PHOTOS].map((ending) => `.${ending}`).join(',')
/** What somebody writes a text or a table in, and can save as a PDF from there. */
const WORDS = ['doc', 'docx', 'odt', 'rtf', 'pages', 'gdoc']
const TABLES = ['xls', 'xlsx', 'ods', 'numbers', 'gsheet', 'csv']
/** How the name of a file ends, in small letters. */
export const endingOf = (name: string) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? ''

/** Why one with such a name is not taken; undefined where it may be. */
export const refusedByName = (name: string): 'words' | 'table' | 'unknown' | undefined => {
  const ending = endingOf(name)
  if (Object.hasOwn(DOCUMENTS, ending) || PHOTOS.includes(ending)) return undefined
  return WORDS.includes(ending) ? 'words' : TABLES.includes(ending) ? 'table' : 'unknown'
}
