# What whoever keeps a meeting reads while they hold it, on a phone or a laptop.

keep = Hold the meeting
opening = Opening
closing = Closing
agenda-group = On the agenda
menu-steps = Steps

## What the room sees

# Before what is on the screen in the room: "On the screen: Roll call".
on-the-screen = On the screen:
open-screen-note = It opens in a window of its own, for a television or a projector. Everybody else can open it from their page too.
lost = There is no connection just now. What you do can’t be saved until it is back. What you write in the notes is kept on this device.

## At the foot of every step

back = Back
next = Next
# Variables:
#   $step (String) - "Roll call"
next-is = Next: { $step }
next-waits = Next, after this motion
next-waits-ballot = Next, once the chair has said what came of it
undo = Undo
# The last that was done, over the button that undoes it: "Undo: the vote".
# Variables:
#   $what (String) - One of the lines below.
undo-what = Undo: { $what }
undo-opened = opening the meeting
undo-called-to-order = calling it to order
undo-step = going on
undo-agenda = the change to the agenda
undo-minutes = the change to the minutes
undo-motion = the motion
undo-second = the second
undo-unseconded = that nobody seconds it
undo-withdrawn = withdrawing the motion
undo-words = the change to its words
undo-bylaws = what you said about the bylaws
undo-ruling = the chair’s ruling
undo-purpose = whether it belongs to what this meeting was called for
undo-blank = what is in the blank
undo-report = what the committee said
undo-tasks = how the work stands
undo-vote = beginning the vote
undo-decision = the result
undo-nominations = the change to who stands
undo-elected = who was elected
undo-break = the break
undo-adjourned = ending the meeting
# On a step the meeting is not at.
looking = The meeting is not at this step. Nobody else sees that you look at it.
# The same, while the button to go there can't be pressed.
looking-waits = The meeting is not at this step. It can go here once the motion that is open is decided.
looking-waits-ballot = The meeting is not at this step. It can go here once the chair has said what came of the ballot.
go-here = Go Here
back-to-meeting = Back to Where It Is

## Before it begins

not-open = Open the meeting as people come in. The screen then welcomes them, and they can say on their own page that they are here.
# Once somebody else has begun it.
open-meeting = Open the Meeting
opened-note = The screen welcomes everybody. Once it is time, and the chair is ready, go on.
say-order = Say aloud: “The meeting will come to order.” The screen asks everybody to raise a hand, to speak one at a time, and to make a motion for what they want decided.

## The agenda

agenda-note = Read it aloud, and ask whether anybody would add to it or change its order.
approve-agenda = It Is Approved
agenda-approved = It is approved. It can still be changed.
add = Add to It
add-it = Add It to the Agenda
add-title = What is it about?
add-kind = What is it?
add-decide = Something to decide
add-report = A report
add-by = Who asks for it
take-on = Take It On
take-off = Take Out
move-up = Up
move-down = Down
asked-late = Asked for after the agenda closed
asked-late-note = It goes on if nobody objects.
not-approved = Its committee has yet to approve it
not-approved-note = That is asked before a meeting alone. It goes on all the same if nobody objects.
# For somebody who hears the page, after what the button does: "Take out: Buy two hoses".
# Variables:
#   $what (String) - The title of the item.
of-item = : { $what }

## Who is there

roll-note = Call each name, and mark what they answer. Call the ones who said they can’t come as well.
everybody-called = Everybody was called.
said-here = Said on their page that they are here
said-online = Said on their page that they are on the call
said-excused = Said they can’t come
mark-here = Here
mark-online = Online
mark-excused = Excused
mark-absent = Absent
mark-left = Left
people = Who is here
# Variables:
#   $count (Number) - How many are there.
people-count = Who is here: { $count }
add-person = Somebody else is here
person-name = Their name
person-votes = They have a vote
person-votes-note = Somebody who visits has none.
has-no-vote = They have no vote here.
give-vote = Give Them a Vote
take-vote = Take Their Vote Away
make-chair = Make Them the Chair
make-secretary = Have Them Write It Down
is-chair = They chair this meeting.
is-secretary = They write it down.
# What can be done with too few there.
no-quorum-note = Until enough are here, you can hear reports, take a break, set a time to go on, or end the meeting. Nothing else that is decided counts.
# The same where not even everybody would be enough.
no-quorum-ever = You can hear reports, take a break, or end the meeting. Nothing else that is decided counts.
# Variables:
#   $present (Number) - How many of those who have a vote are there.
#   $needed (Number) - How many it takes.
quorum-is = { $present } here, { $needed } needed.

## How many our documents want here

