# METADATA
# title: "Who approves spending"
# description: "Nobody spends much of the garden's money alone."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["spending-approval"]

import rego.v1

# METADATA
# title: "Who approves spending"
# description: >-
#   The treasurer up to $250 in the budget, and else the members.
# entrypoint: true
# custom:
#   kind: choice
#   standard: "finances.fairgarden.org/policies/spending-approval"
decision := {"outcome": outcome, "label": label, "missing": missing}

default outcome := null

outcome := "chair" if {
	count(missing) == 0
	input.facts.emergency
}

outcome := "treasurer" if {
	count(missing) == 0
	not input.facts.emergency
	within
}

outcome := "members" if {
	count(missing) == 0
	not input.facts.emergency
	not within
}

within if {
	input.facts["expense-cost"] <= 250
	input.facts["in-budget"]
}

default label := ""

label := {"chair": "the chair", "treasurer": "the treasurer", "members": "the members at a meeting"}[outcome]

# The facts it was not told.
missing := [fact | some fact in ["expense-cost", "in-budget", "emergency"]; not fact in object.keys(input.facts)]
