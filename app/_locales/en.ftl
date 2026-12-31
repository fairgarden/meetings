# What is said by email, whichever it is, and what a meeting and what is on its
# agenda are called, in an email and on a page alike. The rest of what an email
# says is here too.
# Whoever looks after deliveries can read an email as well, so what only some may
# know is on a page, and an email leads there.

# At the foot of every one of them.
# Variables:
#   $name (String) - What the site is called.
answer-this = You can answer this email. Somebody at { $name } reads it.

## What a meeting is called, where it has no title of its own

general-meeting = General meeting
special-meeting = Special meeting
annual-meeting = Annual meeting
board-meeting = Board meeting
special-board-meeting = Special board meeting
executive-meeting = Executive committee meeting
special-executive-meeting = Special executive committee meeting
# Variables:
#   $body (String) - Who meets, as the organization calls them: "Tool Committee".
body-meeting = { $body } meeting
special-body-meeting = Special meeting of the { $body }

## Who meets

the-members = Members
the-board = Board
the-executive = Executive committee

# Somebody who has not said what to call them.
a-member = A member

## What is on an agenda, where it has no title of its own

# Variables:
#   $date (Date) - The day of the meeting whose minutes they are.
item-minutes = Minutes of { DATETIME($date, dateStyle: "long") }
# Where there are minutes of two meetings on one day.
#
# Variables:
#   $date (Date) - The day of the meeting that the minutes are of.
#   $name (String) - What that meeting is called: "General meeting".
item-minutes-named = Minutes of { DATETIME($date, dateStyle: "long") } ({ $name })
item-minutes-last = Minutes of the last meeting
# Variables:
#   $who (String) - Whose report it is: "Treasurer", "Tool Committee".
item-report = Report of the { $who }
item-report-plain = Report
# Variables:
#   $position (String) - What somebody is elected to: "Treasurer".
item-election = Election of the { $position }
item-untitled = Something with no title yet
# Of an election that an earlier meeting didn't come to the end of, once somebody was elected there after all: its count was put right.
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many they are.
#   $date (Date) - When that meeting was.
seat-filled = { $count ->
    [one] This is filled by now: { $names } was elected on { DATETIME($date, month: "long", day: "numeric") }, as the minutes of that meeting say.
   *[other] These are filled by now: { $names } were elected on { DATETIME($date, month: "long", day: "numeric") }, as the minutes of that meeting say.
  }
# Of an election, before the meeting.
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many they are.
who-stands = { $count ->
    [one] { $names } stands for it.
   *[other] { $names } stand for it.
  }

## How a motion reads

# Before it is made: on an agenda, and in the notice of a meeting.
# Variables:
#   $name (String) - Whose motion it is: "Dan W.".
#   $what (String) - What the group is to do: "the organization buy two hoses.",
#     or "to ask the city for a second water line."
#   $as (String) - "to" where it says what to do, as the second of these, and "that" for any other.
moves =
  { $as ->
    [to] { $name } moves { $what }
   *[that] { $name } moves that { $what }
  }
# From when it is made at the meeting.
moved =
  { $as ->
    [to] { $name } moved { $what }
   *[that] { $name } moved that { $what }
  }
# With nobody's name to it.
motion-of-nobody =
  { $as ->
    [to] Motion: { $what }
   *[that] Motion: that { $what }
  }
# In the minutes, where all of it is over.
# Variables:
#   $what (String) - What the group was to do: "the organization buy two hoses."
#   $as (String) - "to" or "that", as in the ones before.
moved-by-nobody =
  { $as ->
    [to] It was moved { $what }
   *[that] It was moved that { $what }
  }
# The word that a motion begins with which says what to do. It is a part of the
# motion, so nothing is put before it.
motion-to = to
# How somebody says a motion aloud, up to where its own words begin. Typed all
# the same, it is taken off. Any number of them, with “ / ” between two. Those
# for what is to be done end in the word over this.
motion-starts = I move that / I would like to move that / I’d like to move that / I want to move that / it was moved that / move that / that / I move to / I would like to move to / I’d like to move to / I want to move to / it was moved to / move to
# The same after somebody’s name.
motion-starts-named = moves that / moved that / would like to move that / moves to / moved to / would like to move to
# What the box for a motion begins with, to go on from or to type over. It goes
# on from "that".
motion-begins = the organization
# What was moved as a sentence of its own, under "Dan W. moved to change the words."
# Variables:
#   $words (String) - As in the ones before: "the organization buy two hoses."
that-words = That { $words }

## What the group is to do, where nothing else is said: it goes on from "that"

# Variables:
#   $date (Date) - The day of the meeting whose minutes they are.
motion-minutes = the minutes of { DATETIME($date, dateStyle: "long") } be approved.
# Where there are minutes of two meetings on one day.
#
# Variables:
#   $date (Date) - The day of the meeting that the minutes are of.
#   $name (String) - What that meeting is called: "General meeting".
motion-minutes-named = the minutes of { DATETIME($date, dateStyle: "long") } ({ $name }) be approved.
motion-minutes-last = the minutes of the last meeting be approved.
# Variables:
#   $what (String) - What is changed, by its title: "Smaller plots".
motion-amendment = the change “{ $what }” be adopted.
# The same at a meeting of a committee or a board that can't adopt it: only the
# members can.
motion-amendment-advice = the members be advised to adopt the change “{ $what }”.

## What an item on it has attached

# Before the names of what there is.
label-attached = Attached
# A report that was written here, and not added as a file.
attached-report = The report
# How a draft changes the documents.
attached-change = The change
# Where it is further down the same page, on paper as well.
# Variables:
#   $what (String) - "The report", "The change".
attached-below = { $what } (below)
# After the names of three.
# Variables:
#   $count (Number) - How many more there are.
attached-more = and { $count }{ "\u00A0" }more
count-documents = { $count ->
    [one] 1{ "\u00A0" }document
   *[other] { $count }{ "\u00A0" }documents
  }
count-photos = { $count ->
    [one] 1{ "\u00A0" }photo
   *[other] { $count }{ "\u00A0" }photos
  }

## What is still open in a motion

# Stands in the motion for a line to write on.
# Variables:
#   $what (String) - What it asks for: "how much".
blank-open = ______ ({ $what }: to be filled in at the meeting)
# The same where somebody suggests who finds it out, which is said after the motion.
# Variables:
#   $what (String) - What it asks for: "how much".
blank-open-elsewhere = ______ ({ $what })
# After a motion.
# Variables:
#   $what (String) - One, or several: "how much", "how much and the date".
blanks-at-meeting = To be filled in at the meeting: { $what }.
# Variables:
#   $what (String) - "the project document"
document-at-meeting = To be brought to the meeting: { $what }.
# Nobody said what is to become of it.
# Variables:
#   $what (String) - "the project document"
document-missing = Still to be added: { $what }.
# Variables:
#   $name (String) - Whose motion it is: "Eva S.".
#   $committee (String) - "Tool Committee"
#   $what (String) - One, or several: "how much", "how much and the date".
blank-suggested = { $name } suggests that the { $committee } works out { $what }.
# Variables:
#   $committee (String) - "Tool Committee"
#   $what (String) - One, or several: "how much", "how much and the date".
blank-suggested-by-nobody = It is suggested that the { $committee } works out { $what }.
# Variables:
#   $name (String) - Whose motion it is: "Eva S.".
#   $committee (String) - "Tool Committee"
#   $what (String) - "the project document"
document-suggested = { $name } suggests that the { $committee } writes { $what }.
# Variables:
#   $committee (String) - "Tool Committee"
#   $what (String) - "the project document"
document-suggested-by-nobody = It is suggested that the { $committee } writes { $what }.
# The same committee finds something out, and writes the document as well.
# Variables:
#   $name (String) - Whose motion it is: "Eva S.".
#   $committee (String) - "Tool Committee"
#   $what (String) - One, or several: "how much", "how much and the date".
#   $document (String) - "the project document"
both-suggested = { $name } suggests that the { $committee } works out { $what }, and writes { $document }.
# Variables:
#   $committee (String) - "Tool Committee"
#   $what (String) - One, or several: "how much", "how much and the date".
#   $document (String) - "the project document"
both-suggested-by-nobody = It is suggested that the { $committee } works out { $what }, and writes { $document }.
# What a committee that a motion was sent to filled in.
# Variables:
#   $committee (String) - "Tool Committee"
#   $what (String) - "$380", "Saturday, May 15, 2027"
blank-says = The { $committee } says: { $what }.

## Who something is from

# Variables:
#   $name (String) - A member, or a committee.
from = From { $name }
# Of a report that is called something else, or that a member gives.
# Variables:
#   $name (String) - Who gives it: "Tool Committee", "Finn L.".
report-from = Report from { $name }
# Of what the organization has every year, by whoever its documents say brings it.
# Variables:
#   $who (String) - "the treasurer", "the Tool Committee"
brought-by = Brought by { $who }
from-last-meeting = From the last meeting
from-last-meeting-passed = Passed over at the last meeting
from-last-meeting-postponed = Put off at the last meeting
from-last-meeting-not-yet = The last meeting voted for it before that could count
from-last-meeting-tabled = Laid on the table at the last meeting
from-last-meeting-referred = The last meeting asked for this report
from-last-meeting-sent = The last meeting sent this to a committee
# Variables:
#   $committee (String) - "the Tool Committee"
from-last-meeting-work = Sent to { $committee } to do

## What is sent to a committee, and what it says of that

