# The minutes of a meeting: as they are read, as they are written, and as they are put right.

minutes = Minutes
state-draft = Draft
state-approved = Approved
state-writing = Being written

# Under the title, and on paper.
# Variables:
#   $date (Date) - The day they were approved.
is-approved = Approved { DATETIME($date, month: "long", day: "numeric", year: "numeric") }.
is-approved-corrected = Approved, as corrected, { DATETIME($date, month: "long", day: "numeric", year: "numeric") }.
is-not-sent = This is what will be sent. Nobody else has it yet.

# Over what the page has to say about them.
label-sent = Sent
label-approved = Approved
label-right = Said to be right by
label-due = Due
# Variables:
#   $date (Date)
on-day = { DATETIME($date, month: "long", day: "numeric", year: "numeric") }
# Variables:
#   $chair (String) - Who said it for the chair.
#   $secretary (String) - Who said it for the secretary.
both-names = { $chair } and { $secretary }

download = Download the PDF
print = Print
print-note = To keep them as a file, choose “Save as PDF” where your browser asks for a printer.
write-them = Write the Minutes
go-on-writing = Go On Writing
# There is nothing to read yet.
not-yet-title = The minutes are being written
not-yet = Everybody who was invited is sent a draft of them.
not-over-title = There are no minutes yet
not-over = They are written once the meeting is over.

# The parts of the minutes.
corrected = What was corrected
# Beside a motion, once it was corrected.
# Variables:
#   $words (String)
corrected-here = Corrected when these minutes were approved: { $words }
not-reached = Not reached
date-signed = Date
more = Additional information
more-note = The numbers are those in the minutes.
# Variables:
#   $address (String) - "garden.example.org/meetings/k7m2qp/minutes"
more-files = Documents are at { $address }.
new-text = This is new.
gone-text = This goes.
change-unread = What it changes could not be read when these minutes were made.

# What was found later, which a motion at another meeting put right.
corrected-since = Corrected since
corrected-since-note = These minutes stay as they were approved. This was decided about them afterwards.

# For whoever finds something wrong in minutes that are approved.
wrong-later = Something in them is wrong
# Variables:
#   $name (String) - What the next meeting is called.
#   $date (Date) - Its day.
wrong-later-note = Minutes that are approved are changed by a motion alone. Yours goes on the agenda of { $name }, { DATETIME($date, month: "long", day: "numeric") }.
wrong-later-words = What they should say
wrong-later-needed = Write what they should say.
wrong-later-ask = Ask for It
# What is asked for, after “that”.
# Variables:
#   $date (Date) - The day of the meeting whose minutes they are.
#   $words (String) - What they should say, as somebody typed it.
motion-correct-minutes = the minutes of { DATETIME($date, dateStyle: "long") } be corrected: { $words }
wrong-later-no-next = Minutes that are approved are changed by a motion alone. You can ask for one here once the next meeting is scheduled.

# Which meeting approves them, for whoever writes them.
where-title = Approving them
# Variables:
#   $name (String)
#   $date (Date)
where-is = { $name }, { DATETIME($date, month: "long", day: "numeric") }, has them on its agenda.
where-none = No meeting to come has them on its agenda. They go on that of the next meeting of the same people by themselves, once it is scheduled.
where-other = Where that takes too long, and your documents or the meeting have it so, another body can approve them.
where-which = Which meeting?
where-put = Put Them on Its Agenda

# Every version that is kept.
versions = Versions
# Variables:
#   $nth (Number)
version-draft = Draft { $nth }
version-draft-only = Draft
version-approved = Approved minutes
versions-note = Each is kept for good, as it was.
version-made = { DATETIME($date, month: "long", day: "numeric", year: "numeric") }

# Writing them.
writing = Write the minutes
writing-lede = This is made from what was written down at the meeting. Add a sentence or two where that helps, look it over, and send it.
see-it = See How It Looks
# Over how the minutes begin, and over how they end.
opening = The beginning
closing = The end
# How many sheets of paper it takes.
sheets-counting = Counting the sheets of paper
sheets-one = It takes one sheet of paper.
# Variables:
#   $count (Number)
#   $both (Number) - The same, printed on both sides.
sheets = It takes { $count } sheets of paper, or { $both } printed on both sides.
sheets-unknown = How many sheets it takes can’t be counted here.
# The two that nobody else sees.
notes = Notes from the meeting
notes-only-you = Only the chair and the secretary see the notes from the meeting. They are never sent.
no-notes = Nobody typed any notes about this.
nothing-said = Nothing about this is in the minutes. Write a summary to have it there.
# Variables:
#   $of (String) - What it is about, by its title.
summary-of = Summary: { $of }
summary-note = What was decided or found out, in a sentence or two. Not who said what.
save-summary = Save the Summary
summary-saved = Saved
summary-saving = Saving
summary-kept = There is no connection. It is kept on this device, and saved once there is.
summary-refused = This can’t be saved: the minutes are approved, the meeting that approves them is open, or they are not yours to write.
# Under the box. Red and a line under it is how the names are marked.
# Variables:
#   $names (String) - "Ana C.", or "Ana C. and Dan W."
names-somebody = This names somebody ({ $names }). Write what they are instead: a member, the treasurer, the Tool Committee.
# What is put in place of a name.
a-member = a member
# Somebody without a vote.
a-guest = a guest
# Variables:
#   $position (String) - "Treasurer"
the-position = the { $position }
# Variables:
#   $name (String) - The name as it is in the text.
#   $with (String) - "the treasurer"
put-instead = Write “{ $with }” instead of “{ $name }”
# The same where only one name is there, which is said right over it.
# Variables:
#   $with (String) - What they are: “the treasurer”, “a member”.
put-it = Write “{ $with }”

