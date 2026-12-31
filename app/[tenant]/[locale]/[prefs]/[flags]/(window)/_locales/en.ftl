# What a meeting says while it is held: on the screen in the room, on
# everybody's own page, and for whoever keeps it.

## What is on the screen

welcome = Welcome
# Variables:
#   $time (Date) - "6:30 PM"
begins-at = We begin at { DATETIME($time, hour: "numeric", minute: "2-digit") }.
begins-soon = We begin in a moment.
# Beside a code for a camera, with the address under it.
follow-along = Follow along on your own phone or computer:
call-to-order = Call to order
agenda = Agenda
roll-call = Roll call
next-meeting = The next meeting
adjourned = The meeting is over
# Leads to them, once it is.
to-minutes = Go to the Minutes
# Variables:
#   $time (Date) - "8:12 PM"
adjourned-at = It ended at { DATETIME($time, hour: "numeric", minute: "2-digit") }. Thank you for coming.
nothing-on-agenda = Nothing is on the agenda.
agenda-changes = Would anybody add something to it, or take it in another order?
agenda-approved = The agenda is approved.
waits-for-agenda = Asked for after the agenda closed
# Variables:
#   $at (Date) - "Tuesday, January 12, 6:30 PM"
next-at = { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }
next-asks = Is there something for the next meeting?
next-not-scheduled = It has not been scheduled yet.
anything-else = Is there anything else before we close?
# Variables:
#   $name (String) - "Ana R."
chaired-by = Chair: { $name }
kept-by = Minutes: { $name }

# Before the names of who has raised a hand, in that order.
hands-up = Hands raised:
has-motion = with a motion

# The page that is shown in the room.
the-screen = The screen
open-screen = Open the Screen
full-screen = Full Screen
# What is here may be old: the server does not answer.
not-reached = There is no connection just now, so what is here may be old.
# In place of any page of a meeting that is being held, where the server could not make it: under what says so.
trouble-held = If that doesn’t help, go on with the meeting without this page. Whoever keeps it writes down by hand each motion, who made it, and how the vote came out, and puts that in here later.
# Beside the button that loads the page again: the way out of this window.
trouble-to-meeting = To the Meeting’s Page
# Somebody signed out while a page of the meeting was open: nothing else is on it then.
signed-out = You’re signed out.
signed-out-note = This page stopped following the meeting. Sign in again to come back to it.
# The same of a page that something can be typed on.
signed-out-typed = Nothing is saved from this page now. Sign in again in a new tab, then come back here. What you wrote is still here.
# They were taken off the list of the meeting, or it is not there any more.
not-theirs = This meeting isn’t open to you any more.
not-theirs-note = If you think that’s wrong, ask the secretary.
# The same two on the screen in the room, where nobody in particular is signed in: as large as anything else there.
screen-stopped = This screen has stopped
screen-signed-out = It was opened by somebody who is signed out now. Sign in on this device to go on.
screen-not-theirs = The meeting isn’t open any more to whoever opened it. Open the screen again from the meeting’s own page.

## What everybody is asked, once the meeting is called to order

rule-floor = Raise your hand, and speak once the chair calls on you.
rule-one = One person speaks at a time, and to the chair.
rule-short = Keep it short, so that everybody who wants to speak can.
rule-questions = Ask questions once somebody has finished speaking.
rule-motion = To have the group decide something, make a motion: “I move that…”
rule-vote = Vote only if you have a vote here.

## Who is there

present = Here
online = Online
excused = Excused
absent = Absent
left = Left
not-called = Not called yet
no-vote-here = no vote
quorum = Quorum
# Variables:
#   $present (Number) - How many of those who have a vote are there.
#   $needed (Number) - How many it takes.
quorum-of = { $present } here, { $needed } needed
quorum-there = There are enough of us to decide.
quorum-not-there = There are too few of us to decide anything.
# Variables:
#   $count (Number) - How many of them have to be officers.
quorum-officers = { $count ->
    [one] At least 1 of them has to be an officer.
   *[other] At least { $count } of them have to be officers.
  }