quorum-in-documents = That is what our documents say.
quorum-by-book = Our documents don’t say how many, so it is more than half of those who have a vote.
quorum-unknown = Our documents ask for something that this page can’t work out, so this is more than half of those who have a vote.
quorum-unread = Our documents could not be read just now, so this is more than half of those who have a vote.
# They are on the organization’s own list, and nobody here knows them.
# Variables:
#   $count (Number) - How many.
quorum-without = { $count ->
    [one] One member has no account here yet, and is counted among those who have a vote.
   *[other] { $count } members have no account here yet, and are counted among those who have a vote.
  }
# After that, where too few are here, and the documents have a vote hang on something, such as good standing.
# Variables:
#   $count (Number) - How many have no account.
#   $fewest (Number) - How many have to be here where none of those has a vote.
quorum-fewer = { $count ->
    [one] Our documents may give that member no vote, as where dues are owed. Then
   *[other] Our documents may give some of them no vote, as where dues are owed. If none of them has one,
  } { $fewest ->
    [one] one person is
   *[other] { $fewest } people are
  } enough. This page can’t tell, so it goes by the higher number.
# Where there is a call, or somebody is on one, and the documents don't have that. They are counted all the same.
elsewhere-no = Our documents don’t have anybody take part from somewhere else. Whoever is on the call is counted here, and votes, unless their vote is taken away. The minutes say that our documents don’t have it.
elsewhere-call = Our documents don’t say that somebody can join a meeting at a place from somewhere else. Whoever does is counted here, and votes, unless their vote is taken away. The minutes say so.

## What they ask of a vote

# The documents ask something of who is there that nobody has written down, or that this app can't know.
votes-unknown = Our documents ask for something that this page can’t work out. The vote goes by Robert’s Rules.
# Nobody went through the roll.
votes-unsure = Nobody has written down who is here, so this takes it that there are enough of us.
votes-unread = Our documents could not be read just now, so the vote goes by Robert’s Rules.
# Over what the documents ask besides the votes, of which nobody has said whether it is so.
make-sure = Our documents ask for this too, so make sure of it before the vote.
# After what nobody has said is so, before a vote on it.
chair-says-so = The chair says whether it is so. If it isn’t, don’t vote on it yet.

## All the members, where they have a vote go by how many those are

# Over what follows, where the members service doesn't say how many are suspended.
by-all-members = Our documents count all our members for this, with those who can’t vote.
# Variables:
#   $count (Number) - How many members the page counts.
suspended-not-in = Somebody who is suspended is still a member, and isn’t among the { $count } this page counts. Write down how many are suspended, or 0.
suspended-count = How many members are suspended?
# To tick, where that is more than all the others.
suspended-sure = That many are suspended
save-suspended = Save
# Variables:
#   $count (Number) - How many members there are, with those.
#   $suspended (Number) - How many of them are suspended.
all-members-are = { $suspended ->
    [0] Our documents count all { $count } members for this, with those who can’t vote. Nobody is suspended.
    [one] Our documents count all { $count } members for this, with those who can’t vote. One of them is suspended.
   *[other] Our documents count all { $count } members for this, with those who can’t vote. { $suspended } of them are suspended.
  }
# A button, for the box with that number.
fix-suspended = Fix How Many Are Suspended

## What they ask that nobody here can tell them, and who can put that right

# Variables:
#   $which (String) - Whom the documents ask for some of.
untold-positions = { $which ->
    [executive] Nobody on this list is on the executive committee,
   *[officers] Nobody on this list is an officer,
  } as far as this page knows. Whoever keeps our positions can put that right before the next meeting.
untold-members = This page doesn’t know how many members there are in all, with and without a vote. Whoever keeps the list of members can put that right before the next meeting.
# A rule that somebody wrote by hand asks for it.
# Variables:
#   $what (String) - What that is, such as “kind of motion”, or some of those.
untold-others = One of our rules asks for something that this page can’t tell it: { $what }. Whoever keeps our documents can change that rule.

## The minutes of the last meeting

