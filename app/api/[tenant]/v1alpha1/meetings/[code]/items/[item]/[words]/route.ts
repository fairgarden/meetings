import { takeWordsTyped } from '@fairgarden/meetings/lib/live/asked'

// The notes about an item, and what the minutes say of it, saved as somebody types them.
export const PUT = async (request: Request, { params }: { params: Promise<{ tenant: string; code: string; item: string; words: string }> }) => takeWordsTyped(request, await params)