# Of the members’ meetings.
# Variables:
#   $count (Number) - How many of them have to be on the executive committee.
quorum-executive = { $count ->
    [one] At least 1 of them has to be on the executive committee.
   *[other] At least { $count } of them have to be on the executive committee.
  }

## What is moved, in plain words and then in the book’s

kind-main = Decide something
book-main = Main motion
kind-amend = Change the words
book-amend = Amend
kind-refer = Send it to a committee
book-refer = Commit, or refer
kind-postpone = Put it off
book-postpone = Postpone to a certain time
kind-postpone-indefinitely = Drop it
book-postpone-indefinitely = Postpone indefinitely
kind-limit-debate = Limit the discussion
book-limit-debate = Limit or extend the limits of debate
kind-close-debate = Stop discussing it, and vote
book-close-debate = Previous question
kind-table = Set it aside for something urgent
book-table = Lay on the table
kind-orders-of-the-day = Keep to the agenda
book-orders-of-the-day = Call for the orders of the day
kind-privilege = Ask for something that can’t wait
book-privilege = Raise a question of privilege
kind-recess = Take a break
book-recess = Recess
kind-adjourn = End the meeting
book-adjourn = Adjourn
kind-fix-time = Set a time to go on with this meeting
book-fix-time = Fix the time to which to adjourn
kind-point-of-order = Say that a rule is not kept
book-point-of-order = Point of order
kind-appeal = Have the group decide, not the chair
book-appeal = Appeal
kind-suspend-rules = Do something our rules don’t allow
book-suspend-rules = Suspend the rules
kind-object-to-considering = Not take it up at all
book-object-to-considering = Object to the consideration of a question
kind-divide-question = Vote on its parts one by one
book-divide-question = Division of a question
kind-by-paragraph = Go through it part by part
book-by-paragraph = Consider by paragraph
kind-divide-assembly = Vote again, standing
book-divide-assembly = Division of the assembly
kind-how-to-vote = Vote in another way
book-how-to-vote = Motion on the method of voting
kind-close-nominations = Stop naming candidates
book-close-nominations = Close nominations
kind-withdraw = Ask to withdraw it
book-withdraw = Withdraw a motion
kind-inquiry = Ask a question
book-inquiry = Request for information
kind-take-from-table = Take up what was set aside
book-take-from-table = Take from the table
kind-rescind = Cancel what was decided before
book-rescind = Rescind
kind-change-adopted = Change what was decided before
book-change-adopted = Amend something previously adopted
kind-discharge-committee = Take it back from a committee
book-discharge-committee = Discharge a committee
kind-reconsider = Decide on it once more
book-reconsider = Reconsider

# The words of a motion, after "that", where a committee was to report and hasn't.
# Variables:
#   $title (String) - What it is: "A second shed"
#   $committee (String) - "the Tool Committee"
take-up-without = the meeting take up “{ $title }” without the report of { $committee }.

## What a motion made from a template is called

## What it takes

needs-second = Does anybody second it?
seconded = Seconded
takes-majority = It takes more votes for it than against it.
takes-two-thirds = It takes at least twice as many votes for it as against it.
takes-more-if-untold = Nobody was told of this beforehand, so it takes at least twice as many votes for it as against it, or more than half of all members.
takes-ruling-stands = The chair’s ruling stands, unless more vote against it.
takes-considered = We take it up, unless at least twice as many are against that as for it.
takes-unless-set-aside = We go back to the agenda, unless at least twice as many would rather not.
takes-demand = One person asking is enough.
takes-chair = The chair decides.
# How many votes that is, with everybody who is there voting.
# Variables:
#   $votes (Number) - The fewest for it.
#   $of (Number) - How many of those who have a vote are there.
needs-votes = If all { $of } of us vote, that is { $votes } or more for it.
# The same where it doesn't go by how many vote, after what the documents ask for.
# Variables:
#   $votes (Number) - The fewest for it.
needs-always = That is { $votes } or more for it, however many of us vote.
# What it takes and how many votes that is, where it goes by how many members there are in all.
# Variables:
#   $share (String) - What share of them.
#   $all (Number) - How many there are.
#   $votes (Number) - The fewest for it.
needs-of-members = { $share ->
    [more-than-half] More than half of all { $all } members have to vote for it: { $votes } or more.
    [half] At least half of all { $all } members have to vote for it: { $votes } or more.
    [two-thirds] At least two-thirds of all { $all } members have to vote for it: { $votes } or more.
    [three-quarters] At least three-quarters of all { $all } members have to vote for it: { $votes } or more.
   *[everybody] All { $all } members have to vote for it.
  }