corrections = Corrections
minutes-note = Ask whether anything in them is not right. What was adopted is on the screen.
# With the motion that somebody else approves the minutes of this meeting, as the members don’t meet for a long time.
# Variables:
#   $next (Date) - When they meet next.
minutes-why-others = The next meeting is in { DATETIME($next, month: "long") }, so somebody else approves them.
correct = Something Is Not Right
correct-lede = What of them is not right? It is changed where it was written down as soon as the minutes are approved.
# Over what the record says now, and over the boxes to put it right in.
correct-as-it-is = What was written down
add-correction = Write It Down
remove-correction = Remove
# What became of one of them.
correction-voted = Voted In
# Over the ways to vote, beside the buttons for what became of it.
correction-how = If they vote on it: how?
correction-rejected = Rejected
correction-open = Take It Up Again
# The chair says that it is no correction.
correction-is-new = It Is a New Change
correction-new = It is a new change, and not a correction.
correction-new-note = It goes on the next agenda as a motion of its own, with its notice and its vote. Somebody can appeal that. If the meeting decides otherwise, take it up again.
# Over how many voted for one that changes what the apps go by.
correction-takes = It changes what the apps go by. So it takes that nobody objects, or as many votes as the change itself took.
correction-for = For
correction-against = Against
correction-too-few = That is fewer votes than the change itself took.
correction-not-yet = That is enough votes, and our documents ask for more than votes here. So it can’t be put right this way: move it at a meeting.
# Variables:
#   $yes (Number) - How many voted for it.
#   $no (Number) - How many voted against it.
correction-count = There were { $yes } for and { $no } against.
# Variables:
#   $names (String) - Who suggested it before the meeting, with a period after them.
correction-by = Suggested by { $names }
# Variables:
#   $names (String) - Whose word it was.
correction-since = The record has it since the draft was sent, as { $names } said. If the meeting turns it down, the record is as the draft has it.
# Variables:
#   $why (String) - Why, as a sentence.
correction-why = Why: { $why }
# Under one that was put right before the meeting.
correction-is-done = This is put right already.
# In front of what it said before the meeting changed it.
correction-first = At first: { $words }
change-correction = Change What It Should Say
save-correction = Save
corrections-open = Settle each correction first. Then approve the minutes.
# Somebody in another window did that.
corrections-changed = A correction was settled or changed at the same moment. Look at them again, and then approve the minutes.
approve-minutes = Approved as They Are
# Where something was put right after everybody was sent the draft.
minutes-since = Something in them was put right after the draft was sent. Each is below, as a correction to settle.
# Where what was written down is other than the draft that everybody has.
minutes-other = Something in them was changed after the draft was sent, and nobody was sent that. What is approved is the draft that was sent, so say what changed, and write it down as a correction.
minutes-never = Nobody was sent a draft of them. Read them out before anybody approves them.
# What that meeting decided about who holds a position or is on a committee, and nobody had told.
# Variables:
#   $what (String) - what each is about: "Secretary and Tool Committee"
minutes-untold = Not told to the other apps yet: { $what }. It’s told once these minutes are approved and this meeting is over.
# They were approved somewhere else in the meantime.
minutes-approved-before = They were approved at another meeting already.
# Nobody ended the meeting whose minutes they are, or it was never held.
minutes-not-over = That meeting isn’t over, so it has no minutes to approve yet. End it first, or go on without them.
minutes-go-there = Go to That Meeting
approve-corrected = Approved as Corrected
# The box to tick under what comes of all the corrections, where the meeting has not heard that yet: "Pave the path: It was lost, and not adopted."
approve-comes-sure = I have read that aloud. It is what comes of all the corrections together.
minutes-approved = They are approved.
# Of a change to our documents that is too long for the screen in the room.
words-elsewhere = It is long, so the screen says what it changes and where to read it.
show-words = Show the Words, Page by Page
hide-words = Take the Words off the Screen
page-before = Page Before
page-after = Page After

## A report

# Before who gives it.
given-by = Given by
report-note = Nobody votes on a report, or has to accept it. If something comes of it, that is a motion of its own.
motion-was-made = A Motion Was Made
# Beside the words of a change to the documents, as long as they can be other. It opens in a window of its own.
edit-there = Edit It in Procedure
edit-there-note = Once it is saved there, the meeting votes on the new words.
read-aloud = To read aloud
no-text = Nobody has written anything for it. Whoever gives it says it.
# Of something that is there to be talked about.
talk-note = It is there to be talked about, and nothing is voted on. If something comes of it, that is a motion of its own.

## What is on the agenda

put-it = It Was Moved
put-who = Who moves it?
no-motion-yet = There are no words for this yet. Once somebody moves something, write it down.
again-now = Take It Up Again
photo-before = Photo Before
photo-after = Next Photo
photos-turn = Let Them Turn by Themselves
# Variables:
#   $at (Number)
#   $all (Number)
photo-at = Photo { $at } of { $all }
photos-turning = The photos turn by themselves.

## Notes

notes = Notes for the minutes
notes-note = Only you and the chair see these. They are saved as you write.
notes-saving = Saving…
notes-saved = Saved
notes-kept = Not saved yet: there is no connection. They are kept on this device, and saved once it is back.
notes-refused = They could not be saved. Copy them before you leave this page.
save-notes = Save the Notes

## A motion

