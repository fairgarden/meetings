# The pages of one meeting: what there is to know of it, and what whoever keeps
# it does before it is held. What a meeting and an item are called is in
# app/_locales, since an email calls them that too.

## How far it is, beside its name

# On what was sent, and has not gone.
state-unsent = Waiting to be sent
# On what is no longer as everybody was told, or is late.
state-late = Late
state-done = Done

## When and where

call = Call
add-to-calendar = Add to Calendar
# Variables:
#   $date (Date) - When it was called off.
cancelled-title = This meeting is cancelled.
# Beside something on the agenda that the notice did not have.
added-since = Added after the notice
cancelled-carried = What was on its agenda goes to the next meeting.
# What is said of a special meeting, before what it is for.
purpose = Called for
purpose-note = A special meeting decides this and nothing else.
# To whoever keeps it, where they wrote another that nobody was told of yet.
# Variables:
#   $purpose (String)
purpose-to-come = You changed that, and it holds once everybody has the new notice: “{ $purpose }”

## While it is held, and in the hour before

opens-soon = It begins soon
opens-now = It is time to begin
# Its day has gone by.
never-opened = Nobody opened this meeting
never-opened-note = Hold it now, or give it another day.
change-day = Change the Day
being-held = It is being held now
# Once it is over: who holds a position or is on a committee by what it decided.
from-now-on = Who does what from now on
look-it-over = Look It Over
see-screen = See the Screen

## What is left to do before it, for whoever keeps it