# Which motions are in them.
which = Which motions are in it
which-note = The minutes have what was decided. A motion that was taken back, or that nobody seconded, is only there if they make no sense without it.
put-in = Put It In
leave-out = Leave It Out
is-in = In the minutes
is-out = Left out
correct = Correct What Happened

# Two people say that they are right.
right = Is it right?
right-note = Two people look it over, each for themselves, and each says that it is right. If anything is changed after that, both look again.
right-names-title = There are names in it.
# Variables:
#   $where (String) - "Benches", or "Benches and Shed roof": what the summaries are about.
right-names = These summaries name somebody: { $where }. The minutes say what was done, and not who said what.
as-chair = For the chair
as-secretary = For the secretary
# Variables:
#   $name (String)
#   $date (Date)
right-said = { $name } said that it is right, { DATETIME($date, month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }.
right-missing-by = Waiting for { $name }, or an officer who was there.
right-missing = Waiting for somebody who was there.
right-other = Somebody else has to say this. You said the other.
this-is-right = This Is Right
this-is-right-chair = This Is Right, for the Chair
this-is-right-secretary = This Is Right, for the Secretary

# Sending.
send = Send the Draft
send-title = Send it
# Variables:
#   $count (Number)
send-to = { $count ->
    [one] One person was invited, and is sent it.
   *[other] { $count } people were invited, and each is sent it.
  }
send-again = What everybody was sent is not what this says any more. They are sent it again, with what is different at its top. If nobody sends it before the next meeting, that meeting has each thing you put right as a correction, and says whether it is so.
send-same = This is what everybody was sent.
send-sure = Send the draft of the minutes?
send-sure-note = Everybody who was invited to the meeting is sent it, with the PDF.
send-not-yet = Not Yet
send-waits = It can be sent once two people have said that it is right.
send-by-hand = There is no service here that delivers email. Everybody can read it here once you send it.
# Variables:
#   $by (Date)
due-by = A draft is to be sent by { DATETIME($by, month: "long", day: "numeric") }.
due-was = A draft was to be sent by { DATETIME($by, month: "long", day: "numeric") }.
# Without a service that delivers for whoever has no account.
# Variables:
#   $count (Number)
by-hand = { $count ->
    [one] One person who was there has no account. Give them a copy on paper.
   *[other] { $count } people who were there have no account. Give each a copy on paper.
  }

# Why something was not done.
why-changed = Somebody changed the minutes since you looked at them. Look again.
why-same-person = You said it already, for the other of the two. Somebody else has to look at them too.
why-not-right = Two people have to say that it is right first.
why-approved = The minutes are approved, so nothing in them changes any more. A motion at a meeting can put something right.
why-has-opened = The meeting that approves the minutes is open. Say there what is not right: it is a correction of theirs then.
why-not-reached = What a change to the documents says could not be read just now. Try again in a while.

# Putting right what was written down.
correcting = Correct what happened
correcting-lede = Change what was written down at the meeting, where it is not what happened. The minutes say it as you write it here.
correcting-told = If the other apps were told of this, they are told again once you save it.
# Variables:
#   $position (String) - "Treasurer"
correcting-election = Correct the election: { $position }
# Over what the record says now, and over the boxes to put it right in.
as-it-is = What was written down
as-it-was = What happened
correct-why = Why you change it
correct-why-note = One sentence. The chair and the secretary can read it in the list of changes.
# What there is no other box for: folded away under the first, with one box in it.
correct-no-box = Something else is wrong that has no box here
correct-no-box-what = What else is wrong
correct-no-box-note = In your own words. The meeting that approves the minutes has it before it, as a correction to settle. Everybody who can read the minutes sees it with your name.
correct-save = Save the Correction
correct-people = Who was there
back-to-writing = Back to the Minutes
needs-why = Write why you change it.

## Suggesting a correction

suggest-lede = What in them is not right? Everybody who can read them sees what you suggest, with your name.
suggest-is-it = What is not right about it?
suggest-yes = It Isn’t What We Decided
suggest-yes-note = For example: we voted for $30, and it says $35. The meeting that approves the minutes puts it right.
suggest-no = We Decided It, but I Would Like It to Be Different
# Variables:
#   $name (String) - A meeting to come.
#   $date (Date) - Its day.
suggest-no-note = For example: we voted for $30, and $25 would be better. That is a motion of its own. Add it to the agenda of { $name } on { DATETIME($date, dateStyle: "long") }.
suggest-no-note-none = For example: we voted for $30, and $25 would be better. That is a motion of its own, for the agenda of the next meeting. None is planned yet.
suggest-as-it-is = What it says now
suggest-as-it-was = What it should say
suggest-why = Why
suggest-why-note = So that others can follow you, such as “I seconded it”.
suggest-this = Suggest This
suggest-save = Save
# Under the boxes, for whoever keeps the minutes and puts one into words.
suggest-in-words-note = The meeting votes on these very words. Whoever suggested it, and what they wrote, stays with it.
# Of a policy that is written in procedure: which draft has the words that it should have.
suggest-draft = Which draft in Procedure has it right?
suggest-draft-none = None so far
