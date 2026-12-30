# METADATA
# title: "Quorum"
# description: "No few decide for everybody."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.quorum

import rego.v1

# METADATA
# title: "Quorum"
# description: >-
#   A third of the voting members have to be in the room.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/quorum"
decision := {"allow": allow, "missing": missing}

default allow := false

allow if {
	count(missing) == 0
	input.facts["members-present"] * 3 >= input.facts["voting-members"]
}

# The facts it was not told.
missing := [fact |
	some fact in ["members-present", "voting-members"]
	not fact in object.keys(input.facts)
]
