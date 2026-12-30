import { isCode } from './code.ts'
import { signInHref, type Place } from './href.ts'
import { DEFAULT_LANGUAGE, type LanguageTag } from './languages.ts'
import { logError } from './log.ts'
import { whoIs, wholeMeeting, type WholeMeeting } from './meetings.ts'
import { NoPrinterError } from './pdf.ts'
import { standingOf } from './people.ts'
import { may, type Who } from './rights.ts'
import { currentSession, isOpened } from './session.ts'
import { resolveSite, type Site } from './site.ts'

/** What every address of a meeting's that ends in `.pdf` has in common: whoever may see the meeting has it, and anybody who is not signed in comes back to it once they are. */

export interface ToPrint {
  site: Site
  place: Place
  who: Who
  whole: WholeMeeting
  locale: LanguageTag
}
export interface Printed {
  /** What it is saved as. */
  name: string
  content: Uint8Array
}

export const sendsPdf = async <Params extends { tenant: string; code: string }>(request: Request, params: Promise<Params>, print: (at: ToPrint, params: Params) => Promise<Printed | undefined>): Promise<Response> => {
  const those = await params
  const { tenant, code } = those
  const site = resolveSite(tenant, request.headers)
  const nothing = () => new Response('Not found', { status: 404 })
  if (!site || !isCode(code)) return nothing()
  const session = await currentSession(site)
  if (!session) return isOpened(request) ? Response.redirect(new URL(signInHref({ tenant }, new URL(request.url).pathname.replace(/^.*?(?=\/print\/)/, '')), site.url), 303) : new Response('Unauthorized', { status: 401 })
  const whole = await wholeMeeting(site.tenant, code)
  const who = await whoIs(site, await standingOf(site.tenant, session.sub))
  if (!whole || !may('see', who, whole.meeting, { isExpected: whole.attendees.some(({ account }) => account === who.sub) })) return nothing()
  try {
    const printed = await print({ site, place: { tenant }, who, whole, locale: DEFAULT_LANGUAGE }, those)
    if (!printed) return nothing()
    return new Response(new Uint8Array(printed.content), {
      headers: { 'content-type': 'application/pdf', 'content-length': String(printed.content.length), 'cache-control': 'private, no-store', 'content-disposition': `inline; filename*=UTF-8''${encodeURIComponent(printed.name).replace(/['()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`)}` },
    })
  } catch (error) {
    // The page it is of can still be printed from the reader's own browser.
    if (!(error instanceof NoPrinterError)) throw error
    logError('[meetings] there is no browser to print with', error)
    return new Response('There is nothing here to print with. Print the page itself instead.', { status: 503 })
  }
}
