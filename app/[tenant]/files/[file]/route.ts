import { openFile } from '@fairgarden/meetings/lib/agenda'
import { signInHref } from '@fairgarden/meetings/lib/href'
import { isId } from '@fairgarden/meetings/lib/ids'
import { whoIs } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { currentSession, isOpened } from '@fairgarden/meetings/lib/session'
import { resolveSite } from '@fairgarden/meetings/lib/site'

/** What a browser shows by itself. Anything else that an item still has is saved, and never opened here. */
const isShown = (type: string) => type === 'application/pdf' || type.startsWith('text/plain') || type.startsWith('image/')

// What is read beside an item, for whoever may see that. A link to it is in the
// notice too, so somebody who is not signed in comes back to it once they are.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; file: string }> }) => {
  const { tenant, file: id } = await params
  const site = resolveSite(tenant, request.headers)
  const nothing = () => new Response('Not found', { status: 404 })
  if (!site || !isId(id)) return nothing()
  const session = await currentSession(site)
  if (!session) return isOpened(request) ? Response.redirect(new URL(signInHref({ tenant }, `/files/${id}`), site.url), 303) : new Response('Unauthorized', { status: 401 })
  const found = await openFile(site, await whoIs(site, await standingOf(site.tenant, session.sub)), id)
  if (!found) return nothing()
  const { file, content } = found
  // One never changes: it is only looked up again whether they may still have it.
  const etag = `"${file.id}"`
  const headers = {
    'cache-control': 'private, no-cache',
    etag,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  }
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })
  return new Response(new Uint8Array(content), {
    headers: { ...headers, 'content-type': file.type, 'content-length': String(content.length), 'content-disposition': `${isShown(file.type) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`)}` },
  })
}
