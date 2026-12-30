# METADATA
# title: "Positions"
# description: "Everybody knows who is chosen, and by whom."
# related_resources:
#   - ref: "file://./page.md"
#     description: "The words it is read from, as adopted: binding"
package handbook["maple-street-community-garden"].policies.positions

import rego.v1

# METADATA
# title: "Positions"
# description: >-
#   The members elect a President, a Secretary, a Treasurer and two Directors.
#   The board appoints a Compost Manager.
# entrypoint: true
# custom:
#   kind: statement
#   standard: "authorities.fairgarden.org/policies/positions"
decision := {"statement": statement, "terms": terms}

# What it says, in words.
# METADATA
# description: >-
#   The members elect a President, a Secretary, a Treasurer and two Directors.
#   The board appoints a Compost Manager.
statement := said.description if said := rego.metadata.rule()

terms := {"positions": [
	{"id": "president", "title": "President", "elected": true, "on": "executive", "term": 1, "seats": 1},
	{"id": "secretary", "title": "Secretary", "elected": true, "on": "executive", "term": 1, "seats": 1},
	{"id": "treasurer", "title": "Treasurer", "elected": true, "on": "executive", "term": 1, "seats": 1},
	{"id": "director", "title": "Director", "elected": true, "on": "board", "term": 1, "seats": 2},
	{"id": "compost-manager", "title": "Compost Manager", "elected": false},
]}
