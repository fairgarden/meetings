import { takeEvent } from '@fairgarden/meetings/lib/security-events'

// The members service or the id service, saying that what is known of somebody
// has changed: see lib/security-events.ts.
export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => takeEvent(request, (await params).tenant)
