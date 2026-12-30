# The page that when and where a meeting is, and who runs it, is changed on,
# and that it is cancelled on. What a box is for is also said when a meeting is
# scheduled: see new/_locales.

title = Change the meeting
# Before the button, once everybody was told.
tells = Everybody was told already. If the time, the place, the link, or what it is called is another now, you can send them a correction next.
# Once the time in the form is another, before it is saved.
# Variables:
#   $by (Date) - The last day on which everybody can be told of the new day, by the documents.
tell-by = Everybody has to know the new day or time soon enough: by your documents, send the correction by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $first (Date) - The first day of which everybody can still be told in time.
tell-too-late = By your documents it is too late to tell everybody of that day. The first day there is time for is { DATETIME($first, weekday: "long", month: "long", day: "numeric") }. Pick that or a later one, or make sure that your documents allow it.
tell-yes = Change it, and send the correction by then
late-yes = Our documents allow this: change it

## What a special meeting is called for, once everybody was told

purpose-told = Everybody was told this.
# Variables:
#   $by (Date) - The last day on which everybody can be told of another.
purpose-by = If you change it, they need a new notice by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, and until it is out the meeting is held for what they were told.
purpose-any = If you change it, they need a new notice, and until it is out the meeting is held for what they were told.
purpose-over = It is too late to change it for this day, as everybody had to know by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. Pick a later day as well, or schedule another meeting.
# In place of those where it was changed, and nobody has the new notice yet.
# Variables:
#   $was (String) - What everybody was told, as a sentence.
purpose-was = Everybody was told: “{ $was }”
# Variables:
#   $by (Date) - The last day on which everybody can be told of another.
purpose-was-by = For anything else they need a new notice by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, and until it is out the meeting is held for what they were told.
purpose-was-any = For anything else they need a new notice, and until it is out the meeting is held for what they were told.
purpose-was-over = It is too late for anything else on this day, as everybody had to know by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. Put back what they were told, pick a later day as well, or schedule another meeting.
# In place of saving it.
# Variables:
#   $first (Date) - The first day of which everybody can still be told in time.
purpose-too-late = Everybody would have to know of the new words by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, by your documents. Move the meeting to { DATETIME($first, weekday: "long", month: "long", day: "numeric") } or later, or schedule another one for this.

## Who runs it

chair-note = Runs the meeting, and has a view of their own for it.
secretary-note = Writes it down as it goes, and has a view of their own for it.
# In the box for a name, while somebody types.
no-such-name = Nobody on the list has that name.
clear = Clear
show-names = Show the names

## Who is expected

people = Without an account
people-lede = Everybody who belongs to this group is on the list already. Add anybody else by their name, so that they are called at the meeting too.
name = Name
votes = Do they vote?
votes-yes = They have a vote
add = Add to the List
remove = Remove
# Variables:
#   $name (String) - Somebody's name.
removed = { $name } is off the list.
added = On the list.
does-not-vote = Has no vote
has-vote = Has a vote

## Calling it off

cancel = Cancel the meeting
cancel-told = Everybody gets an email that says so, with what you write here.
cancel-untold = Nobody was told of it yet, so nobody is told of this.
# Its notice is scheduled, and has not gone.
cancel-waits = The notice is taken back. Nobody was told of the meeting yet, so nobody is told of this.
# The same where the service that delivers it could not say whether anybody has a letter.
cancel-waits-letters = The notice is taken back. If a letter of it was mailed, everybody gets an email that says so, with what you write here.
cancel-carried = What is on its agenda goes to the next meeting.
# Variables:
#   $date (Date) - When the next one is.
cancel-carried-to = What is on its agenda goes to the meeting of { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $date (Date) - When the next one is.
cancel-carried-noticed = What is on its agenda goes to the meeting of { DATETIME($date, weekday: "long", month: "long", day: "numeric") }. Everybody has the notice of that one already, so its agenda says what was added after it.
because = Why
because-note = One sentence, such as “The hall is closed that week.”
cancel-button = Cancel the Meeting
cancel-sure = Cancel this meeting?
cancel-sure-note = This can’t be undone. You can schedule another meeting.
keep = Keep It

## What is wrong with what was typed

not-there = Nobody on the list with an account has that name, or more than one does.
needs-name = Give their name.
needs-purpose = Say what it is called for. A special meeting can decide nothing else.
