import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

/**
 * Three policies more than `test/documents` has. One is what a change to the
 * bylaws takes here, which is more than the book has, and what it takes to
 * remove somebody from an office, which goes by how many members there are in
 * all. It is in the place of procedure's own (`enough-votes`), and answers as
 * that does: of anything else a vote is about, that the documents don't say.
 * Of one that goes back on something decided it asks for what no meeting can
 * tell it, as a rule can that somebody wrote by hand. The second says how many
 * of the board have to be there, whether or not so many are on it: with all
 * four that is no more than the book has. The third is about the executive
 * committee alone (`enough-there`), and asks for what nobody can tell it
 * either. What real documents answer is in `test/organizations`.
 */

export const RULE = 'A change to these bylaws takes three-quarters of the votes cast.'
export const MOST_OF_ALL = 'More than half of all members have to vote for it.'
export const THREE = 'Three members of the board are a quorum.'
/** What two of them ask for, by a name that no page has words for. */
const UNKNOWN = 'money-in-the-budget'

/** Write it down with the others, before they are built. */
export const writeVotes = (documents: string): void => {
  const manifest = path.join(documents, '.manifest')
  const { roots, ...rest } = JSON.parse(readFileSync(manifest, 'utf8')) as { roots: string[] }
  writeFileSync(manifest, JSON.stringify({ ...rest, roots: [...roots, 'org/fairgarden/meetings/policies/enough-votes', 'org/fairgarden/meetings/policies/board-quorum', 'org/fairgarden/meetings/policies/enough-there'] }))
  writeFileSync(
    path.join(documents, 'board-quorum.rego'),
    `# METADATA
# title: "The quorum of the board"
# description: "The board decides nothing by itself where few of it are there."
package org.fairgarden.meetings.policies["board-quorum"]

import rego.v1

# METADATA
# title: "The quorum of the board"
# description: >-
#   ${THREE}
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/board-quorum"
decision := {"allow": count(reasons) == 0, "reasons": reasons, "missing": missing}

# The facts it was not told.
missing := [fact |
	some fact in ["present", "entire-body"]
	not fact in object.keys(input.facts)
]

reasons["board-quorum/three"] := "${THREE}" if input.facts.present < 3
`
  )
  // Of any other body it says nothing, and doesn't say that it does: they are asked about as before.
  writeFileSync(
    path.join(documents, 'enough-there.rego'),
    `# METADATA
# title: "Whether enough are there"
# description: "The executive committee meets as long as there is money for it."
package org.fairgarden.meetings.policies["enough-there"]

import rego.v1

# METADATA
# title: "Whether enough are there"
# description: >-
#   The executive committee meets as long as there is money for it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/enough-there"
decision := {"allow": false, "missing": missing} if {
	input.facts.body == "executive"
	count(missing) > 0
} else := {"allow": true} if {
	input.facts.body == "executive"
}

# The facts it was not told.
missing := [fact |
	some fact in ["present", "${UNKNOWN}"]
	not fact in object.keys(input.facts)
]
`
  )
  writeFileSync(
    path.join(documents, 'enough-votes.rego'),
    `# METADATA
# title: "Whether a vote is enough"
# description: "The bylaws aren't changed by a few."
package org.fairgarden.meetings.policies["enough-votes"]

import rego.v1

# METADATA
# title: "Whether a vote is enough"
# description: >-
#   ${RULE}
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/enough-votes"
decision := {"allow": false, "missing": missing} if {
	count(missing) > 0
} else := {"allow": count(reasons) == 0, "reasons": reasons, "missing": [], "also": {"unmet": {}, "unsaid": {}}, "silent": silent} if {
	some matter in input.facts.matters
	matter in ours
}

ours := ["bylaws", "removing-an-officer"]

# The facts it was not told.
missing := [fact |
	some fact in array.concat(["body", "present", "entire-body", "matters", "votes-for", "votes-against"], array.concat(of_removing, of_going_back))
	not fact in object.keys(input.facts)
]

of_removing := ["all-members" | "removing-an-officer" in input.facts.matters]

of_going_back := ["${UNKNOWN}" | "again" in input.facts.matters]

silent := [matter |
	some matter in input.facts.matters
	not matter in ours
]

reasons["removing-an-officer/most"] := "${MOST_OF_ALL}" if {
	"removing-an-officer" in input.facts.matters
	input.facts["votes-for"] * 2 <= input.facts["all-members"]
}

reasons["amending-the-bylaws/votes"] := "${RULE}" if {
	"bylaws" in input.facts.matters
	input.facts["votes-for"] * 4 < (input.facts["votes-for"] + input.facts["votes-against"]) * 3
}

reasons["not-more-for"] := "There are not more votes for it than against it." if {
	input.facts["votes-for"] <= input.facts["votes-against"]
}
`
  )
}
