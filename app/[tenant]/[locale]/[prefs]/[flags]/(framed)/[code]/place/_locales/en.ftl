# The page on which the place of a meeting is booked: whom to ask, what to say to
# them, and what they said. What a place is asked about is in places/_locales,
# and whose job it is in the meeting's own _locales.

title = Book the place
title-booked = The place

## What the place will want to know, to read out on the phone

will-ask = What they will want to know
day = Day
time = Time
# Variables:
#   $from (Date) - When it begins.
on-day = { DATETIME($from, dateStyle: "full") }
# Variables:
#   $from (Date) - When it begins.
#   $to (Date) - When it is over.
from-to = From { DATETIME($from, hour: "numeric", minute: "2-digit") } to { DATETIME($to, hour: "numeric", minute: "2-digit") }
people = People
# Variables:
#   $count (Number) - How many may come: all who are invited, but for who has said that they can't.
about-people = { $count ->
    [one] One person
   *[other] About { $count } people
  }
# Under it, where some can't come: what that number is of.
# Variables:
#   $invited (Number) - How many are invited.
#   $cannot (Number) - How many of those have said that they can't come.
of-invited = { $invited ->
    [one] One person is invited
   *[other] { $invited } people are invited
  }, and { $cannot } of them can’t come.

## Asking one of them

# Over each place there is to ask, in order: $nth is 1 for the first.
# Variables:
#   $nth (Number) - Where it comes.
#   $place (String) - What it is called.
nth-place = { $nth }. { $place }
whom = Whom to ask
# In the same list, where not everybody can. The names follow.
who-opens = Who can open it
email = Email
phone = Phone
holds = Holds
# Variables:
#   $count (Number) - How many people fit in it.
holds-people = { $count ->
    [one] One person
   *[other] { $count } people
  }
# The same, where that is fewer than may come.
# Variables:
#   $count (Number) - How many people fit in it.
holds-too-few = Only { $count ->
    [one] one person
   *[other] { $count } people
  }
address = Address
# In the same list, before anybody asks there: whether it does for everybody.
wheelchair = Wheelchair access
restroom = Restroom
yes = Yes
no = No
restroom-accessible = Yes, wheelchair accessible
not-known = Not known yet
nobody-to-ask = Nobody is written down to ask here.
# A button, to the page on which that is written down.
add-contact = Say Whom to Ask
# Buttons that open the phone, and somebody's own email with the words filled in.
# Variables:
#   $phone (String) - The number.
call = Call { $phone }
write = Write an Email
write-note = The email is written for you, and sent from your own address.
# Variables:
#   $at (Date) - The day and the time they had it for.
had-it = You had it for { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }. Tell them that this has changed.
waiting = Waiting for an answer
# Variables:
#   $name (String) - Who asked there.
#   $since (Date) - When.
asked-by = { $name } asked them on { DATETIME($since, weekday: "long", month: "long", day: "numeric") }.
i-asked = I Asked
said-yes = They Said Yes
said-no = They Said No
saved = Written down.
# On a place that needs nobody's yes.
no-need = Nobody has to be asked here.
# After it, where not everybody can.
# Variables:
#   $names (String) - Everybody who can.
only-opens = Only { $names } can open it.
# Before it is asked there, where nobody could say who is invited.
# Variables:
#   $names (String) - Everybody who can open it.
not-checked = Only { $names } can open it. We couldn’t look up just now whether they are invited, so that is looked up again before anything is booked.
meet-there = Meet There
then = If they say no
then-note = These come next, in this order. You can ask one of them now as well.
# Where nobody is left to ask.
nobody-left = Every place on the list has said no
nobody-left-note = Try another place, or another day.
# The same where some can't be used, and why is in a fold further down.
none-left = No place on the list is left to ask
none-usable = No place on the list can be used for this meeting
none-usable-note = Below is why. You can also try another place, or another day.
# A link after why one of them can't be used.
# Variables:
#   $place (String) - What it is called, within a sentence: "the tool shed".
change-that = Change what is known of { $place }
nowhere = There is no place to ask yet
nowhere-note = Put one on the list, or try one for this meeting alone.
try-another = Try another place
try-it = Try It
needs-name = Say what it is called.

## Who said no

refused = They said no
# Variables:
#   $on (Date) - When that was written down.
refused-on = Said no, written down on { DATETIME($on, month: "long", day: "numeric") }.
lost-on = It fell through, written down on { DATETIME($on, month: "long", day: "numeric") }.
yes-after-all = They Said Yes After All
# The same of a place where nobody is asked.
not-there-on = Not there after all, written down on { DATETIME($on, month: "long", day: "numeric") }.
there-after-all = Meet There After All

## Once it is booked

