import { beginSignIn } from '@fairgarden/meetings/lib/auth'
import { isOwnPath } from '@fairgarden/meetings/lib/flow-state'
import { logError } from '@fairgarden/meetings/lib/log'
import { forgetCame, hasJustCome, isOpened, keepForAgain, knownSession, saveFlow } from '@fairgarden/meetings/lib/session'
import { resolveSite } from '@fairgarden/meetings/lib/site'

type Params = { params: Promise<{ tenant: string }> }

/**
 * Off to the site's id service to sign in; it comes back to /auth/callback.
 * Every page sends whoever is not signed in here, by itself, so this is what
 * sees that it begins only for somebody who opened one, and does not go round.
 * `?consent` asks the person again what to share.
 */
export const GET = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  // A script that asked for a page is told nothing, so that the browser opens it instead.
  if (!isOpened(request)) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })

  const query = new URL(request.url).searchParams
  const asked = query.get('returnTo')
  const page = isOwnPath(asked) ? asked : '/'
  const failed = async (error: string) => {
    await keepForAgain(site, page)
    return Response.redirect(`${site.url}/?${new URLSearchParams({ error })}`, 303)
  }
  // Back from there a moment ago, and nobody is signed in all the same.
  if (await hasJustCome()) {
    const { session, outsider, over } = await knownSession(site)
    await forgetCame(site)
    if (!session && !outsider) return failed(over ? 'ended_meanwhile' : 'not_kept')
  }
  try {
    const { url, flow } = await beginSignIn(site, page, { consent: query.has('consent') })
    await saveFlow(site, flow)
    return Response.redirect(url, 303)
  } catch (error) {
    logError('[meetings] nobody can sign in', error)
    return failed('unreachable')
  }
}