no-second-needed = It needs no second.
mover = Who moves it
# Before the name the book has for it.
in-the-book = In the book: { $name }
# Variables:
#   $name (String) - "Previous question"
seconded = Somebody Seconds It
no-second = Nobody Does
withdrawn = They Withdraw It
needs-words-first = Write down what it says before anybody votes on it.
write-words = Its words
# Beside that, before a box whose words go on from it: “Dan W. moved that …”, or how another motion would read.
goes-on-moved-that = moved that
goes-on-that = that
save-words = Save
change-words = Fix What Was Written Down
change-words-note = To write down what was said. Once everybody has heard it, a change to it is a motion of its own: “Change the words”.
# A motion in somebody's own words, where whoever writes it down sees what it does.
changes-bylaws = It Would Change Our Bylaws
changes-no-bylaws = It Doesn’t Change Our Bylaws
is-tied = What it changes is in our bylaws. Take that away first, where it says what this changes.
bring-next = Bring It to the Next Meeting
bring-next-note = On the agenda of the next meeting it reads as it does now, with who moved it. Everybody is sent its words before then.
let-through = The Chair Rules Otherwise
let-through-why = Why can it be voted on today?
let-through-submit = Let It Be Voted On
# Of a change to the documents that reads otherwise than what was sent.
voted-as-sent = Our documents have it voted on in the words that were sent.
no-further = It Goes No Further
no-further-note = Our documents let the words be changed at the meeting, as long as that goes no further than what was sent: dues that were to go up by $10 can go up by $5.
# What is written down then, as what the chair said.
no-further-ruling = It goes no further than what was sent.
how-to-vote = How do you vote on it?
put-to-vote = Put It to a Vote
must-count = This has to be counted. By voice, or a show of hands, nobody could tell whether it is enough.
# How many votes it takes with those who are there, before it is put to a vote.
# Variables:
#   $votes (Number) - The fewest for it, with everybody voting.
#   $of (Number) - How many of those who have a vote are there.
votes-now = With the { $of } who are here, that is { $votes } or more for it if everybody votes.
# The same where it doesn't go by how many vote.
# Variables:
#   $votes (Number) - The fewest for it.
votes-always = That is { $votes } or more for it, however many vote.
# Variables:
#   $of (Number)
votes-never = With only { $of } here, it can’t be adopted, however they vote.
# Over what the documents ask besides the votes and isn't so, before it is put to a vote.
not-yet = A vote on it doesn’t count yet
not-yet-note = They can vote on it all the same, and it comes up again at the next meeting.
# Variables:
#   $day (Date)
not-yet-from = A vote counts from { DATETIME($day, month: "long", day: "numeric") } on.
# The same place, where the words of a change to the documents are still being sent to everybody.
not-yet-told = Not everybody has been told of it yet, and the days that it takes start once they have.
# The same, where our documents say nothing of days.
told-not-all = Not everybody has been told of it yet.
under-it = Under it
under-it-note = Once this is dealt with, the meeting goes on with that.
# What else somebody can move while this one is before the meeting.
also-moved = What can be moved now
more-kinds = Everything else somebody can move
not-now-kinds = What can’t be moved now
needs-committee-first = Say which committee before anybody votes on it.
needs-document-first = Its document is not here. Add it, or send the motion to a committee.
chair-decides = The chair decides this one, with no vote.
ruling = What the chair says about it
# The same of a question.
question-note = Nobody votes on a question. Whoever is speaking may take it now or at the end.
question-answer = What was answered
chair-agrees = The Chair Agrees
chair-not = The Chair Does Not
granted = Granted
not-granted = Not Granted
answered = Answered

## A blank that is still to be filled in

# Variables:
#   $what (String) - Which: "how much"
blank-is = It still says nothing for “{ $what }”.
blank-note = Ask what it should be. Write down each answer, then vote on them one by one: the first that gets more votes for it than against it is in.
blank-first-largest = The largest goes first.
blank-first-latest = The latest goes first.
blank-said = What was said
blank-by = Who said it
say-it = Write It Down
voting-on-it = Vote on this one now
no-objection = No Objection
it-is-in = It Is In
voted-down = Voted Down
turn-round = Take Them the Other Way Round
remove = Remove
instead = Or, in place of that
send-to-committee = Send It to a Committee
postpone-it = Put It Off
drop-it = Drop It
# Under the buttons above: whoever wrote the motion said which committee could find it out.
# Variables:
#   $committee (String) - "Tool Committee"
left-to = Whoever wrote it would leave this to the { $committee }.

## A vote

