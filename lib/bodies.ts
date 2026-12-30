import { z } from 'zod'
import type { Standing } from './people.ts'
import { askRules } from './policy.ts'
import { RegularTerms } from './regular.ts'
import type { Site } from './site.ts'
import type { Regular } from './times.ts'

/**
 * Who meets: which bodies somebody sits on, which they chair, and whose
 * minutes they keep.
 *
 * All of it comes from the roles the members service says somebody has, and
 * what a role is on is for the organization's documents to say: they are asked
 * `authorities.fairgarden.org/policies/seats`. Where no document answers that,
 * the roles are read by their names, as `seatsByName` does. Where the
 * documents could not be read, somebody is on the membership alone: nobody is
 * taken for the chair by a guess.
 */

/** Who meets, by the name procedure has for it. A committee goes by its id there, which is made from its name. */
export type BodyRef = 'membership' | 'board' | 'executive' | `committee:${string}`

export const MEMBERSHIP = 'membership' satisfies BodyRef
export const BOARD = 'board' satisfies BodyRef
export const EXECUTIVE = 'executive' satisfies BodyRef

const COMMITTEE = /^committee:[a-z][a-z0-9-]{0,59}$/
export const isBodyRef = (value: unknown): value is BodyRef => value === MEMBERSHIP || value === BOARD || value === EXECUTIVE || (typeof value === 'string' && COMMITTEE.test(value))

export interface Seats {
  /** Every body they are on. */
  bodies: BodyRef[]
  /** Those they preside over. */
  chairs: BodyRef[]
  /** Those whose minutes they keep. */
  keepsMinutes: BodyRef[]
  /** An officer reads what any body of the organization does. */
  officer: boolean
}

const NONE: Seats = { bodies: [], chairs: [], keepsMinutes: [], officer: false }
const OFFICERS = 'officers'

/** What the documents answer: each a list, in which whatever is no body is left out. */
const List = z.array(z.unknown()).catch([])
const SeatsTerms = z.object({ bodies: List, chairs: List, 'keeps-minutes': List })

const once = (refs: readonly unknown[]): BodyRef[] => [...new Set(refs.filter(isBodyRef))]

/** What somebody is on, as things are now. Nobody but a member is on anything. */
export const seatsOf = async (site: Site, { member, roles }: Pick<Standing, 'member' | 'roles'>): Promise<Seats> => {
  if (!member) return NONE
  const everybody: Seats = { ...NONE, bodies: [MEMBERSHIP] }
  if (roles.length === 0) return everybody
  const said = await askRules(site, 'seats', { roles }, { purpose: 'Show' })
  if (!said) return everybody
  if (!said.answered) {
    const committees = (await bodiesOf(site)).flatMap(({ ref, name }) => (ref.startsWith(OF_COMMITTEE) ? [{ id: ref.slice(OF_COMMITTEE.length), name: name ?? ref }] : []))
    const isThere = ({ id }: Committee) => committees.some((one) => bare(one.id) === bare(id))
    return seatsByName(roles, [...committees, ...committeesIn(roles).filter((one) => !isThere(one))])
  }
  const { data: terms } = SeatsTerms.safeParse(said.terms ?? {})
  if (!terms) return everybody
  const [chairs, keepsMinutes] = [once(terms.chairs), once(terms['keeps-minutes'])]
  return {
    // Whoever chairs a body, or writes down what it does, is at its meetings.
    bodies: once([MEMBERSHIP, ...terms.bodies, ...chairs, ...keepsMinutes]),
    chairs,
    keepsMinutes,
    officer: terms.bodies.includes(OFFICERS),
  }
}

/** Which of these positions make somebody one of those whom the documents ask for some of at a meeting: on the executive committee, where the members meet, and an officer at any other. Undefined of a committee, where they ask for none. */
export const sitsAt = async (site: Site, body: string, positions: readonly string[]): Promise<string[] | undefined> => {
  if (body.startsWith(OF_COMMITTEE)) return undefined
  const each = [...new Set(positions)]
  const seats = await Promise.all(each.map((role) => seatsOf(site, { member: true, roles: [role] })))
  return each.filter((_, nth) => (body === MEMBERSHIP ? seats[nth].bodies.includes(EXECUTIVE) : seats[nth].officer))
}

/*
 * By what the roles are called, for an organization whose documents don't say
 * it of a role: as the members service reads them (`lib/seats.ts` there), so
 * that the two never disagree about anybody. English names alone, and what the
 * documents call a committee in any language. "Secretary", "secretary" and "The
 * Secretary" are one, the Garden Committee is the committee called "Garden",
 * and the officers are the executive committee where nothing else is known.
 */

