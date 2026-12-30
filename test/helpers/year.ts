import type { YearLine } from '@fairgarden/meetings/lib/year/business'

/**
 * A garden's year, as its documents have it: the members meet from March to
 * October, and what can't wait for them is the executive committee's in
 * between. In the terms that Procedure answers with.
 */

export const SEASON = ['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october'] as const
export const MEETS = { often: 'monthly', week: 'second', day: 'monday', starts: '18:30', ends: '19:30', months: SEASON } as const

const policy = { id: 'the-gardens-year', title: 'The garden’s year', path: '/policies/the-gardens-year' }
const every = { every: 1, unit: 'year' }
const line = (id: string, title: string, as: YearLine['as'], months: string[], more: object = {}) => ({ routine: id, id, title, as, ...every, months, policy, ...more })
const work = (id: string, title: string, months: string[], more: object = {}) => line(id, title, 'task', months, { to: 'committee:compost', ...more })

/** What the members have. */
export const MEMBERS_YEAR = [
  line('budget', 'The annual budget', 'motion', ['march'], { from: 'position:treasurer', motion: 'That the annual budget be adopted as presented.' }),
  work('plant-order', 'Ordering the plants', ['march']),
  line('spring-planting', 'The spring planting', 'motion', ['april']),
  line('spring-projects', 'The spring projects', 'motion', ['april'], { from: 'committee:tool' }),
  work('shed', 'Cleaning the shed', ['april']),
  work('planting', 'Planting the beds', ['may']),
  line('money', 'The treasurer’s report', 'report', ['may', 'august'], { from: 'position:treasurer' }),
  line('nominations', 'Nominations for the officers', 'nominations', ['september']),
  line('fall-projects', 'The fall projects', 'motion', ['september'], { from: 'committee:tool' }),
  line('officers', 'The election of the officers', 'election', ['october']),
  line('photo', 'The group photo', 'discussion', ['october']),
  work('plants-in', 'Bringing the potted plants in', ['november']),
  work('decorations', 'Putting up the decorations', ['november'], { to: 'committee:tool' }),
  work('roof', 'Cleaning the shed roof', ['december']),
  work('leaves', 'Raking the leaves', ['january']),
  work('grapevines', 'Trimming back the grapevines', ['february']),
]
/** What the executive committee has while they don't meet. */
export const EXECUTIVE_YEAR = [line('money', 'The treasurer’s report', 'report', ['november', 'february'], { id: 'money-between', from: 'position:treasurer', for: 'membership' })]
/** What a committee does by itself, with nobody voting on it. */
export const COMPOST_YEAR = [work('hydrant', 'Asking for the hydrant permit', ['march'], { standing: true })]

/** As the question is answered for a body; nothing for one that the documents don't have. */
export const yearFor = (body: unknown): { body: unknown; known: boolean; business: object[] } | undefined => {
  const business = { membership: MEMBERS_YEAR, executive: EXECUTIVE_YEAR, 'committee:compost': COMPOST_YEAR, 'committee:tool': [] }[String(body)]
  return business && { body, known: body === 'membership', business }
}
