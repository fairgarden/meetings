import { holdersNow } from '../ballots/serving.ts'
import { isSameName } from '../bodies.ts'
import { changeableAt } from '../item-forms.ts'
import type { Held } from '../live/held.ts'
import { heldAt } from '../live/holding.ts'
import type { Site } from '../site.ts'
import { meetingWith } from './carrying.ts'
import type { Doer } from './kinds.ts'
import { nameOfDoer } from './words.ts'

/** Whose something can be to do by hand: whoever has a position, a committee, or somebody who was invited to the meeting that decided it. */
export const doersFor = async (site: Site, { attendees }: Pick<Held, 'attendees'>): Promise<Doer[]> => {
  const [{ positions, committees }, holders] = await Promise.all([changeableAt(site), holdersNow(site)])
  const called = [...positions, ...(holders ?? []).map(({ position }) => position)].map(({ title }) => title)
  return [
    ...called.filter((title, nth) => called.findIndex((one) => isSameName(one, title)) === nth).map((position): Doer => ({ position })),
    ...committees.map(({ id, name }): Doer => ({ committee: { id, title: name } })),
    ...attendees.flatMap(({ account, name }): Doer[] => (account && name ? [{ person: account, name }] : [])),
  ]
}

/** The one that is called what somebody picked. */
export const doerCalled = async (site: Site, item: string, said: string | null): Promise<Doer | undefined> => {
  if (!said) return undefined
  const code = await meetingWith(site.tenant, item)
  const held = code ? await heldAt(site.tenant, code) : undefined
  return held && (await doersFor(site, held)).find((doer) => isSameName(nameOfDoer(doer), said))
}
