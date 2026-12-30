import { href } from '@fairgarden/meetings/lib/href'
import { readToken, setReminders } from '@fairgarden/meetings/lib/reminders'
import { resolveSite } from '@fairgarden/meetings/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// The button of a mail program under a reminder, which asks with nobody
// signed in: what is in the address says whose it is. See lib/reminders.ts.
export const POST = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  const who = new URL(request.url).searchParams.get('who')
  const sub = site && who ? await readToken(site.tenant, who) : undefined
  if (!site || !sub) return new Response('Not found', { status: 404 })
  await setReminders(site.tenant, sub, false)
  return new Response(null, { status: 204 })
}

// Opened as a page, it turns nothing off by itself: a program that looks at every link in an email would.
export const GET = async (request: Request, { params }: Params) => {
  const { tenant } = await params
  const site = resolveSite(tenant, request.headers)
  return site ? Response.redirect(new URL(href('/reminders', { tenant }), site.url), 303) : new Response('Not found', { status: 404 })
}
