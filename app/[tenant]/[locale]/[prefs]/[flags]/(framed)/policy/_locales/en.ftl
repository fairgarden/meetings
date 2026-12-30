# The page with what the organization has decided about its meetings. The titles
# and the words of that are the organization's own, and are not here.

# Where its documents say nothing of meetings. What an ordinary meeting does by Robert's Rules is then what is done here.
nothing-said = Your organization’s documents say nothing about meetings yet, so meetings here go by Robert’s Rules of Order.
# A link, to the service the documents are written in.
read-documents = Read the organization’s documents

## When the rules cannot be shown

undisclosed = The rules are held elsewhere.
undisclosed-detail = A policy server makes these decisions, and it does not say what its rules are.
unavailable = The rules could not be read.
unavailable-detail = Until they can, nothing that goes by them can be done. Try again shortly.
# Where part of it is not for whoever comes by.
withheld = The organization keeps some of its policy to itself, such as its agreements with others. That part is left out here.

## The rules themselves

# Under one of them: a link to where it is in the organization's documents.
# Variables:
#   $number (String) - Such as “3.2”, or “3.2(1)”.
cited-bylaws = Section { $number } of the bylaws
# Variables:
#   $place (String) - Such as “Joining, 1.2”.
cited-procedures = { $place }, in the policies and procedures
# Variables:
#   $path (String) - The file's path.
read-source = Read { $path }
# Variables:
#   $path (String) - The file's path.
hide-source = Hide { $path }
# The rules a policy is, in Rego, the language a program reads them in: under the policy’s own words.
read-rego = Read the Rego
hide-rego = Hide the Rego
# A label on a file the organization wrote.
layer-organization = The organization’s
# Variables:
#   $name (String) - The package a file came from, with its version when it has one.
layer-from = From { $name }