# The same by whoever has a vote there, whether they are here or not.
# Variables:
#   $share (String) - What share of them.
#   $all (Number) - How many there are.
#   $votes (Number) - The fewest for it.
needs-of-voters = { $share ->
    [more-than-half] More than half of all { $all } who have a vote, here or not, have to vote for it: { $votes } or more.
    [half] At least half of all { $all } who have a vote, here or not, have to vote for it: { $votes } or more.
    [two-thirds] At least two-thirds of all { $all } who have a vote, here or not, have to vote for it: { $votes } or more.
    [three-quarters] At least three-quarters of all { $all } who have a vote, here or not, have to vote for it: { $votes } or more.
   *[everybody] All { $all } who have a vote have to vote for it.
  }
# The same by the seats of a board, of which some can be empty.
# Variables:
#   $share (String) - What share of them.
#   $all (Number) - How many there are.
#   $votes (Number) - The fewest for it.
needs-of-seats = { $share ->
    [more-than-half] It takes the votes of more than half of all { $all } seats on the board, also counting the empty ones: { $votes } or more.
    [half] It takes the votes of at least half of all { $all } seats on the board, also counting the empty ones: { $votes } or more.
    [two-thirds] It takes the votes of at least two-thirds of all { $all } seats on the board, also counting the empty ones: { $votes } or more.
    [three-quarters] It takes the votes of at least three-quarters of all { $all } seats on the board, also counting the empty ones: { $votes } or more.
   *[everybody] It takes a vote for it from each of all { $all } seats on the board.
  }
# The same by whoever is here, whether they vote or not.
# Variables:
#   $share (String) - What share of them.
#   $all (Number) - How many there are.
#   $votes (Number) - The fewest for it.
needs-of-here = { $share ->
    [more-than-half] More than half of the { $all } of us who are here have to vote for it: { $votes } or more.
    [half] At least half of the { $all } of us who are here have to vote for it: { $votes } or more.
    [two-thirds] At least two-thirds of the { $all } of us who are here have to vote for it: { $votes } or more.
    [three-quarters] At least three-quarters of the { $all } of us who are here have to vote for it: { $votes } or more.
   *[everybody] All { $all } of us who are here have to vote for it.
  }
# The same by itself, beside the words that change.
# Variables:
#   $votes (Number)
#   $of (Number)
needs-alone = It takes { $votes } or more for it, if all { $of } of us vote.
# Variables:
#   $of (Number)
needs-more-of-us = With only { $of } of us here, it can’t be adopted, however we vote.
# Of a question.
takes-question = Ask the chair. Whoever is speaking may take it now or at the end.
# Variables:
#   $rule (String) - What the organization’s documents ask for, in their words.
takes-rules = By our rules: { $rule }
discussion-over = The discussion is over.

## How a vote is taken

vote-now = We are voting
vote-consent = If nobody objects, it is adopted.
vote-voice = If you are for it, say “aye”. If you are against it, say “no”.
vote-hands = Raise your hand when the chair asks for the votes for it, and then for those against it.
vote-standing = Stand when the chair asks for the votes for it, and then for those against it.
vote-counted = Raise your hand when the chair asks, and keep it up until you are counted.
vote-roll-call = Say “yes”, “no”, or “abstain” when your name is called.
vote-ballot = Everybody votes by ballot.
method-consent = No objection
method-voice = By voice
method-hands = Raised hands
method-standing = Standing
method-counted = Counted
method-roll-call = By name
method-ballot = By ballot
votes-for = For
votes-against = Against
votes-abstained = Abstained
answer-yes = Yes
answer-no = No
answer-abstain = Abstain

## An election, and a ballot

# Under the position, before anybody is asked for names.
# Variables:
#   $seats (Number) - How many are elected at once.
we-elect =
    { $seats ->
        [one] We elect one person.
       *[other] We elect { $seats } people.
    }
