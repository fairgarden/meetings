# What was decided: the list of all of it, and one of it.

no-decisions = Nothing has been decided yet
no-decisions-note = Every motion that a meeting adopts shows here, with the meeting it was adopted at.
find = Find a decision
narrow = Show Only Some
kind = What it is
kind-any = Everything
kind-purchase = Purchases
kind-project = Projects
kind-event = Events
kind-other = Everything else
body = Who decided it
body-any = Everybody
year = When
year-any = Any year
look = Find
# Variables:
#   $count (Number) - How many decisions were found.
found = { $count ->
    [0] No decision was found.
    [one] One decision was found.
   *[other] { $count } decisions were found.
  }
show-all = Show All Decisions
current = Current
no-current = Nothing is left to do about what was decided.
no-current-found = None of them is current.
archived = Archived
archived-note = Nothing is left to do about these. They stay as they are, and so do the minutes that have them.
# Variables:
#   $count (Number) - How many more there are than are shown.
archived-more = { $count ->
    [one] There is one more, from before.
   *[other] There are { $count } more, from before.
  } Look for it by its words, or by the year.
no-archived-found = None of them is archived.

## What was recorded before an app did it, for whoever kept those meetings

can-now = An app does these by now
can-now-note = They were recorded when nothing did them but somebody by hand. Look at each: it may have been done long ago. Nothing goes by itself.

## One decision

# Variables:
#   $date (Date) - The day of the meeting.
#   $name (String) - What the meeting is called: "General meeting".
decided-at = Decided on { DATETIME($date, dateStyle: "long") }: { $name }
what-was-decided = What the meeting decided
# Variables:
#   $words (String) - What was put right, as the minutes were approved.
corrected = Corrected as the minutes were approved: { $words }
see-meeting = See the Meeting
carries = What carries it out
carries-nothing = Nothing does yet.
carries-nothing-note = So that it isn’t forgotten, somebody has to say how it is carried out.
carries-people = The apps that keep who does what are told by whoever keeps the meeting.
carries-advice = This meeting doesn’t decide about the documents, so nothing in them changes by it.
carries-done = It was done as it was adopted.
# Of work that went to committees.
carries-work = It is on the agendas of those who do it. How it stands is heard at each meeting until all of it is done.
carries-work-done = The committees that were asked did all of it.
# Of the minutes of that meeting, which others approve.
carries-minutes = This app does. It puts the minutes on the agenda of whoever approves them.
carries-minutes-done = This app did. The minutes are approved, so nothing is left to do.
choose = Say How It Is Carried Out
choose-other = Add Another Way

way-amendment = The change to the documents
# Variables:
#   $title (String) - What it is called there: "Dues".
way-setting = A setting in the documents: { $title }
way-draft = A policy
way-hand = Somebody does it by hand
way-kept = Its own words
way-kept-note = It stands as it was adopted, in the words above. No app goes by it.
# Variables:
#   $from (String) - What it was: "$25".
#   $to (String) - What it is to be: "$30".
from-to = From { $from } to { $to }
open-draft = Open It in Procedure
read-policy = Read It in Procedure
read-there = See It There
# Where something else than what was decided is in the draft, or in force: the two beside each other.
decided-text = What was decided
text-in-draft = What the draft says
text-in-force = What the documents say
no-such-text = Nothing
put-back-there = It can be put back in the draft, in Procedure.

## What a service said, and what somebody can do about it

help-not-theirs = By your organization’s documents, that isn’t for this meeting to decide. Put it on the agenda of one that can.
help-documents = Your organization’s documents don’t allow it as things are. Change them first, or choose another way.
help-not-all-said = Something is missing. Remove this, and choose it again with all that it asks for.
help-not-counted = It needs to be known how many voted for it. Write down the count in the minutes, and ask again.
help-not-carried = It takes more votes than it had. Put it to a vote again at a later meeting.
help-not-waiting = Nobody waits for that any more. If it was done by hand already, remove this and say that somebody does it by hand.
help-still-changing = Somebody is changing the same thing there. Ask again in a while.
help-address = They have yet to prove their email address. Ask again once they have.
help-not-a-member = They are not a member. Remove this, and choose somebody who is.
help-on-hold = Their membership is on hold. It has to be taken off hold first.
help-lapsed = Their membership has lapsed.
help-changed-since = Somebody has changed it there since, so what was done before stays. Put it right there by hand.
help-cannot-be-undone = It can’t be taken back there. Put it right there by hand.
help-unknown-setting = Your documents don’t have that any more. Remove this, and choose another way.
help-unfit = Your documents don’t take that for it. Remove this, and choose something that they do.
help-nothing-in-force = Your organization has no documents in force yet. Ask again once it has.
help-no-such-body = Your documents don’t know the people who met. Add them there first, and ask again.
help-kept-elsewhere = It is kept outside Procedure, by whoever looks after your documents. Have them change it, and say here that somebody does it by hand.
help-no-draft = That draft is not there any more. Remove this, and choose another way.
help-word-for-word = Everybody has to have its exact words before a meeting votes on it. Put it on the agenda of the next one.
help-of-its-own = It is over in Procedure as it was decided at first. What changes it now is a decision of its own: put it on the agenda of the next meeting.
help-unsaid = Write down in the minutes how it was voted on. The other app is told then.
help-unsaid-approved = The minutes are approved without it. Put it to a vote again at a later meeting.
write-how = Write It Down
help-later-first = The later decision was carried out first. If that one holds, press “It Took Its Place.” If this one holds, press “Ask Again”: it is then carried out now, in place of the later one.
help-otherwise = Ask whoever looks after that app, and ask again after that.
ask-again = Ask Again

