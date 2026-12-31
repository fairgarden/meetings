import { readFileSync } from 'node:fs'
import { createPolicy, type Policy } from '@fairgarden/policy'
import type { Answer, askRules, FactsFor } from '@fairgarden/meetings/lib/policy'
import { STANDARDS, type Question } from '@fairgarden/meetings/lib/standards'
import { ANSWERS, DOCUMENTS, unpacked } from '../organizations/packed'

/** What real documents answer: those of the organizations in `test/organizations`, as procedure delivers them. */

/** What procedure itself makes of the votes and the bodies of each. */
export interface TheyMake {
  /** By how many are there: the fewest for it, with everybody else abstaining, and with everybody else against it. */
  first: [number | null, number | null][]
  /** The same of going back on something, where everybody was told; and where not. */
  again: [number | null, number | null][]
  untold: [number | null, number | null][]
  /** The fewest who have to be there of nine, five, and six. */
  board: number | null
  executive: number | null
  committee: number | null
}
export const THEY_MAKE = JSON.parse(readFileSync(ANSWERS, 'utf8')) as Record<string, TheyMake>
export const ORGANIZATIONS = Object.keys(THEY_MAKE)
/** Two more, that have no bylaws yet: a chapter of policies is all that the first has in force, and the second has nothing. */
export const BEFORE_BYLAWS = ['chapter-alone', 'nothing-yet'] as const
/** How many there are of each body. */
export const ENTIRE = { membership: 14, board: 9, executive: 5, committee: 6 } as const

const bundles = unpacked(readFileSync(DOCUMENTS))
type Asked = Record<Question, { input: { tenant: string; facts: object }; result: object }>
type Asking = Policy<Asked>
const policies = new Map<string, Asking>()
const policyOf = (name: string): Asking => {
  const known = policies.get(name)
  if (known) return known
  const source = bundles.get(name)
  if (!source) throw new Error(`There is no organization ${name}`)
  const policy = createPolicy<Asked>({
    name: 'fairgarden/meetings',
    standards: STANDARDS,
    source: { engine: 'bundle', source, allowUnsigned: true },
    builtIn: Object.fromEntries(Object.keys(STANDARDS).map((question) => [question, () => ({ answered: false })])) as Record<Question, () => object>,
  })
  policies.set(name, policy)
  return policy
}

/** In place of `askRules`: what the documents of this one say. */
export const theyAnswer = async <Of extends Question>(name: string, question: Of, facts: FactsFor<Of>): Promise<Answer<Of>> => {
  const said = (await policyOf(name).decide(question, { tenant: '11th.garden', facts })) as { answered?: boolean }
  return (said.answered === false ? { answered: false } : { answered: true, ...said }) as Answer<Of>
}

/** `askRules` for whichever one the test is about; and where it is about none, as the app has it. */
export const askingOf =
  (which: () => string | undefined, otherwise: typeof askRules): typeof askRules =>
  async (site, question, facts, how) => {
    const name = which()
    return name === undefined ? otherwise(site, question, facts, how) : theyAnswer(name, question, facts)
  }
