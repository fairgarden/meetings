import { minutesPrinted } from '@fairgarden/meetings/lib/minutes/pdf-of'
import { pagesIn } from '@fairgarden/meetings/lib/minutes/print'
import { sendsPdf } from '@fairgarden/meetings/lib/pdf-route'

// How many pages that PDF has, for the page it is looked at on: `/print/{code}/minutes/{edition}/pages`.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; code: string; edition: string }> }) => {
  const printed = await sendsPdf(request, params, (at, { edition }) => minutesPrinted(at, edition, request))
  if (!printed.ok) return printed
  return Response.json({ pages: pagesIn(new Uint8Array(await printed.arrayBuffer())) }, { headers: { 'cache-control': 'private, no-store' } })
}