# Variables:
#   $place (String) - What it is called.
is-booked = { $place } is booked.
# Variables:
#   $name (String) - Who wrote it down.
#   $on (Date) - When.
booked-by = { $name } wrote it down on { DATETIME($on, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $place (String) - What it is called.
not-yet = { $place } isn’t booked yet.
is-kept = They keep it for the regular meetings.
notice-can-go = The notice can go out.
is-ours = { $place } doesn’t have to be booked.
is-call = This meeting is only a call, so there is no place to book.
details = What to know
said-by = Who said yes?
said-by-note = In case somebody asks.
to-know = Anything else to know?
to-know-note = Such as the code of the door, or who opens it. Only whoever may book a place sees this.
# A day, or nothing.
until = They keep it for our regular meetings until
until-note = Until that day, the next regular meetings at this time are booked there as they are scheduled. Leave it empty if you ask each time.
until-past = Pick a later day.
save = Save
fell-through = It Fell Through
fell-through-title = It can’t be there after all
fell-through-note = This place isn’t booked any more, and the next one is asked.
fell-through-told = Everybody was told that the meeting is at this place. Once another place has said yes, a correction can go out.
# Before anybody was told, once the notice has a time to go at.
fell-through-scheduled = This place isn’t booked any more, and the next one is asked. The notice is scheduled, and says that the meeting is at this place: this takes the notice back. Once another place has said yes, it can be scheduled again.
# The same of a place where nobody had to be asked.
not-there = It Can’t Be There
not-there-note = The next place on the list is asked.
not-there-told = Everybody was told that the meeting is at this place. Once another place has said yes, a correction can go out.
not-there-scheduled = The next place on the list is asked. The notice is scheduled, and says that the meeting is at this place: this takes the notice back. Once another place has said yes, it can be scheduled again.
fell-through-sure = Is it off?
keep = Keep It

## Nobody gets in there

# Variables:
#   $place (String) - What it is called, within a sentence: "the tool shed".
#   $on (Date) - The day of the meeting.
nobody-opens = Nobody who can open { $place } is coming on { DATETIME($on, month: "long", day: "numeric") }.
nobody-opens-note = If somebody else who is coming can open it by now, say so. If not, find another place.
say-who-else = Say Who Else Can Open It
# What that means for the notice.
# Variables:
#   $by (Date) - The last day on which it can go.
nobody-opens-waits = The notice waits for this, and has to go by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
nobody-opens-waits-late = The notice waits for this, and was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
nobody-opens-waits-any = The notice waits for this.
nobody-opens-back = The notice was taken back, and has to go by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. If there are letters of it, don’t mail any more until this is settled.
nobody-opens-back-late = The notice was taken back, and was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. If there are letters of it, don’t mail any more until this is settled.
nobody-opens-back-any = The notice was taken back. If there are letters of it, don’t mail any more until this is settled.
nobody-opens-told = Everybody was told that the meeting is there.

## Whoever still has it down

to-tell = Tell them that nobody comes
to-tell-cancelled = This meeting is cancelled. They may keep a room free for it.
to-tell-elsewhere = The meeting is not there, or not at that time any more.
# Variables:
#   $at (Date) - The day and time they have it down for.
down-for = They have it down for { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }.
i-told = I Told Them
told = Ticked off.
nobody-to-tell = This meeting is cancelled
nobody-to-tell-note = No place has it down any more.

## Somebody was quicker, or may not

# Under the button.
already-booked = Somebody has booked a place meanwhile. Load the page again to see where.
is-not-for-this = That place is only for other meetings.
is-nobody-to-open = Nobody who can open that place is coming. Load the page again to see who can.
only-reads = You can see how far it is. Only whoever may book a place sees whom to ask, and writes down what they said.

## The email to a place, to be sent from somebody's own mail

# Variables:
#   $from (Date) - When the meeting begins.
mail-subject = A room on { DATETIME($from, weekday: "long", month: "long", day: "numeric") }
# Variables:
#   $name (String) - Whom it is to.
mail-hello = Hello { $name },
mail-hello-nobody = Hello,
# Variables:
#   $from (Date) - When the meeting begins.
#   $to (Date) - When it is over.
#   $count (Number) - How many may come.
mail-ask = Would the room be free on { DATETIME($from, weekday: "long", month: "long", day: "numeric") }, from { DATETIME($from, hour: "numeric", minute: "2-digit") } to { DATETIME($to, hour: "numeric", minute: "2-digit") }, for { $count ->
    [one] one person
   *[other] about { $count } people
  }?
mail-ask-wheelchair = Can somebody in a wheelchair get in?
mail-ask-restroom = And is there a restroom that we could use?
# Variables:
#   $at (Date) - The day and time they had it for.
mail-had = We had it for { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, which we don’t need any more.
mail-cancel-subject = We don’t need the room on { DATETIME($at, weekday: "long", month: "long", day: "numeric") }
mail-cancel = We had asked for the room on { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }. We don’t need it any more. Thank you for keeping it for us.
mail-thanks = Thank you,
