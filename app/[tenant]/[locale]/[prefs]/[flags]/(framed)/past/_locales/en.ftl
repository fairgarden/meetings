# The meetings that are over.

find = Find a decision
look = Find
# Variables:
#   $count (Number) - In how many meetings.
#   $find (String) - What was looked for.
found = { $count ->
    [0] Nothing has “{ $find }” in it.
    [one] One meeting has “{ $find }” in it.
   *[other] { $count } meetings have “{ $find }” in them.
  }
minutes-approved = Minutes approved
minutes-draft = Minutes: a draft
# Variables:
#   $what (String) - What was adopted, by what each is called: "New hoses; A bench by the pond".
adopted = Adopted: { $what }
# Variables:
#   $what (String) - Who was elected, and to what: "Dan W. (Secretary); Eva S. and Finn L. (Director)".
elected = Elected: { $what }
# Variables:
#   $names (String) - "Dan W.", "Eva S. and Finn L."
#   $position (String) - "Secretary"
elected-to = { $names } ({ $position })
# Enough voted for it, and it didn't count for want of something else: it came up again.
# Variables:
#   $what (String) - The same.
not-yet = Voted for, but it didn’t count yet: { $what }
lost = Not adopted: { $what }
nothing-decided = Nothing was voted on.
# One that nobody opened in the app.
not-kept = Nothing about it was written down here.
no-past-meetings = No meeting has been held yet
no-past-meetings-note = Once one is over, its minutes are here.
