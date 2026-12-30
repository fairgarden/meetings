import { minutesPrinted } from '@fairgarden/meetings/lib/minutes/pdf-of'
import { sendsPdf } from '@fairgarden/meetings/lib/pdf-route'

// The minutes, as they were sent or approved, or as they would be sent: `/print/{code}/minutes/{edition}/minutes.pdf`.
export const GET = (request: Request, { params }: { params: Promise<{ tenant: string; code: string; edition: string }> }) => sendsPdf(request, params, (at, { edition }) => minutesPrinted(at, edition, request))
