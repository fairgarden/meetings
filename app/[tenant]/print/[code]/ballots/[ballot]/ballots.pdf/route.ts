import { printedBallots } from '@fairgarden/meetings/lib/ballots/printed'
import { sendsPdf } from '@fairgarden/meetings/lib/pdf-route'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { keeps } from '@fairgarden/meetings/lib/rights'

// The ballots of a vote on paper, to print: `/print/{code}/ballots/{ballot}/ballots.pdf`.
export const GET = (request: Request, { params }: { params: Promise<{ tenant: string; code: string; ballot: string }> }) =>
  sendsPdf(request, params, async ({ site, place, who, whole, locale }, { ballot }) => {
    const its = keeps(who, whole.meeting) ? (await heldAt(site.tenant, whole.meeting.code))?.ballots.find(({ id }) => id === ballot) : undefined
    return its?.method === 'paper' ? { name: 'ballots.pdf', content: await printedBallots(site, place, whole, its.id, locale, request) } : undefined
  })
