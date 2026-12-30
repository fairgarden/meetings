'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Casting } from '@fairgarden/meetings/lib/ballots/ballot-form'
import { accountsOf, heldWith, lookedOver, onBallot } from '@fairgarden/meetings/lib/ballots/casting-form'
import { cast } from '@fairgarden/meetings/lib/ballots/casting'
import { bringDevice, deviceAt, passedBallot, sayWho, useTurn } from '@fairgarden/meetings/lib/ballots/devices'
import { NotTaken } from '@fairgarden/meetings/lib/acting'
import { href, type Place } from '@fairgarden/meetings/lib/href'
import { NotDone } from '@fairgarden/meetings/lib/not-done'
import { cookieOptions } from '@fairgarden/meetings/lib/session'
import { siteOf } from '@fairgarden/meetings/lib/site-request'
import { DEVICE_COOKIE, whyNotThisOne } from './device'

/**
 * What is pressed on the device that goes round. Nobody is signed in on it: it
 * has a secret of its own, which is good for one ballot, and for the turn that
 * the secretary has given it.
 */

const HOURS = 12
const pageOf = (place: Place, code: string) => href(`/${code}/pass`, place)
const cookieHere = async () => (await cookies()).get(DEVICE_COOKIE)?.value

/** Begin with this one. What it shows then says why, where it can't be. */
export async function use(place: Place, code: string): Promise<void> {
  const site = await siteOf(place.tenant)
  const page = pageOf(place, code)
  const ballot = await passedBallot(site.tenant, code)
  if (ballot && !(await whyNotThisOne(site, code))) (await cookies()).set(DEVICE_COOKIE, await bringDevice(ballot), { ...cookieOptions(site), sameSite: 'strict', path: page, maxAge: HOURS * 60 * 60 })
  redirect(page)
}

/** Whoever has it says whether it is them. */
export async function say(place: Place, code: string, person: string, form: FormData): Promise<void> {
  const site = await siteOf(place.tenant)
  try {
    await sayWho(site.tenant, code, await cookieHere(), person, form.get('is') === 'yes')
  } catch (error) {
    // The secretary has gone on by then: the page says to where.
    if (!(error instanceof NotDone)) throw error
  }
  redirect(pageOf(place, code))
}

const why = async (what: () => Promise<void>): Promise<string | undefined> => {
  try {
    await what()
    return undefined
  } catch (error) {
    if (error instanceof NotTaken) return error.says.error
    if (error instanceof NotDone) return error.why
    throw error
  }
}

/** Whoever has it votes. Sent once more after that, from a page that was gone back to, it only shows where the device is by now. */
export async function vote(place: Place, code: string, id: string, seats: number, person: string, _before: Casting, form: FormData): Promise<Casting> {
  const site = await siteOf(place.tenant)
  const { tenant } = site
  const page = pageOf(place, code)
  const cookie = await cookieHere()
  const device = await deviceAt(tenant, cookie)
  if (device?.ballot !== id || device.person !== person || !device.isThem) redirect(page)
  const casting = await onBallot(
    form,
    { seats },
    (picks) =>
      why(async () => {
        const { held, its } = await heldWith(tenant, code, id)
        lookedOver(held, its, picks)
      }),
    (picks) =>
      why(async () => {
        const { held } = await heldWith(tenant, code, id)
        const wrong = await cast(site, code, id, { person, how: 'passed', picks, accountOf: accountsOf(held) }, (tx) => useTurn(tx, tenant, cookie, id, person))
        if (wrong) throw new NotTaken(wrong.wrong)
      })
  )
  // The page says so by itself, with nothing on it to press again.
  if (form.get('do') === 'cast' && (!casting.error || casting.error === 'turn-gone')) redirect(page)
  return casting
}
