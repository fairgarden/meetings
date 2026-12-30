# METADATA
# title: "Regular meetings"
# description: "Everybody knows when the next one is."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["regular-meetings"]

import rego.v1

# METADATA
# title: "Regular meetings"
# description: >-
#   The members meet on the second Tuesday of every month, at 7 p.m.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "meetings.fairgarden.org/policies/when-the-members-meet"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   The members meet on the second Tuesday of every month, at 7 p.m.
statement := said.description if said := rego.metadata.rule()

terms := {"often": "monthly", "week": "second", "day": "tuesday", "starts": "19:00", "ends": "21:00"}
