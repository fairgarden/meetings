# METADATA
# title: "A project's proposal"
# description: "Everybody knows what they say yes to."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.proposals

import rego.v1

# METADATA
# title: "A project's proposal"
# description: >-
#   It says what, where, for how much, when, and who looks after it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "projects.fairgarden.org/policies/proposals"
decision := {"allow": allow, "reasons": reasons, "missing": missing}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

reasons["answers-description"] := "It says what is to be done." if {
	count(missing) == 0
	not input.facts["answers-description"]
}

reasons["answers-sketch"] := "It has a sketch of where it goes." if {
	count(missing) == 0
	not input.facts["answers-sketch"]
}

reasons["answers-funding"] := "It says what it costs, and where that comes from." if {
	count(missing) == 0
	not input.facts["answers-funding"]
}

reasons["answers-maintenance"] := "It says who looks after it later." if {
	count(missing) == 0
	not input.facts["answers-maintenance"]
}

reasons["answers-timeline"] := "It says when it starts and when it is done." if {
	count(missing) == 0
	not input.facts["answers-timeline"]
}

needed := [
	"answers-description",
	"answers-sketch",
	"answers-funding",
	"answers-maintenance",
	"answers-timeline",
]

# The facts it was not told.
missing := [fact | some fact in needed; not fact in object.keys(input.facts)]
