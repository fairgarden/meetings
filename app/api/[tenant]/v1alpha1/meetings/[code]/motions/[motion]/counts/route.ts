import { answerCount } from '@fairgarden/meetings/lib/live/asked'

// What a count comes to, for whoever is typing it in.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; code: string; motion: string }> }) => answerCount(request, await params)