nominations-open = Nominations are open
nominations-ask = Who would you like to nominate? Raise your hand and say who, or write it on your own page.
nominations-closed = Nominations are closed
# After a name: "Ana R. from Dan W."
# Variables:
#   $name (String) - Who nominated them.
nominated-by = from { $name }
needs-a-second = needs a second
# Which vote on the same this is, after the first.
# Variables:
#   $round (Number)
ballot-nth = Vote { $round }
# Variables:
#   $address (String) - "garden.example.org/meetings/k7m2qp"
ballot-own = Vote on your own phone or computer, at { $address }.
ballot-passed = One device goes round the room. Vote once it is handed to you. Whoever is on the call votes on their own.
ballot-paper = Mark your slip, fold it, and hand it in.
ballot-hands = Raise your hand once the chair says the name you are for.
# Variables:
#   $seats (Number)
vote-for-up-to = You can vote for up to { $seats } people, once for each.
ballot-closed = The ballot is closed
ballot-counted = The votes are being counted.
voted = Voted
# Variables:
#   $voted (Number)
#   $of (Number)
have-voted = { $voted } of { $of }
# Variables:
#   $names (String) - "Ana R. and Dan W."
#   $count (Number) - How many those are.
are-elected =
    { $count ->
        [one] { $names } is elected
       *[other] { $names } are elected
    }
nobody-elected = Nobody is elected yet
stood-alone = Nobody else stood.
were-asked =
    { $count ->
        [one] { $names } is not here, and is asked first.
       *[other] { $names } are not here, and are asked first.
    }
# Variables:
#   $needed (Number)
#   $cast (Number)
took-votes = It took { $needed } of { $cast } votes.
# The same where nobody had as many.
# Variables:
#   $needed (Number)
#   $cast (Number)
takes-votes = It takes { $needed } of { $cast } votes.
were-blank =
    { $count ->
        [one] 1 was blank.
       *[other] { $count } were blank.
    }
were-not-counted =
    { $count ->
        [one] 1 could not be counted for anybody.
       *[other] { $count } could not be counted for anybody.
    }
# Variables:
#   $left (Number) - How many are still to be elected.
vote-again =
    { $left ->
        [one] We vote again.
       *[other] We vote again for { $left } seats.
    }
# Variables:
#   $names (String) - Who is on the next ballot.
#   $count (Number) - How many of them.
voted-on-again =
    { $count ->
        [one] { $names } is on the ballot again.
       *[other] { $names } are on the ballot again.
    }

## What can’t be voted on today

not-today = This can’t be voted on today.
not-sent-bylaws = It would change our bylaws. Those are voted on in the very words that everybody was sent beforehand.
not-sent-changed = Its words are not the ones that everybody was sent with the notice.
not-sent-unsent = Its words didn’t go out with the notice of this meeting.
# Something came to nothing at the meeting, or is for the next one.
because-purpose = This meeting was not called for it, so it comes up at the next one.
because-no-second = Nobody seconded it.
# Variables:
#   $why (String) - What the chair said.
let-through = The chair lets us vote on it today: { $why }

## What came of it

result-no-second = Not taken up: nobody seconded it
result-stands = The ruling stands
result-overturned = The ruling does not stand
result-approved-corrected = Approved as corrected
result-ruled = The chair has ruled
result-answered = Answered
result-considered = We take it up
result-not-considered = We don’t take it up
means-amended = The words are changed.
means-not-amended = The words stay as they are.
means-goes-on = We go on with it.
means-postponed = It is on the agenda of the next meeting.
means-votes-next = We vote on it now.
# Under a motion that enough voted for before that could count, and over what the documents ask besides.
means-not-yet = Nothing changes by it so far. It is on the agenda of the next meeting.
# Before anybody votes, over the same.
not-yet = A vote on it doesn’t count yet

## A break

recess = A break
# Variables:
#   $time (Date) - "7:45 PM"
recess-until = We go on at { DATETIME($time, hour: "numeric", minute: "2-digit") }.
recess-open = We go on as soon as the chair calls us back.

## The motion with a blank in it

