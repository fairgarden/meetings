# METADATA
# title: "Who meets"
# description: "Everybody knows which groups there are, and when each of them meets."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.bodies

import rego.v1

# METADATA
# title: "Who meets"
# description: >-
#   The members, the executive committee, the Tool Committee, and the Compost
#   Committee. The Tool Committee meets on the first Monday of each month.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "authorities.fairgarden.org/policies/bodies"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   The members, the executive committee, the Tool Committee, and the Compost
#   Committee. The Tool Committee meets on the first Monday of each month.
statement := said.description if said := rego.metadata.rule()

terms := {"bodies": [
	{"id": "membership"},
	{"id": "executive"},
	{
		"id": "committee:tool", "name": "Tool Committee", "joining": "open",
		"meets": {"often": "monthly", "week": "first", "day": "monday", "starts": "18:30", "ends": "19:30"},
	},
	{"id": "committee:compost", "name": "Compost Committee", "joining": "appointed"},
]}
