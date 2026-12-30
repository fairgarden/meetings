import { takeUpload } from '@fairgarden/meetings/lib/uploads'

/** A photo is written anew before it is kept, and what can't wait is gone on with after the answer: see lib/outbox.ts. */
export const maxDuration = 300

export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => takeUpload(request, (await params).tenant)