before = Before the meeting
before-lede = In this order. Only whoever keeps this meeting sees this.
step-where = Say where it is
step-where-note = The place, the link to a call, or both. The notice can’t go without one of them.
step-place = Book the place
# Variables:
#   $by (Date) - The last day the notice can go.
step-place-by = By { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, so that the notice can go out.
step-place-late = It was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, and the notice waits for it.
# Where no document says by when, and it is less than what is usual.
step-place-any = The notice waits for it.
# Variables:
#   $place (String) - What the place is called.
step-place-done = { $place } has said yes.
# Over all others, where it is booked and nobody gets in.
# Variables:
#   $place (String) - What the place is called, within a sentence: "the tool shed".
step-opens = Find somebody who can open { $place }
step-opens-by = Nobody who can is coming. The notice waits for that, and has to go by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-opens-late = Nobody who can is coming. The notice waits for that, and was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-opens-any = Nobody who can is coming, and the notice waits for that.
step-opens-told = Nobody who can is coming, and everybody was told that the meeting is there.
step-purpose = Say what it is called for
step-runs = Say who runs it
step-runs-note = The chair and the secretary each have a view of their own once it begins.
step-agenda = Put the agenda in order
step-agenda-note = { $count ->
    [0] Nothing is on it yet.
    [one] One item is on it.
   *[other] { $count } items are on it.
  }
step-agenda-time = { $count ->
    [0] Nothing is on it yet.
    [one] One item is on it, for { $minutes } of the { $lasts } minutes there are.
   *[other] { $count } items are on it, for { $minutes } of the { $lasts } minutes there are.
  }
step-waiting = Look at what was asked for since
step-waiting-note = { $count ->
    [one] One thing came after the agenda closed. The meeting is asked whether to take it up.
   *[other] { $count } things came after the agenda closed. The meeting is asked whether to take them up.
  }
step-notice = Send the notice
# Variables:
#   $by (Date) - The last day it can go.
step-notice-by = By { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-notice-late = It was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. Send it now, and say at the meeting that it was late.
step-notice-any = The sooner it goes, the better.
step-correction = Tell everybody what has changed
step-correction-note = Something is not as the notice said.
# Variables:
#   $at (Date) - When it went.
#   $count (Number) - To how many people.
step-sent-note = It went on { DATETIME($at, month: "long", day: "numeric") } to { $count ->
    [one] one person
   *[other] { $count } people
  }.
step-given-note = It was given on { DATETIME($at, month: "long", day: "numeric") }.
state-set = Scheduled
# In place of the notice, once one that was scheduled is taken back.
step-again = Schedule the notice again
# Variables:
#   $by (Date) - The last day it can go.
step-again-note = It was taken back, and nobody gets it until you do. It has to go by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-again-late = It was taken back, and nobody gets it until you do. It was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-again-any = It was taken back, and nobody gets it until you do.
step-letters = Mail the letters
# Before how many there are.
# Variables:
#   $by (Date) - The day the notice goes out.
step-letters-by = By { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-letters-late = They were due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
step-print = Print the agenda
step-print-note = For the wall, and for whoever has no email.
# In place of the agenda, once the notice is written: the same page is both.
step-print-notice = Print the notice
# Variables:
#   $count (Number) - Who is invited and has no account.
step-print-notice-note = { $count ->
    [one] One person has no account, so nothing is sent to them. Hand it to them, or mail it.
   *[other] { $count } people have no account, so nothing is sent to them. Hand it to them, or mail it.
  }

## The notice, from when it has a time to go at

# Variables:
#   $at (Date) - When it goes.
goes-out = The notice goes out { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }.
# How many letters there are of it.
# Variables:
#   $left (Number) - Still to print and mail.
#   $mailed (Number) - Mailed.
letters-left = { $left ->
    [one] One letter to print and mail.
   *[other] { $left } letters to print and mail.
  }
letters-some = { $left ->
    [one] One letter to print and mail, { $mailed } mailed.
   *[other] { $left } letters to print and mail, { $mailed } mailed.
  }
letters-all = { $mailed ->
    [one] The one letter is mailed.
   *[other] All { $mailed } letters are mailed.
  }
letters-not-asked = How many letters there are could not be looked up just now.
# What a change does while it waits.
takes-back-change = If you change when or where the meeting is, its link, its name, or its purpose, that takes the notice back, and you schedule it again.
takes-back-item = If you change this, that takes the notice back, and it has to be scheduled again.
takes-back-agenda = To change the agenda, take the notice back. It has to be scheduled again after that.
# After any of them, where there are letters.
letters-stop = Don’t mail any more letters after that.
letters-told = The new notice tells whoever has a letter what is different.
notice-taken-back = Take It Back
notice-back-sure = Take the notice back?
notice-back-note = Nobody gets the notice until it is scheduled again.
notice-back-toast = The notice is taken back.
# After it.
was-taken-back = The notice was taken back.
was-taken-back-note = Something changed, so nobody gets it until it is scheduled again.
# The same where that is because nobody gets in.
# Variables:
#   $place (String) - What the place is called, within a sentence: "the tool shed".
was-taken-back-opens = Nobody who can open { $place } is coming. It can be scheduled again once that is settled.
schedule-again = Schedule It Again
notice-moved-on = The notice is not as it was when you opened this page. Load the page again to see how it is now.

## The place

the-place = The place
# Under a list of what there is to know: what somebody wrote, which can be a sentence or two.
# Variables:
#   $label (String) - What it is about: "How to find it".
#   $what (String) - What they wrote.
told = { $label }: { $what }
the-place-sought = Nobody knows yet where it is.
# For whoever may book it, under what there is to know of it.
nobody-opens = Nobody who can open it is coming.
# Whose job it is.
# Variables:
#   $names (String) - One or more of them, with what they are: "Vera K. (Vice President)".
place-whose = It is up to { $names } to book the place.
# Variables:
#   $name (String) - A member.
#   $title (String) - What they are: "Vice President".
name-and-title = { $name } ({ $title })
# A button to the page on which the place is booked.
book-the-place = Book the Place
see-booking = See the Booking

## Whether somebody comes

coming = Can you come?
joined-since = You joined after the notice for this meeting went out. Everything that was in it is on this page.
change-reminders = Change your reminders

## The agenda

agenda = Agenda
agenda-empty = Nothing is on the agenda yet
agenda-empty-note = Add what you want the group to decide or to hear about.
agenda-open = You can add to it until the notice goes out.
# Variables:
#   $until (Date) - The last day.
agenda-open-until = You can add to it until { DATETIME($until, weekday: "long", month: "long", day: "numeric") }.
agenda-closed = The agenda is closed. You can still ask for something, and the meeting is asked whether to take it up.
# The same before anybody has the notice.
# Variables:
#   $at (Date) - When it goes out.
agenda-closed-waits = The agenda is closed, and the notice comes { DATETIME($at, weekday: "long", month: "long", day: "numeric") }. You can still ask for something, and the meeting is asked whether to take it up.
agenda-may-move = The secretary or the chair may move things on it.
change-agenda = Change the Agenda
print = Print
print-note = Your browser can save it as a PDF too.
# On paper: before the address of the meeting's page.
online = Online
# Over all there is to read of the items, after the agenda on paper: reports, why something is proposed, and changes to the documents.
additional-information = Additional information
additional-information-note = Each part has the number of its item on the agenda.
# A heading on paper, by the number the item has on the agenda.
# Variables:
#   $nth (Number) - "3".
#   $title (String) - What the item is called.
numbered-item = { $nth }. { $title }
# Variables:
#   $minutes (Number) - How long an item may take.
takes = { $minutes }{ "\u00A0" }min
waiting = Asked for since
waits-for-them = Waits for the approval of its committee
kind-minutes = Minutes
kind-report = Report
kind-motion = Motion
kind-amendment = Change to the documents
kind-election = Election
# Of what is only there to be talked about.
kind-discussion = Discussion
kind-nominations = Nominations
# Something that a committee does every year, with nobody voting on it.
kind-task = Something to do
# Over what another body dealt with in the meantime, each with its day.
what-was-done = What was done

## Who is at it

people = Who runs it
chair = Chair
secretary = Secretary
nobody-yet = Nobody yet
invited = Invited
invited-count = { $count ->
    [one] One person
   *[other] { $count } people
  }
notice = Notice
## Of a page that was opened before the meeting was

# In place of the forms that add something to its agenda.
begun-title = The meeting has begun
begun-note = Nothing is added to its agenda from here any more. Whoever is there can say what they want to bring up, once the chair calls on them.
begun-motion = Make a Motion There
begun-go = Go to the Meeting

## What was sent, and the service that delivers it has not taken

# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
unsent-title = { $what ->
    [notice] The notice is waiting to be sent.
    [correction] What has changed is waiting to be sent.
   *[cancellation] Word that it is cancelled is waiting to be sent.
  }
# For the minute or two in which its agenda is printed.
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
unsent-going = { $what ->
    [notice] The notice is on its way.
    [correction] What has changed is on its way.
   *[cancellation] Word that it is cancelled is on its way.
  }
# Where the service that sends it turned it away.
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
unsent-not = { $what ->
    [notice] The notice was not sent.
    [correction] What has changed was not sent.
   *[cancellation] Nobody was told that it is cancelled.
  }
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
unsent-printing = { $what ->
    [cancellation] It goes in a moment.
   *[notice] The agenda is being printed to go with it. That takes a minute or two.
  }
# Variables:
#   $since (Date) - When somebody sent it.
unsent-waits = Nobody has it yet: the service that sends email can’t be reached. It has been waiting since { DATETIME($since, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, and is tried again by itself until it goes or the meeting begins.
# Beside the button that does.
unsent-again = Try Again does no harm: nobody gets it twice.
unsent-over = The service that sends email did not take it, so nobody has it. Try again. If it still isn’t sent, somebody who looks after this site can see why.
# The meeting was cancelled while its notice waited for its time, and the service that delivers it doesn't know yet.
unsent-back-title = The notice could still go out.
unsent-back = The service that delivers it can’t be reached, so it could not be told yet that the meeting is cancelled. That is tried again by itself. If the notice goes out first, everybody who gets it is sent word that the meeting is cancelled.
# What to do where that takes too long.
# Variables:
#   $by (Date) - The last day on which everybody can be told in time.
unsent-by = If it has not gone by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, print it, and hand it out or mail it: that is the last day for it.
# The same where no day is named.
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
unsent-meanwhile = { $what ->
    [notice] If it can’t wait, print it, and hand it out or mail it.
    [correction] If it can’t wait, call whoever it matters to.
   *[cancellation] If the meeting is soon, call whoever was going to come.
  }
# Beside that a meeting is cancelled: to where it can be tried again.
unsent-see = See What Was Sent

notice-went = Sent { DATETIME($at, month: "long", day: "numeric") }
notice-not-yet = Not sent yet
notice-goes = Goes out { DATETIME($at, month: "long", day: "numeric") }
cannot-come = Who can’t come
cannot-come-none = Nobody has said that they can’t.
no-reason = No reason given
change-meeting = Change the Meeting

## What was changed, for whoever keeps it

changes = What was changed
changed-scheduled = scheduled the meeting
changed-time = changed when it is
changed-place = changed where it is
changed-link = changed the link to the call
# Variables:
#   $place (String) - What the place is called.
changed-place-asked = asked for { $place }
changed-place-booked = booked { $place }
changed-place-refused = wrote down that { $place } said no
changed-place-lost = wrote down that { $place } fell through
changed-place-picked = chose { $place }
changed-place-told = told { $place } that nobody comes
changed-title = changed what it is called
changed-purpose = changed what it is called for
changed-closes = changed when the agenda closes
changed-chair = has { $name } chair it
changed-chair-nobody = has nobody chair it yet
changed-secretary = has { $name } keep its minutes
changed-secretary-nobody = has nobody keep its minutes yet
changed-coming = is coming
changed-not-coming = can’t come
changed-person-added = added { $name } to the list
changed-person-removed = took { $name } off the list
# Variables:
#   $title (String) - What the item is called.
changed-item-added = added “{ $title }”
changed-item-changed = changed “{ $title }”
# Variables:
#   $title (String) - What the item is called: "Paperclips".
#   $what (String) - Which blanks of its motion: "how much", "how much and the date".
changed-item-filled = filled in { $what } of “{ $title }”
changed-item-moved = moved “{ $title }”
changed-item-aside = set “{ $title }” aside
changed-item-back = put “{ $title }” back
changed-item-approved = has “{ $title }” on the agenda, as it was approved
changed-item-waits = has “{ $title }” wait for an approval, as its words changed
changed-item-taken-back = took “{ $title }” back
changed-section-added = added the section “{ $name }”
changed-section-renamed = renamed a section to “{ $name }”
changed-section-moved = moved the section “{ $name }”
changed-section-removed = took the header “{ $name }” away
changed-file-added = added the file { $name }
changed-file-described = described the file { $name }
changed-file-removed = took the file { $name } away
changed-noticed = sent the notice to { $count ->
    [one] one person
   *[other] { $count } people
  }
# Variables:
#   $at (Date) - When it goes.
#   $count (Number) - To how many people.
changed-notice-scheduled = scheduled the notice for { DATETIME($at, month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, to { $count ->
    [one] one person
   *[other] { $count } people
  }
changed-notice-moved = moved the notice to { DATETIME($at, month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }
changed-notice-taken-back = took the notice back
# Variables:
#   $count (Number) - How many had joined since it went.
changed-notice-besides = sent the notice to { $count ->
    [one] somebody who joined since
   *[other] { $count } people who joined since
  }
changed-corrected = sent a correction to { $count ->
    [one] one person
   *[other] { $count } people
  }
changed-cancelled = cancelled the meeting
changed-opened = opened the meeting to everybody
changed-called-to-order = called the meeting to order
# Variables:
#   $about (String) - What it was about, by its title.
#   $why (String) - What was wrong, in a sentence of theirs.
changed-record = put right what was written down about “{ $about }”: { $why }
changed-record-people = put right who was there: { $why }
# Variables:
#   $count (Number)
changed-minutes-sent = sent a draft of the minutes to { $count ->
    [one] one person
   *[other] { $count } people
  }
changed-adjourned = ended the meeting
# Who did it, where nobody did: it is on the agenda by what the documents have for the year.
the-year = The documents
# Variables:
#   $titles (String) - "“The plant order”, “The budget”"
changed-year-brought = put { $titles } on the agenda
changed-year-gone = don’t have { $titles } for this meeting any more
# When it was.
at = { DATETIME($at, month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }

## Asking for it

add = Add to the agenda
add-lede = What is it for?
# After the templates, for what none of them fits.
in-own-words = Something else
in-own-words-note = Write the motion in your own words.
own-words-title = Add a motion
own-words-lede = What do you want the group to decide?
# The other things there are to add, each a button to a page of its own.
instead = Is it something else?
add-motion = A Motion
add-report = A Report
add-amendment = A Change to the Documents
add-election = An Election
add-work = Work for a Committee
report = Give a report
report-lede = Tell the group what you or your committee has done, or what it should know. News and announcements are reports too.
work = Add work for a committee
work-lede = The group sends all of it to the committees at once. If nobody objects, that is all it takes.
work-committee = For which committee?
work-what = What is to be done?
work-what-note = Such as “raking the leaves”. It goes on the committee’s own agenda, and the group hears how it stands.
work-when = When?
# In the list of months, in place of one.
work-any-time = Any time
# Folded away, under the month.
work-on-a-day = By a day
work-day = By which day?
work-day-note = Then the month above doesn’t count.
# Under the words of something that the organization’s documents have for every year.
# Variables:
#   $policy (String) - "The garden’s year"
work-by-year = From “{ $policy }”.
# As somebody types what that has already.
# Variables:
#   $policy (String) - "The garden’s year"
#   $task (String) - "raking the leaves"
#   $date (Date) - The month it is done in.
work-known = “{ $policy }” has “{ $task }” already, in { DATETIME($date, month: "long") }. It comes to the meeting before that by itself.
work-known-sure = Add it all the same.
# Folded away, at something that is to be done.
work-move = Give to Others, or Take Off
work-whose = Whose is it?
# In that list, after the committees.
work-nobodys = Nobody’s. Take it off this agenda
work-whose-note = What is taken off isn’t brought again for that month.
work-why = Why is it taken off?
work-why-note = Whoever prepares the next meeting reads it.
# Over what is for no committee yet.
work-for-whom = For no committee yet
# Folded away: the same boxes for a second thing, and a third.
work-more = More for the same committee
amendment = Add a change to the documents
amendment-lede = The group votes on a draft from Procedure, in the words it has there.
election = Add an election
election-lede = For a position that somebody is elected to.

# Over the reports that are on the agenda and have nothing in them yet.
expected = On the agenda already
expected-note = These are waited for. Open yours to write it.

yours = What you asked for
is-on = On the agenda
is-asked = The meeting decides whether to take it up
is-aside = Set aside
is-withdrawn = Taken back
is-waiting = Not on the agenda yet

## What is written

title = What is it about?
title-note = A few words, as they show on the agenda: “New locks for the shed”.
motion = The motion
motion-note = What the group is to do, going on from the words above: “the organization buy two hoses, for up to $90”. This is what everybody votes on.
about = Why?
about-note = What people should know before the meeting. Leave an empty line between paragraphs.
about-amendment = Why change it?
about-election = What is there to know about it?
reporter = Whose report is it?
# An example beside the box.
reporter-note = An officer, a committee, or your own name.
report-title-note = For news, say what it is: “The water is back on”. Left empty, the agenda only says whose report it is.
report-text = The report
report-text-note = Write it here, or add it as a PDF. Leave an empty line between paragraphs. Photos go into the minutes with it.
# Before a link that says `report-add-motion`.
report-motion = A report is heard, and nobody votes on it. If the group should do something about it, send this first, and then add a motion as well.
report-add-motion = Add a Motion
mover = Whose motion is it?
mover-note = Left empty, it is yours.
# Of a change to the documents.
mover-nobody = Left empty, it is put to the group in nobody’s name.
minutes = How many minutes may it take?
minutes-unit = min
send = Add to the Agenda
send-report = Add the Report
sending = Adding…
# By the button.
may-move = The secretary or the chair may move it on the agenda.

## A change to the documents

draft = Which draft?
# Beside a draft: how far it is in Procedure.
draft-review = Sent for review. The group can adopt it.
# The same, before why a vote on it at this meeting doesn’t count, or not yet.
draft-sent = Sent for review.
draft-open = Still being written. It can’t be adopted until it is sent for review in Procedure.
# After those, where the draft waits for somebody's approval before it goes on the agenda.
# Variables:
#   $who (String) - "The Tool Committee", "The Tool Committee and the Pond Committee"
#   $count (Number) - How many there are in that.
draft-approved-first = { $who } { $count ->
    [one] approves
   *[other] approve
  } it first, before it goes on the agenda.

## From when on a vote on a change to the documents counts, where they want everybody to have had its words for some days

# On a meeting where not even everybody would be enough to decide anything, after why that is.
never-means = Reports can be heard there. Nothing that is decided counts. Ask an officer about it before the meeting: either more people need a vote, or that rule has to change.
# Before anybody has them. "Its" is the change's.
# Variables:
#   $day (Date) - The last day for that.
#   $days (Number) - How many days before the meeting that is.
counts-by = For a vote on it to count, everybody has to have its words by { DATETIME($day, month: "long", day: "numeric") }, { $days ->
    [one] a day
   *[other] { $days } days
  } before the meeting. Procedure sends them once the draft goes to review there.
# The same where its words are in the notice of the meeting.
counts-by-notice = For a vote on it to count, the notice has to go by { DATETIME($day, month: "long", day: "numeric") }, { $days ->
    [one] a day
   *[other] { $days } days
  } before the meeting.
# It is up for review, and its words are on their way to everybody, by email or by letter. That can take days.
counts-telling = Not everybody has been told of it yet, and the { $days ->
    [one] day that it takes starts
   *[other] { $days } days that it takes start
  } once they have. For a vote at this meeting to count, that has to be by { DATETIME($day, month: "long", day: "numeric") }.
# The same, and that day is over. When everybody had been told can be known later than it was.
counts-telling-late = Procedure doesn’t have it yet that everybody has been told of it. A vote at this meeting counts only if they had been by { DATETIME($day, month: "long", day: "numeric") }, { $days ->
    [one] a day
   *[other] { $days } days
  } before it.
# The same, where nobody can say how many days it takes.
counts-once-told = Not everybody has been told of it yet, and a vote on it may not count until they have.
# That day is over.
counts-late = A vote on it doesn’t count at this meeting. Everybody had to have its words by { DATETIME($day, month: "long", day: "numeric") }, { $days ->
    [one] a day
   *[other] { $days } days
  } before it.
# They have them, but not for long enough by then.
# Variables:
#   $day (Date) - The first day on which it counts, which is after the meeting.
counts-from = A vote on it doesn’t count at this meeting. It does from { DATETIME($day, month: "long", day: "numeric") } on, when everybody has had its words for long enough.

draft-other = Another, by its address
draft-other-note = Where a committee approves it first, its page here says so once it is sent.
address = Its address in Procedure
address-note = Copy it from the bar of the browser while the draft is open.
no-drafts = There is no draft to vote on in Procedure, so one can only be added by its address.
drafts-not-asked = The drafts in Procedure could not be looked up just now. You can add one by its address.
no-procedure = Procedure is not connected to this site
no-procedure-note = A change to the documents starts there, as a draft. You can still add a motion with the words in it.

## An election

position = Which position?
position-note = As your documents call it.
# Beside a position.
# Variables:
#   $name (String) - Who holds it now, or several of them.
#   $until (Date) - When their term is over.
held-by = { $name } holds it now.
held-until = { $name } holds it until { DATETIME($until, dateStyle: "long") }.
held-by-nobody = Nobody holds it now.
held-not-asked = Who holds it could not be looked up just now.
held-label = Held now by
nobody = Nobody
until = Until
# Variables:
#   $date (Date) - The day a term is over.
day-long = { DATETIME($date, dateStyle: "long") }
# Variables:
#   $years (Number) - How long somebody has it for.
term = Term
term-years = { $years ->
    [one] One year
   *[other] { $years } years
  }
seats = To elect
elected-for = For
elected-for-rest = The rest of a term
term-begins = The new term begins
term-ends = The new term ends
election-note = It is decided by a ballot at the meeting. Whoever is elected is written down here, and the position changes hands once the meeting is over.

if-adopted = If it is adopted

## Its own page

proposed = Proposed
from = From
time = Time
why = Why
the-report = The report
report-missing = Nothing is written yet.
write-report = Write It Here
change-report = Change It
files = To read beforehand
what-it-changes = What it changes
# At a meeting of a committee, or of a board that has members over it.
# Of a motion that somebody moved at the last meeting, where nobody had had its words.
bylaws-as-sent = It would change our bylaws. We vote on it in the very words that go out with the notice.
aside-title = This was set aside.
aside-note = It is not on the agenda. The secretary or the chair can put it back.
# It was sent to a committee, which goes on with it whether it is on this agenda or not.
# Variables:
#   $committee (String) - "The Tool Committee"
aside-with-them = { $committee } still has it.
asked-title = This came after the agenda closed.
asked-note = As the meeting begins, the chair asks whether to take it up.
withdrawn-title = This was taken back.
waits-title = This is not on the agenda yet.
# Under it, whoever approves it first: those who know, and those who don’t.
# Variables:
#   $who (String) - "The Tool Committee", "The Tool Committee and the Pond Committee"
#   $count (Number) - How many there are in that.
waits-told = { $who } { $count ->
    [one] approves it first, and was told.
   *[other] approve it first, and were told.
  }
waits-not-told = { $who } { $count ->
    [one] approves it first, and will be told.
   *[other] approve it first, and will be told.
  }
waits-no-head = { $who } { $count ->
    [one] approves it first. Nobody heads that committee, so nobody there was told yet.
   *[other] approve it first. Nobody heads those committees, so nobody there was told yet.
  }
waits-no-committee = { $who } { $count ->
    [one] approves it first. There is no such committee yet, so nobody was told.
   *[other] approve it first. There are no such committees yet, so nobody was told.
  }
# After those.
# Variables:
#   $count (Number) - How many are yet to approve it.
waits-then = It goes on the agenda by itself as soon as { $count ->
    [one] it is approved.
   *[other] all of them have approved it.
  }
the-work = What there is to do
answer-without-meeting = Answer without a Meeting
not-added = A file was not added.

## Changing it

change = Change it
# Of the motion that somebody else approves the minutes, before a long time without a meeting.
who-approves = Who approves them?
# On the fold of something that is to be voted on, and has no words for that yet.
write-words = Write what there is to vote on
save = Save
saved = Saved.
change-files = Change the files
caption = What is under it
caption-note = Shown under the photo, and in the minutes.
alt = What is on it?
alt-note = For somebody who can’t see it: “A gate with a broken hinge”.
remove = Remove
place = Its place on the agenda
# Variables:
#   $place (Number) - Where it is, counted from the top.
#   $count (Number) - How many there are.
#   $section (String) - Which part of the agenda it is in.
place-in = Number { $place } of { $count }, under “{ $section }”.
place-of = Number { $place } of { $count }.
move-up = Move Up
move-down = Move Down
moved = Moved.
set-aside = Set it aside
set-aside-note = It goes from the agenda, and whoever asked for it gets an email with what you write here.
set-aside-why = Why
set-aside-button = Set Aside
put-back = Put It Back
take-back = Take it back
take-back-note = It goes from the agenda, and nobody is told.
take-back-button = Take It Back
take-back-sure = Take this off the agenda?
keep = Keep It

## The blanks of one from a template

# Over the boxes for whoever may only fill in what was left open.
fill-in = Fill it in
fill-in-lede = It was left open. Once it is filled in, everybody sees it on the agenda.
# To the head of the committee that the last meeting sent the motion to.
# Variables:
#   $committee (String) - "Tool Committee"
fill-in-committee = The meeting sent this to the { $committee }. What you fill in here shows as what the committee found out, and the meeting can still change it.
fill-in-button = Fill It In
filled-in = Filled in.
document-next = You can add it on the next page.
# Beside one of the files: it is the document that goes with the motion.
# Variables:
#   $what (String) - "The project document"
#   $name (String) - A file: "plan.pdf".
document-named = { $what }: { $name }

## What the organization's documents say about a motion like it

they-say = What your documents say
they-say-unread = Your documents can’t be read just now, so something may be missing here. Try again in a few minutes.
# Variables:
#   $who (String) - Who approves it, in the words of the documents: "the treasurer".
#   $amount (String) - "$40"
spending = { $who } can approve { $amount }.
spending-in-budget = If it is in the budget, { $who } can approve { $amount }.
spending-not-in-budget = If it is not in the budget, { $who } can approve { $amount }.
spending-besides = A routine bill, or an emergency, can be for somebody else to approve.
# After what they say of an amount.
spending-still = You can still make the motion.
# Over what a project's document has to say.
proposal-asks = What its document has to say:
project-asks = What a project needs before it starts:
event-asks = What an event needs before it is held:
# Variables:
#   $days (Number) - From the meeting to the event.
event-days = { $days ->
    [0] It would be on the day of the meeting.
    [one] It would be 1 day after the meeting.
   *[other] It would be { $days } days after the meeting.
  }
event-more = There can be more to it where something is charged, there is alcohol or loud music, or guests are invited.

## What is wrong with a box

needs-title = Say in a few words what it is about.
needs-motion = Say what the group is to do, such as “the organization buy two hoses, for up to $90”. If there is nothing to decide, give a report instead.
needs-reporter = Say whose report it is.
needs-draft = Pick a draft, or give the address of one.
no-such-draft = There is no draft at that address.
not-asked = Procedure could not be asked just now. Try again in a few minutes.
needs-position = Say which position it is for.
not-minutes = A whole number of minutes, such as 10.

## What is read beside it

# To somebody whose browser has no JavaScript.
attach-next = You can add documents and photos on the next page.
# Beside a file, to whoever added it.
locked-file = This PDF is protected. If it asks for a password, nobody else can open it. Save it again without one.

## The ballots of a vote on paper

slips = Ballots to print
# Variables:
#   $count (Number) - How many there are.
#   $voters (Number) - How many may vote.
slips-note = There are { $count }: one for each of the { $voters } who may vote, and a few more. Cut them along the lines.
# Under the name of the organization.
# Variables:
#   $name (String) - "General meeting".
#   $date (Date) - When it is.
slip-when = { $name }, { DATETIME($date, dateStyle: "long") }
# Variables:
#   $round (Number) - Which vote it is: 2 where nobody had enough in the first.
slip-round = Vote { $round }.
slip-mark-one = Mark one.
# Variables:
#   $seats (Number) - How many are elected at once.
slip-mark-up-to = Mark up to { $seats }.
# Read out in the place of the line to write on.
slip-other-name = Another name

## An election before its meeting: who stands, voting from home, and how one is planned

election-who-stands = Who stands
election-nobody-stands = Nobody yet
# Variables:
#   $name (String) - Who nominated them: "Dan W.", or "Nominating Committee".
election-nominated-by = Nominated by { $name }
election-stands-themselves = Stands on their own
election-not-asked = Has yet to say whether they would serve
election-was-elected = Elected
election-elected-not-said = Elected, and has yet to say whether they take it
# For whoever keeps the meeting alone.
election-said-no = Would rather not
election-stood-down = Stood down
election-may-not-serve = May not serve in this position.
election-may-not-seen = Only you see this. They are not on the ballot.
election-may-serve-unknown = The documents don’t tell whether they may serve. Look into it before the meeting.
# Variables:
#   $why (String) - What the documents ask, in their words: a sentence, or several.
election-may-serve-asks = The documents ask something that nobody here knows of them. { $why } Look into it before the meeting.
election-stand-down = Stand Down
election-you-stand = You stand in this election.
election-you-were-elected = You were elected.
election-you-may-not = By our documents you can’t serve in this position. Ask the secretary why.
election-own-words = A few words about yourself
election-own-words-note = Everybody can read them here before the vote.
election-save-words = Save
election-saved = Saved
election-nominate-somebody = Nominate somebody
election-nominate-lede = They are asked whether they would serve, and everybody sees that it was you.
election-who-to-nominate = Who?
# Where whoever sends it heads a committee.
election-in-whose-name = In whose name?
election-my-own = Mine
election-nominate = Nominate
election-nominated = Nominated
election-from-home = Vote from home
election-from-home-lede = If you can’t come, you can send your ballot now. It is sealed until the vote, and counted with the others.
election-from-home-came = If you come after all, it is thrown away unopened, and you vote there.
election-from-home-words = If the words are changed at the meeting before the vote, it doesn’t count: it was a vote on other words.
election-vote-from-home = Vote from Home
election-sent = Your ballot is sent.
election-sent-note = You can change it, or take it back, until the vote at the meeting begins.
election-change-ballot = Change It
election-take-back = Take It Back
election-taken-back = Taken back
# For whoever keeps the meeting.
election-sent-some = Somebody has voted from home. How many is not said, as that could tell how they voted.
election-sent-none = Nobody has voted from home yet.
election-not-from-home = Nobody can vote on this from home any more. Come to the meeting, or send the secretary a word.
election-read-it = Read all of it
election-other-position = Another position
election-other-position-note = One that your documents don’t have.
election-seats = How many do you elect?
election-kind = What for?
election-kind-term = A new term
election-kind-vacancy = The rest of a term
election-kind-vacancy-note = Somebody left before theirs was over.
election-from = From which day?
election-from-note = Left empty, it is the day of the meeting.
election-until = Until which day?
# Variables:
#   $years (Number) - How long a term is by the documents: 2, or 0.5.
election-until-note-term = Left empty, it is as long as your documents have a term, { $years ->
    [one] a year
   *[other] { $years } years
  } from the day it begins. For the rest of a term, write the day that one ends.
election-until-note = Left empty, they have it until somebody else is elected.
# Variables:
#   $most (Number) - The most that can be elected at once.
election-needs-seats = Write how many, as a number from 1 to { $most }.
election-needs-day = This is not a day.
election-needs-later = This is before it begins.

# The minutes of a meeting that is over.
the-minutes = Minutes
minutes-to-write = There is a draft, made from what was written down at the meeting. Look it over, and send it.
minutes-not-yet = They are being written. Everybody who was invited is sent a draft.
# Variables:
#   $at (Date)
minutes-were-sent = A draft was sent on { DATETIME($at, month: "long", day: "numeric") }. A meeting approves it.
minutes-are-approved = They are approved.
# After one of those.
# Variables:
#   $by (Date)
minutes-due-by = It is to be sent by { DATETIME($by, month: "long", day: "numeric") }.
minutes-write = Write the Minutes
minutes-go-on = Go On Writing

# What a meeting that is over decided, and how far that has come.
decided = What it decided
# Variables:
#   $count (Number) - How many decisions.
decided-left = { $count ->
    [one] One decision is not carried out yet.
   *[other] { $count } decisions are not carried out yet.
  }
# Under it, each has a link to where that is done.
# Variables:
#   $count (Number) - How many changes.
decided-not-in-force = { $count ->
    [one] One change to your documents was adopted, and isn’t in force yet. An officer puts it into force in Procedure.
   *[other] { $count } changes to your documents were adopted, and aren’t in force yet. An officer puts them into force in Procedure.
  }
# A link.
# Variables:
#   $title (String) - "How the bylaws are changed"
decided-in-procedure = “{ $title }” in Procedure
decided-finished = This meeting is finished: its minutes are out, and nothing it decided is left open.
decided-none-left = Nothing it decided is left open. The meeting is finished once its minutes are out.
decided-see = See What It Decided
decided-still = Still open
decided-still-note = Something has to carry these out, or you both have to say that it is what was decided. Until then you are both reminded once a week, and the next agenda says how many there are.
decided-rest = The rest
decided-all = Everything it decided
decided-rest-note = What somebody does by hand stays on their list until they say that it is done.
decided-nothing = It decided nothing
decided-nothing-note = Everything that a meeting adopts shows here.
decided-not-over = What it adopts shows here once it is over.
changes-nothing = If this motion changes something in your documents, or something that a service keeps, you can say so now. The meeting then votes on the exact change. Once that is adopted, an officer puts a change to your documents into force in Procedure, and a service does its part by itself.
# Buttons.
changes-say = Say What It Changes
changes-add = Say What Else It Changes

## All of what a change to the documents does, to be read as a whole

# Over what a rule answers, or says. Once a change is in force: "Before" and "Now". Until then: "Now", and "If it is adopted", the day it holds from, or "After".
whole-before = Before
whole-now = Now
whole-if-adopted = If it is adopted
whole-after = After
# What is in force by now is something else than what was decided.
whole-decided = What was decided
# The minutes put it right since.
whole-at-first = At first
whole-go-by = What the apps go by
whole-go-by-note = Nobody wrote these words: they are worked out from the rules that the apps ask.
whole-left-out = These words leave out something that has changed. The rule itself has it.
# Over a case that a rule was asked about: “Joined on December 1”.
whole-example = For example
whole-no-rule = No rule
# Over a rule as a program reads it, folded away.
whole-rego = The rule itself (Rego)
# Variables:
#   $date (Date) - The day the minutes were approved.
whole-corrected = Corrected with the minutes that were approved on { DATETIME($date, dateStyle: "long") }
whole-read = Read All of It
# Before the vote, over the way to the draft.
whole-say-there = Is something in it not right? Say so in Procedure, beside the words it is about, while it can still be changed.

## A decision as it was written down, and corrections of that

change-was-decided = What the meeting decided
change-means = What it was taken to mean
change-means-nobody = Nobody has said yet what it comes to. The chair and the secretary do.
change-is-right = Is it right?
# Variables:
#   $name (String) - The meeting that approves the minutes.
#   $date (Date) - Its day.
change-until = The minutes are on the agenda of { $name } on { DATETIME($date, dateStyle: "long") }. Until that meeting opens, you can suggest a correction.
change-until-none = The minutes wait for a meeting to approve them, and none is planned yet. Until one opens, you can suggest a correction.
# Variables:
#   $name (String) - The meeting that approves the minutes.
change-until-opened = { $name } approves the minutes. Say there what is not right.
change-until-approved = The minutes are approved. To change what they say takes a motion of its own.
change-in-the-words = It was voted on in the words that were sent out before the meeting. So neither those nor the rules can be corrected. What the minutes have of it can, such as the count or a name.

suggest = Suggest a Correction

suggested = Suggested corrections
# Variables:
#   $names (String) - One person, or several: “Dan W. and Eva S.”
#   $date (Date)
suggested-by = From { $names }, { DATETIME($date, month: "long", day: "numeric") }
# Variables:
#   $why (String) - Why, as a sentence.
suggested-why = Why: { $why }
# Variables:
#   $words (String) - What somebody wrote at first.
suggested-first = At first: { $words }
# Variables:
#   $says (String) - What would come of it, as sentences: "It was lost, and not adopted."
suggested-comes = What comes of it: { $says }
suggested-came-otherwise = By the votes and our documents something else came of it. Change what this says first.
suggested-needs-may = By these votes somebody who was written in is elected. Say first whether they may serve, where you change its words.
suggested-waits = The meeting that approves the minutes settles it.
# Variables:
#   $name (String) - Who put it right.
#   $date (Date)
suggested-taken-in = Put right by { $name } on { DATETIME($date, month: "long", day: "numeric") }. The meeting hears of it.
suggested-brought = It is before the meeting now.
# Buttons.
suggested-take-back = Take It Back
suggested-take-in = Put It Right Now
suggested-is-right = It Is Put Right
suggested-take-in-note = Then the minutes are a new draft, and the chair and the secretary each say again that they are right.
suggested-is-right-note = There is no box for this one. Put it right by hand, and then say so here.
suggested-words = Change Its Words
suggested-same = Somebody Else Says the Same
suggested-same-which = Which one?
suggested-same-note = One of them stays, with everybody’s name on it.
suggested-together = Put Them Together
suggested-needs-which = Say which one.
suggested-has-opened = The meeting that approves the minutes is open. Say there what is not right.
suggested-too-early = That can be done once the meeting is over.
suggested-carried-out = It was voted on in these very words, so it can’t be corrected this way.
