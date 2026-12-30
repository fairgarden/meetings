import { MEMBERSHIP } from './bodies.ts'
import { askForRoster, type Attendee } from './meetings.ts'
import type { Site } from './site.ts'

/**
 * Somebody who is named: in a motion that is about them, or for what somebody
 * is given to do. It can be anybody who is a member, invited or not.
 */

export type Named = Pick<Attendee, 'account' | 'name'>

/** Everybody who can be: whoever was invited, by the name they have there, and every other member. Only the first where nobody can be asked who the members are. */
export const peopleToName = async (site: Site, attendees: readonly Named[]): Promise<Named[]> => {
  const members = (await askForRoster(site, MEMBERSHIP))?.people ?? []
  const invited = attendees.filter(({ name }) => name !== null).map(({ account, name }) => ({ account, name }))
  return [...invited, ...members.flatMap(({ account, name }) => (name !== null && !invited.some((one) => one.account === account) ? [{ account, name }] : []))]
}
/** Their names, in the order of the alphabet, to pick from. */
export const namesOfThose = (people: readonly Named[], locale: string): string[] => [...new Set(people.flatMap(({ account, name }) => (account !== null && name !== null ? [name] : [])))].sort((one, other) => one.localeCompare(other, locale))

const same = (one: string, other: string) => one.localeCompare(other, undefined, { sensitivity: 'base' }) === 0
/** Whoever is called that. Of two with one name nobody knows which. */
export const personCalled = (people: readonly Named[], typed: string): { account: string; name: string } | 'not-person' | 'two-people' => {
  const found = people.flatMap(({ account, name }) => (account !== null && name !== null && same(name, typed) ? [{ account, name }] : []))
  return found.length > 1 ? 'two-people' : (found[0] ?? 'not-person')
}
