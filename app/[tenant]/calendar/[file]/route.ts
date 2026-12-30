import { calendarFile } from '@fairgarden/design/data/event-calendar/calendar'
import { isCode } from '@fairgarden/meetings/lib/code'
import { signInHref } from '@fairgarden/meetings/lib/href'
import { calendarEntry } from '@fairgarden/meetings/lib/in-words'
import { DEFAULT_LANGUAGE } from '@fairgarden/meetings/lib/languages'
import { whoIs, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { may } from '@fairgarden/meetings/lib/rights'
import { currentSession, isOpened } from '@fairgarden/meetings/lib/session'
import { resolveSite } from '@fairgarden/meetings/lib/site'

// A meeting as an entry for any calendar: `/calendar/{code}.ics`.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; file: string }> }) => {
  const { tenant, file } = await params
  const site = resolveSite(tenant, request.headers)
  const code = file.replace(/\.ics$/, '')
  const nothing = () => new Response('Not found', { status: 404 })
  if (!site || !isCode(code)) return nothing()
  const session = await currentSession(site)
  if (!session) return isOpened(request) ? Response.redirect(new URL(signInHref({ tenant }, `/calendar/${code}.ics`), site.url), 303) : new Response('Unauthorized', { status: 401 })
  const whole = await wholeMeeting(site.tenant, code)
  const who = await whoIs(site, await standingOf(site.tenant, session.sub))
  if (!whole || !may('see', who, whole.meeting, { isExpected: whole.attendees.some(({ account }) => account === who.sub) })) return nothing()
  const entry = await calendarEntry(whole.meeting, { locale: DEFAULT_LANGUAGE, timeZone: whole.timeZone }, `${site.url}/${code}`)
  return new Response(calendarFile(entry), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${code}.ics"`, 'cache-control': 'private, no-store' },
  })
}
