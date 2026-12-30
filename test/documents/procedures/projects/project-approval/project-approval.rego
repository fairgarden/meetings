# METADATA
# title: "Taking on a project"
# description: "No project is left half done."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["project-approval"]

import rego.v1

# METADATA
# title: "Taking on a project"
# description: >-
#   With a complete proposal, somebody to look after it, and a vote.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "projects.fairgarden.org/policies/project-approval"
decision := {"allow": allow, "reasons": reasons, "missing": missing}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

reasons["proposal-complete"] := "Its proposal is complete." if {
	count(missing) == 0
	not input.facts["proposal-complete"]
}

reasons["steward-named"] := "Somebody has agreed to look after it." if {
	count(missing) == 0
	not input.facts["steward-named"]
}

reasons["project-approved"] := "The members have approved it at a meeting." if {
	count(missing) == 0
	not input.facts["project-approved"]
}

needed := [
	"proposal-complete",
	"steward-named",
	"project-approved",
]

# The facts it was not told.
missing := [fact | some fact in needed; not fact in object.keys(input.facts)]