/** A name in small letters with a hyphen between two words, and no "the" before it. */
const nameOf = (words: string): string =>
  words
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
    .replace(/^the-(?=.)/, '')

/** Whether two names are of one position: "Vice President" and "the vice-president". */
export const isSameName = (one: string, other: string): boolean => nameOf(one) === nameOf(other)

/** The same for one of a thing as for several: the committee `tools` is the Tool Committee. */
const bare = (name: string): string => name.replace(/-committee$/, '').replace(/(?<=[a-z]{2}[^s])s$/, '')

const PRESIDES = ['president', 'co-president', 'chair', 'co-chair', 'chairperson', 'chairman', 'chairwoman']
const WRITES = ['secretary', 'co-secretary', 'recording-secretary']
const OFFICER = [...PRESIDES, ...WRITES, 'vice-president', 'vice-chair', 'vice-chairperson', 'corresponding-secretary', 'treasurer', 'co-treasurer', 'officer', OFFICERS]
const ON_EXECUTIVE = ['executive', 'executive-committee', 'executive-committee-member', 'executive-board']
const ON_BOARD = ['board', 'board-member', 'board-of-directors', 'member-of-the-board', 'director', 'trustee', 'board-of-trustees']

const HEAD = '(?:co-)?(?:head|chair|chairperson|chairman|chairwoman|lead|leader|coordinator|convener)'
const HEADS = [new RegExp(`^(.+)-${HEAD}$`), new RegExp(`^${HEAD}-of-(?:the-)?(.+)$`)]
/** Of a committee by that word alone: a membership secretary keeps the list of members, and no minutes. */
const KEEPS = [/^(.+-committee|board)-(?:recording-)?secretary$/, /^(?:recording-)?secretary-of-(?:the-)?(.+-committee|board)$/]
const MEMBER = [/^(.+-committee)-member$/, /^member-of-(?:the-)?(.+-committee)$/]
const PRESIDES_BOARD = /^(?:board-(?:president|chair\w*)|(?:president|chair\w*)-of-(?:the-)?board(?:-of-\w+)?)$/

const ofWhat = (role: string, ways: readonly RegExp[]): string[] => ways.flatMap((way) => way.exec(role)?.[1] ?? [])

/** Something somebody is of a committee, whatever that is: what comes after it is the committee. */
const OF_ONE = /^.+-of-(?:the-)?(.+-committee)$/

export interface Committee {
  /** What it goes by in a `BodyRef`, after `committee:`. */
  id: string
  name: string
}

/** The committees that somebody's roles speak of, where no document has a list of them: each by its name without that word. */
export const committeesIn = (roles: readonly string[]): Committee[] => {
  const found = new Map<string, Committee>()
  for (const role of roles.map(nameOf)) {
    const isOf = ofWhat(role, [...HEADS, ...KEEPS, ...MEMBER, OF_ONE])
    for (const name of isOf.length > 0 ? isOf : [role]) {
      if (!name.endsWith('-committee') || ON_EXECUTIVE.includes(name)) continue
      const id = bare(name).normalize('NFKD').replace(/\p{M}/gu, '')
      if (isBodyRef(`committee:${id}`)) found.set(id, { id, name })
    }
  }
  return [...found.values()]
}

/** Where somebody sits by the names of their roles, of the committees there are. */
export const seatsByName = (roles: readonly string[], committees: readonly Committee[] = committeesIn(roles)): Seats => {
  const names = [...new Set(roles.map(nameOf).filter(Boolean))]
  const has = (those: readonly string[]) => names.some((name) => those.includes(name))
  const [bodies, chairs, keepsMinutes] = [new Set<BodyRef>([MEMBERSHIP]), new Set<BodyRef>(), new Set<BodyRef>()]

  for (const { id, name } of committees) {
    const committee: BodyRef = `committee:${id}`
    const called = new Set([bare(id), bare(nameOf(name))])
    const isIt = (words: string) => called.has(bare(words))
    const isOne = (ways: readonly RegExp[]) => names.some((role) => ofWhat(role, ways).some(isIt))
    const [heads, keeps] = [isOne(HEADS), isOne(KEEPS)]
    if (heads) chairs.add(committee)
    if (keeps) keepsMinutes.add(committee)
    if (heads || keeps || isOne(MEMBER) || names.some(isIt)) bodies.add(committee)
  }

  const officer = has(OFFICER)
  const [isBoardsChair, isBoardsSecretary] = [names.some((role) => PRESIDES_BOARD.test(role)), names.some((role) => ofWhat(role, KEEPS).includes('board'))]
  if (officer || has(ON_EXECUTIVE)) bodies.add(EXECUTIVE)
  if (has(ON_BOARD) || isBoardsChair || isBoardsSecretary) bodies.add(BOARD)
  // The president and the secretary are that to the members as well as to the officers; and to a board that they are on.
  const whole = ([MEMBERSHIP, EXECUTIVE, BOARD] as const).filter((body) => body !== BOARD || bodies.has(BOARD))
  if (has(PRESIDES)) for (const body of whole) chairs.add(body)
  if (has(WRITES)) for (const body of whole) keepsMinutes.add(body)
  if (isBoardsChair) chairs.add(BOARD)
  if (isBoardsSecretary) keepsMinutes.add(BOARD)
  return { bodies: [...bodies], chairs: [...chairs], keepsMinutes: [...keepsMinutes], officer }
}

