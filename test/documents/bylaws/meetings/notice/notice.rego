# METADATA
# title: "Notice of a meeting"
# description: "Nobody hears of a meeting too late to come."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.notice

import rego.v1

# METADATA
# title: "Notice of a meeting"
# description: >-
#   Everybody who may vote is told of a meeting 10 days before it.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "meetings.fairgarden.org/policies/notice"
decision := {"allow": allow, "reasons": reasons, "missing": missing}

default allow := false

allow if {
	count(missing) == 0
	input.facts["notice-days"] >= 10
}

default reasons := {}

reasons := {"notice-days": "Everybody has to be told 10 days before."} if {
	input.facts["notice-days"] < 10
}

# The facts it was not told.
missing := [fact | some fact in ["notice-days"]; not fact in object.keys(input.facts)]