# Beside something that comes back from one.
# Variables:
#   $committee (String) - "the Tool Committee"
#   $said (String) - What it says: "adopt", "other-words", "not", "more-time", "report" where it only wrote something, or "nothing".
sent-to = Sent to { $committee }, { $said ->
    [adopt] which recommends that it be adopted
    [other-words] which recommends it with other words
    [not] which recommends that it not be adopted
    [more-time] which asks for more time
    [report] which has reported on it
   *[nothing] which has yet to report on it
  }
# The same for the committee, on its own agenda.
# Variables:
#   $who (String) - "the members", "the Tool Committee"
#   $has (String) - "yes" where there is a day by which.
#   $by (Date) - That day.
sent-for-report = Sent by { $who } for a report{ $has ->
    [yes] {" "}by { DATETIME($by, month: "long", day: "numeric") }
   *[no] {""}
  }
sent-as-work = Sent by { $who } to be done{ $has ->
    [yes] {" "}by { DATETIME($by, month: "long", day: "numeric") }
   *[no] {""}
  }
sent-for-approval = It goes on the agenda of { $who } once it is approved here{ $has ->
    [yes] , by { DATETIME($by, month: "long", day: "numeric") }
   *[no] {""}
  }
sent-by-taken-back = Sent by { $who }, who took it back since
# Variables:
#   $words (String) - "look at this, and at what others pay."
they-asked = They asked: “{ $words }”
# The words of a motion that a committee makes, after "that".
# Variables:
#   $committee (String) - "the Tool Committee"
#   $title (String) - What it was sent: "A third hose"
#   $words (String) - How it would read: "the organization buy three hoses"
recommend-adopt = { $committee } recommend that “{ $title }” be adopted.
recommend-not = { $committee } recommend that “{ $title }” not be adopted.
recommend-more-time = { $committee } ask for more time for “{ $title }”.
recommend-other = { $committee } recommend that “{ $title }” be adopted with other words: “{ $words }.”
# Once that is so.
# Variables:
#   $committee (String) - "The Tool Committee"
#   $what (String) - "adopt", "other-words", "not", or "more-time"
committee-recommends = { $what ->
    [adopt] { $committee } recommends that it be adopted.
    [other-words] { $committee } recommends it with other words.
    [not] { $committee } recommends that it not be adopted.
   *[more-time] { $committee } needs more time for it.
  }

# Something that a committee is to do.
# Variables:
#   $task (String) - "Raking the leaves"
#   $when (String) - "day" for by a day, "month" for sometime in a month, "some" for each of a few, "row" for every one from the first to the last, "none" for neither.
#   $date (Date) - That day, or one in that month, or in the first of them.
#   $until (Date) - One in the last of them.
#   $months (String) - Those few by their names: "January and February"
task-due = { $when ->
    [day] { $task }, by { DATETIME($date, month: "long", day: "numeric") }
    [month] { $task }, in { DATETIME($date, month: "long") }
    [some] { $task }, in { $months }
    [row] { $task }, from { DATETIME($date, month: "long") } to { DATETIME($until, month: "long") }
   *[none] { $task }
  }
# The same within the sentence of a motion.
task-in-motion = { $when ->
    [day] { $task } (by { DATETIME($date, month: "long", day: "numeric") })
    [month] { $task } (in { DATETIME($date, month: "long") })
    [some] { $task } (in { $months })
    [row] { $task } (from { DATETIME($date, month: "long") } to { DATETIME($until, month: "long") })
   *[none] { $task }
  }
# Variables:
#   $task (String) - "Raking the leaves, in January"
#   $date (Date) - The day it was done on.
task-done = { $task }: done on { DATETIME($date, month: "long", day: "numeric") }.
# Variables:
#   $task (String) - "Raking the leaves, in January"
#   $says (String) - What is in the way: "We need two more rakes."
task-says = { $task }: { $says }
# The words of a motion that sends work to committees, after "that".
# Variables:
#   $committee (String) - "the Tool Committee"
#   $tasks (String) - "sharpening the tools (in January) and oiling the mower (in March)"
work-for-one = the following be referred to { $committee }: { $tasks }.
work-goes-to-one = the following is referred to { $committee }: { $tasks }.
work-went-to-one = the following was referred to { $committee }: { $tasks }.
work-part = to { $committee }, { $tasks }
# Variables:
#   $part (String) - "to the Garden Committee, raking the leaves (in January)"
work-last = and { $part }
# Variables:
#   $parts (String) - Each of them after the one before, with a semicolon between.
work-for-several = the following be referred: { $parts }.
work-goes-to-several = the following is referred: { $parts }.
work-went-to-several = the following was referred: { $parts }.
# Variables:
#   $committee (String) - "the Tool Committee"
work-title-one = Work for { $committee }
# How far a committee is with its work, for whoever sent it there: also while nothing is done yet.
# Variables:
#   $committee (String) - "the Tool Committee"
work-done-title = How the work of { $committee } stands
# On the committee's own agenda.
# Variables:
#   $who (String) - "the members", "the board"
work-title-from = Work from { $who }
work-title = Work for the committees
# Over what nobody has said yet whose it is.
work-of-nobody = No committee yet
# With what goes to committees by one motion, before that is decided.
# Variables:
#   $by (String) - "consent" where the chair asks whether anybody objects, "vote" where it is moved like anything else.
#   $count (Number) - How many committees.
work-goes-on = { $by ->
    [consent] If nobody objects, this goes on
   *[vote] If this is adopted, it goes on
  } { $count ->
    [one] the committee’s agenda
   *[other] the agendas of these committees
  }.
# Something that a committee does every year, on its own agenda.
# Variables:
#   $months (String) - "March", "March and April"
work-done-in = To be done in { $months }.

## What the year has on an agenda

# Beside something that the organization has every year, by what its documents have it in.
# Variables:
#   $policy (String) - "The garden’s year"
from-policy = From “{ $policy }”
# What a committee is to do, in one line of an email.
# Variables:
#   $name (String) - "Tool Committee"
#   $lines (String) - "Raking the leaves, in January; trimming the vines, in February"
part-in-line = { $name }: { $lines }

# Of something that is voted on, as long as whoever brings it has not written the motion.
words-to-come = What there is to vote on is still to be added.
words-never-came = Nobody has written what there is to vote on, so it is there to be talked about.
# Something that was dealt with at another meeting.
# Variables:
#   $title (String) - "The treasurer’s report"
#   $date (Date) - The day of that meeting.
done-on = { $title }, { DATETIME($date, month: "long", day: "numeric") }

## Of a change to the documents that a committee approves before it is on the members’ agenda

# Variables:
#   $who (String) - "The Tool Committee"
#   $count (Number) - How many there are in that.
approval-waits = { $count ->
    [one] { $who } approves
   *[other] { $who } approve
  } it first. It goes on the agenda once they have.
# Variables:
#   $who (String) - "the Tool Committee"
approval-met = Approved by { $who }.
approval-changed = Its words have changed since { $who } approved it.

## Where a meeting is, and what there is to know of the place

# Nobody there has said yes to it, so it may still be another.
# Variables:
#   $place (String) - A place with its address: "The library, 5 Elm Street".
place-not-booked = { $place } (not booked yet)
# It is held somewhere, and nobody knows where.
place-not-known = Not known yet
label-door = How to find it
label-wheelchair = Wheelchair access
label-restroom = Restroom
# What else there is to know of it: "Ask for the key at the desk".
label-restroom-note = About the restroom
# Whether somebody in a wheelchair gets in.
wheelchair-yes = Yes
wheelchair-no = No
restroom-yes = Yes
restroom-accessible = Yes, wheelchair accessible
restroom-no = None
# Nobody has asked, which is not a no.
unknown-yet = We don’t know yet

## What is asked of somebody by email

# On the button to the page of a meeting.
open-the-meeting = Open the Meeting
label-when = When
label-where = Where
label-call = Call
label-purpose = Purpose
label-agenda = Agenda
# What the button says to somebody who uses Google's calendar, or Outlook, or another.
calendar-google = Google Calendar
calendar-outlook = Outlook
calendar-file = Other Calendars
status-changed = Changed
# In place of an agenda.
agenda-empty = Nothing is on the agenda yet.
agenda-on-page = The agenda is on the page of the meeting. The secretary or the chair may still move things on it.
agenda-attached = The agenda is attached too, to print.
cannot-come = Can’t come? Say so on the page of the meeting, so that the chair knows.

# In the notice and the reminder, where the documents have voting from home.
# Variables:
#   $what (String) - What is voted on: “Two new hoses” and “President”.
#   $date (Date) - The day of the meeting.
vote-at-home = If you can’t come and you have a vote, you can vote from home on { $what }. The page of the meeting has the way to it, until the meeting votes on it on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# One of those.
# Variables:
#   $title (String) - What it is called on the agenda: Two new hoses.
vote-at-home-what = “{ $title }”

## The notice of a meeting