const OF_COMMITTEE = 'committee:'
/** Whether a body has committees to send work to. A committee has none of its own. */
export const sendsWork = (body: string): boolean => !body.startsWith(OF_COMMITTEE)
/** Whether two names are of one body: `committee:tool`, as it goes by without a document, is `committee:tools` of the documents that came later. */
export const isSameBody = (one: string, other: string): boolean =>
  one === other || (one.startsWith(OF_COMMITTEE) && other.startsWith(OF_COMMITTEE) && bare(one.slice(OF_COMMITTEE.length)) === bare(other.slice(OF_COMMITTEE.length)))
/** Whether a body is the committee that somebody wrote by its name. */
export const isCommitteeCalled = (ref: string, name: string): boolean => isSameBody(ref, `${OF_COMMITTEE}${nameOf(name)}`)
/** Which body it is that somebody wrote by its name, by the documents, or else as it goes by where they have no list of them. */
export const bodyCalled = (name: string, known: readonly Body[]): BodyRef => {
  const theirs = known.find((body) => body.name !== null && isSameName(body.name, name)) ?? known.find(({ ref }) => isCommitteeCalled(ref, name))
  if (theirs) return theirs.ref
  if (ON_EXECUTIVE.includes(nameOf(name))) return EXECUTIVE
  if (ON_BOARD.includes(nameOf(name))) return BOARD
  const id = bare(nameOf(name)).normalize('NFKD').replace(/[^a-z0-9-]/g, '').slice(0, 60)
  return isBodyRef(`${OF_COMMITTEE}${id}`) ? (`${OF_COMMITTEE}${id}` as BodyRef) : `${OF_COMMITTEE}unnamed`
}
/** Whether two names that somebody wrote are of one committee; nobody is nobody else. */
export const isOneCommittee = (one: string, other: string, known: readonly Body[]): boolean => one === other || (one !== '' && other !== '' && isSameBody(bodyCalled(one, known), bodyCalled(other, known)))
export const isAmong = (bodies: readonly string[], body: string): boolean => bodies.some((one) => isSameBody(one, body))

export interface Body {
  ref: BodyRef
  /** As the organization calls it; null for one of the three that are everywhere, which a page has words for. */
  name: string | null
  /** The day it meets by itself, where its documents have one. */
  meets?: Regular
}

const BodiesTerms = z.object({ bodies: z.array(z.object({ id: z.string(), name: z.string().trim().min(1).max(200).nullish().catch(null), meets: RegularTerms }).nullable().catch(null)).catch([]) })

/** Who meets in this organization, as its documents have it; nothing where they don't say, or could not be read. */
export const bodiesOf = async (site: Site): Promise<Body[]> => {
  const said = await askRules(site, 'bodies', {}, { purpose: 'Show' })
  if (!said?.answered) return []
  const { data } = BodiesTerms.safeParse(said.terms ?? {})
  return (data?.bodies ?? []).flatMap((body) => (body && isBodyRef(body.id) ? [{ ref: body.id, name: body.name ?? null, ...(body.meets && { meets: body.meets }) }] : []))
}

const SMALL = new Set(['and', 'of', 'the', 'for', 'a', 'an', 'in', 'on', 'to'])
/** What a committee is called that no document has a name for: "Compost and Soil Committee". */
const calledByItsId = (id: string): string =>
  [...id.replace(/-committee$/, '').split('-'), 'committee'].map((word, at) => (at > 0 && SMALL.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1))).join(' ')

/** What a body is called, by the organization's documents or else by its id. Null for one that a page has words for. */
export const nameOfBody = (ref: BodyRef, known: readonly Body[]): string | null =>
  known.find((body) => isSameBody(body.ref, ref))?.name ?? (ref.startsWith(OF_COMMITTEE) ? calledByItsId(ref.slice(OF_COMMITTEE.length)) : null)
