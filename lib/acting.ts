import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { afterwards } from './afterwards'
import { FileNotTaken } from './agenda'
import { href, type Place } from './href'
import { FOLLOWS, STAYS, typedIn, WHOSE, type Answer } from './kept-form'
import { pressedIn, wasDone, type Pressed } from './live/pressed'
import { bodyOf, meetingAt, NotDone, whoIs } from './meetings'
import { standingOf, type Standing } from './people'
import { mayBook, mayOrder } from './planning-rules'
import { keeps, type Who } from './rights'
import { currentSession, type Session } from './session'
import type { Site } from './site'
import { siteOf } from './site-request'
import { turnedAway } from './viewer'
import { isWaiting } from './waiting-notice'

/**
 * What every action of a page here has in common: whoever sent the form has to
 * be signed in, and be the one it was drawn for; what they may do is for
 * `changeMeeting` to say, with the meeting as it is by then; and somebody whose
 * form was not taken still has what they wrote.
 */

/** Something in the form is not what it takes: a word for the whole of it, or for each box. */
export class NotTaken extends Error {
  readonly says: Pick<Answer, 'error' | 'wrong'>
  constructor(says: string | Record<string, string>) {
    super('The form was not taken')
    this.name = 'NotTaken'
    this.says = typeof says === 'string' ? { error: says } : { wrong: says }
  }
}

/** Do something that has to be asked about first: that is said at the box where somebody says that they mean it. */
export const askedAt = async <Done>(box: string, done: Promise<Done>, those: readonly string[] = ['same-name']): Promise<Done> => {
  try {
    return await done
  } catch (error) {
    if (error instanceof NotDone && those.includes(error.why)) throw new NotTaken({ [box]: error.why })
    throw error
  }
}

export interface Acting {
  site: Site
  place: Place
  session: Session
  who: Who
  roles: Standing['roles']
  /** Which press it was, where the page said so. */
  pressed?: Pressed
}

/** Whether they may put the agenda of this meeting in order, as the organization's documents have it by now: `may` is given that. */
export const orderingOf = async ({ site, who, roles }: Acting, code: string) => {
  const body = await bodyOf(site.tenant, code)
  if (body === undefined) throw new NotDone('gone')
  return { mayOrder: await mayOrder(site, { sub: who.sub, roles, body }, 'Act') }
}

/** The same of booking its place. */
export const bookingOf = async ({ site, who, roles }: Acting, code: string) => {
  const body = await bodyOf(site.tenant, code)
  if (body === undefined) throw new NotDone('gone')
  return { mayBook: await mayBook(site, { sub: who.sub, roles, body }, 'Act') }
}

/** Do what a form with *Where is it?* asks for. Where the meeting can't be there, that is said at the question. */
export const atWhere = async <Done>(done: Promise<Done>): Promise<Done> => {
  try {
    return await done
  } catch (error) {
    if (error instanceof NotDone && (error.why === 'not-for-this' || error.why === 'nobody-to-open-it')) throw new NotTaken({ where: error.why })
    throw error
  }
}

/** What became of it: the page to go on to, or to stay; and what files that follow are for. */
export type Became = { to?: string; item?: string } | void

/** Do something that can take the notice of the meeting back, while that waits for its time. Where it did, whoever sends it goes on to the page where it is scheduled again. */
export const orToNotice = async ({ site, who }: Acting, code: string, change: () => Promise<Became>): Promise<Became> => {
  const before = await meetingAt(site.tenant, code)
  const became = await change()
  if (!before || !isWaiting(before) || !keeps(who, before)) return became
  const after = await meetingAt(site.tenant, code)
  return after?.state === 'planned' && !isWaiting(after) ? { to: `/${code}/notice` } : became
}

/** Do what a form on `page` asks for, and say what became of it. */
export const act = async (place: Place, page: string, form: FormData, what: (acting: Acting) => Promise<Became>): Promise<Answer> => {
  const stays = form.has(STAYS)
  const answer = (says: Answer): Answer => ({ ...says, at: Date.now(), ...(stays ? {} : { typed: typedIn(form) }) })
  const site = await siteOf(place.tenant)
  const session = await currentSession(site)
  if (!session || session.sub !== form.get(WHOSE)) {
    if (stays) return answer({ error: session ? 'someone-else' : 'signed-out' })
    return turnedAway(site, place, page)
  }
  let became: Became = undefined
  const pressed = pressedIn(form)
  try {
    const standing = await standingOf(site.tenant, session.sub)
    became = await what({ site, place, session, roles: standing.roles, who: await whoIs(site, standing), ...(pressed ? { pressed } : {}) })
  } catch (error) {
    const isNo = error instanceof NotTaken || error instanceof NotDone || error instanceof FileNotTaken
    // It was done by the same press, whose answer was lost: what would stand in its way now is what came of that.
    if (!isNo || !pressed || !(await wasDone(site.tenant, pressed))) {
      if (error instanceof NotTaken) return answer(error.says)
      if (error instanceof NotDone || error instanceof FileNotTaken) return answer({ error: error.why })
      throw error
    }
  }
  afterwards(site)
  revalidatePath(href('/', place), 'layout')
  const { to, item } = became ?? {}
  if (stays && item && form.has(FOLLOWS)) return { item, to, at: Date.now() }
  if (stays && (to === undefined || to === page)) return { done: true, at: Date.now() }
  redirect(href(to ?? page, place))
}
