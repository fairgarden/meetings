import { Locale } from '@fairgarden/meetings/app/_locales'
import { href, languageOf, type Place } from '../href.ts'
import { nameOfMeeting, whenOf } from '../in-words.ts'
import type { Meeting, WholeMeeting } from '../meetings.ts'
import { printPage } from '../pdf.ts'
import type { Site } from '../site.ts'
import type { DraftNow } from './keeping.ts'

/** The minutes as a PDF: their page for paper, as everybody who may see it does. `which` is `approved`, a draft by its number, or `now` for what would be sent. */
export const printMinutes = async (site: Site, place: Place, { meeting, timeZone }: { meeting: Meeting } & Pick<WholeMeeting, 'timeZone'>, which: string, request: Pick<Request, 'headers'>): Promise<Uint8Array> => {
  const reading = { locale: languageOf(place), timeZone }
  const name = await Locale.MinutesOf.text({ name: await nameOfMeeting(meeting, reading) }, reading)
  return printPage(site, href(`/${meeting.code}/minutes/${which}`, place), request, [name, whenOf(meeting, reading)].join(' · '))
}

/** The last few that were printed to look at: whoever reads how many sheets it takes opens the file next. */
const looked = new Map<string, Promise<Uint8Array>>()
const AS_MANY = 4

/** The same of what would be sent, printed once for as long as nothing in it changes. */
export const printNow = (site: Site, place: Place, { whole, digest }: Pick<DraftNow, 'whole' | 'digest'>, request: Pick<Request, 'headers'>): Promise<Uint8Array> => {
  const key = `${site.tenant} ${whole.meeting.code} ${digest}`
  const there = looked.get(key)
  if (there) return there
  const printed = printMinutes(site, place, whole, 'now', request)
  looked.set(key, printed)
  printed.catch(() => looked.delete(key))
  for (const old of [...looked.keys()].slice(0, -AS_MANY)) looked.delete(old)
  return printed
}

/** How many pages there are in a PDF that this service printed. */
export const pagesIn = (content: Uint8Array): number => Buffer.from(content).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0