# Variables:
#   $what (String) - Which: "How much".
blank-asks = { $what }?
blank-lost = not taken
blank-votes = We vote on them one by one, in this order.

## The minutes of the last meeting, and what is read beside an item

decided-last-time = What was decided
nothing-decided-last-time = Nothing was decided there.
correction = Correction
# In front of words that go, and of words that come: only heard.
deleted = Deleted:
inserted = Inserted:
# Variables:
#   $page (Number) - Which of them is there.
#   $pages (Number) - How many there are.
page-of = { $page } of { $pages }
next-photo = Next Photo
# Of a change to our documents, under the part of it that is there.
as-sent = These are the words that everybody was sent.
# The same where the words are not there, as there are too many.
as-sent-whole = Its words are the ones that everybody was sent.
# Over the parts of our documents that a long change is about: "Section 2.4: Caring for a plot".
touches = What it changes
# After some of them.
# Variables:
#   $count (Number) - How many more there are.
touches-more = and { $count } more
# Variables:
#   $address (String) - "garden.example.org/meetings/k7m2qp"
#   $what (String) - What the change is called: "Smaller plots".
read-whole-at = All of it is at { $address }, under “{ $what }”.
# The same as a link.
read-whole = Read all of it
# The text of a change to the documents could not be had.
change-not-reached = What it changes can’t be shown just now. It is in Procedure.

## Writing a motion down, at the meeting

something-else = Something else
something-else-note = In your own words.
own-motion = What should be done?
new-words = How the whole of it would read
new-words-note = Change it to what it should say. The screen shows what is new in it.
which-committee = Which committee?
# Under a committee.
# Variables:
#   $date (Date) - A day.
committee-meets = Meets next on { DATETIME($date, month: "long", day: "numeric") }
committee-meets-never = No meeting is scheduled
committee-words = What it should do
# Under that, where the next meeting is more than three months away.
committee-power-note = Your next meeting is more than three months away. If the committee is to decide this and not only report on it, say so: “with power to act”.
reports-to = At which of our meetings does it report?
on-day = { DATETIME($date, month: "long", day: "numeric") }
until = Until when?
at-next = The next meeting
at-later = Later in this meeting
# Where the next meeting is more than three months away, as somebody would put something off until then.
next-too-far = The next meeting is more than three months away, so nothing can be put off until then. Send it to a committee that has the power to act, or hold a meeting for it.
break-minutes = For how many minutes?
which-decided = Which decision?
which-tabled = What is taken up again?
nothing-set-aside = Nothing was set aside
other-words = What there is to say about it

## Writing a motion, for whoever keeps the meeting and for anybody else

about-meeting = About how the meeting goes
can-be-now = It can be moved now.
needs-motion = Write what should be done.
needs-new-words = Write how it would read.
not-minutes = Write a number of minutes, up to 240.
needs-which = Pick one.
too-early = The meeting has not begun.

## Why something can’t be moved now

why-no-quorum = Too few people are here.
# Our documents ask for more people than there are, or for something that isn’t so with all of them.
why-never-enough = Nothing can be decided at this meeting, even with all of us here.
why-something-pending = Another motion is being decided.
why-nothing-pending = Nothing is before the meeting that it could be about.
why-outranked = What is before the meeting goes first.
why-not-amendable = What is before the meeting can’t be changed any further.
why-words-stand = A change to our bylaws or our documents is voted on in the words that were sent.
why-main-only = It is only for a motion with nothing else on top of it.
why-debate-closed = You voted to stop discussing it.
why-too-late = It has to be said before anybody has spoken about it.
why-no-ruling = The chair has not ruled on anything just now.
why-no-vote = There was no vote just now.
why-nothing-tabled = Nothing was set aside.
why-nothing-decided = Nothing has been decided yet.
why-taken-up-later = It is taken up once this is dealt with.
why-no-nominations = Nobody is naming candidates.
why-was-asked = It is not yours to change or to send on: say what you recommend.
why-is-work = This is a list of work, and each thing on it goes to its committee.

## In place of a page that fills the window

no-such-meeting = There is no such meeting
no-such-meeting-note = Look at the code again: it is on the notice, and on the screen in the room.
