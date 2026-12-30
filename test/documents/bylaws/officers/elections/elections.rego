# METADATA
# title: "Elections"
# description: "Everybody knows for how long somebody is elected, and from when."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.elections

import rego.v1

# METADATA
# title: "Elections"
# description: >-
#   Whoever is elected serves for one year, from when the meeting is over.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "meetings.fairgarden.org/policies/holding-elections"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   Whoever is elected serves for one year, from when the meeting is over.
statement := said.description if said := rego.metadata.rule()

terms := {"term": 1, "begins": "close"}
