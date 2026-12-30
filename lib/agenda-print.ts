import { href, languageOf, type Place } from './href.ts'
import { nameOfMeeting, whenOf } from './in-words.ts'
import { NotDone, wholeMeeting } from './meetings.ts'
import { printPage } from './pdf.ts'
import type { Site } from './site.ts'

/** The notice and the agenda of a meeting as a PDF: its page for paper, as whoever asks for it may see it. */
export const wholePrint = async (site: Site, place: Place, code: string, request: Pick<Request, 'headers'>): Promise<Uint8Array> => {
  const whole = await wholeMeeting(site.tenant, code)
  if (!whole) throw new NotDone('gone')
  const reading = { locale: languageOf(place), timeZone: whole.timeZone }
  return printPage(site, href(`/${code}/print`, place), request, [await nameOfMeeting(whole.meeting, reading), whenOf(whole.meeting, reading)].join(' · '))
}
