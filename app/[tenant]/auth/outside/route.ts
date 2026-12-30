import { isOwnPath } from '@fairgarden/meetings/lib/flow-state'
import { knownSession, saveWanted } from '@fairgarden/meetings/lib/session'
import { resolveSite } from '@fairgarden/meetings/lib/site'

type Params = { params: Promise<{ tenant: string }> }

// Somebody signed in who is no member opened a page: it is kept for when they
// are one, and they go to the front page, which says how to be. Kept for them
// alone, and only a page of this site, so a link somebody else made does no more
// than say where they would have gone.
export const GET = async (request: Request, { params }: Params) => {
  const site = resolveSite((await params).tenant, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const returnTo = new URL(request.url).searchParams.get('returnTo')
  const { session, outsider } = await knownSession(site)
  const who = session ?? outsider
  if (who && isOwnPath(returnTo) && returnTo !== '/') await saveWanted(site, { sub: who.sub, page: returnTo })
  return Response.redirect(`${site.url}/`, 303)
}
