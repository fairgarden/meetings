# METADATA
# title: "Holding an event"
# description: "The neighbors hear of it from us first."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["event-approval"]

import rego.v1

# METADATA
# title: "Holding an event"
# description: >-
#   30 days ahead, with somebody in charge, and its costs approved.
# entrypoint: true
# custom:
#   kind: permission
#   standard: "events.fairgarden.org/policies/event-approval"
decision := {"allow": allow, "reasons": reasons, "missing": missing}

default allow := false

allow if {
	count(missing) == 0
	count(reasons) == 0
}

reasons["discussed-at-meeting"] := "It is discussed at a meeting." if {
	count(missing) == 0
	not input.facts["discussed-at-meeting"]
}

reasons["days-until-event"] := "It is discussed at least 30 days before." if {
	count(missing) == 0
	not input.facts["days-until-event"] >= 30
}

reasons["person-in-charge"] := "Somebody is in charge of it." if {
	count(missing) == 0
	not input.facts["person-in-charge"]
}

reasons["costs-approved"] := "What it costs is approved." if {
	count(missing) == 0
	not input.facts["costs-approved"]
}

reasons["sound-permit"] := "There is a permit for loud music." if {
	count(missing) == 0
	not permitted
}

permitted if not input.facts["amplified-sound"]

permitted if input.facts["sound-permit"]

needed := [
	"discussed-at-meeting",
	"days-until-event",
	"person-in-charge",
	"costs-approved",
	"sound-permit",
	"amplified-sound",
]

# The facts it was not told.
missing := [fact | some fact in needed; not fact in object.keys(input.facts)]