chair-says = Say aloud:
say-voice = “All in favor, say aye.” Then: “All opposed, say no.”
say-hands = “All in favor, raise your hand.” Then: “All opposed.”
say-standing = “All in favor, please stand.” Then: “All opposed.”
say-consent = “If there is no objection, it is adopted.” Wait a moment.
say-counted = “All in favor, raise your hand and keep it up.” Count them, then: “All opposed.”
say-roll = Call each name, and mark what they answer.
adopted = Adopted
# In the place of that, where a vote on it doesn't count yet: neither adopted, nor lost.
has-the-votes = It Has the Votes
not-adopted = Not Adopted
nobody-objects = Nobody Objects
somebody-objects = Somebody Objects
ruling-stands = The Ruling Stands
ruling-falls = It Does Not Stand
take-it-up = We Take It Up
not-take-it-up = We Don’t
to-agenda = Back to the Agenda
not-to-agenda = We Stay with This
back-to-discussion = Back to the Discussion
count-for = For
count-against = Against
# Variables:
#   $for (Number)
#   $against (Number)
comes-adopted = { $for } for and { $against } against: it is adopted.
comes-lost = { $for } for and { $against } against: it is not adopted.
# Enough voted for it, and the documents ask something besides that isn't so.
# Variables:
#   $for (Number)
#   $against (Number)
comes-not-yet = { $for } for and { $against } against: it has the votes, but it doesn’t count yet.
comes-documents = By our documents.
comes-book = By Robert’s Rules, as our documents say nothing of it.
chair-may-vote = The chair has not voted, may do so here, and that would change it.
answer-yes = Yes
answer-no = No
answer-abstain = Abstain
answers = What they said
change-answer = Not Answered

## What came of it

somebody-doubts = Somebody Doubts It: Vote Again, Standing
off-the-screen = Take It off the Screen
on-break = The meeting is on a break.
# Variables:
#   $time (Date) - "7:45 PM"
break-until = The meeting is on a break until { DATETIME($time, hour: "numeric", minute: "2-digit") }.
go-on = Go On with the Meeting
told-procedure = Procedure has this vote.
# Under it, where the change was adopted.
told-officer = The change is not in force yet. An officer puts it into force in Procedure.
told-not-ready = Procedure has this vote. It still needs:
told-not = Procedure has yet to hear of this vote. It is told as soon as it can be reached.
told-conflict = The words of this change are others now than the ones you voted on. Read the new ones aloud, and vote on it again while everybody is still here.
told-refused = Procedure did not take this vote. Look at the change there, and vote on it again if you have to.
told-finished = Procedure did not take this vote: the change is in force already, or was given up. Vote on another change if you want it otherwise.
# Another meeting voted on the same change after this one.
# Variables:
#   $date (Date) - "January 12, 2027"
told-instead = Procedure has this vote. You voted on the same change again on { DATETIME($date, dateStyle: "long") }, and that is the vote that counts.
told-instead-minutes = The minutes of that meeting
told-body = Procedure only takes a vote of the whole membership on this. Your vote is written down here.

## An election

# Before anybody is asked for names: "Say aloud:" is over it.
say-nominations = “Nominations are open. Who would you like to nominate?”
say-again = “Are there any more nominations?” Wait a moment.
# Variables:
#   $seats (Number) - How many are elected at once.
seats-to-fill =
    { $seats ->
        [one] One person is elected.
       *[other] { $seats } people are elected.
    }
who-stands = Who stands
nobody-stands-yet = Nobody has been nominated so far.
# Under a sentence that says who was elected to it already.
seat-filled-hint = There is nobody to elect here any more. Go on to the next item. As the meeting ends, press Let It Go for this one.
# Over the button that asks for nominations: folded away, as nobody has to be elected.
elect-all-the-same = Hold the election all the same
# Of that election among what nothing was decided about, as the meeting ends.
seat-filled-now = Filled by now
ask-names = Ask for Nominations
ask-names-again = Open Nominations Again
close-names = Nominations Are Closed
nominee = Who is nominated
nominated-by = Who nominates them
write-name = Write It Down
# What there is to know of somebody who was nominated.
# Variables:
#   $name (String)
from-somebody = From { $name }
from-themselves = They offered to
says-yes = They will stand
says-no = They said no
not-asked = They have not said whether they will
stood-down = They stood down
is-off = Not on the next ballot
waits-second = Somebody has to second it
name-seconded = It Is Seconded
they-will = They Will Stand
stand-down = They Stand Down
stand-again = They Stand After All
# Only for whoever keeps the meeting. The room never sees it.
may-not-serve = They may not serve, so they are not on the ballot.
may-not-seen = Only you see this.
may-serve-ask = Our documents could not say whether they may serve.
# Before what the documents ask, in their words.
may-serve-asks = Our documents ask something that nobody has said of them yet.
they-may = They May
they-may-not = They May Not
hear-them = If they want to, let each of them say a few words now. Then vote.
declare-alone = Declare Them Elected
declare-alone-note = Nobody else stands, so the chair can say: “As there is nobody else, they are elected.”
declare-documents-ballot = Our documents ask for a ballot, also where only one person stands.
to-vote = Vote on It
vote-all-the-same = Vote All the Same
# After a vote that elected nobody, or too few.
# Variables:
#   $left (Number) - How many are still to be elected.
vote-again-left =
    { $left ->
        [one] One seat is still open. Vote again.
       *[other] { $left } seats are still open. Vote again.
    }
