# The list of places where meetings are held, for whoever books them. What more
# pages than these ask about one is in the words that every page has.

lede = Where you meet, in the order they are asked in. Whoever books a place starts with the first.
lede-reading = Where you meet, in the order they are asked in.
label = Places
add = Add a Place
none = No place is on the list yet
none-note = Add the ones you meet at, or could. A place that was typed in for one meeting can be kept here too.

## A row of the list

# Variables:
#   $name (String) - Whom to ask there.
ask-for = Ask for { $name }
# Variables:
#   $count (Number) - How many people fit in it.
holds-count = Holds { $count }

## Putting them in order

# Names of buttons on each row. $name is what the place is called.
move-name-up = Move { $name } up
move-name-down = Move { $name } down
# Said after one was moved, to somebody who can't see it.
moved-name = { $name }, { $place } of { $count }
no-script = Moving things here takes JavaScript. Without it, open one and move it from its own page.
order = When it is asked
# Variables:
#   $place (Number) - Where it is on the list, counted from the top.
#   $count (Number) - How many there are.
place-of = Number { $place } of { $count }.
move-up = Move Up
move-down = Move Down
moved = Moved.

## What is known of one

new-title = Add a place
change-title = Change what is known of it
name = What is it called?
name-note = “The library”, or “Rosa’s porch”.
address = Its address
door = How do people find the door?
door-note = “The side door on Elm Street. Ring twice.”
everybody = Everybody who is invited sees this much: on the page of the meeting, in the notice, and on paper.
# Over the two questions that follow, under what everybody sees.
when = When it can be used
when-note = A meeting that this leaves out isn’t offered the place. Who can open it is told to nobody but those people, whoever books places, and whoever chairs a meeting or keeps its minutes.
for = What is it for?
for-any = Any meeting
for-only = Only some meetings
for-which = Which ones?
use-general = General meetings
use-annual = The annual meeting
use-special = Special meetings
use-board = The board’s meetings
use-executive = The executive committee’s meetings
use-committees = Meetings of every committee
opens = Who can open it?
opens-anybody = Anybody, or whoever is there
opens-only = Only these people
opens-note = A meeting can be here only if one of them is coming.
openers-now = Who can now
opener = Somebody who can open it
opener-other = Somebody else who can
opener-note = A member, by the name others see.
opener-not-asked = The list of members couldn’t be looked up just now, so nobody can be added.
clear = Clear
show-names = Show the names
# In the box for a name, while somebody types.
no-such-name = No member has that name.
booking = Booking it
ours-label = Does somebody have to be asked?
ours = We don’t have to book it
ours-note = Such as your own garden, or somebody’s porch.
bookers = Only whoever may book a place sees the rest.
holds = How many people does it hold?
contact = Whom to ask
contact-phone = Phone
contact-email = Email
note = A note for whoever books it
note-example = What it costs, when it is closed, or how the alarm is turned off.
save = Save
save-new = Add the Place
saved = Saved.
# Over the boxes, where the notice of a meeting there has a time to go at.
# Variables:
#   $count (Number) - How many meetings.
notices-title = { $count ->
    [one] A notice that is scheduled names this place.
   *[other] { $count } notices that are scheduled name this place.
  }
notices-note = If you change its name or its address, that takes { $count ->
    [one] it back, and it has
   *[other] them back, and they have
  } to be scheduled again.
needs-name = Say what it is called.
not-a-number = A whole number of people, such as 40.
not-an-email = That is no email address. Look at it again.
needs-use = Tick the meetings that it is for.
needs-opener = Give the name of somebody who can open it.
not-a-member = No member has that name, or more than one has.
members-not-asked = The list of members couldn’t be looked up just now. Try again in a while.

## What they keep for you

kept = Kept for regular meetings
# Variables:
#   $body (String) - Who meets: "Members".
#   $until (Date) - The last day of it.
kept-until = { $body }, until { DATETIME($until, dateStyle: "long") }
kept-note = A regular meeting on that weekday and at that time is booked as it is scheduled.
kept-end = They Don’t Keep It Any More

## Taking one off

take-off = Take it off the list
take-off-note = It isn’t offered any more. A meeting that is there stays there.
take-off-button = Take It Off
take-off-sure = Take this place off the list?
keep = Keep It