# Variables:
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - Its day.
notice-subject = { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
notice-lede = This is the notice of the meeting: when and where it is, and what it is about.
# A special meeting has one purpose, and decides nothing else.
notice-lede-special = This is the notice of a special meeting. It decides what it was called for, and nothing else.
# A letter was mailed to some, and then something changed before everybody was told.
notice-instead = If you got a letter about this meeting before, use this notice instead.
# What the file is called that has the agenda in it.
# Variables:
#   $day (String) - The day of it, as 2027-01-12.
agenda-file = Agenda { $day }.pdf

## That something it decided is not carried out yet

# Variables:
#   $count (Number) - How many decisions.
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - Its day.
decisions-left-subject = { $count ->
    [one] One decision is
   *[other] { $count } decisions are
  } not carried out yet: { $name }, { DATETIME($date, month: "long", day: "numeric") }
decisions-left-what = Something still has to carry them out, or one of you has yet to say that it is what was decided. The page says which they are, and what each waits for.
decisions-left-until = You are both reminded once a week until none of them is left. What somebody does by hand isn’t among them.
decisions-left-open = See What Is Left
# The subject where nothing else is left.
# Variables:
#   $count (Number) - How many changes to the documents.
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - Its day.
changes-left-subject = { $count ->
    [one] A change to your documents is
   *[other] { $count } changes to your documents are
  } not in force yet: { $name }, { DATETIME($date, month: "long", day: "numeric") }
# Variables:
#   $count (Number) - How many changes to the documents.
changes-left-what = { $count ->
    [one] A change to your documents was adopted, and waits for an officer to put it into force in Procedure. The page has the way there.
   *[other] { $count } changes to your documents were adopted, and wait for an officer to put them into force in Procedure. The page has the way there.
  }
# Under it, where nothing else is left.
# Variables:
#   $count (Number) - How many changes to the documents.
changes-left-until = You are both reminded once a week until { $count ->
    [one] it is
   *[other] they are
  } in force.
# On the agenda of the next meeting of the same people, under unfinished business.
# Variables:
#   $date (Date) - The day of the meeting that decided them.
#   $count (Number) - How many decisions.
not-carried-out = From { DATETIME($date, month: "long", day: "numeric") }: { $count ->
    [one] one decision is
   *[other] { $count } decisions are
  } not carried out yet.

## That the minutes are to be written

# Variables:
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - Its day.
minutes-due-subject = The minutes of { $name }, { DATETIME($date, month: "long", day: "numeric") }
# Variables:
#   $by (Date) - The last day for it.
minutes-due-by = A draft of the minutes is to be sent by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
minutes-due-today = A draft of the minutes is to be sent today.
minutes-due-was = A draft of the minutes was to be sent by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
minutes-due-write = There is one already, made from what was written down at the meeting. Look it over, and say that it is right.
# What is still missing, once one of the two has said it.
# Variables:
#   $name (String) - Whoever is still to say it.
minutes-due-missing = { $name } still has to say that it is right.
minutes-due-missing-you = You still have to say that it is right.
minutes-due-send = Both of you said that it is right. It only has to be sent.
minutes-due-open = Write the Minutes

## The minutes, as everybody is sent a draft of them

# Variables:
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - Its day.
minutes-subject = Draft minutes: { $name } on { DATETIME($date, month: "long", day: "numeric", year: "numeric") }
# Variables:
#   $date (Date) - When the meeting is that approves them.
minutes-draft-until = This is a draft. The meeting on { DATETIME($date, month: "long", day: "numeric", year: "numeric") } approves it.
minutes-draft = This is a draft until a meeting approves it.
minutes-read-them = Please read it before then. If something in it is not what happened, or not what was decided, suggest a correction on the page, answer this email, or say so at that meeting.
minutes-decided = What was decided
# In place of a list with nothing in it.
minutes-nothing-decided = Nothing was voted on.
minutes-on-page = The page has all of it, what goes with it, and how each decision was written down.
minutes-printed = The minutes are attached as a PDF.
minutes-open = Read the Minutes
# Where a draft was sent before this one.
minutes-different = What is different
# Variables:
#   $date (Date) - When the one before was sent.
minutes-instead = You were sent a draft on { DATETIME($date, month: "long", day: "numeric") }. This one is in its place.
minutes-different-much = Much of it reads differently, so read it again.
minutes-different-besides = What is different is only what goes with it.
# Variables:
#   $count (Number) - How many paragraphs are the same.
minutes-unchanged = { $count ->
    [one] One paragraph is the same
   *[other] { $count } paragraphs are the same
  }
word-deleted = Deleted
word-inserted = Inserted
# What the PDF is called where somebody keeps it, without its ending.
# Variables:
#   $day (String) - The day of the meeting, as 2027-01-12.
#   $name (String) - What it is called: "General meeting".
minutes-file = { $day } { $name }, minutes
minutes-file-draft = { $day } { $name }, minutes (draft)

## That something has changed since the notice

correction-subject = Changed: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
correction-lede = Something about this meeting has changed since its notice. What is below is right.
# Before the changes, all in one sentence: "What is different: it is now at the library, not the tool shed; there is a new link for the call."
changed-title = What is different:
# The end of that sentence.
# Variables:
#   $changes (String) - All of them: "it is now at the library, not the tool shed; there is a new link for the call".
changes = { $changes }.
# Two of them.
# Variables:
#   $before (String) - One, or more than one already.
#   $next (String) - The one after.
changes-both = { $before }; { $next }
# Each of these is a part of that sentence.
# Variables:
#   $now (Date) - When it is.
#   $before (Date) - When it was to be.
changed-day = it is now on { DATETIME($now, weekday: "long", month: "long", day: "numeric") }, not { DATETIME($before, weekday: "long", month: "long", day: "numeric") }
changed-day-and-time = it is now on { DATETIME($now, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, not { DATETIME($before, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }
changed-start = it now begins at { DATETIME($now, hour: "numeric", minute: "2-digit") }, not { DATETIME($before, hour: "numeric", minute: "2-digit") }
changed-end = it now ends at { DATETIME($now, hour: "numeric", minute: "2-digit") }, not { DATETIME($before, hour: "numeric", minute: "2-digit") }
# Variables:
#   $now (String) - What it is: a place with its address, or what the meeting is called.
#   $before (String) - What it was.
changed-place = it is now at { $now }, not { $before }
changed-place-first = it is now at { $now }
changed-place-not-known = it is not at { $before }, and nobody knows yet where it is
changed-only-call = it is now only a call, not at { $before }
changed-link = there is a new link for the call
changed-link-first = there is now a call
changed-no-call = there is no call any more
changed-name = it is now called “{ $now }”, not “{ $before }”
# Variables:
#   $before (String) - What it was called for.
changed-purpose = it has a new purpose, which is below, in place of “{ $before }”
changed-purpose-first = it has a new purpose, which is below
changed-agenda = it has a new agenda, which is below
# Variables:
#   $title (String) - What the change to the documents is called: "Smaller plots".
changed-draft = the words of “{ $title }” have changed

## That a meeting is called off

cancellation-subject = Cancelled: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
cancellation-lede = This meeting is not held.
cancellation-agenda = What was on its agenda goes to the next meeting.

## The reminder, the day before

reminder-subject = Reminder: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
reminder-lede = The meeting is soon. The agenda and what there is to read are on its page.
# At its foot, before a link.
reminder-off = You get a reminder the day before each meeting.
reminder-turn-off = Turn Them Off
# To somebody who can open the place it is at, before it: only in theirs, and on the page of the meeting.
# Variables:
#   $place (String) - What it is called: "the tool shed".
opens-alone = You are the only one who can open { $place }. If you can’t come, say so as early as you can.
opens-too = You can open { $place }.

## To whoever keeps a meeting

# Variables:
#   $name (String) - What the meeting is called.
#   $date (Date) - The last day on which the notice can go.
notice-due-subject = Send the notice by { DATETIME($date, weekday: "long", month: "long", day: "numeric") }: { $name }
notice-due-documents = Your documents ask that everybody is told { $days ->
    [one] one day
   *[other] { $days } days
  } before a meeting.
notice-due-usual = Nothing in your documents says how long before a meeting everybody is told. { $days ->
    [one] One day
   *[other] { $days } days
  } is usual.
# Variables:
#   $meeting (String) - When the meeting is, with its time.
notice-due-when = The meeting is { $meeting }.
notice-due-place = No place is booked for it yet, and the notice waits for that.
# Variables:
#   $place (String) - What it is called: "the tool shed".
notice-due-opens = Nobody who can open { $place } is coming, and the notice waits for that.
see-the-notice = See the Notice
# To whoever sends the notice, where somebody else changed something while it waited.
# Variables:
#   $name (String) - What the meeting is called.
#   $date (Date) - Its day.
notice-back-subject = Schedule the notice again: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
# Variables:
#   $was (Date) - When the notice was to go out.
notice-back = The notice was to go out { DATETIME($was, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }. Something about the meeting is not as it says any more, so it was taken back.
# Variables:
#   $by (Date) - The last day on which it can go.
notice-back-by = Look at it, and give it a time again. The last day for it is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
notice-back-any = Look at it, and give it a time again.
notice-back-place = No place is booked for the meeting now. Once one is, the notice can go out.
items-asked-subject = { $count ->
    [one] Something was added to the agenda
   *[other] { $count } things were added to the agenda
  }
# Variables:
#   $name (String) - What the meeting is called.
#   $date (Date) - Its day.
items-asked-for = For this meeting: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $title (String) - What was asked for.
#   $name (String) - Who asked for it.
items-asked-one = { $name } asked for “{ $title }”.
items-asked-note = You can move it, or set it aside.
items-asked-closed = The agenda was closed by then, so the meeting is asked whether to take it up.
see-the-agenda = See the Agenda

## To whoever books the place of a meeting

# Variables:
#   $name (String) - What the meeting is called.
#   $date (Date) - Its day.
place-to-book-subject = Book a place for { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
place-to-book-moved-subject = Book the place again: { $name } is on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
place-to-book-lost-subject = Find another place for { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
# The time, as in "The meeting is …", is `notice-due-when`.
place-to-book-moved = The day, the time, or the length of the meeting has changed, so what was booked is no more.
# Variables:
#   $place (String) - What a place is called: "The library".
place-to-book-lost = It can’t be at { $place } after all.
place-to-book-first = The first place to ask is { $place }.
place-to-book-nowhere = Nobody has said yet where it could be.
# Variables:
#   $by (Date) - The last day on which the notice can go.
place-to-book-by = Book it by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, so that the notice can go out.
place-to-book-corrected = Everybody was told already. They are sent a correction once another place is booked.
place-due-subject = The notice waits for a place: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
# Variables:
#   $place (String) - What the place is called.
#   $since (Date) - When somebody asked there.
place-due-asked = { $place } was asked on { DATETIME($since, month: "long", day: "numeric") }, and nobody has written down an answer.
book-the-place = Book the Place
place-to-tell-cancelled-subject = Tell the place: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") } is cancelled
place-to-tell-subject = Tell the place that { $name } is not there
# One for each of them.
place-to-tell-one = { $place } still has it down.
place-to-tell-note = Tell them that nobody comes, and tick it off on the page.
see-whom-to-tell = See Whom to Tell

## To the secretary, on what came of it

place-booked-subject = { $place } is booked for { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
place-booked-notice = The notice can go out.
place-booked-correction = Everybody was told something else before. The correction can go out.
place-booked-only = There is nothing else to do about it.
place-none-subject = No place yet for { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
place-none = No place on the list is left to ask.
place-none-note = Another day may do, or a place that is not on the list. The notice waits until one is booked.
place-lost-subject = { $place } fell through for { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
place-lost = Another place is looked for now.
place-lost-note = Once one is booked, you get an email, and can send everybody a correction.
place-lost-planned = The notice waits until one is booked.
# The notice was written by then, and had a time to go at.
place-lost-back = The notice was to go out { DATETIME($was, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, and was taken back. Once a place is booked you get an email, and can give it a time again.
change-the-meeting = Change the Meeting

## To whoever books the place and whoever sends the notice, where nobody gets in

# Some places can only be opened by one member, or by a few. It says nobody's name.
# Variables:
#   $place (String) - What it is called: "the tool shed".
#   $date (Date) - The day of the meeting.
nobody-opens-subject = Nobody who can open { $place } is coming on { DATETIME($date, month: "long", day: "numeric") }
# Variables:
#   $name (String) - What the meeting is called.
#   $meeting (String) - The day, and from when until when.
nobody-opens-about = This is about { $name }: { $meeting }.
# Variables:
#   $was (Date) - When the notice was to go out.
nobody-opens-back = The notice was to go out { DATETIME($was, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }. It was taken back, since nobody would get in. If there are letters of it, don’t mail any more until this is settled.
nobody-opens-waits = The notice can’t go out until this is settled.
nobody-opens-told = Everybody has the notice already, and it says that the meeting is there.
# Variables:
#   $by (Date) - The last day on which the notice can go.
nobody-opens-by = The last day for the notice is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
nobody-opens-late = The last day for the notice was { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
nobody-opens-what = If somebody else who is coming can open it by now, say so on the page of the place. If not, find another place.
see-the-place = See the Place
# Once more, the day before the last one for the notice.
nobody-opens-due-subject = The notice has to go out tomorrow, and nobody who can open { $place } is coming
# To the same, once somebody is.
somebody-opens-subject = Somebody who can open { $place } is coming on { DATETIME($date, month: "long", day: "numeric") } after all
somebody-opens-again = The notice was taken back, and can be scheduled again. The last day for it is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
somebody-opens-again-any = The notice was taken back, and can be scheduled again.
somebody-opens-again-late = The notice was taken back, and can be scheduled again. The last day for it was { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.

## To a committee, about what it was sent, and to whoever sent it there

# Variables:
#   $as (String) - "report", "work" for things to do, or "approval" for a draft to approve.
#   $committee (String) - "the Tool Committee"
#   $who (String) - "the members"
#   $title (String) - What it is, or the first of several.
#   $count (Number) - How many there are.
asked-subject = { $as ->
    [work] Work for { $committee } from { $who }
    [approval] { $count ->
        [one] For { $committee } to approve: “{ $title }”
       *[other] For { $committee } to approve: { $count } drafts
      }
   *[report] { $count ->
        [one] Sent to { $committee } by { $who }: “{ $title }”
       *[other] Sent to { $committee } by { $who }: { $count } things
      }
  }
# Variables:
#   $as (String) - "report", "work", or "approval".
#   $committee (String) - "The Tool Committee"
#   $who (String) - "the members"
#   $date (Date) - The day of their meeting.
#   $has (String) - "yes" where there is a day by which.
#   $by (Date) - That day.
asked-what = { $as ->
    [work] { $committee } was asked by { $who } to do this, at their meeting on { DATETIME($date, month: "long", day: "numeric") }.
    [approval] { $committee } approves this in Procedure before it goes on the agenda of { $who } for { DATETIME($date, month: "long", day: "numeric") }.{ $has ->
        [yes] {" "}The agenda is open until { DATETIME($by, month: "long", day: "numeric") }.
       *[no] {""}
      }
   *[report] { $committee } was asked by { $who } to look at this, at their meeting on { DATETIME($date, month: "long", day: "numeric") }{ $has ->
        [yes] , and to report on it by { DATETIME($by, month: "long", day: "numeric") }.
       *[no] , and to report on it.
      }
  }
# Variables:
#   $title (String) - "A third hose", or something to do: "Raking the leaves, in January".
asked-each = “{ $title }”
# The same with what they are asked to do with it, where the motion that sent it there says so.
# Variables:
#   $title (String) - "A third hose".
#   $words (String) - "find one that lasts."
asked-each-says = “{ $title }”: { $words }
# Variables:
#   $date (Date) - When the committee meets next.
asked-on-theirs = It is on the agenda of your next meeting, on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $as (String) - "report", "work", or "approval".
asked-on-none = No meeting of the committee is scheduled. { $as ->
    [work] Whoever heads it can schedule one, or say without a meeting how the work stands.
    [approval] Whoever heads it can schedule one, or approve it without a meeting.
   *[report] Whoever heads it can schedule one, or answer without a meeting.
  }
see-what-is-asked = See What Is Asked
see-all-asked = See All of It

# Variables:
#   $as (String) - "report", "work", or "approval".
#   $title (String) - What it is.
#   $committee (String) - "the Tool Committee"
report-due-subject = { $as ->
    [work] How does the work of { $committee } stand?
    [approval] “{ $title }” waits for { $committee } to approve it
   *[report] “{ $title }” waits for the report of { $committee }
  }
# Variables:
#   $as (String) - "report", "work", or "approval".
#   $who (String) - "the members"
#   $committee (String) - "the Tool Committee"
#   $has (String) - "yes" where there is a day by which.
#   $by (Date) - That day.
report-due-what = { $as ->
    [work] What { $who } asked { $committee } to do is to be done by { DATETIME($by, month: "long", day: "numeric") }, and nobody has said yet that all of it is.
    [approval] It goes on the agenda of { $who } only once { $committee } has approved it, and the agenda closes after { DATETIME($by, month: "long", day: "numeric") }.
   *[report] Nobody has written down yet what { $committee } says of it{ $has ->
        [yes] , and { $who } meet to hear that on { DATETIME($by, month: "long", day: "numeric") }.
       *[no] , and { $who } wait for it.
      }
  }
# Variables:
#   $as (String) - "report", "work", or "approval".
report-due-how = { $as ->
    [work] Say what is done and what is in the way.
    [approval] Whoever is on the committee and didn’t write the draft can approve it in Procedure, on the page of the draft.
   *[report] You can write it without a meeting, or say that the committee needs more time.
  }

# Variables:
#   $committee (String) - "the Tool Committee"
#   $name (String) - "Tool Committee"
#   $why (String) - "head" where nobody heads it, or "committee" where it isn’t there.
committee-missing-subject = { $why ->
    [head] Nobody heads { $committee }
   *[committee] There is no { $name } yet
  }
# Variables:
#   $as (String) - "report", "work", or "approval" of a draft for a meeting to come.
#   $titles (String) - What it is, one or several: "“A third hose”"
#   $count (Number) - How many there are.
#   $committee (String) - "The Tool Committee"
#   $sentTo (String) - The same within a sentence: "the Tool Committee"
#   $who (String) - "the members"
#   $date (Date) - The day of the meeting that sent it, or that is to have it.
committee-missing-sent = { $as ->
    [approval] { $committee } approves { $count ->
        [one] this before it goes
       *[other] these before they go
      } on the agenda of { $who } for { DATETIME($date, month: "long", day: "numeric") }: { $titles }.
   *[sent] This was sent to { $sentTo } at the meeting on { DATETIME($date, month: "long", day: "numeric") }: { $titles }.
  }
# Variables:
#   $why (String) - "head" or "committee".
committee-missing-waits = { $why ->
    [head] It waits until somebody heads the committee. Everybody on it is told then.
   *[committee] It waits until the committee is there. Everybody on it is told then.
  }
see-what-was-sent = See What Was Sent

# To a committee that was told what it was sent, once that was taken back.
# Variables:
#   $committee (String) - "the Tool Committee"
#   $title (String) - What it is, or the first of several.
#   $count (Number) - How many there are.
taken-back-subject = { $count ->
    [one] Taken back from { $committee }: “{ $title }”
   *[other] Taken back from { $committee }: { $count } things
  }
# Variables:
#   $as (String) - "report", "work", or "approval".
#   $committee (String) - "The Tool Committee"
#   $who (String) - "the members"
#   $date (Date) - The day of their meeting.
taken-back-what = { $as ->
    [work] { $committee } was asked by { $who } to do this, at their meeting on { DATETIME($date, month: "long", day: "numeric") }. That was taken back, and there is nothing left of it to do.
    [approval] { $committee } was to approve this before the meeting of { $who } on { DATETIME($date, month: "long", day: "numeric") }. Nobody waits for that any more.
   *[report] { $committee } was asked by { $who } to look at this, at their meeting on { DATETIME($date, month: "long", day: "numeric") }. That was taken back, and nobody waits for a report on it any more.
  }

# To whoever ran the meeting that asked, as the day comes by which it wanted an answer.
# Variables:
#   $committee (String) - "the Tool Committee"
nobody-answers-subject = Nobody is there to answer for { $committee }
# Variables:
#   $as (String) - "report", "work", or "approval" of a draft for a meeting to come.
#   $titles (String) - What it is, one or several: "“A third hose”"
#   $count (Number) - How many there are.
#   $committee (String) - "the Tool Committee"
#   $who (String) - "the members"
#   $date (Date) - The day of the meeting that sent it, or that is to have it.
#   $has (String) - "yes" where there is a day by which.
#   $by (Date) - That day.
nobody-answers-what = { $as ->
    [approval] { $titles } { $count ->
        [one] goes
       *[other] go
      } on the agenda of { $who } for { DATETIME($date, month: "long", day: "numeric") } only once { $committee } has approved { $count ->
        [one] it
       *[other] them
      }{ $has ->
        [yes] , and the agenda closes after { DATETIME($by, month: "long", day: "numeric") }
       *[no] {""}
      }. Nobody heads the committee now.
   *[sent] This was sent to { $committee } at the meeting on { DATETIME($date, month: "long", day: "numeric") }{ $has ->
        [yes] , and is wanted by { DATETIME($by, month: "long", day: "numeric") }
       *[no] {""}
      }: { $titles }. Nobody has answered, and nobody heads the committee now.
  }
nobody-answers-stays = It stays with the committee. Whoever heads it next finds it on their front page.

# To whoever added a draft that nobody has approved by the time the agenda closed.
# Variables:
#   $title (String) - What the draft is called.
not-approved-subject = “{ $title }” is not on the agenda
# Variables:
#   $who (String) - Whose approval is missing: "the Tool Committee"
#   $name (String) - What the meeting is called.
#   $date (Date) - When it is.
not-approved-why = The agenda of this meeting closed before { $who } approved it: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $who (String) - Whose approval is missing: "the Tool Committee"
not-approved-next = It goes on the agenda of the meeting after that as soon as { $who } has approved it.
not-approved-there = Anybody who votes can still move it at the meeting.

## To whoever ran a meeting, and whoever kept its minutes, where something that comes after it keeps failing

# Variables:
#   $name (String) - What the meeting is called.
#   $date (Date) - When it was.
steps-left-subject = Not everything has gone on yet from { $name } on { DATETIME($date, month: "long", day: "numeric") }
# Variables:
#   $step (String) - Which it is.
steps-left-what = { $step ->
    [next-agenda] What the meeting left is not on the next agenda yet.
    [committees] What the meeting sent to committees is not with them yet.
    [reports] What the committee says is not with whoever asked it yet.
    [elected] Who was elected is not passed on yet.
    [decided] What was decided is not carried out everywhere yet.
    [approved] What was put right in the minutes is not passed on yet.
    [minutes] Nobody is reminded of the minutes yet.
   *[left] Nobody is reminded yet of what is left to do.
  }
steps-left-again = It is tried again by itself, and nothing is lost. If it stays like this for days, tell whoever looks after the website.
steps-left-see = See the Meeting

## To somebody who asked for something to be on the agenda

# Variables:
#   $title (String) - What they asked for.
item-aside-subject = Not on the agenda: { $title }
item-aside = What you asked for is not on the agenda of this meeting: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# To whoever was told to write it, as it is theirs to bring.
# Variables:
#   $title (String) - "The fall projects"
item-aside-year = “{ $title }” is not on the agenda of this meeting any more: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $note (String) - What the secretary or the chair wrote to them.
item-aside-note = They wrote: “{ $note }”
item-aside-what-now = You can answer this email, or bring it up as the meeting begins, when the chair asks whether there is anything to add.
see-what-you-asked = See What You Asked For

## To whoever brings something by the year that has no words to vote on yet

# Variables:
#   $what (String) - Its name in quotation marks, or several: “The fall projects” and “The fall planting”.
#   $count (Number) - How many those are.
year-asks-subject = Write the motion: { $what }
# Variables:
#   $date (Date) - The day of the meeting.
#   $who (String) - Whose meeting it is, within a sentence: "the members".
year-asks = { $count ->
    [one] { $what } is on the agenda for { DATETIME($date, month: "long", day: "numeric") }. Add what { $who } should vote on.
   *[other] { $what } are on the agenda for { DATETIME($date, month: "long", day: "numeric") }. Add what { $who } should vote on for each.
  }
# Variables:
#   $by (Date) - The last day for the agenda.
year-asks-by = The last day for that is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. If nobody has written it when the notice goes, it is there to be talked about, and nothing is voted on.
# Variables:
#   $policy (String) - "The garden’s year"
year-asks-why = It is yours to bring by “{ $policy }”.
year-write = Add the Words

## To somebody who was nominated, or elected without being there

# Variables:
#   $position (String) - "Secretary".
nominated-subject = Would you serve as { $position }?
# Variables:
#   $name (String) - Who nominated them: "Dan W."
nominated-by = { $name } nominated you as { $position }.
nominated-by-nobody = You are nominated as { $position }.
# Variables:
#   $name (String) - The meeting.
#   $date (Date) - When it is.
nominated-vote = We vote on it at this meeting: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
nominated-ask = Say whether you would serve. If you would, you can write a few words about yourself, which everybody can read before the vote.
elected-subject = You are elected as { $position }
elected-at = We elected you at this meeting: { $name } on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
elected-ask = You weren’t there to say whether you take it. Say so now: you have it once you do. If you would rather not, we elect somebody else.
answer-now = Answer

## What is moved at a meeting, once it is made
## $by is whose it is; with nobody’s name $named is “no”. Where it is “me”, they are the words to say aloud to make it.
## $it is what it is about, by its name: “A third hose”. Where that was said just before, it is the word below.

that-one = it
# Variables:
#   $title (String) - "A third hose"
that-one-named = “{ $title }”

moved-amend = { $named ->
    [me] I move to change the words.
    [yes] { $by } moved to change the words.
   *[no] It was moved to change the words.
  }
# Variables:
#   $where (String) - "the Tool Committee"
#   $has (String) - "yes" where it is said which day it is to report on.
#   $date (Date) - That day.
moved-refer = { $named ->
    [me] I move to send { $it } to { $where }
    [yes] { $by } moved to send { $it } to { $where }
   *[no] It was moved to send { $it } to { $where }
  }{ $has ->
    [yes] , to report on { DATETIME($date, month: "long", day: "numeric") }.
   *[no] .
  }
# The committee has not reported yet.
moved-more-time = { $named ->
    [me] I move to give { $where } more time for { $it }
    [yes] { $by } moved to give { $where } more time for { $it }
   *[no] It was moved to give { $where } more time for { $it }
  }{ $has ->
    [yes] , to report on { DATETIME($date, month: "long", day: "numeric") }.
   *[no] .
  }
moved-postpone = { $named ->
    [me] I move to put { $it } off until { $until }.
    [yes] { $by } moved to put { $it } off until { $until }.
   *[no] It was moved to put { $it } off until { $until }.
  }
moved-postpone-indefinitely = { $named ->
    [me] I move to drop { $it }.
    [yes] { $by } moved to drop { $it }.
   *[no] It was moved to drop { $it }.
  }
moved-limit-debate = { $named ->
    [me] I move to limit the discussion.
    [yes] { $by } moved to limit the discussion.
   *[no] It was moved to limit the discussion.
  }
moved-close-debate = { $named ->
    [me] I move to stop discussing { $it }, and vote.
    [yes] { $by } moved to stop discussing { $it }, and vote.
   *[no] It was moved to stop discussing { $it }, and vote.
  }
moved-table = { $named ->
    [me] I move to set { $it } aside for something urgent.
    [yes] { $by } moved to set { $it } aside for something urgent.
   *[no] It was moved to set { $it } aside for something urgent.
  }
moved-orders-of-the-day = { $named ->
    [me] I ask that we keep to the agenda.
    [yes] { $by } asked to keep to the agenda.
   *[no] Somebody asked to keep to the agenda.
  }
moved-privilege = { $named ->
    [me] I ask for something that can’t wait.
    [yes] { $by } asked for something that can’t wait.
   *[no] Somebody asked for something that can’t wait.
  }
moved-recess = { $named ->
    [me] I move to take a break.
    [yes] { $by } moved to take a break.
   *[no] It was moved to take a break.
  }
# Variables:
#   $minutes (Number) - For how long.
moved-recess-for = { $named ->
    [me] I move to take a break of { $minutes } minutes.
    [yes] { $by } moved to take a break of { $minutes } minutes.
   *[no] It was moved to take a break of { $minutes } minutes.
  }
moved-adjourn = { $named ->
    [me] I move to end the meeting.
    [yes] { $by } moved to end the meeting.
   *[no] It was moved to end the meeting.
  }
moved-fix-time = { $named ->
    [me] I move to go on with this meeting at another time.
    [yes] { $by } moved to go on with this meeting at another time.
   *[no] It was moved to go on with this meeting at another time.
  }
moved-point-of-order = { $named ->
    [me] Point of order: a rule is not kept.
    [yes] { $by } said that a rule is not kept.
   *[no] Somebody said that a rule is not kept.
  }
moved-appeal = { $named ->
    [me] I ask the group to decide on what the chair ruled.
    [yes] { $by } asked the group to decide on what the chair ruled.
   *[no] The group was asked to decide on what the chair ruled.
  }
moved-suspend-rules = { $named ->
    [me] I move to do something our rules don’t allow.
    [yes] { $by } moved to do something our rules don’t allow.
   *[no] It was moved to do something our rules don’t allow.
  }
moved-object-to-considering = { $named ->
    [me] I object to taking { $it } up at all.
    [yes] { $by } objected to taking { $it } up at all.
   *[no] Somebody objected to taking { $it } up at all.
  }
moved-divide-question = { $named ->
    [me] I move to vote on the parts of { $it } one by one.
    [yes] { $by } moved to vote on the parts of { $it } one by one.
   *[no] It was moved to vote on the parts of { $it } one by one.
  }
moved-by-paragraph = { $named ->
    [me] I move to go through { $it } part by part.
    [yes] { $by } moved to go through { $it } part by part.
   *[no] It was moved to go through { $it } part by part.
  }
moved-divide-assembly = { $named ->
    [me] I ask to vote again, standing.
    [yes] { $by } asked to vote again, standing.
   *[no] Somebody asked to vote again, standing.
  }
moved-how-to-vote = { $named ->
    [me] I move to vote in another way.
    [yes] { $by } moved to vote in another way.
   *[no] It was moved to vote in another way.
  }
moved-close-nominations = { $named ->
    [me] I move to stop naming candidates.
    [yes] { $by } moved to stop naming candidates.
   *[no] It was moved to stop naming candidates.
  }
moved-withdraw = { $named ->
    [me] I ask to withdraw the motion.
    [yes] { $by } asked to withdraw the motion.
   *[no] It was asked to withdraw the motion.
  }
moved-inquiry = { $named ->
    [me] I have a question.
    [yes] { $by } has a question.
   *[no] Somebody has a question.
  }
moved-take-from-table = { $named ->
    [me] I move to take up what was set aside.
    [yes] { $by } moved to take up what was set aside.
   *[no] It was moved to take up what was set aside.
  }
moved-rescind = { $named ->
    [me] I move to cancel what was decided before.
    [yes] { $by } moved to cancel what was decided before.
   *[no] It was moved to cancel what was decided before.
  }
moved-change-adopted = { $named ->
    [me] I move to change what was decided before.
    [yes] { $by } moved to change what was decided before.
   *[no] It was moved to change what was decided before.
  }
moved-discharge-committee = { $named ->
    [me] I move to take { $it } back from the committee.
    [yes] { $by } moved to take { $it } back from the committee.
   *[no] It was moved to take { $it } back from the committee.
  }
moved-reconsider = { $named ->
    [me] I move to decide once more on “{ $what }”.
    [yes] { $by } moved to decide once more on “{ $what }”.
   *[no] It was moved to decide once more on “{ $what }”.
  }
# What to say aloud to change a few words of a motion.
# Variables:
#   $was (String) - The words that go: "two benches".
#   $now (String) - What comes in their place: "three benches".
say-change = I move to change “{ $was }” to “{ $now }”.
# Variables:
#   $now (String) - What comes in: "in May".
#   $after (String) - The words before it: "buy two benches".
say-add = I move to add “{ $now }” after “{ $after }”.
# Variables:
#   $was (String) - The words that go: "in May".
say-take-out = I move to take out “{ $was }”.
# Where more is changed than can be said in one go.
# Variables:
#   $now (String) - All of the motion as it would be: "the organization buy three benches in May."
say-reads = I move to change the words so that they are: “{ $now }”
# In place of a committee’s name, where nobody has said which.
a-committee = a committee
until-next = the next meeting
until-later = later in this meeting

## The minutes of a meeting, on a page, on paper, and in an email: all of it is in the past, but for what is still to come

# How they are called over the page, and in the PDF's title.
# Variables:
#   $name (String) - What the meeting is called: "General meeting".
minutes-of = Minutes: { $name }
# On the agenda of the last meeting for a long time: who approves its minutes.
hand-minutes = The minutes of this meeting
# What is moved, after "that".
# Variables:
#   $who (String) - Who approves them, within a sentence: "the executive committee".
hand-minutes-motion = { $who } approve the minutes of this meeting
# On the agenda of the first one after: what was done for the members meanwhile.
# Variables:
#   $who (String) - Who did it, within a sentence.
#   $since (Date) - When the members met last.
in-the-meantime = What { $who } did since { DATETIME($since, month: "long") }
# Within a sentence.
minutes-members = the members
minutes-board = the board
minutes-executive = the executive committee
# Variables:
#   $kind (String) - "regular", "special", or "annual".
#   $who (String) - Who met, within a sentence: "the members", "the Tool Committee".
#   $date (Date) - Its day.
#   $where (String) - "place", "both" where some joined by a call, "call", or "none".
#   $place (String) - "the library, 5 Elm Street"
minutes-held = { $kind ->
    [annual] The annual meeting
    [special] A special meeting
   *[regular] A regular meeting
  } of { $who } was held on { DATETIME($date, weekday: "long", year: "numeric", month: "long", day: "numeric") }{ $where ->
    [place] {" "}at { $place }.
    [both] {" "}at { $place }, and by a call.
    [call] {" "}by a call.
   *[none] .
  }
# What a special meeting was called for.
# Variables:
#   $purpose (String)
minutes-purpose = It was called for this: { $purpose }
# Variables:
#   $time (Date)
minutes-began = It was called to order at { DATETIME($time, hour: "numeric", minute: "2-digit") }.
# Somebody and what they are, before a verb: "Ana R., President, chaired it."
# Variables:
#   $name (String)
#   $position (String)
minutes-officer = { $name }, { $position },
# Variables:
#   $chair (String)
#   $secretary (String)
minutes-chaired-and-kept = { $chair } chaired it, and { $secretary } kept the minutes.
minutes-chaired = { $chair } chaired it.
minutes-kept = { $secretary } kept the minutes.
# Variables:
#   $count (Number) - How many there were who have a vote.
#   $online (Number) - How many of those were on the call.
minutes-present = { $count ->
    [0] Nobody who has a vote was there
    [one] One person who has a vote was there
   *[other] { $count } people who have a vote were there
  }{ $online ->
    [0] .
    [one] , one of them on the call.
   *[other] , { $online } of them on the call.
  }
# After that, where somebody took part from somewhere else.
minutes-elsewhere = The organization’s documents don’t have anybody take part from somewhere else.
minutes-elsewhere-joined = The organization’s documents don’t say that somebody can join a meeting at a place from somewhere else.
minutes-guests = { $count ->
    [one] One guest was there too.
   *[other] { $count } guests were there too.
  }
# Variables:
#   $count (Number) - How many it takes.
minutes-quorum = That was enough to decide something: it took { $count }.
minutes-no-quorum = That was too few to decide anything: it took { $count }.
minutes-never = Nothing could be decided, as the organization’s documents ask for something that isn’t so with everybody there either.
# Variables:
#   $names (String) - All of them.
minutes-who-voted = Who was there: { $names }.
minutes-who-guests = Guests: { $names }.
minutes-nameless = { $count ->
    [one] One more gave no name.
   *[other] { $count } more gave no name.
  }
# What became of a motion.
# Variables:
#   $amended (String) - "yes" where it read otherwise as it was made.
minutes-adopted = { $amended ->
    [yes] Adopted as amended.
   *[no] Adopted.
  }
minutes-lost = { $amended ->
    [yes] Lost, as amended.
   *[no] Lost.
  }
# Variables:
#   $where (String) - "the Tool Committee", "a committee".
minutes-referred = Sent to { $where }.
# Variables:
#   $where (String) - "the Tool Committee"
#   $date (Date) - The day of the meeting that has its report.
minutes-referred-by = Sent to { $where }, to report on { DATETIME($date, month: "long", day: "numeric") }.
# Variables:
#   $until (String) - "the next meeting", "February 9".
minutes-postponed = Postponed until { $until }.
# Of one that enough voted for, and that is neither adopted nor lost.
# Variables:
#   $why (String) - What the documents ask besides, in their words: one sentence or more.
minutes-not-yet = Enough voted for it, but by our documents the vote did not count. { $why }
minutes-tabled = Laid on the table.
minutes-withdrawn = Withdrawn.
minutes-unseconded = Nobody seconded it, so it was not voted on.
minutes-dropped = Dropped: the meeting voted not to decide on it.
minutes-refused = Not taken up: the meeting voted not to consider it.
minutes-unreached = Not decided when the meeting ended. It goes to the next meeting.
minutes-considered = It was taken up all the same.
minutes-chair-agreed = The chair agreed.
minutes-chair-disagreed = The chair did not agree.
minutes-granted = The chair granted it.
minutes-not-granted = The chair did not grant it.
minutes-ruling-stood = The ruling stood.
minutes-ruling-overturned = The ruling was overturned.
# What the chair said, in their words.
# Variables:
#   $words (String)
minutes-ruling = The chair said: “{ $words }”
# What whoever moved it said, in their words.
minutes-as-said = In their words: “{ $words }”
# Of something that the notice of a special meeting did not have.
minutes-belongs = The notice did not have it. It was taken to belong to what the meeting was called for.
# Why something was put off with nobody voting on that.
minutes-why-bylaws = It would change the bylaws, and not everybody had these words before the meeting.
minutes-why-changed = Its words were not the ones that everybody was sent with the notice.
minutes-why-unsent = Its words did not go out with the notice.
minutes-why-purpose = The meeting was not called for it.
minutes-let-through = Not everybody had these words before the meeting. The chair had them voted on: “{ $words }”

# How it was voted on, where that was counted.
minutes-no-objection = Nobody objected.
# Variables:
#   $yes (Number)
#   $no (Number)
minutes-count = { $yes } for, { $no } against.
# Variables:
#   $yes (Number)
#   $no (Number)
#   $abstained (Number)
minutes-count-abstained = { $yes } for, { $no } against, { $abstained } abstained.
minutes-by-ballot = By ballot.
# The tellers’ report.
# Variables:
#   $cast (Number)
minutes-cast = { $cast ->
    [one] One vote was cast.
   *[other] { $cast } votes were cast.
  }
# The same where each ballot had more than one name on it.
# Variables:
#   $cast (Number)
minutes-cast-ballots = { $cast ->
    [one] One ballot was cast.
   *[other] { $cast } ballots were cast.
  }
# Variables:
#   $needed (Number) - To be elected.
minutes-needed = { $needed ->
    [one] It took one vote to be elected.
   *[other] It took { $needed } votes to be elected.
  }
minutes-blank = { $count ->
    [one] One ballot was blank.
   *[other] { $count } ballots were blank.
  }
minutes-not-counted = { $count ->
    [one] One could not be counted.
   *[other] { $count } could not be counted.
  }
# Variables:
#   $count (Number)
#   $why (String) - In the tellers’ words.
minutes-not-counted-why = { $count ->
    [one] One could not be counted: “{ $why }”
   *[other] { $count } could not be counted: “{ $why }”
  }
# Variables:
#   $why (String) - In the secretary’s words.
minutes-ballot-dropped = A ballot was held before that and did not count: “{ $why }”
# A roll call: who answered what.
# Variables:
#   $names (String)
minutes-roll-yes = Yes: { $names }.
minutes-roll-no = No: { $names }.
minutes-roll-abstained = Abstained: { $names }.

# A report. It is never said that the meeting accepted it.
# Variables:
#   $name (String) - Who gave it.
#   $attached (String) - "yes" where it is written down, or something goes with it.
minutes-report-by = { $name } gave it{ $attached ->
    [yes] , and it is attached.
   *[no] .
  }
# Of a motion that an earlier meeting had sent to a committee.
# Variables:
#   $committee (String) - "Tool Committee"
#   $attached (String) - "yes" where it is written down, or something goes with it.
minutes-report-committee = The { $committee } gave its report{ $attached ->
    [yes] , and it is attached.
   *[no] .
  }
# The same where it said what it thinks of that.
# Variables:
#   $committee (String) - "The Tool Committee"
#   $what (String) - "adopt", "other-words", "not", or "more-time"
#   $has (String) - "yes" where there are other words.
#   $words (String) - Those: "the organization buy three hoses"
minutes-recommended = { $what ->
    [adopt] { $committee } recommended that it be adopted.
    [other-words] { $committee } recommended it with other words{ $has ->
        [yes] : “{ $words }.”
       *[no] .
      }
    [not] { $committee } recommended that it not be adopted.
   *[more-time] { $committee } asked for more time for it.
  }
minutes-report-attached = The report is attached.
# Something that was there to be talked about, and not voted on.
minutes-talked = It was discussed.
# Before a list of what the executive committee dealt with while the members did not meet, each with its day.
minutes-did = This was done in the meantime.
# Before a list of what a committee is to do.
minutes-work-stood = This is how the work stood.
# Work that went to committees, which nobody objected to.
# Variables:
#   $what (String) - "the following was referred to the Tool Committee: raking the leaves (in January)"
minutes-work = Without objection, { $what }.
# Before what a committee was sent, in its own minutes.
# Variables:
#   $who (String) - "the members"
#   $date (Date) - The day of their meeting.
minutes-sent-here = The committee was sent this by { $who }, at their meeting on { DATETIME($date, month: "long", day: "numeric") }:
minutes-report = It was given{ $attached ->
    [yes] , and it is attached.
   *[no] .
  }
# The last minutes.
minutes-approved = They were approved as they were.
minutes-corrected = { $count ->
    [one] They were approved with one correction:
   *[other] They were approved with { $count } corrections:
  }
# Variables:
#   $about (String) - What it was about, by its title.
#   $words (String) - What was put right.
minutes-correction-about = { $about }: { $words }

## What was suggested to put right in the minutes, before the meeting that approves them

# Variables:
#   $names (String) - Who suggests it: “Dan W.”, or “Dan W. and Eva S.”
#   $count (Number) - How many that are.
#   $words (String) - What it should say, as a sentence or two.
correction-suggested = { $count ->
    [one] { $names } suggests a correction: { $words }
   *[other] { $names } suggest a correction: { $words }
  }
# Variables:
#   $why (String) - Why, as a sentence.
correction-why = Why: { $why }
# Variables:
#   $names (String) - Who suggested it.
#   $words (String) - What was put right, as a sentence or two.
correction-done = Put right already, as { $names } suggested: { $words }
# Before the meeting that approves the minutes.
# Variables:
#   $names (String) - Whose word it was.
#   $words (String) - What was put right, as a sentence or two.
correction-since-said = Put right after the draft was sent, as { $names } said: { $words } The next meeting says whether that is so.
# On the screen of the room, over what goes to several committees at once: what somebody would vote on by itself.
# Variables:
#   $what (String) - Those things, one after the other: "Trimming back the grapevines and Raking the leaves". With semicolons where one of them has a comma of its own.
#   $count (Number) - How many there are.
voted-on-apart = { $count ->
    [one] Voted on by itself, right after this: { $what }.
   *[other] Each voted on by itself, right after this: { $what }.
  }
# On the screen of the room.
# Variables:
#   $words (String) - What was put right, as a sentence or two.
correction-done-before = Put right before this meeting: { $words }

# An election.
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
minutes-stood = { $names } stood.
minutes-nobody-stood = Nobody stood.
# Over the votes of one round.
# Variables:
#   $nth (Number)
minutes-round = Ballot { $nth }
minutes-round-hands = By raised hands
minutes-round-hands-nth = By raised hands, vote { $nth }
# Variables:
#   $names (String)
#   $count (Number) - How many they are.
#   $term (String) - "both", "from", "until", or "none".
#   $from (Date)
#   $until (Date)
minutes-elected = { $count ->
    [one] { $names } was elected
   *[other] { $names } were elected
  }{ $term ->
    [both] {" "}from { DATETIME($from, dateStyle: "long") } until { DATETIME($until, dateStyle: "long") }.
    [from] {" "}from { DATETIME($from, dateStyle: "long") }.
    [until] {" "}until { DATETIME($until, dateStyle: "long") }.
   *[none] .
  }
# On the screen, among what was decided last time.
# Variables:
#   $title (String) - What the item is called: "Election of the Treasurer".
#   $names (String)
#   $count (Number) - How many they are.
screen-elected = { $title }: { $count ->
    [one] { $names } was elected.
   *[other] { $names } were elected.
  }
minutes-elected-alone = No more people stood than there were seats, so nobody had to vote.
minutes-nobody-elected = Nobody was elected.
minutes-did-not-take-it = { $names } did not take it.
minutes-seats-left = { $count ->
    [one] One seat is still open.
   *[other] { $count } seats are still open.
  }
# Variables:
#   $names (String)
#   $position (String) - "Treasurer"
minutes-resigned = { $names } resigned as { $position }.

# What goes with an entry.
# Before what nobody got to, one after another.
minutes-left = The meeting did not get to these, so they go to the next one:
# Variables:
#   $date (Date)
minutes-next = The next meeting is on { DATETIME($date, weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit") }.
# Variables:
#   $place (String) - "the library, 5 Elm Street"
minutes-next-at = The next meeting is on { DATETIME($date, weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit") } at { $place }.
minutes-adjourned = The meeting was adjourned at { DATETIME($time, hour: "numeric", minute: "2-digit") }.

# Those of which the usual words are in the present: what was so then.
minutes-moved-point-of-order = { $named ->
    [yes] { $by } said that a rule was not kept.
   *[no] Somebody said that a rule was not kept.
  }
minutes-moved-privilege = { $named ->
    [yes] { $by } asked for something that could not wait.
   *[no] Somebody asked for something that could not wait.
  }
minutes-moved-suspend-rules = { $named ->
    [yes] { $by } moved to do something that our rules did not allow.
   *[no] It was moved to do something that our rules did not allow.
  }
minutes-moved-inquiry = { $named ->
    [yes] { $by } had a question.
   *[no] Somebody had a question.
  }

# What a setting in the documents is, where that is yes or no.
setting-yes = Yes
setting-no = No

# Variables:
#   $date (Date) - The day.
takes-effect = It takes effect on { DATETIME($date, dateStyle: "long") }.
# Variables:
#   $name (String) - What of the motion is still open: “from when”.
takes-effect-open = It takes effect on the day that is filled in for “{ $name }”.
# Variables:
#   $what (String) - What in the documents: “Dues: How much are they for a year?”
#   $from (String) - What it is now: “$25”.
#   $to (String) - What it would be: “$30”.
tie-says-setting = This would change “{ $what }” from { $from } to { $to }.
# Variables:
#   $what (String) - What in the documents: “Dues: How much are they for a year?”
#   $from (String) - What it is now: “$25”.
#   $name (String) - What of the motion is still open: “how much”.
tie-says-setting-open = This would change “{ $what }” from { $from } to what is filled in for “{ $name }”.
# Variables:
#   $what (String) - What Members does: “Put a membership on hold (Whose: Dan W.)”.
tie-says-service = Once it is adopted, Members does this: { $what }.
# Variables:
#   $title (String) - What the draft is called.
tie-says-draft = This would adopt the draft “{ $title }”.
tie-says-write = Once it is adopted, somebody writes the policy in the documents.

## What a decision was taken to mean
# Variables:
#   $what (String) - What of it, as a sentence: “Dues: How much are they for a year?”
#   $value (String) - What it should be: “$30”.
#   $was (String) - What it is: “$35”.
right-way-value = { $what } It should be { $value }, and not { $was }.
# Variables:
#   $what (String) - What of it, as a sentence: “Put a membership on hold: Until when?”
#   $value (String) - What it should be: “March 1, 2027”.
right-way-value-only = { $what } It should be { $value }.
# Variables:
#   $what (String) - What of it, as a sentence.
#   $was (String) - What it is: “March 1, 2027”.
right-way-none = { $what } It should be nothing, and not { $was }.
# Variables:
#   $date (Date) - A day.
right-way-begins = It takes effect on { DATETIME($date, dateStyle: "long") }.
right-way-at-once = It takes effect as soon as it is adopted.
# What the minutes tell about something, in a paragraph or more.
# Variables:
#   $words (String) - What they say of it now.
#   $was (String) - What they said of it.
right-summary = The minutes say of it: “{ $words }” They said: “{ $was }”
# Variables:
#   $words (String) - What they say of it now.
right-summary-new = The minutes say of it: “{ $words }” They said nothing of it.
# Variables:
#   $was (String) - What they said of it.
right-summary-none = The minutes say nothing of it any more. They said: “{ $was }”
right-left-out = It is left out of the minutes.
right-unread = Our documents could not be read just now, so this goes by Robert’s Rules.
right-put-in = It is in the minutes, and was left out of them.
right-as-before = It is again as it was sent.

## What is moved at a meeting, once it is made

# What was put right in the record as the minutes were approved, each a sentence.
# Variables:
#   $name (String) - "Dan W."
#   $was (String) - Who it was written down as.
right-mover = It was moved by { $name }, and not by { $was }
# Variables:
#   $name (String) - "Dan W."
right-mover-only = It was moved by { $name }
# Variables:
#   $words (String) - The motion from after "that", without its period.
#   $was (String) - The same as it was written down.
#   $as (String), $wasAs (String) - Of each, "to" where it says what to do ("to ask the city"), and "that" for any other.
right-words =
  What was moved is { $as ->
    [to] { $words }
   *[that] that { $words }
  }, and not { $wasAs ->
    [to] { $was }
   *[that] that { $was }
  }
# Variables:
#   $words (String) - The motion from after "that", without its period.
#   $as (String) - "to" or "that", as in the one before.
right-words-only =
  { $as ->
    [to] What was moved is { $words }
   *[that] What was moved is that { $words }
  }
# Variables:
#   $is (String) - "adopted", "lost", "not-yet", or "withdrawn". What the documents ask besides comes after "not-yet".
#   $was (String) - The same, or something else that came of it.
right-outcome = { $is ->
    [adopted] It was adopted
    [lost] It was lost
    [not-yet] It had the votes, and doesn’t count yet
   *[withdrawn] It was withdrawn
  }{ $was ->
    [adopted] , and not adopted
    [lost] , and not lost
    [withdrawn] , and not withdrawn
   *[other] {""}
  }
# Variables:
#   $yes (Number) - Votes for it.
#   $no (Number) - Votes against it.
#   $wasYes (Number) - Votes for it, as they were written down.
#   $wasNo (Number) - Votes against it, as they were written down.
right-count = There were { $yes } for and { $no } against, and not { $wasYes } for and { $wasNo } against
# Where only one of the two numbers is another.
# Variables:
#   $yes (Number) - Votes for it.
#   $was (Number) - The same, as it was written down.
right-count-for = There { $yes ->
    [one] was one vote for it
   *[other] were { $yes } votes for it
  }, and not { $was }
# Variables:
#   $no (Number) - Votes against it.
#   $was (Number) - The same, as it was written down.
right-count-against = There { $no ->
    [one] was one vote against it
   *[other] were { $no } votes against it
  }, and not { $was }
# How many members were suspended at the meeting.
# Variables:
#   $suspended (Number)
right-suspended-only = { $suspended ->
    [0] No member was suspended
    [one] One member was suspended
   *[other] { $suspended } members were suspended
  }
# Variables:
#   $suspended (Number)
#   $was (Number) - The same, as it was written down.
right-suspended = { $suspended ->
    [0] No member was suspended
    [one] One member was suspended
   *[other] { $suspended } members were suspended
  }, and not { $was }
# How many members are suspended, where that is more than there are besides: asked once more before it counts.
# Variables:
#   $suspended (Number) - What somebody wrote.
#   $count (Number) - How many members there are without those.
suspended-many = You wrote { $suspended }. That is more than the { $count } members this page counts.
# Who answered something else as the roll was called.
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $is (String) - What they answered: "yes", "no", or "abstain"; "none" where they gave no answer.
#   $was (String) - The same, as it was written down.
right-answers = { $names } { $is ->
    [yes] answered “yes”
    [no] answered “no”
    [abstain] abstained
   *[none] gave no answer
  }, where { $was ->
    [yes] “yes” was
    [no] “no” was
    [abstain] an abstention was
   *[none] nothing was
  } written down
# Whose answer is another, before that is saved: "Mei H.: no, not yes."
# Variables:
#   $name (String) - "Mei H."
#   $is (String) - What they answered: "yes", "no", or "abstain"; "none" where they gave no answer.
#   $was (String) - The same, as it was written down.
right-answer-other = { $name }: { $is ->
    [yes] yes
    [no] no
    [abstain] abstained
   *[none] no answer
  }, { $was ->
    [yes] not yes
    [no] not no
    [abstain] not abstained
   *[none] where nothing was written down
  }.
# The same where they are more than a few.
# Variables:
#   $count (Number) - How many answers are others.
right-answers-many = This changes { $count } answers.
# What other answers come to, before they are saved.
# Variables:
#   $yes (Number) - Votes for it.
#   $no (Number) - Votes against it.
right-by-answers = By these answers there were { $yes } for and { $no } against.
# Variables:
#   $yes (Number) - Votes for it.
#   $no (Number) - Votes against it.
right-count-only = There were { $yes } for and { $no } against
# Variables:
#   $method (String) - How they voted.
right-method = { $method ->
    [consent] Nobody objected to it
    [voice] They voted by voice
    [hands] They voted by raised hands
    [standing] They voted standing
    [counted] The vote was counted
   *[ballot] They voted by ballot
  }
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many that are.
#   $was (String) - Who was written down as elected, and was not.
right-elected = { $count ->
    [one] { $names } was elected, and not { $was }
   *[other] { $names } were elected, and not { $was }
  }
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many that are.
right-elected-only = { $count ->
    [one] { $names } was elected
   *[other] { $names } were elected
  }
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many that are.
right-not-elected = { $count ->
    [one] { $names } was not elected
   *[other] { $names } were not elected
  }
# Variables:
#   $name (String) - "Dan W."
#   $votes (Number) - How many voted for them.
#   $was (Number) - How many were written down.
right-votes = { $votes ->
    [one] { $name } had one vote, and not { $was }
   *[other] { $name } had { $votes } votes, and not { $was }
  }
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many that are.
right-here = { $count ->
    [one] { $names } was there
   *[other] { $names } were there
  }
# Variables:
#   $names (String) - Who wasn’t on the list: "Zed Z.", or "Zed Z. and Kim L."
#   $count (Number) - How many that are.
#   $votes (String) - Whether they have a vote: "yes" or "no".
right-added = { $count ->
    [one] { $names } was there, { $votes ->
        [yes] and has a vote
       *[no] and has no vote
      }
   *[other] { $names } were there, { $votes ->
        [yes] and each has a vote
       *[no] and none of them has a vote
      }
  }
# Variables:
#   $name (String) - Somebody who was written in on a ballot.
#   $is (String) - "yes" or "no".
right-may = { $is ->
    [yes] { $name } may serve
   *[no] { $name } may not serve
  }
# Variables:
#   $names (String) - "Ana R.", or "Ana R. and Dan W."
#   $count (Number) - How many that are.
right-gone = { $count ->
    [one] { $names } was not there
   *[other] { $names } were not there
  }
# Variables:
#   $count (Number) - Members with no name here, whose being there was put right.
right-nameless = { $count ->
    [one] The same was put right for one more member
   *[other] The same was put right for { $count } more members
  }