## The two who say that it is what was decided

agree-title = Is this what was decided, no more and no less?
agree-note = Look for what is missing, such as a day in the motion, and for what was never decided. The chair and the secretary each say so. Then it goes.
adopted-words = What was adopted
changes-to = What this does
agree-as-chair = The chair
agree-as-secretary = The secretary
agree-button = This Is What Was Decided
agree-button-chair = This Is What Was Decided, as the Chair
agree-button-secretary = This Is What Was Decided, as the Secretary
# Variables:
#   $name (String) - Who said it.
#   $date (Date) - When.
agreed = { $name } said so on { DATETIME($date, month: "long", day: "numeric") }
not-agreed = Has yet to say so
agree-other = The other of the two has to say it.
why-changed = This has changed since you looked at it. Look at it again.
why-same-person = You have said it as the other of the two. Somebody else has to.

further-title = It goes further than what was decided
further-note = Then it is for the next meeting to vote on, in these very words.
# Variables:
#   $name (String) - The meeting: "General meeting".
#   $date (Date) - When it is.
further-to = It goes on the agenda of: { $name }, { DATETIME($date, dateStyle: "long") }.
further-no-next = There is no next meeting on the calendar yet. Schedule it first.
further-name = What it is called on the agenda
further-motion = The motion: “that …”
further-about = Why it comes up again
further-button = Put It on the Agenda
needs-title = Say what it is called.
needs-motion = Write the motion.
# Variables:
#   $name (String) - The meeting: "General meeting".
#   $date (Date) - When it is.
further-went = It went on the agenda of another meeting, as it goes further than what was decided: { $name }, { DATETIME($date, dateStyle: "long") }

change-this = Change This
leave = Remove This
leave-sure = Remove this?
leave-note = Nothing has come of it. You can choose something else.
leave-keep = Keep It

replaced-title = A Later Decision Took Its Place
replaced-note = Say so where a later meeting decided something else about the same thing. This one is not put into force then, and the later one has its turn. Where both hold, each from its own day, there is nothing to do.
replaced-which = Which one was it?
replaced-none = None of these
replaced-button = It Took Its Place
replaced-sure = Did a later decision take the place of this one?
replaced-sure-note = Its draft in Procedure is closed, and nothing more comes of it. This can’t be undone.
# Of one that no app was ever told of.
replaced-never = Nothing comes of this one then. This can’t be undone.
# Variables:
#   $date (Date) - The day of a later decision.
replaced-on = { DATETIME($date, dateStyle: "long") }
needs-later = Pick one of them, or “None of these.”
# Variables:
#   $title (String) - What was decided later: "Dues for Next Year".
#   $date (Date) - The day that was.
later = { $title }, { DATETIME($date, dateStyle: "long") }
# Variables:
#   $title (String) - What was decided later: "Dues for Next Year".
#   $date (Date) - The day that was.
later-since = A later decision took its place: { $title }, { DATETIME($date, dateStyle: "long") }

## Something that somebody does by hand

give-to = Give It to Somebody Else
give-to-first = Say Who Does It
give-who = Who does it
give-who-note = A position, a committee, or somebody who was invited to the meeting.
give-save = Save
needs-who = Pick one from the list, or write the name as it is there.
its-done = It’s Done
its-done-on = The day it was done
needs-day = Say which day it was. It can’t be one to come.
wont = It Won’t Happen
wont-why = Why not
wont-button = It Won’t Happen
needs-why = Say why, in a few words.
take-back = Take That Back
against-title = It goes against something in force:
against-note = Nobody can do it before that is settled: change the documents first, or put it to the next meeting.
settled = It’s Settled
settled-how = How it was settled
settled-note = It stays with the decision, for everybody to read.
# Variables:
#   $name (String) - Who said it.
#   $why (String) - Somebody’s own words, with a period after them.
was-settled = It went against something in force. That is settled: { $why }
against-first = It goes against something in force. Settle that first.

## The archive

archive = Archive It
archive-note = It leaves the list of what is current. Nothing about it is lost.
archive-why = Why
archive-why-note = Such as: Replaced on March 9.
archive-button = Archive
bring-back = Bring It Back

# A template for the next motion of the kind, from one that somebody made in their own words.
make-template = Make a Template of It
# Where somebody says what a motion does that was made without a template.
close-title = Templates that come close
# Over everything else there is to choose from.
close-else = Or choose for yourself
close-note = This motion was made without one. Pick what is to come of it, and what the motion has is filled in for you to check.
