import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inDays } from './in-days.ts'

/**
 * One document more than `test/documents` has: what the board does in one month
 * of the year. That is always the one a hundred days from now, so that no other
 * test has a meeting of the board late enough for it.
 */

/** When the board meets for it. */
export const DAY = inDays(100)
export const MONTH = new Date(`${DAY}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })

export const POLICY = 'The board’s year'
export const [BUDGET, PROJECTS, INSURANCE] = ['The budget of the year', 'The projects of the year', 'The insurance of the garden']
const policy = { id: 'the-boards-year', title: POLICY, path: '/policies/the-boards-year' }
const once = (id: string, title: string, more: object) => ({ routine: id, id, title, as: 'motion', every: 1, unit: 'year', months: [MONTH.toLowerCase()], policy, ...more })
const YEAR = [
  once('budget', BUDGET, { from: 'position:treasurer', motion: 'That the budget of the year be adopted as presented.' }),
  // Whoever brings it says what there is to vote on.
  once('projects', PROJECTS, { from: 'position:treasurer' }),
  once('insurance', INSURANCE, { motion: 'That the insurance of the garden be renewed for a year.' }),
]

/** Write it down with the others, before they are built. */
export const writeYear = (documents: string): void => {
  const folder = path.join(documents, 'bylaws', 'meetings', 'the-boards-year')
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, 'page.md'), `# Section 1.7: ${POLICY}\n\n<!-- section: {id: "the-boards-year", policy: "the-boards-year"} -->\n\nWhat comes before the board every ${MONTH}.\n`)
  writeFileSync(
    path.join(folder, 'the-boards-year.rego'),
    `# METADATA
# title: "${POLICY}"
# description: "Nothing that comes up every year is forgotten."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["the-boards-year"]

import rego.v1

# METADATA
# title: "${POLICY}"
# description: >-
#   What comes before the board every ${MONTH}.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "meetings.fairgarden.org/policies/recurring-business"
decision := {"statement": statement, "terms": {"body": input.facts.body, "known": input.facts.body == "board", "business": business}}

# METADATA
# description: >-
#   What comes before the board every ${MONTH}.
statement := said.description if said := rego.metadata.rule()

default business := []

business := ${JSON.stringify(YEAR)} if input.facts.body == "board"
`,
  )
}
