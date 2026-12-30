import { cookies } from 'next/headers'
import { meetingAt, whoIs } from '@fairgarden/meetings/lib/meetings'
import { standingOf } from '@fairgarden/meetings/lib/people'
import { keeps } from '@fairgarden/meetings/lib/rights'
import { SCREEN_COOKIE } from '@fairgarden/meetings/lib/screen-channel'
import { knownSession } from '@fairgarden/meetings/lib/session'
import type { Site } from '@fairgarden/meetings/lib/site'

export const DEVICE_COOKIE = 'fg_meetings_ballot'

/** Why a device is not one to pass round: whoever keeps the meeting is signed in on it, or the room was looking at it within the last hour. */
export const whyNotThisOne = async (site: Site, code: string): Promise<'keeps' | 'screen' | undefined> => {
  if ((await cookies()).has(SCREEN_COOKIE)) return 'screen'
  const [{ session }, meeting] = await Promise.all([knownSession(site), meetingAt(site.tenant, code)])
  if (!session || !meeting) return undefined
  return keeps(await whoIs(site, await standingOf(site.tenant, session.sub)), meeting) ? 'keeps' : undefined
}