was-elected = Elected
# Variables:
#   $name (String) - Somebody who was elected and was not there.
ask-elected = { $name } was not here. Ask them whether they take it. Until then nobody else is told of it.
takes-it = They Take It
takes-it-not = They Don’t
resigned-note = Nobody votes on this. Read it aloud, and say thank you.
was-heard = It Was Heard

## A ballot

vote-by-ballot = Vote by Ballot
ballot-lede = Nobody sees how anybody else votes.
# In its place where so few vote that the count tells how.
# Variables:
#   $count (Number) - How many vote in all: one or two.
ballot-lede-few =
    { $count ->
        [one] Only one person votes, so the count says how they voted.
       *[other] Only two people vote, so each can tell from the count how the other voted.
    }
ballot-way = How they vote
way-own = Each on their own phone or computer
way-own-note = For everybody who is here or on the call, and has opened this meeting.
way-passed = On one device that goes round
way-passed-note = For a room where not everybody has a phone. Nobody in the room can vote on their own while it goes round. It can’t be this device, or the one with the screen.
way-paper = On paper
way-paper-note = You print it, and two people count.
way-hands = By raised hands
way-hands-note = Not a ballot: everybody sees how the others vote. You count the hands for each name.
way-not-online = Somebody who can vote is on the call, and can’t have a slip.
way-not-here = Nobody who can vote is in the room.
way-no-hands = Our documents ask for a ballot.
way-not-home = Somebody voted from home. Everybody who counts the hands could tell how.
way-paper-home = You print it, and two people count. Somebody voted from home, and those two could work out how.
tellers = Who counts
tellers-note = Two people who don’t stand themselves.
teller-first = One
teller-second = The other
# Variables:
#   $here (Number) - In the room.
#   $online (Number) - On the call.
who-may = { $here } in the room and { $online } on the call can vote.
# Something was sent from home before the meeting.
from-home = Somebody voted from home. It is counted with the others, unless they are here now.
# Where it is decided how they vote on a motion.
from-home-ballot = Somebody voted on this from home. That counts only by ballot.
open-ballot = Open the Ballot
words-are-set = What it says now is what everybody votes on. It can’t be changed while the ballot is open.
# Over a ballot that is open, with which one it is where it is not the first.
# Variables:
#   $round (Number)
ballot-round = Ballot { $round }
# Variables:
#   $voted (Number)
#   $of (Number)
have-voted = { $voted } of { $of } have voted.
have-not-voted = Who has not
everybody-voted = Everybody has voted.
only-you-see = Only you see who has voted.
close-ballot = Close the Ballot
# Variables:
#   $count (Number)
close-ballot-note =
    { $count ->
        [one] One person has not voted. Ask whether anybody still wants to.
       *[other] { $count } people have not voted. Ask whether anybody still wants to.
    }
# What comes of what was sent from home: each only where there is any. How many it is is not said, as that could tell how they voted.
came-counted = What was sent from home is counted with the rest.
came-slips = What was sent from home is added by itself: write down the slips alone.
came-there = Somebody who is here voted from home before. That was thrown away unopened, and they vote here.
came-changed = Something that was sent from home does not count, as what is voted on has changed since.
# At a special meeting, of something that its notice did not have.
# Variables:
#   $purpose (String) - What it was called for, as a sentence.
purpose-ask = This meeting was called for: “{ $purpose }” Does this belong to it?
purpose-ask-note = The notice didn’t have it, and a special meeting decides only on what it was called for. Ask the chair. It is kept who said so.
purpose-yes = Yes, It Does
purpose-no = No, Put It on the Next Agenda
needs-purpose = Say first whether it belongs to what this meeting was called for.
# The meeting can't end before whoever keeps it has read what is lost by that.
home-unopened-look = Somebody voted from home on something that nobody has opened. Read what is said about that here, and end the meeting then.
# Variables:
#   $what (String) - What they are on, by its title, or several.
home-unopened = Votes from home were not opened: { $what }.
home-unopened-note = Some who can’t be here have voted from home. Once the meeting is over, their votes aren’t counted, and are deleted an hour later. To count them, go to it and vote by ballot.
home-gone = What was sent from home is gone since somebody said what came of the vote, so the count can’t be put right any more. If it was wrong, hold it again with those who are here.
drop-ballot = Something Went Wrong with It
drop-why = What went wrong?
drop-note = None of its votes count. That it was held, and why it did not count, goes in the minutes. Then you can hold it again.
drop-it-now = Hold It Again

## The device that goes round

