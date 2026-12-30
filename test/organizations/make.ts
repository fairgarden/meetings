import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildBundle, rebuild } from '@fairgarden/policy/build'
import { PACKAGES } from '../../lib/standards.ts'
import { ANSWERS, DOCUMENTS, packed } from './packed.ts'

/**
 * The organizations that the tests go by: the documents of each are what
 * procedure writes from the answers to its own questions, and are compiled as
 * procedure delivers them, with what this service asks. Beside them is what
 * procedure itself makes of a number of votes by the same documents, so that
 * the two never say another thing of one vote.
 *
 *     node test/organizations/make.ts <folder of procedure>
 *
 * It is run again when procedure answers more, or this service asks more. The
 * folder is only read.
 */

const [procedure] = process.argv.slice(2)
if (!procedure) throw new Error('Say which folder procedure is in.')
const from = (file: string) => import(pathToFileURL(path.resolve(procedure, file)).href)

type Given = Record<string, unknown>
interface Question {
  id: string
  kind: string
  value: unknown
}
interface Term {
  id: string
  value: unknown
}
type Handbook = { policies: Record<string, { terms?: Term[] }>; pnp: { chapters: object[] } }

const [{ buildBasic }, { BASICS }, { formFor, questionsIn }, { FIRST_QUESTIONS, writeFirst }, { folderOf }, { emptyHandbook }, { readAnswers }, { addStarter, STARTERS }, { decidedBy, tooFewOf }, { createCommittee }] = await Promise.all(
  ['basics', 'basics/index', 'checklist', 'first', 'folder', 'model', 'questions', 'starters', 'deciding', 'committee-list'].map((name) => from(`lib/handbook/${name}.ts`))
)

/** What somebody answered: as it is filled in already, but for these. */
const answers = (questions: readonly Question[], given: Given = {}) =>
  readAnswers(questions, (id: string) => {
    if (Object.hasOwn(given, id)) return given[id]
    const question = questions.find((one) => one.id === id)
    return question?.kind === 'number' ? String(question.value) : question?.value
  })
const first = (given: Given = {}): Handbook => {
  const handbook = emptyHandbook()
  writeFirst(handbook, answers(FIRST_QUESTIONS, { name: 'Maple Street Community Garden', purpose: 'To look after a garden', ...given }))
  return handbook
}
const basic = (handbook: Handbook, id: string, given: Given = {}): Handbook => {
  const part = BASICS.find((one: { id: string }) => one.id === id)
  buildBasic(handbook, part, answers(part.questions, given))
  return handbook
}
const starter = (handbook: Handbook, id: string, given: Given = {}): Handbook => {
  const form = formFor(STARTERS.find((one: { id: string }) => one.id === id))
  if (form) form.build(handbook, answers(questionsIn(handbook, form), given))
  else addStarter(handbook, id)
  return handbook
}
const quorum = (handbook: Handbook, policy: string): Handbook => {
  handbook.policies[policy].terms!.find(({ id }) => id === 'quorum')!.value = { numerator: 1, denominator: 3, atLeast: true }
  return handbook
}

/** The members remove a director only by the votes of more than half of everybody who is one, with a vote or without, and once everybody has had the reasons. */
const removing = (handbook: Handbook): Handbook => {
  const id = 'removing-a-director'
  const most = { fact: 'votes-for', compare: 'more-than', to: { share: { numerator: 1, denominator: 2, of: 'all-members' } } }
  handbook.policies[id] = {
    id,
    title: 'Removing a director',
    topic: 'officers',
    kind: 'permission',
    purpose: 'So that everybody knows why.',
    subject: 'The members',
    action: 'remove a director',
    standard: 'membership.fairgarden.org/policies/removal-by-members',
    facts: [
      { id: 'votes-for', type: 'number', label: 'the number of votes for it' },
      { id: 'all-members', type: 'number', label: 'the number of all members' },
      { id: 'notice-given', type: 'yes-no', label: 'everybody had the reasons in writing first', negative: 'they did not' },
    ],
    requirements: [
      { id: 'most', condition: { match: 'all', tests: [most] }, reason: 'More than half of all members have to vote for it.' },
      { id: 'reasons', condition: { match: 'all', tests: [{ fact: 'notice-given', is: true }] }, reason: 'Everybody has the reasons in writing first.' },
    ],
    examples: [],
  } as Handbook['policies'][string]
  handbook.pnp.chapters.push({ id, title: 'Removing a director', procedures: [], policies: [id], adoptedBy: 'membership' })
  return handbook
}

