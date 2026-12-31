/**
 * What this service asks of the organization's documents, each question by the
 * standard that a policy there answers. Everything goes by this list: what may
 * be asked at all (`askRules` in `policy.ts` takes no other name), what a
 * delivered policy has to have in it (`policy-deliveries.ts`), and what the
 * page of an organization's rules is about. Another question is added here,
 * and nowhere else.
 */

const meetings = <Name extends string>(name: Name) => `meetings.fairgarden.org/policies/${name}` as const
const authorities = <Name extends string>(name: Name) => `authorities.fairgarden.org/policies/${name}` as const
const membership = <Name extends string>(name: Name) => `membership.fairgarden.org/policies/${name}` as const

/** Everything this service may ask, by the name it goes by here. */
export const STANDARDS = {
  'when-the-members-meet': meetings('when-the-members-meet'),
  'when-the-board-meets': meetings('when-the-board-meets'),
  notice: meetings('notice'),
  'board-notice': meetings('board-notice'),
  agenda: meetings('agenda'),
  'order-of-business': meetings('order-of-business'),
  // What the documents make of who is there, and of a vote, put together from all that they say of it.
  'enough-there': meetings('enough-there'),
  'enough-votes': meetings('enough-votes'),
  // The rules on that one by one, for a site whose procedure doesn't answer those two yet.
  quorum: meetings('quorum'),
  'board-quorum': meetings('board-quorum'),
  deciding: meetings('deciding'),
  'board-decisions': meetings('board-decisions'),
  supermajority: meetings('supermajority'),
  elections: meetings('elections'),
  'holding-elections': meetings('holding-elections'),
  'remote-participation': meetings('remote-participation'),
  'meeting-from-elsewhere': meetings('meeting-from-elsewhere'),
  // Which book a group goes by is a matter for all it does, so procedure has it.
  'rules-of-order': 'procedure.fairgarden.org/policies/parliamentary-authority',
  'chair-votes': meetings('chair-votes'),
  voting: membership('voting'),
  'holding-office': membership('holding-office'),
  directorship: membership('directorship'),
  'filling-an-office': membership('filling-an-office'),
  minutes: meetings('minutes'),
  'next-agenda': meetings('next-agenda'),
  'recurring-business': meetings('recurring-business'),
  'absentee-voting': meetings('absentee-voting'),
  'ordering-the-agenda': meetings('ordering-the-agenda'),
  'place-keepers': meetings('place-keepers'),
  'booking-the-place': meetings('booking-the-place'),
  seats: authorities('seats'),
  bodies: authorities('bodies'),
  positions: authorities('positions'),
  // What a motion is about: money, a project, an event. Which of them the group decides itself is in the domain each is of.
  'spending-approval': 'finances.fairgarden.org/policies/spending-approval',
  proposals: 'projects.fairgarden.org/policies/proposals',
  'project-approval': 'projects.fairgarden.org/policies/project-approval',
  'event-approval': 'events.fairgarden.org/policies/event-approval',
} as const
export type Question = keyof typeof STANDARDS

/** The package that answers a standard, by its path: `org/fairgarden/meetings/policies/notice`. */
export const packageOf = (standard: string): string => {
  const [domain, , name] = standard.split('/')
  return `org/fairgarden/${domain.split('.')[0]}/policies/${name}`
}

/** All of them. */
export const PACKAGES: readonly string[] = Object.values(STANDARDS).map(packageOf)
