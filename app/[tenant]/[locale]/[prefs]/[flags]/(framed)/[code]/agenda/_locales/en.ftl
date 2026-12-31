# The page on which the agenda is put in order.

title = Put the agenda in order
lede = Drag an item, or use its arrows. Everything under a section’s name belongs to that section.
label = Agenda
# Names of buttons on each row. $name is what the row is called.
move-up = Move { $name } up
move-down = Move { $name } down
# Said after one was moved, to somebody who can't see it.
moved = { $name }, { $place } of { $count }
no-script = Moving things here takes JavaScript. Without it, open one and move it from its own page.
empty = Nothing is on the agenda yet
# Over the agenda of a meeting that is planned long ahead. After it comes a link to the year ahead.
# Variables:
#   $day (Date) - The first regular day before it that nobody has planned to meet on.
#   $others (Number) - How many more of those there are.
until-planned = { $others ->
    [0] Nobody has planned a meeting for { DATETIME($day, month: "long", day: "numeric") } yet.
    [one] Nobody has planned a meeting for { DATETIME($day, month: "long", day: "numeric") } yet, or for one more regular day before this one.
   *[other] Nobody has planned a meeting for { DATETIME($day, month: "long", day: "numeric") } yet, or for { $others } more regular days before this one.
  } Once somebody has, what is due there moves from this agenda to that one.

## How long it takes

# Variables:
#   $count (Number) - How many items there are.
#   $minutes (Number) - What they take together.
#   $lasts (Number) - How long the meeting is.
time = { $count ->
    [one] One item
   *[other] { $count } items
  }, for { $minutes } of the { $lasts } minutes there are.
untimed = { $count ->
    [one] One of them has no time yet.
   *[other] { $count } of them have no time yet.
  }
too-long = That is more time than there is.
too-long-note = Give some of it less, move something to the next meeting, or make this one longer.
untimed-all = { $count ->
    [one] One item, with no time planned for it yet.
   *[other] { $count } items, with no time planned for them yet.
  }

## What else could be on it

more = Add something
sections = Sections
# On the fold with the boxes for one of them.
change-section = Change “{ $name }”
section-name = What is it called?
section-example = Such as Reports, Unfinished business, or New business.
add-section = Add a section
add-section-button = Add the Section
rename = Rename
remove-section = Remove the Name
remove-section-note = What is in it stays on the agenda, after what was before it.
needs-name = Say what it is called.
on-the-table = Laid on the table last time
on-the-table-note = The group can take these up again. Nothing happens to them unless you do.
take-up = Take It Up
# What the last meeting left undone, so long ago that it is not carried over.
# Variables:
#   $date (Date) - When that was.
not-reached = Not reached in { DATETIME($date, month: "long") }
not-reached-note = That is more than three months ago, so it ended with that meeting. Put it on the agenda, and somebody moves it again.
put-on = Put It on the Agenda
# What committees were to be asked for at a meeting before this one, and nobody did.
# Variables:
#   $date (Date) - When that meeting was, or was to be.
late-work = Work that nobody was asked for in { DATETIME($date, month: "long") }
# Variables:
#   $was (String) - "off" where that meeting was called off, and "ended" where it didn't get to it, long ago.
late-work-note = { $was ->
    [off] That meeting was called off, and by this one these are late. Add what is still worth doing. It goes to the committee without a day.
   *[other] That meeting didn’t get to these, more than three months ago. Add what is still worth doing.
  }
ask-late = Add It
# Read out once something was put on the agenda.
# Variables:
#   $name (String) - What it is called.
added = Added: { $name }
# On an agenda whose notice is scheduled.
late-work-set = Some work for the committees is late, as nobody was asked for it. Once the notice has gone out, you can add it here.
# What whoever kept the last agenda took off of what the organization has every year.
taken-off = Taken off in { DATETIME($date, month: "long") }

## What the organization has every year, and somebody asked for as well

could-be-same = Could these be the same?
# Variables:
#   $policy (String) - "The garden’s year"
#   $brought (String) - "The fall projects"
#   $other (String) - "Fall projects at the pond"
could-be-same-note = “{ $policy }” has “{ $brought }” for this meeting, and “{ $other }” was asked for.
are-same = It Is the Same
are-two = They Are Two
aside = Set aside

## Terms that are over by the meeting, for whoever puts the agenda together

offered = Terms that end
offered-note = Nobody was elected to these for the time after.
# Variables:
#   $name (String) - Whose term it is.
#   $until (Date) - Its last day.
term-ends = The term of { $name } ends on { DATETIME($until, dateStyle: "long") }.
held-by-nobody = Nobody holds it now.
# Variables:
#   $count (Number) - How many more could hold it.
open-seats = { $count ->
    [one] One seat is empty.
   *[other] { $count } seats are empty.
  }
put-it-on = Add the Election
