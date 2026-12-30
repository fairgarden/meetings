import { nameOfMeeting, whenOf } from '../in-words.ts'
import { href, type Place } from '../href.ts'
import type { Ballot } from '../live/held.ts'
import type { WholeMeeting } from '../meetings.ts'
import { printPage } from '../pdf.ts'
import type { LanguageTag } from '../languages.ts'
import type { Site } from '../site.ts'

/** Ballots on paper: as many as may vote, and a few more for whoever spoils one. Nothing on any of them makes it another than the rest. */

/** Of ten, one more, and never fewer than three. */
export const howManyToPrint = ({ voters }: Pick<Ballot, 'voters'>): number => voters + Math.max(3, Math.ceil(voters / 10))

/** The sheets as a PDF, as whoever asks for them sees the page. */
export const printedBallots = async (site: Site, place: Place, { meeting, timeZone }: Pick<WholeMeeting, 'meeting' | 'timeZone'>, ballot: string, locale: LanguageTag, request: Pick<Request, 'headers'>): Promise<Uint8Array> => {
  const reading = { locale, timeZone }
  return printPage(site, href(`/${meeting.code}/ballots/${ballot}`, place), request, [await nameOfMeeting(meeting, reading), whenOf(meeting, reading)].join(' · '))
}