device = The device
# Where more than one goes round.
# Variables:
#   $nth (Number)
device-nth = Device { $nth }
# Variables:
#   $address (String) - "meetings.example.org/gm-2027-01/pass"
device-open = On the device, open { $address } and press “Use This Device”. Then type the six digits it shows.
device-digits = Six digits
device-let-in = Let It In
device-another = Use Another Device
device-hand = Hand it to one of these, and press their name.
# Variables:
#   $name (String)
device-turn = It is { $name }’s turn.
device-has = { $name } has it, and is voting.
device-used = They have voted. Take it back.
device-not-them = They said it was not them.
device-back = Take the Turn Back
device-away = Take This Device Away
device-nobody = Everybody in the room has voted.
online-on-own = Whoever is on the call votes on their own.

## Counting

print-ballots = Print the Ballots
# Variables:
#   $names (String) - The two who count: "Grace T. and Hugo B.".
paper-note = Hand one to everybody who can vote. Then { $names } count them, and you write down what they find.
paper-count = What they counted
hands-count = How many hands for each
count-all = Slips in all
count-blank = Blank
count-not = Not counted
count-why-not = Why they were not counted
write-in-first = A name that was written in
write-in-more = Another name
write-in-votes = How many
save-count = That Is the Count
count-again = Correct the Count
# Variables:
#   $needed (Number)
#   $cast (Number) - How many were cast.
takes-many = It takes { $needed } of { $cast } votes
nobody-is = Nobody has enough votes.
tied-is = It is a tie.
still-left =
    { $left ->
        [one] One seat is still open.
       *[other] { $left } seats are still open.
    }
declare-elected = Say Who Is Elected
declare-again = Say That You Vote Again
declare-note = The screen shows the count once the chair has said it.
write-in-may = { $name } was written in. May they serve?

## What the other apps are told

to-tell = Who does what from now on
to-tell-note = Look it over. Nothing is told to the other apps before you press the button, or before the minutes are approved.
tell = Tell the Other Apps
to-tell-moved = What was decided has changed since you looked. Look it over again.

## Hands

hands = Hands and motions from their phones
# How many of those there are, always in view, and leading to them.
# Variables:
#   $hands (Number) - How many want to speak.
#   $motions (Number) - How many have written a motion.
#   $count (Number) - Both.
hands-waiting = { $motions ->
    [0] Hands: { $count }
   *[other] { $hands ->
        [0] Motions: { $count }
       *[other] Hands and motions: { $count }
      }
  }
# Variables:
#   $name (String) - "Dan W."
wants-to-speak = { $name } wants to speak
has-motion = { $name } has a motion
had-the-floor = Done
put-on-floor = Put It on the Floor
not-now = Not Now
out-of-order = Out of Order
read-it = You can read it aloud before the chair decides on it.

## Writing down what was moved

motion = A motion was made
motion-lede = What does it ask for?
from-whom = Who moved it?
put-on-screen = Put It on the Screen
any-blank = Leave open what nobody has said yet. The screen shows a line there.
own-motion-note = You can leave it empty, and write it down as they say it.

## The end

# What the last step is called.
adjourning = Adjourn
next-note = Say when the next meeting is, and ask what should be on its agenda.
schedule-next = Schedule It
end-note = Ask whether there is anything else.
adjourn = End the Meeting
# What nothing became of, each with where it goes from here.
undecided = Nothing was decided about these
undecided-note = They go on the agenda of the next meeting, unless you let them go.
# The same where the next meeting is more than three months away: some of it ends with this one, and only that can still be helped.
# Variables:
#   $date (Date) - The day of the next one.
undecided-far = The next meeting is not before { DATETIME($date, month: "long", day: "numeric") }. What ends with this one can still be decided now, be sent to a committee, or come up at a meeting that is held sooner.
on-next = On the next agenda
ends-here = Ends with this meeting
# The same of what several committees were to do.
ends-here-work = Ends with this meeting: no committee is asked to do it
# Of the motion that somebody else approves the minutes of this meeting: what happens without it.
next-approves = Without this, the next meeting approves the minutes
# Variables:
#   $date (Date) - The day of the next one.
next-approves-on = Without this, nobody approves the minutes before { DATETIME($date, month: "long", day: "numeric") }
let-go = Let It Go
keep-on = Put It on the Next Agenda
over = The meeting is over.
over-note = What was decided is written down. If you ended it by mistake, undo that.
to-meeting = To the Meeting’s Page

## What was wrong with what somebody sent

