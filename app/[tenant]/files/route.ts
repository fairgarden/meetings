import { takeUpload } from '@fairgarden/meetings/lib/uploads'

/** A photo is written anew before it is kept. */
export const maxDuration = 60

export const POST = async (request: Request, { params }: { params: Promise<{ tenant: string }> }) => takeUpload(request, (await params).tenant)
