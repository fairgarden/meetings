# METADATA
# title: "Order of business"
# description: "Nobody has to ask what comes next."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies["order-of-business"]

import rego.v1

# METADATA
# title: "Order of business"
# description: >-
#   The minutes, reports, unfinished business, and new business, in that order.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "meetings.fairgarden.org/policies/order-of-business"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   The minutes, reports, unfinished business, and new business, in that order.
statement := said.description if said := rego.metadata.rule()

terms := {"order": ["Approval of the minutes", "Reports", "Unfinished business", "New business"]}
