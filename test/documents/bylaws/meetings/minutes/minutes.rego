# METADATA
# title: "Minutes"
# description: "Everybody can read what was decided while they still remember it."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.minutes

import rego.v1

# METADATA
# title: "Minutes"
# description: >-
#   Everybody is sent a draft of the minutes within 14 days of the meeting.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "meetings.fairgarden.org/policies/minutes"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   Everybody is sent a draft of the minutes within 14 days of the meeting.
statement := said.description if said := rego.metadata.rule()

terms := {"draft-due": 14, "remind": 3, "list-names": false}
