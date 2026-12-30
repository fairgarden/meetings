import { addFile, FileNotTaken } from './agenda.ts'
import { afterwards } from './afterwards.ts'
import { LARGEST_FILE } from './file-kinds.ts'
import { isCode } from './code.ts'
import { href, type Place } from './href.ts'
import { isId } from './ids.ts'
import { WHOSE } from './kept-form.ts'
import { NotDone, whoIs } from './meetings.ts'
import { standingOf } from './people.ts'
import { currentSession } from './session.ts'
import { resolveSite } from './site.ts'

/**
 * A file that somebody puts beside an item, one in each request: to an address
 * of its own, since what an action takes is a quarter of what a scanned report
 * has. A page with JavaScript sends each by itself and is told what became of
 * it; without, the form is posted here, and whoever sent it is back on the page
 * of the item.
 */

/** What is around a file in a request. */
const AROUND = 64 * 1024

export const takeUpload = async (request: Request, segment: string): Promise<Response> => {
  const site = resolveSite(segment, request.headers)
  if (!site) return new Response('Not found', { status: 404 })
  const isAsked = request.headers.get('accept') === 'application/json'
  const place: Place = { tenant: segment }
  // In the address, so that they are known of a file that is not looked at.
  const asked = new URL(request.url).searchParams
  const [item, code] = [asked.get('item') ?? '', asked.get('code') ?? '']
  const isDocument = asked.get('as') === 'document'
  const isNamed = isId(item) && isCode(code)
  const back = (error?: string): Response => {
    if (isAsked) return Response.json(error ? { error } : {}, { status: error ? 422 : 201 })
    const page = isNamed ? `/${code}/items/${item}` : '/'
    return Response.redirect(new URL(href(error ? `${page}?${new URLSearchParams({ error })}` : page, place), site.url), 303)
  }
  // Only a page of this site sends one: nobody else's has a form that does it for whoever looks at that.
  if (request.headers.get('origin') !== new URL(site.url).origin) return new Response('Forbidden', { status: 403 })
  if (!isNamed) return back('failed')
  if (Number(request.headers.get('content-length') ?? Infinity) > LARGEST_FILE + AROUND) return back('too-large')
  const form = await request.formData().catch(() => undefined)
  const file = form?.get('file')
  if (!(file instanceof File)) return back('failed')
  const session = await currentSession(site)
  if (!session || session.sub !== form!.get(WHOSE)) return back(session ? 'someone-else' : 'signed-out')
  if (file.size === 0) return back('unknown')
  try {
    await addFile(site, await whoIs(site, await standingOf(site.tenant, session.sub)), item, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), isDocument })
    afterwards(site)
    return back()
  } catch (error) {
    if (error instanceof FileNotTaken || error instanceof NotDone) return back(error.why)
    throw error
  }
}
