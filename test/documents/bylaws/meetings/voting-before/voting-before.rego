# METADATA
# title: "Voting before a meeting"
# description: "Whoever can't come has a say in who is elected."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["voting-before"]

import rego.v1

# METADATA
# title: "Voting before a meeting"
# description: >-
#   A member who can't come may vote in an election before the meeting, and on
#   nothing else.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/absentee-voting"
decision := {"allow": allow, "reasons": reasons, "missing": missing}

default allow := false

allow if input.facts.matter == "election"

default reasons := {}

reasons := {"matter": "Only in an election can somebody vote before the meeting."} if {
	input.facts.matter != "election"
}

# The facts it was not told.
missing := [fact | some fact in ["matter"]; not fact in object.keys(input.facts)]
