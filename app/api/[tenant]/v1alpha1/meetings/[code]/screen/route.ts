import { answerScreen } from '@fairgarden/meetings/lib/live/showing'

// What is on the screen of a meeting while it is held: asked for again and
// again by every page of it that is open, so nothing new is answered at once.
export const GET = async (request: Request, { params }: { params: Promise<{ tenant: string; code: string }> }) => {
  const { tenant, code } = await params
  return answerScreen(request, tenant, code)
}