needs-name = Write their name.
needs-title = Write what it is about.
needs-ruling = Write why the chair lets it be voted on.
needs-words = Write what the motion says.
same-words = This is how it reads already. Change what they said.
needs-committee = Say which committee.
needs-objected = Pick what they object to, or vote on all of it.
needs-count = Write how many.
too-many-votes = That is more votes than there are people here who have one.
differs-adopted = By that count it is adopted. Look at the count again, or press “Adopted”.
# Enough voted for it, and it doesn't count for want of something else.
differs-not-yet = By that count it has the votes. Look at the count again, or press “It Has the Votes”.
not-enough-here = By our documents that is not enough with so few here, however they voted. Press “Not Adopted”.
# Nobody objects, and that is still too few for it.
few-for-all = By our documents that isn’t enough with so few here, though nobody objects. Leave it for the next meeting.
differs-lost = By that count it is not adopted. Look at the count again, or press “Not Adopted”.
still-pending = Something has to become of the motion first.
not-pending = The meeting is not at that any more. Somebody else may have gone on.
open-blanks = Fill in what is still open first.
needs-document = Add its document first, or send it to a committee.
nothing-done = Something else was done since, so this was not undone. Look again.
no-vote = They have no vote here.
too-far = That can’t be done with so many at once.
ballot-open = A ballot is still open. Close it and say what came of it, or drop it, first.
vote-on = They are voting. Say what came of it, or go back to the discussion, first.
no-vote-on = Nobody is voting on it now. Put it to a vote first.
counts-changed = The count is another by now. Look at it again, and then say what came of it.
ballot-closed = That ballot is not open any more.
nobody-votes = Nobody is here who can vote.
quorum-short = Too few people are here to decide anything. You can take a break, set a time to go on, or end the meeting.
nobody-stands = Nobody stands for it.
nominations-closed = Nominations are closed. Open them again first.
nominations-open = Close the nominations first.
needs-ballot = It has to be voted on.
already-voted = They have voted already, or have another device.
needs-method = Say how you hold it.
needs-tellers = Write two names.
teller-stands = Somebody who stands can’t count the votes.
needs-digits = Type the six digits on the device.
wrong-digits = No device shows those. Look again: they may have changed.
needs-why = Write why.
needs-may = Say whether each of those who were written in may serve.
more-than-voters = That is more than there are people who can vote.
more-votes = That is more votes than those slips can have on them. Look at the numbers again.
fewer-votes = That is fewer votes than slips. Look at the numbers again.
# A button: to the page on which it is said what the motion changes once it is adopted.
say-changes = What Does It Change?
undo-changes = what you said it changes

## Between a meeting and a committee

change-mover = Change Who Moved It
work-stands = How the work stands
# Over what the executive committee dealt with while the members did not meet, each with its day.
what-was-done = What was done
save-work = Save
save-report = Save
# Of what a committee was asked to look at, and hasn't said anything about.
# Variables:
#   $committee (String) - "The Tool Committee"
not-reported = { $committee } has not reported on this.
not-reported-note = It was to report on it today. You can take it up all the same, or leave it with the committee for longer.
they-report-now = The Committee Reports Now
take-up-anyway = Take It Up All the Same
take-up-anyway-note = It takes a majority, as the time that the committee had is over.
give-more-time = Give the Committee More Time
# What the chair says, before all that goes to committees at once.
# Variables:
#   $what (String) - "the following is referred to the Tool Committee: raking the leaves (in January)"
ask-for-objections = Say: “If there is no objection, { $what }. Is there any objection?” Wait a moment. “Hearing none, it is referred.”
nobodys-work = Nobody has said which committee this is for, so there is nothing to ask yet.
# The same where that is too much to read out, and everybody can read it.
# Variables:
#   $committees (String) - "the Tool Committee and the Compost Committee"
ask-for-objections-screen = Say: “If there is no objection, the work on the screen is referred to { $committees }. Is there any objection?” Wait a moment. “Hearing none, it is referred.”
# Folded away under that name: over a box for all of it, and one for each.
objects-to = What do they object to, or want to talk about?
# On the button that has all of it be discussed, and voted on, now.
objects-to-all = Vote on All of It Now
objects-to-note = What you pick is a motion of its own, right after the others.
# On the button that takes what is picked out of the others.
objects-to-button = Take It Out and Vote on It Next
approve-in-procedure = Once you have decided, those of you who didn’t write the draft approve it in Procedure, on the page of the draft. It goes on the members’ agenda by that.
# Variables:
#   $committee (String) - "The Tool Committee"
#   $by (Date) - The day it is to report on.
#   $theirs (Date) - The day it meets next.
meets-later = { $committee } doesn’t meet before { DATETIME($by, month: "long", day: "numeric") }: it meets on { DATETIME($theirs, month: "long", day: "numeric") }.
meets-never = { $committee } has no meeting scheduled before { DATETIME($by, month: "long", day: "numeric") }.
# Variables:
#   $date (Date) - A day.
can-report-on = It can report on { DATETIME($date, month: "long", day: "numeric") }.
reports-on-day = { $committee } reports on { DATETIME($date, month: "long", day: "numeric") }.
meets-on = It meets on { DATETIME($date, month: "long", day: "numeric") }.
report-on-instead = Report on { DATETIME($date, month: "long", day: "numeric") }