const ORGANIZATIONS: Record<string, () => Handbook> = {
  usual: () => first(),
  third: () => first({ quorum: 'third' }),
  // Half of the executive committee has to be there too.
  committee: () => basic(first(), 'deciding', { rule: 'committee' }),
  'three-quarters': () => basic(first(), 'deciding', { rule: 'own', 'own-quorum': 'third', 'own-votes': 'three-quarters' }),
  'no-quorum': () => basic(first(), 'deciding', { rule: 'own', 'own-quorum': 'none', 'own-votes': 'two-thirds' }),
  same: () => basic(first(), 'deciding', { rule: 'majority', 'going-back': 'same' }),
  // The members only elect, and a board decides the rest.
  elect: () => quorum(first({ votes: 'elect' }), 'acting-between-meetings'),
  // Its directors are none of the officers, so the documents have how many seats those are.
  removing: () => removing(basic(first({ votes: 'elect' }), 'leading', { leads: 'board', 'officers-direct': 'no' })),
  board: () => first({ votes: 'board' }),
  committees: () => quorum(quorum(basic(first(), 'committees'), 'what-committees-decide'), 'acting-between-meetings'),
  executive: () => starter(first(), 'executive-body'),
  terms: () => basic(basic(first(), 'electing', { 'member-for': '6' }), 'officers', { 'in-a-row': '1' }),
  cause: () => basic(first(), 'officers', { successors: 'and' }),
  ends: () => starter(first(), 'membership-ends'),
  'in-person': () => basic(first(), 'from-elsewhere', { members: 'in-person', bodies: 'online', email: 'post' }),
  joining: () => basic(first(), 'from-elsewhere', { members: 'joining' }),
  bylaws: () => first({ 'change-votes': 'three-quarters' }),
}
/** Those that have no bylaws in force yet, and vote on their first: one that has a chapter of its policies, and one that has nothing. */
const BEFORE_BYLAWS: Record<string, () => Handbook> = {
  'chapter-alone': () => {
    const handbook = emptyHandbook('Maple Street Community Garden')
    handbook.pnp.chapters.push({ id: 'tools', title: 'Tools', procedures: [], policies: [] })
    return handbook
  },
  'nothing-yet': () => emptyHandbook('Maple Street Community Garden'),
}

/** How many there are of each body. */
const ENTIRE = { membership: 14, board: 9, executive: 5, 'committee:grounds-committee': 6 } as const
type Smaller = Exclude<keyof typeof ENTIRE, 'membership'>
const upTo = (many: number) => Array.from({ length: many }, (_, nth) => nth + 1)
/**
 * What procedure asks of a vote of the members, for each number of them who are
 * there: the fewest who have to be for it, where everybody else abstains, and
 * where everybody else is against it. Null where no vote would do.
 */
const leastOf = (handbook: Handbook, again: boolean, told: boolean): (number | null)[][] =>
  upTo(ENTIRE.membership).map((present) =>
    [false, true].map((isAgainst) => {
      const passes = upTo(present).map((inFavor) => {
        const against = isAgainst ? present - inFavor : 0
        return decidedBy(handbook, { inFavor, against, abstained: present - inFavor - against, entitled: ENTIRE.membership }, { again, told }).passed as boolean
      })
      const least = passes.indexOf(true)
      if (least >= 0 && passes.indexOf(false, least) >= 0) throw new Error('More votes for it are fewer than enough.')
      return least < 0 ? null : least + 1
    })
  )
/** The fewest of a body who have to be there. */
const fewestOf = (handbook: Handbook, body: Smaller) => upTo(ENTIRE[body]).find((present) => tooFewOf(handbook, body, { inFavor: present, against: 0, abstained: 0, entitled: ENTIRE[body] }).length === 0) ?? null

const documents = new Map<string, Uint8Array>()
const said: Record<string, unknown> = {}
for (const [name, make] of Object.entries({ ...ORGANIZATIONS, ...BEFORE_BYLAWS })) {
  const handbook = make()
  const isInForce = name in ORGANIZATIONS
  if (isInForce) createCommittee(handbook, 'Grounds Committee')
  const root = mkdtempSync(path.join(tmpdir(), 'fg-meetings-organization-'))
  try {
    for (const [file, text] of folderOf(handbook) as Iterable<[string, string]>) {
      const at = path.join(root, 'policies', file)
      mkdirSync(path.dirname(at), { recursive: true })
      writeFileSync(at, text)
    }
    const { archive } = await buildBundle({
      layers: [
        { role: 'base', path: 'procedure', dir: path.resolve(procedure, 'policies') },
        { role: 'organization', path: 'policies', dir: path.join(root, 'policies') },
      ],
      out: path.join(root, 'policies.tar.gz'),
      revision: name,
    })
    const built = await rebuild({ from: archive, change: (sources) => sources })
    documents.set(name, await built.minified(PACKAGES))
    built.close()
    if (isInForce) said[name] = { first: leastOf(handbook, false, true), again: leastOf(handbook, true, true), untold: leastOf(handbook, true, false), board: fewestOf(handbook, 'board'), executive: fewestOf(handbook, 'executive'), committee: fewestOf(handbook, 'committee:grounds-committee') }
    console.log(name)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
writeFileSync(DOCUMENTS, packed(documents))
writeFileSync(ANSWERS, `{\n${Object.entries(said).map(([name, its]) => `  ${JSON.stringify(name)}: ${JSON.stringify(its)}`).join(',\n')}\n}\n`)
