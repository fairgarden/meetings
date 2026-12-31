# Everything Meetings says on more than one of its pages. A page's own words are
# in the _locales folder beside it.

meetings = Meetings
meetings-description = When the organization meets, what about, and what was decided.

## Said in more than one place

status-error = Error
status-information = Information
status-warning = Warning
status-success = Done
loading = Loading…
# Over a list of what is on a page, each a link to where it is.
contents = Contents

## What a draft of Procedure’s changes

adopts-nothing = Only the members can adopt a change to the documents. A vote on it here says what you think of it, and adopts nothing.
new-text = This is new.
goes-text = This is taken out.
open-in-procedure = Open in Procedure
# Of a change to the documents, for whoever keeps the meeting. Everybody else had it.
# Variables:
#   $count (Number) - How many members it was that nobody could send it to.
unreached = The notice of it didn’t get to { $count ->
    [one] one member
   *[other] { $count } members
  }. That alone doesn’t keep a vote on it from counting.
draft-gone = This draft is not in Procedure any more, or could not be looked up just now.

## Every form

# After the label of a box that can be left empty.
optional = (optional)
saving = Saving…
# Over why nothing came of a form, by its button.
not-taken = That didn’t go through.
signed-out = You’re signed out. Sign in again in a new tab, then come back here and send it. What you wrote is still here.
sign-in-new-tab = Sign In in a New Tab
# For somebody who signed in where another member had this open.
someone-else = This page was opened by somebody else, so nothing was changed.
load-again = Load the Page Again
# Something was pressed while a meeting is held, and nothing answered for a while.
long = This is taking long.
long-note = Load the page again to see whether it went through. Whatever you typed will still be there.
outdated = This page has been updated since you opened it. Copy what you wrote, then load the page again.
not-sent = It didn’t get through. Check your connection, and send it again. What you wrote is still here.
failed = Something went wrong on our side. Send it again in a little while. What you wrote is still here.
gone = It is not there any more. Somebody may have changed it since you opened this page.
not-yours = This is not yours to change, or not any more.
# Beside a form that was open as the meeting began: what they wrote stays on it.
begun = The meeting has begun, so this can’t be sent any more. What you wrote stays on this page.
# After that, to where a motion is made at the meeting, in another tab.
begun-motion = Make your motion at the meeting
begun-go = Go to the meeting
over = This meeting is over or was cancelled, so nothing about it can be changed.
wrong = Something in it could not be used. Look at it again, then send it once more.

## The bar over every page, and the sidebar

skip-to-content = Skip to main content
# The button that opens the sidebar on a narrow screen, and the one that closes it.
menu = Menu
close = Close
# The button in the bar that says who is signed in, and signs them out.
account-menu = Account
# What the logo links to, for someone who hears the page.
# Variables:
#   $name (String) - What the site calls itself, and this service.
site-home = { $name } home
# The bar at the foot of the window that says something was done, for someone who hears the page.
notifications = Notifications
# In the account menu: the list of services, which the id service keeps.
your-services = Your services
your-account = Your account
language = Language
theme = Theme
theme-system = System
theme-light = Light
theme-dark = Dark
sign-out = Sign Out
# A page, and the links to it: the meetings of the next twelve months, and what the documents have for each.
year-ahead = The year ahead
past-meetings = Past meetings
decisions = Decisions
# The list of where meetings are held.
places = Places
# What a motion can be made from.
templates = Templates
# The page with what the organization's documents say of its meetings.
our-rules = Our rules
# What the row of links to the pages over this one is called, to somebody who cannot see it.
trail = Where this page is
# The button that shows the levels left out of that row, where there are too many for one line.
trail-more = More levels

## Signing in

# The page somebody sees who could not be signed in. Under it is one of the lines
# below that say why, and a button to try again.
not-signed-in = You’re not signed in
try-again = Try Again
# The same button for somebody who was signed out.
sign-in = Sign In

# The page for somebody who signed in, and is not a member as far as this site
# was told.
members-only = This is for members
members-only-lede = Only a member can see what is here.
# Variables:
#   $who (String) - The address they signed in with, or their name.
members-only-who = You are signed in as { $who }, and this site was not told that you are a member.
# The same, where they shared neither.
members-only-somebody = You are signed in, and this site was not told that you are a member.
members-only-already = If you have just joined, or are a member already, press Check Again.
# After the same line, for somebody who followed a link to a page here.
members-only-wanted = It takes you on to the page you came for.
# For somebody who pressed Check Again and is still not known as a member.
members-only-still = That was checked just now, and this site was still not told. Ask whoever looks after the members.
# A button, to the page where somebody joins.
become-a-member = Become a Member
# A button, that signs them in again.
check-again = Check Again
# Where the site has no list of members at all.
members-only-none = Nothing here says who the members are yet, so nobody can come in. Whoever looks after this site sets that up.

# Over the same lines for somebody who is signed in all the same.
error-title = That didn’t work.
error-access-denied = You cancelled signing in.
error-expired = Signing in took too long.
# Somebody signed them out everywhere while they were on their way here.
error-ended-meanwhile = You were signed out while you were signing in.
error-not-kept = Your browser didn’t keep the sign-in. Allow cookies for this site, or open it in another browser.
error-sign-in-failed = Signing in did not work.
# They sent a form once their session was over.
error-signed-out = Nothing was changed, since you were signed out by then.
# They signed out, and their account is signed in to other services as well.
error-signed-out-here = You are signed out here. You may still be signed in to your account, which can’t be reached right now.
error-unreachable = Your account can’t be reached right now. Try again in a few minutes.
error-unknown = Something went wrong.

## A page there is not

nothing-here = There is nothing at this address
nothing-here-note = Part of a link may be missing. The meetings to come and the ones that are over are each on a page of their own.
# A button, to the first page.
go-to-meetings = Go to Meetings
go-to-past-meetings = Go to Past Meetings

## A page that failed

# In place of a page that the server could not make, with the button that loads it again.
trouble = This page can’t be shown right now
trouble-lede = Nothing that was saved is lost. Load the page again.
# Under the button, on any page about meetings to come and the ones that are over.
trouble-framed = If that doesn’t help, try again in a few minutes. If a meeting is about to begin, go on from the notice that everybody was sent: the agenda is in it.

## The lists of meetings, and of what was decided at them

meetings-lede = The next one first.
no-meetings = No meeting is planned
no-meetings-note = The next one shows here with its date, its place, and its agenda.
year-ahead-lede = The meetings of the next twelve months, and what your documents have for each.
past-meetings-lede = The latest first, with their minutes.
decisions-lede = What was adopted at a meeting, in the words it was adopted in.
our-rules-lede = What the organization has decided about its meetings, in its own words.

## The first page

next = Your next meeting
# Where they are at none of those to come, and may see them all the same.
next-of-all = The next meeting
see-meeting = See the Meeting
# Under the buttons, for one that somebody can open an hour before it.
opens = You can open the meeting an hour before it begins. That is where you vote.

# Under the next meeting, for somebody who joined too late to be sent its notice.
joined-since = You joined after the notice for this meeting went out. The meeting’s page has everything that was in it.

# After whether somebody comes, where the documents have voting from home: over what they can vote on.
# Variables:
#   $date (Date) - The day of the meeting.
at-home = If you can’t come, you can vote from home, until the meeting votes on it on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }.
# Variables:
#   $what (String) - What is voted on: "Two new hoses".
at-home-vote = Vote from Home: { $what }
# Under what they voted on.
at-home-sent = You voted on this from home. You can still change it, or take it back.

waits = Waiting for you
# Variables:
#   $by (Date) - The last day on which the notice can go.
waits-notice = Send the notice by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }
waits-notice-late = Send the notice: it was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }
# Where no document says by when, and it is less than what is usual.
waits-notice-any = Send the notice
# One that was scheduled, and taken back.
waits-again = Schedule the notice again, to go by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }
waits-again-late = Schedule the notice again: it was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }
waits-again-any = Schedule the notice again
waits-where = Say where it is
# To whoever books the place of a meeting.
# Variables:
#   $by (Date) - The last day on which the notice can go, which waits for this.
waits-place = Book a place by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }
waits-place-late = Book a place: the notice waits for it
# Before all others, where a meeting is somewhere that nobody can open who is coming.
# Variables:
#   $place (String) - What it is called, within a sentence: "the tool shed".
waits-opens = Nobody who can open { $place } is coming
waits-tell = Tell the place that nobody comes
waits-purpose = Say what it is called for
# Variables:
#   $count (Number) - Days until the minutes are due.
waits-minutes = { $count ->
    [0] The minutes are due today
    [one] The minutes are due tomorrow
   *[other] The minutes are due in { $count } days
  }
# Variables:
#   $by (Date) - The day they were due.
waits-minutes-late = The minutes were due on { DATETIME($by, month: "long", day: "numeric") }
# The other of the two has looked them over.
waits-minutes-right = Say that the minutes are right
# Where no document says by when.
waits-minutes-any = The minutes are to be written
waits-correction = Tell everybody what has changed
# What was sent, and the service that delivers it has not taken.
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
#   $since (Date) - When somebody sent it.
waits-unsent = { $what ->
    [notice] The notice has been waiting to be sent
    [correction] What has changed has been waiting to be sent
   *[cancellation] Word that it is cancelled has been waiting to be sent
  } since { DATETIME($since, month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }
# The same where it isn’t tried again by itself. On its own page too, over what somebody can do.
# Variables:
#   $what (String) - The notice, what has changed since, or that it is cancelled.
waits-not-sent = { $what ->
    [notice] The notice was not sent
    [correction] What has changed was not sent
   *[cancellation] Nobody was told that it is cancelled
  }
# To whoever kept a meeting.
# Variables:
#   $count (Number) - How much of what it decided still needs them.
waits-decisions = { $count ->
    [one] One decision is not carried out yet
   *[other] { $count } decisions are not carried out yet
  }
# To the same two: it was adopted, and somebody else puts it into force.
# Variables:
#   $count (Number) - How many changes to the documents.
waits-for-officer = { $count ->
    [one] A change to your documents waits for an officer to put it into force
   *[other] { $count } changes to your documents wait for an officer to put them into force
  }
# To whoever keeps the minutes.
# Variables:
#   $count (Number) - How many corrections somebody suggested.
waits-suggested = { $count ->
    [one] Somebody suggests a correction to the minutes
   *[other] { $count } corrections to the minutes are suggested
  }
# To whoever does it.
# Variables:
#   $what (String) - What it is called: "Two hoses".
waits-doing = Say when this is done: { $what }
# What a committee of theirs was sent.
# Variables:
#   $who (String) - Who sent it: "the members"
#   $title (String) - What it is: "A third hose"
#   $has (String) - "yes" where there is a day by which.
#   $by (Date) - That day.
waits-report = Sent to you by { $who }: { $title }{ $has ->
    [yes] , to report on { DATETIME($by, month: "long", day: "numeric") }
   *[no] {""}
  }
waits-approval = Approve this for { $who }: { $title }{ $has ->
    [yes] , by { DATETIME($by, month: "long", day: "numeric") }
   *[no] {""}
  }
waits-work = Work from { $who }: { $title }
# What it is, where there is more than one thing to do.
# Variables:
#   $title (String) - The first of them: "Raking the leaves"
#   $more (Number) - How many there are besides.
waits-more = { $title }, and { $more } more
# Variables:
#   $committee (String) - "the Tool Committee"
#   $name (String) - "Tool Committee"
#   $title (String) - What it is: "A third hose"
#   $as (String) - "report" or "work" where they were sent it, or "approval" of a draft that waits for them.
waits-no-committee = There is no { $name } yet to { $as ->
    [approval] approve
   *[sent] look at
  } this: { $title }
waits-no-head = Nobody heads { $committee }, { $as ->
    [approval] which approves this first
   *[sent] which was sent this
  }: { $title }
# Beside something as it goes to a committee, where nobody there would hear of it.
# Variables:
#   $committee (String) - "the Tool Committee"
#   $name (String) - "Tool Committee"
nobody-heads = Nobody heads { $committee } yet. What it is asked waits until somebody does.
no-such-committee = There is no { $name } yet. What it is asked waits until there is.
waits-asked = { $count ->
    [one] See what was asked for since the agenda closed
   *[other] See the { $count } things that were asked for since the agenda closed
  }
# After any of them: which meeting it is about.
# Variables:
#   $name (String) - What it is called.
#   $date (Date) - Its day.
waits-for = { $name } on { DATETIME($date, month: "long", day: "numeric") }

# To whoever brings something that comes up every year, as long as nobody has said what there is to vote on.
# Variables:
#   $title (String) - "The fall projects"
#   $by (Date) - The last day for that.
waits-words = Say what there is to vote on by { DATETIME($by, month: "long", day: "numeric") }: { $title }
# To whoever heads a committee that has no meeting for something that is due.
# Variables:
#   $what (String) - "The treasurer’s report"
#   $month (Date) - When it is due.
waits-due = Due in { DATETIME($month, month: "long") }: { $what }
waits-was-due = Was due in { DATETIME($month, month: "long") }: { $what }
waits-to-do = To be done in { DATETIME($month, month: "long") }: { $what }
# Over a list of such things, where one meeting would do for all of them.
# Variables:
#   $who (String) - "the executive committee"
waits-meeting = No meeting of { $who } is planned in time for this
# Under each of these.
# Variables:
#   $who (String) - "the executive committee", "the Tool Committee"
waits-due-note = No meeting of { $who } is planned in time for it.
waits-was-due-note = No meeting of { $who } is planned, and the month went by.
waits-to-do-note = This is for { $who } to do.
waits-work-note = No meeting of { $who } is planned in time to ask a committee for it.

coming-up = Coming up
# Over the meetings of a month.
month = { DATETIME($date, month: "long", year: "numeric") }
# Beside a meeting, over its name.
day-of = { DATETIME($date, weekday: "short", month: "short", day: "numeric") }
at = { DATETIME($date, hour: "numeric", minute: "2-digit") }
schedule = Schedule a Meeting

## How far a meeting is, and whether somebody comes to it

state-planned = Planned
state-noticed = Notice sent
# In place of that, for as long as the service that delivers it has not taken it.
state-going = Notice on its way
state-unsent = Notice waiting to be sent
state-not-sent = Notice not sent
state-on = On now
state-over = Over
state-cancelled = Cancelled
when = When
where = Where
nowhere-yet = Not said yet
# It is held somewhere, and nobody knows where.
where-sought = Not known yet
# Beside a place where nobody has said yes yet.
not-booked-yet = Not booked yet
join = Join the Call
# In place of a place, for a meeting that is only a call.
on-the-call = On the call
# To the page everybody at it has on their phone.
open-meeting = Go to the Meeting
# For whoever keeps it, to where they do.
hold-it = Hold the Meeting
coming-said-yes = You said that you are coming.
coming-said-no = You said that you can’t come. The chair and the secretary know.
i-come = I’m Coming
i-cannot = I Can’t Come
i-can-after-all = I Can Come After All
reason = Why
reason-note = Only the chair and the secretary see this.
say-why = Say why you can’t
add-to-agenda = Add to the Agenda

## What a meeting is, where it is scheduled and where it is changed

purpose = What is it called for?
purpose-note = A special meeting decides this and nothing else, so everybody is told of it in these words.
day = Day
time = Starts at
lasts = How long is it?
# Variables:
#   $hours (Number) - 1, 1.5, 2
hours = { $hours ->
    [one] 1 hour
   *[other] { NUMBER($hours, maximumFractionDigits: 2) } hours
  }
minutes = { $minutes } minutes
link = Link to the call
link-note = From Zoom, Google Meet, or another. Everybody who is invited sees it.
# Under that, where the documents have something against it. A link can be put there all the same.
elsewhere-no = Your documents don’t have anybody take part from somewhere else. You can put a link here if it was decided otherwise. If somebody uses it, the minutes say that your documents don’t have it.
elsewhere-call = Your documents have a whole meeting on a call. They don’t say that somebody can join one at a place that way. If somebody does, the minutes say so.
elsewhere-unsaid = Your documents don’t say whether people can take part from somewhere else. By Robert’s Rules, they can only where the bylaws let them.
elsewhere-unread = Your documents can’t be read just now, so nobody can tell whether they let people take part from somewhere else.
elsewhere-says = What your documents say
name = A name of its own
# Variables:
#   $name (String) - What it is called without one: "General meeting".
name-note = Left empty, it is called “{ $name }”.
needs-day = Pick a day.
needs-time = Say what time it starts, such as 6:30 PM.
is-past = That is over already. Pick a later day.
not-a-link = That is no link a browser can open. Copy it whole, with https:// before it.

## The day somebody meets by itself

# Asked where a meeting is on a day in another month.
# Variables:
#   $body (String) - Who meets: `membership`, or another.
#   $who (String) - What that other one is called.
#   $months (String) - How the months are said.
#   $from (Date) - The first month of the season.
#   $to (Date) - Its last.
#   $names (String) - Every month by its name.
out-of-season = { $body ->
    [membership] Your members meet
   *[other] { $who } meets
  } { $months ->
    [row] from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
    [other] every other month from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
   *[some] in { $names }
  }. Hold this one all the same?
# The box to tick that says yes to that.
out-of-season-yes = Hold it all the same

## Where a meeting is, asked where it is scheduled, changed, and booked

which-place = Where is it?
# Under a place that needs somebody's yes.
which-place-asked = Whoever books it asks there first. Until then it is only proposed.
# Under a place, before what it lacks.
# Variables:
#   $until (Date) - The last day they keep it.
which-place-kept = Kept for these meetings until { DATETIME($until, dateStyle: "long") }
# The place the meeting is at now, that isn't on the list any more.
which-place-now = Where it is now
which-place-other = Somewhere else
# The same where the organization has no places of its own to pick from.
which-place-any = At a place
which-place-other-note = Leave it empty if nobody knows yet: whoever books it finds a place.
which-place-call = Only a call
place-name = What is it called?
place-name-note = “The library”, or “Rosa’s porch”.
place-address = Its address
place-more = About this place
place-ours = We don’t have to book it
place-keep = Keep it on the list of places
# Under a place that only some can open, where nobody could say who is invited.
which-place-not-checked = We couldn’t look up whether somebody is coming who can open it
# Under the place the meeting is at now.
which-place-nobody-opens = Nobody who can open it is coming
# A fold under the places.
# Variables:
#   $count (Number) - How many of them.
cannot-use = { $count ->
    [one] One place can’t be used for this meeting
   *[other] { $count } places can’t be used for this meeting
  }
# In it, a sentence for each. The first: it is for other meetings.
# Variables:
#   $place (String) - What it is called.
#   $uses (String) - Which meetings it is for, as further down: "the annual meeting".
cannot-for = { $place }: only for { $uses }.
# The second: nobody who can open it is coming.
# Variables:
#   $place (String) - What it is called.
#   $names (String) - Who can open it.
#   $count (Number) - How many they are.
#   $reasons (String) - Those that follow, each once for everybody it holds for.
cannot-open = { $place }: only { $names } can open it{ $count ->
    [one] , and { $reasons }
   *[other] . { $reasons }
  }.
# Variables:
#   $names (String) - Everybody it holds for: "Dan W. and Eva S."
#   $count (Number) - How many they are.
why-not-invited = { $count ->
    [one] { $names } isn’t invited
   *[other] { $names } aren’t invited
  }
# Variables:
#   $names (String) - Everybody it holds for.
why-cannot = { $names } can’t come
# Variables:
#   $names (String) - Everybody it holds for.
#   $count (Number) - How many they are.
why-left = { $count ->
    [one] { $names } doesn’t belong to this group any more
   *[other] { $names } don’t belong to this group any more
  }
# Where two of those hold, for different people: "Dan W. isn't invited, and Eva S. can't come".
# Variables:
#   $one (String) - One of the three.
#   $other (String) - Another.
why-both = { $one }, and { $other }
# At the question, where the server had to say no.
where-not-for-this = That place is only for other meetings. Pick another one.
where-nobody-opens = Nobody who can open that place is coming. Pick another one.
# Where a meeting is moved, under the places.
which-place-booked = It is booked for this day and time. With another day, another time, or another length it has to be asked for again.

## What is known of a place, on the list and where one is chosen

needs-no-booking = Needs no booking
place-wheelchair-yes = Wheelchair accessible
place-wheelchair-no = Not wheelchair accessible
place-wheelchair-unknown = Wheelchair access: not known yet
place-restroom-yes = Has a restroom
place-restroom-accessible = Has a wheelchair accessible restroom
place-restroom-no = No restroom
place-restroom-unknown = Restroom: not known yet

## When a place can be used, for whoever books it, chairs, or keeps the minutes

# Variables:
#   $uses (String) - Which meetings: "general meetings, the annual meeting, and the Tool Committee".
place-only-for = Only for { $uses }
use-general = general meetings
use-annual = the annual meeting
use-special = special meetings
use-board = the board
use-executive = the executive committee
use-committees = committees
# Variables:
#   $name (String) - What the documents call it: "Tool Committee".
use-committee = the { $name }
# Variables:
#   $names (String) - Everybody who can, by their names.
place-opened-by = Only { $names } can open it

## What is asked about a place, on the list and as it is booked

wheelchair = Can somebody in a wheelchair get in?
wheelchair-yes = Yes
wheelchair-no = No
# Read out on the phone, too.
restroom = Is there a restroom that we can use?
restroom-yes = Yes
restroom-accessible = Yes, and it’s wheelchair accessible
restroom-no = No
# To either.
not-known = We don’t know yet
restroom-note = About the restroom
restroom-note-example = “Ask for the key at the desk”, or “At the café next door, until 8 PM”.

## What a motion can be made from, where an organization has nothing else

# Each has a name, and the words that come after "that". What is still to be
# filled in is between square brackets, by the name it has below.
template-buy = Buy something
# Variables:
#   $howMuch (String) - "how much"
#   $what (String) - "what"
template-buy-motion = the organization allocate [{ $howMuch }] to the purchase of [{ $what }].
template-project = Take on a project
# Variables:
#   $howMuch (String) - "how much"
#   $project (String) - "name"
template-project-motion = the organization take on the project “[{ $project }]”, with an overall budget of [{ $howMuch }], as its document has it.
# The same where its budget is nothing.
# Variables:
#   $project (String) - "name"
template-project-free = the organization take on the project “[{ $project }]”, at no cost, as its document has it.
template-event = Hold an event
# Variables:
#   $what (String) - "what"
#   $date (String) - "the date"
template-event-motion = the organization hold [{ $what }] on [{ $date }].
# The two for a committee, whose people it takes in and lets go itself.
template-join = Add somebody to a committee
# Variables:
#   $who (String) - "who"
#   $committee (String) - "the Tool Committee", or "this committee" where it isn't one yet
template-join-motion = [{ $who }] join { $committee }.
template-leave = Somebody leaves a committee
# Variables:
#   $who (String) - "who"
#   $committee (String) - "the Tool Committee", or "this committee" where it isn't one yet
template-leave-motion = [{ $who }] leave { $committee }.
this-committee = this committee
# Variables:
#   $committee (String) - "Tool Committee"
the-committee = the { $committee }

## What is filled in in a motion

# By the name of each in its words, over its box, and in "works out how much".
blank-how-much = how much
blank-what = what
blank-name = name
blank-date = the date
blank-person = who
document-project = the project document
# Under their boxes.
blank-what-buy-help = It goes on from “to the purchase of”: “paperclips”.
blank-what-event-help = It goes on from “the organization hold”: “a seed swap”.
blank-person-help = Any member, by the name on your members’ list. They needn’t be invited to this meeting.
blank-budget-help = For the whole project, and the same as in its document. Put 0 if it costs nothing.

## The blanks of a motion

# Over the whole sentence, as it is typed.
motion-reads = It will read:
# Before the box for a motion, which goes on from it.
i-move-that = I move that
# What a template makes, where it is one of a list and nobody moves it yet.
# Variables:
#   $what (String) - "the organization hold ____ (what) on ____ (the date)."
#   $as (String) - "to" where it says what to do ("to lend ____ (what)"), and "that" for any other.
template-reads =
  { $as ->
    [to] Move { $what }
   *[that] Move that { $what }
  }
# After the line to write on that stands for a blank.
# Variables:
#   $what (String) - "how much", "the date"
blank-named = ({ $what })
# Beside a box that can be left open.
blank-unknown = I don’t know yet
blank-who = Who finds out?
blank-who-meeting = The group fills it in at the meeting
blank-who-committee = Have a committee work it out
# Over the committees there are to pick from.
which-committee = Which committee?
# Whatever is picked.
only-suggested = That is what you suggest. Sending it to a committee is for the meeting to decide.
# Beside where a document is added.
document-unknown = There isn’t one yet
document-who = Who writes it?
document-who-meeting = I bring it to the meeting
document-who-committee = Have a committee write it
# Where a document that goes with a motion is added. It is called what the template calls it.
# Variables:
#   $what (String) - "the project document"
attach-document = Add { $what }
attach-document-note = One PDF or image, up to 4 MB, so that everybody can open it. Save a Word, Excel, or Google file as a PDF first.
choose-one = Choose a File
or-drop-one = or drop it here
# The list of people, or of anything else, that a box offers.
pick-clear = Clear
pick-show = Show the names
pick-none = Nobody on the list has that name
# Under a box for an amount.
money-limit = Write an amount, such as 40 or 12.50.

## What is wrong with a box of a motion

needs-words = Fill this in.
needs-money = Say how much, or that you don’t know yet.
needs-money-now = Say how much.
not-money = That is no amount. Write it as 40, or 12.50.
needs-date = Pick a day.
not-date = That is no date. Pick a day.
date-over = That is before the meeting. Pick a later day.
needs-number = Give a number.
not-number = That is no number. Write it as 12.
needs-person = Say who.
not-person = No member has that name. Write it as it is on your members’ list.
two-people = More than one member has that name. Somebody who may change the list can tell them apart in Members first.
needs-document = Add it, or say that there isn’t one yet.
needs-committee = Say which committee.

## The files beside something

attach = Documents and photos
# What is taken, before anybody picks one.
attach-note = PDFs and images, up to 4 MB each, so that everybody can open them. Save a Word, Excel, or Google file as a PDF first.
choose = Choose Files
# After the button, where there is a mouse to drop them with.
or-drop = or drop them here
# The button there, which sends the one that was picked.
add-this = Add the File
chosen = Files to send
# Variables:
#   $name (String) - A file: "plan.pdf".
remove-file = Remove { $name }
uploading = Sending
too-large = It is over 4 MB. Make it smaller, or put it somewhere else and write its link into the text.
# Only some have the program that a text or a table was written with.
words-file = Not everybody can open a Word file. Save it as a PDF, then add that. In Word: File, Save As, PDF. In Google Docs: File, Download, PDF.
table-file = Not everybody can open an Excel file. Save it as a PDF, then add that. In Excel: File, Save As, PDF. In Google Sheets: File, Download, PDF.
unknown-file = Use a PDF or an image (JPEG, PNG, WebP, or GIF).
too-many = There are twelve files here already, and no room for more.
file-signed-out = You’re signed out. Load the page again to sign in, then send the file again.
# Beside a file that was sent too late.
file-begun = The meeting has begun, so nothing is added to its agenda from here any more.
file-failed = It didn’t get through. Send it again in a little while.

## What became of something on the agenda

result-adopted = Adopted
result-lost = Not adopted
result-withdrawn = Withdrawn
result-unseconded = Nobody seconded it
result-referred = Sent to a committee
# Variables:
#   $committee (String) - "Tool Committee"
result-referred-to = Sent to the { $committee }
result-postponed = Put off to the next meeting
# Enough voted for it, and the documents ask something besides that is not so yet. It is neither adopted nor lost.
result-not-yet = It has the votes, but it doesn’t count yet
result-dropped = Dropped
result-tabled = Set aside
result-unreached = Not reached
result-passed = Passed over
result-let-go = Let go
result-done = Done
# Of what a committee is still at: the meeting heard how that stands.
result-heard = Heard
result-elected = Elected
result-approved = Approved

## A ballot, as somebody fills it in: at a meeting, on the device that goes round, or at home before it

ballot-secret = Nobody sees how you vote.
# In its place where so few vote that the count tells how.
# Variables:
#   $count (Number) - How many vote in all: one or two.
ballot-secret-few =
    { $count ->
        [one] You are the only one who votes, so the count says how you voted.
       *[other] Only two people vote, so each of you can tell from the count how the other voted.
    }
# In its place on a ballot that is sent before the meeting.
ballot-secret-home = It is sealed until the vote, and then counted together with the others. If only a few vote from home and the rest vote on paper, the people who count the paper could work out how you voted.
ballot-pick-one = Pick one
# Variables:
#   $seats (Number) - How many are elected at once.
ballot-pick-up-to = Pick up to { $seats }
ballot-yes = Yes
ballot-no = No
ballot-somebody-else = Somebody else
ballot-somebody-else-note = You can vote for anybody who may serve, also if nobody nominated them.
ballot-their-name = Their name
ballot-other-names = Other names
ballot-other-names-note = You can vote for anybody who may serve. Each name you write counts as one of your picks.
# Variables:
#   $nth (Number) - 1 for the first.
ballot-name-nth = Name { $nth }
ballot-none-of-these = Leave it blank
ballot-none-note = A blank ballot counts for nobody.
ballot-look-over = Cast Your Ballot
ballot-you-vote = You vote for
ballot-you-vote-on = You vote
ballot-blank = Nothing: your ballot is blank, and counts for nobody.
ballot-is-this-right = Is this right?
ballot-for-good = Once it is cast, it can’t be changed.
ballot-until-opened = You can change it, or take it back, until the vote at the meeting begins.
ballot-cast-it = Yes, Cast It
ballot-send-it = Yes, Send It
ballot-change-it = Change It
ballot-sending = Sending…
ballot-needs-pick = Pick one, or leave it blank.
ballot-needs-name = Write their name.
ballot-too-many = That is more names than there are seats. Take one off.
ballot-same-twice = You have one person on it twice. Take one off.
ballot-already-voted = You have voted already, and each of us votes once. If that was not you, tell the secretary now.
ballot-closed = The ballot is not open any more, so your vote was not counted.
ballot-no-vote = You can’t vote in this ballot. Ask the secretary to look at how you are marked.
ballot-on-the-device = You vote on the device that goes round the room.
ballot-on-their-own = You vote on your own phone or computer.
ballot-moved-on = What you vote on has changed, so nothing was sent. Open the ballot again.
ballot-long = Load the page again. It says there if you have voted.
ballot-not-sent = It could not be sent. Press the button again: it is never counted twice.

## What a meeting decided about who does what, under the position or the committee it is about, and how far telling the other apps of it has come

# Variables:
#   $name (String) - "Ana C."
#   $from (Date) - The day they have it from.
#   $until (Date) - The last day of their term.
told-takes-office = { $name } takes office on { DATETIME($from, dateStyle: "long") }.
told-takes-office-until = { $name } takes office on { DATETIME($from, dateStyle: "long") }. The term ends on { DATETIME($until, dateStyle: "long") }.
# Variables:
#   $name (String) - Whose term it was.
told-term-over = { $name }’s term is over.
told-has-resigned = { $name } has resigned.
told-is-removed = { $name } is removed.
told-is-new = This is a new committee.
# Variables:
#   $names (String) - "Ana C.", or "Ana C. and Dan W."
#   $count (Number) - How many they are.
told-join = { $count ->
    [one] { $names } joins.
   *[other] { $names } join.
  }
told-leave = { $count ->
    [one] { $names } leaves.
   *[other] { $names } leave.
  }
# It was told, and then the decision was put right.
told-is-nothing = This was put right: nothing changes after all.
told-not-told = Not told yet
told-on-its-way = On its way
# Variables:
#   $at (Date) - When the other app took it.
told-was-told = Told on { DATETIME($at, month: "long", day: "numeric") }
told-changed-since = Changed since it was told
told-not-taken = It was not taken.
told-no-account = One of them has no account here, so nobody can give them anything. Invite them, and tell the other apps again once they have joined.
# What the members app says no to, of who is on a committee.
told-not-theirs = By your organization’s documents, that isn’t for this meeting to decide. Put it on the agenda of one that can.
told-whose-unknown = Your organization’s documents, which say whose that is to decide, can’t be read just now, so nobody is told yet. Open this page again in a few minutes.
told-named-as-office = The committee has the name of a position or a body in your organization’s documents. Give it another name at the next meeting.
told-committee-over = Your organization’s documents don’t have this committee any more. A later meeting can create it again.
# Variables:
#   $names (String) - "Ana C.", or "Ana C. and Dan W."
#   $count (Number) - How many they are.
told-nameless = { $count ->
    [one] { $names } has no account here yet.
   *[other] { $names } have no accounts here yet.
  } Invite them, and tell the other apps once they have joined.
told-not-members = { $count ->
    [one] { $names } is not a member, so they are not on the committee.
   *[other] { $names } are not members, so they are not on the committee.
  }
told-not-taken-otherwise = Something about it can’t be right for the app that keeps it. Ask whoever looks after your site to see why, and write it down there by hand until then.
told-invite-them = Invite Them
told-by-hand-position = No app here keeps who holds a position. Write it down where you do.
told-by-hand-committee = No app here keeps who is on a committee. Write it down where you do.
# Who holds a position could not be asked.
told-holders-unknown = Who held these until now could not be looked up just now, so nobody’s term ends here. Open this page again before you tell anybody.
# Variables:
#   $title (String) - "Smaller plots"
stands-there = Procedure keeps the vote that was taken back here: “{ $title }.”
stands-there-note = That change is in force already, or too far along to stop, so nothing from this meeting undoes it. If it isn’t what the members want, vote on another change that undoes it.
on-preview = This is a preview.
on-preview-note = No other app is told of what is decided here, now or later.
told-is-approved = The minutes are approved, so what is here stands.

## What somebody is asked who was nominated, or elected and not there

# Variables:
#   $position (String) - "Secretary".
#   $name (String) - Who nominated them.
election-asked = { $name } nominated you as { $position }. Would you serve?
election-asked-by-nobody = You are nominated as { $position }. Would you serve?
election-elected-asked = We elected you as { $position }, and you weren’t there. Do you take it?
# Variables:
#   $name (String) - The meeting it is for: "General meeting".
#   $date (Date) - When that is.
election-asked-for = { $name }, { DATETIME($date, month: "long", day: "numeric") }
election-asked-title = Your answer
election-ill-stand = I’ll Stand
election-no-thank-you = No, Thank You
election-take-it = I Take It
election-needs-name = Write their name.
election-nominations-closed = Nominations are closed.
election-no-vote = Only somebody who may vote at this meeting can do that.
election-vote-too-late = The vote has begun, so nothing more can be changed here.

## Where a decision stands: wherever one is listed

decision-stands-needs = Needs something to carry it out
decision-stands-needs-doer = Recorded, and nobody has it yet
decision-stands-to-write = Needs its policy written
decision-stands-unsaid = Nobody wrote down how it was voted on, so no other app was told
decision-stands-refused-members = Members said no
decision-stands-refused-procedure = Procedure said no
# Nobody was asked: a later decision about the same person was carried out before this one could be.
decision-stands-later-first = Not carried out: a later decision went first
# Variables:
#   $what (String) - What in the documents it goes against, by its title: "What a committee may spend".
decision-stands-against = Goes against: { $what }
decision-stands-untold = The other apps have not been told yet
decision-stands-agree = Waits for the chair and the secretary to agree that this is what was decided
# What it says about why comes under it.
decision-stands-given-up = Given up in Procedure
decision-stands-given-up-later = A later meeting did not adopt it
decision-stands-on-its-way = On its way
decision-stands-next = On the agenda of a later meeting
decision-stands-waiting = Not in force yet
decision-stands-waiting-service = Not done yet
# Variables:
#   $date (Date) - The day it holds from: Members is told of it then, as it does it at once.
decision-stands-members-on = Members does it on { DATETIME($date, dateStyle: "long") }
# Work that committees were sent, as long as not all of it is done.
decision-stands-with-them = With the committees
# That others approve the minutes of that meeting, as long as they haven’t.
# Variables:
#   $who (String) - "the executive committee"
decision-stands-handed = For { $who } to approve at its next meeting
# The same where that is planned.
# Variables:
#   $who (String) - "the executive committee"
#   $date (Date) - The day of the meeting.
decision-stands-handed-on = On the agenda of { $who } for { DATETIME($date, dateStyle: "long") }
# Variables:
#   $date (Date) - The day they were approved.
decision-stands-approved = Approved on { DATETIME($date, dateStyle: "long") }
decision-stands-officer = Waiting for an officer to put it into force
# Nothing here keeps it, or the minutes were approved before anybody was told: it is written down by hand where it is kept.
decision-stands-recorded = Recorded. Somebody writes it down by hand where that is kept.
# Variables:
#   $position (String) - A position, in small letters: "treasurer".
decision-stands-recorded-position = Recorded. The { $position } does it by hand.
# Variables:
#   $committee (String) - "Tool Committee"
decision-stands-recorded-committee = Recorded. The { $committee } does it by hand.
# Variables:
#   $name (String) - "Dan W."
decision-stands-recorded-person = Recorded. { $name } does it by hand.
decision-stands-past = Its day is past
decision-stands-kept = Kept as it was adopted
decision-stands-advice = Written down as advice
decision-stands-otherwise = Something else is in force by now
# A later meeting decided something else about the same thing, and that goes in its place.
decision-stands-replaced = A later decision took its place
decision-stands-wont = It won’t happen
# Variables:
#   $why (String) - Somebody’s own words, with a period after them.
decision-stands-wont-why = It won’t happen: { $why }
decision-stands-in-force = In force
# Of one that was in force, and is not since something adopted later took its place.
# Variables:
#   $date (Date)
decision-stands-until = In force until { DATETIME($date, dateStyle: "long") }
# Of one that is in force, but for a part of it that something adopted later changed.
# Variables:
#   $date (Date) - Since when that part says something else.
decision-stands-in-part = In force, and changed in part on { DATETIME($date, dateStyle: "long") }
# Variables:
#   $date (Date) - Since when that part says something else.
#   $title (String) - What changed it, as Procedure calls it: "Quiet for 8 again".
decision-stands-in-part-by = In force, and changed in part on { DATETIME($date, dateStyle: "long") } by “{ $title }”
# Of one that is done, but for a part of it that something adopted later changed.
# Variables:
#   $date (Date) - Since when that part says something else.
decision-stands-done-in-part = Done, and changed in part on { DATETIME($date, dateStyle: "long") }
# Variables:
#   $date (Date) - Since when that part says something else.
#   $title (String) - What changed it, as Procedure calls it: "Quiet for 8 again".
decision-stands-done-in-part-by = Done, and changed in part on { DATETIME($date, dateStyle: "long") } by “{ $title }”
decision-stands-done = Done
# Variables:
#   $date (Date) - The day it was done.
decision-stands-done-on = Done on { DATETIME($date, dateStyle: "long") }
# Variables:
#   $names (String) - "Dan W.", "Eva S. and Finn L."
decision-elected = Elected: { $names }
# Beside one, in a list: the day it was decided.
# Variables:
#   $date (Date) - That day.
decision-on = { DATETIME($date, dateStyle: "medium") }

## Why one is archived, after its day

# Variables:
#   $date (Date) - Since when.
decision-archived-by-hand = Archived on { DATETIME($date, dateStyle: "long") }
# Variables:
#   $date (Date) - Since when.
#   $why (String) - Somebody’s own words, with a period after them.
decision-archived-by-hand-why = Archived on { DATETIME($date, dateStyle: "long") }: { $why }
decision-archived-day-past = Archived on { DATETIME($date, dateStyle: "long") }: its day is past.
decision-archived-done = Archived on { DATETIME($date, dateStyle: "long") }: it is done.
# Of minutes that others were to approve.
# Variables:
#   $date (Date) - Since when.
decision-archived-approved = Archived on { DATETIME($date, dateStyle: "long") }: the minutes are approved.
decision-archived-wont = Archived on { DATETIME($date, dateStyle: "long") }: it won’t happen.
# Variables:
#   $date (Date) - Since when.
#   $why (String) - Somebody’s own words, with a period after them.
decision-archived-wont-why = Archived on { DATETIME($date, dateStyle: "long") }: it won’t happen. { $why }
# Variables:
#   $date (Date) - Since when.
decision-archived-replaced = Archived on { DATETIME($date, dateStyle: "long") }: a later decision took its place.
decision-archived-in-force = Archived on { DATETIME($date, dateStyle: "long") }: it is in force, and the minutes are approved.

## What a change to the documents does, wherever one is shown

change-not-read = What it changes can’t be shown just now.
begins-label = When it begins
# Variables:
#   $date (Date) - The day it holds from.
begins-on = From { DATETIME($date, dateStyle: "long") }
begins-at-once = As soon as it is adopted
# Beside what was chosen, where the motion has a day or an amount in it that nobody took over.
# Variables:
#   $words (String) - The day or the amount, as the motion has it: “from March 1”, “$30”.
motion-says = The motion says “{ $words }”.

## What a motion changes about who does what

people-joined = Somebody Joins a Committee
people-left = Somebody Leaves a Committee
people-created = There Is a New Committee
people-filled = Somebody Fills an Empty Position
# Where a position is typed, as the ones in the documents are not there to pick.
positions-unread = Your documents can’t be read just now, so there are no positions to pick from.
people-resigned = Somebody Resigns From a Position
people-removed = Somebody Is Removed From a Position
people-position = Which position?
people-position-note = Write what it is called.
people-committee = Which committee?
people-committee-name = What is the committee called?
people-who = Who is it about?
people-who-note = Any member, by the name on your members’ list.
people-others = Who else?
people-others-note = One name on each line.
# What it says of a motion, once it is adopted.
# Variables:
#   $names (String) - One or more members: "Ana R. and Ben O.".
#   $position (String) - "Treasurer".
#   $committee (String) - "Tool Committee".
will-filled = { $names }: { $position }
will-resigned = { $names }: no longer { $position }
will-removed = { $names }: removed as { $position }
will-created = There is a { $committee } with { $names } on it.
will-created-empty = There is a { $committee }.
will-joined = { $names }: on the { $committee }
will-left = { $names }: no longer on the { $committee }

## Choosing what carries something out: of a template, of a motion before the vote, and of what was adopted

choose-title = How is it carried out?
choose-what-changes = What does it change?
choose-when-adopted = When it is adopted
choose-service = Have a Service Do It
choose-service-note = Another app does it, such as accepting somebody as a member.
choose-people = Change Who Does What
choose-people-note = Somebody joins a committee or leaves it, or is given a position.
choose-not-theirs = The members decide that, so it goes on the agenda of a meeting of theirs.
choose-setting = Change One of Our Settings
choose-setting-note = One value in your documents becomes another, such as what the dues are.
choose-write = Write the Policy
choose-write-note = It begins a new draft in Procedure that has the motion, who moved it, the day, and the minutes. Somebody writes the policy there.
choose-write-later = Somebody Writes the Policy Afterwards
choose-write-later-note = Each motion begins a new draft in Procedure once it is adopted.
choose-draft = It’s in a Draft Already
choose-draft-note = Somebody has written the policy in Procedure, and that is what is put into force.
choose-hand = Somebody Does It by Hand
choose-hand-note = They have it on their own list until they say that it is done.
choose-keep = Keep It as It Was Adopted
choose-keep-later = Keep It with Our Decisions
choose-keep-note = Its words stay on Decisions, unchanged. No app goes by them.
choose-nothing = There is nothing to choose here: your organization has no app that keeps its documents, or that does something for a meeting.
choose-unread = One of your other apps can’t be reached just now, so something may be missing here. Try again in a few minutes.
choose-no-documents = Procedure, which has your documents, can’t be reached just now. Try again in a few minutes.
choose-no-settings = There is no value in your documents that a motion could change.
choose-no-actions = None of your other apps can do something for this meeting.
choose-no-drafts = There is no draft in Procedure. Write the policy there first.
# Variables:
#   $value (String) - What it is in the documents: "$25", "Yes".
choose-now = Now: { $value }
choose-in = In your documents
choose-is-now = What it is now
choose-bylaws = It is in your bylaws, so it takes the notice and the vote that they ask for.
choose-word-for-word = Your organization asks that everybody has the exact words of this before the meeting, as for the bylaws.
choose-can-be = What it can be
# Variables:
#   $least (String) - "1 month"
#   $most (String) - "24 months"
choose-from-to = From { $least } to { $most }
choose-at-least = { $least } or more
choose-at-most = { $most } or less
choose-by-members = Members does it.
choose-for-good = It can’t be taken back, so it is done once the minutes are approved.
# Variables:
#   $name (String) - A blank of the motion, by its name: "how much".
choose-blank = What is filled in for “{ $name }”
choose-always = Always the same
choose-which = Which
choose-besides = What else can be said
choose-nobody-waits = There is nobody and nothing to choose from just now.
choose-not-said = Leave it open
choose-each-motion = Each motion says that by itself. To have it filled in, give the motion a blank for it.
choose-left-open = What you leave empty here is said for each motion.
choose-yes = Yes
choose-no = No
choose-begins = When does it begin?
choose-begins-note = Look in the motion for a day, such as “from March 1”.
# Variables:
#   $name (String) - A blank of the motion, by its name: "date".
choose-blank-day = On the day that is filled in for “{ $name }”
choose-on-a-day = On a day
choose-which-day = Which day
choose-which-draft = Which draft
choose-draft-day = When it takes effect is a part of the draft: say so there.
choose-who = Who does it
choose-who-note = A position, a committee, or somebody who was invited to the meeting.
choose-this = Choose This
# Variables:
#   $name (String) - A blank of the motion, by its name: "how much".
tie-open = What is filled in for “{ $name }”
tie-not-said = Still to be said
# Variables:
#   $title (String) - The policy: "Dues".
tie-setting = A setting in the documents: { $title }
# Variables:
#   $from (String) - What it is: "$25".
#   $to (String) - What it is to be: "$30".
tie-from-to = From { $from } to { $to }
# Variables:
#   $from (String) - What it is: "$25".
#   $name (String) - The blank it goes by: "how much".
tie-from-to-open = From { $from } to what is filled in for “{ $name }”
# Variables:
#   $title (String) - What the draft is called.
tie-draft = A policy in a draft: { $title }
tie-write = Somebody writes the policy afterwards
tie-write-note = It begins a new draft in Procedure once the motion is adopted.
tie-keep = It is kept with your decisions
tie-keep-note = Its words stay on Decisions, unchanged. No app goes by them.
tie-both-agree = Once it is adopted, the chair and the secretary look it over, and then it goes.
tie-change = Change This
tie-remove = Remove This
choose-needs-value = Say what it is to be.
choose-not-time = That is no time. Write it as 6:30 PM.
choose-needs-position = Pick a position from the list.
choose-needs-draft = Pick a draft.
choose-needs-who = Pick one from the list, or write the name as it is there.
choose-needs-begins = Say when it begins.
choose-begins-before = That is before the meeting. Pick the day of the meeting, or a later one.
choose-is-already = That is what it is already.
choose-not-taken-there = Your documents don’t take that. What it can be is above.
choose-not-whole = That takes a whole number, such as 12.
choose-carried-out = What was decided about this is carried out already, or on its way. Anything else is for a meeting to decide.

## What a decision is

decision-kind-purchase = Purchase
decision-kind-project = Project
decision-kind-event = Event
decision-kind-other = Decision
decision-kind-documents = Change to the documents
decision-kind-people = Who does what

## What a committee found out about something that an earlier meeting sent it to

# Variables:
#   $committee (String) - "the Tool Committee"
committee-says = What { $committee } says

## How a text changes

# Read out before the words themselves, for somebody who can't see how they are marked.
deleted = Deleted:
inserted = Inserted:
# Variables:
#   $count (Number) - How many paragraphs are the same, and folded away.
unchanged = { $count ->
    [one] One paragraph stays the same
   *[other] { $count } paragraphs stay the same
  }

## The boxes to put right what was written down at a meeting

record-no-such-name = Nobody at the meeting is called that. It is kept as you type it.
record-mover = Who moved it
record-words = What was moved
record-words-note = The words as they were voted on, from after “that”.
record-outcome = What came of it
record-method = How they voted on it
record-method-note = Nobody wrote that down. The other apps are told of a decision with how it was voted on.
record-by-consent = Nobody objected
record-by-voice = By voice
record-by-hands = By raised hands
record-by-standing = Standing
record-by-count = Counted
record-by-ballot = By ballot
record-for = For
record-against = Against
# A roll call: each name with what they answered.
record-answers = Who answered what
record-answers-note = As the roll was called. The numbers follow from the answers. If somebody is missing here, correct who was there first.
# The same for whoever was there and has no answer written down, folded away.
record-more-answers = Somebody Else Answered
record-more-answers-note = These people were there, and no answer is written down for them.
record-answered-yes = Yes
record-answered-no = No
record-abstained = Abstained
record-no-answer = No answer
record-elected = Who was elected
# Variables:
#   $count (Number)
record-elected-note = { $count ->
    [one] One person.
   *[other] No more than { $count }.
  }
record-people = Who was there
record-people-note = Tick everybody who was in the room or on the call, also whoever left early. What the chair said was decided stays decided.
record-besides = Somebody else who was there
record-besides-note = Their name, if they are not on the list.
record-besides-votes = Could they vote?
# Where somebody is added by a name that is on the list, and what they tick where that is so.
same-name = Somebody on the list is called that. Look for them there first.
same-name-another = This is somebody else with the same name
record-yes = Yes
record-no = No
record-needs-words = Write what was moved.
record-needs-method = Pick how they voted on it.
record-needs-count = Write how many there were for it and against it.
record-needs-number = Write a number.
record-too-many-votes = That is more votes than there were people.
record-too-many-elected = That is more than there were seats.
record-nothing-other = Nothing is different from what is there.
# Where the votes were counted, in the place of what came of it.
record-by-votes = What came of it follows from these numbers and our documents. If it is wrong, correct the numbers.
record-by-answers = What came of it follows from these answers and our documents. If it is wrong, correct the answers.
record-elected-by-votes = Who was elected follows from these votes and our documents. If it is wrong, correct the votes.
# The box to tick under what other votes come to, or that our documents could not be read, which stands over it as a sentence: "It was lost, and not adopted."
record-comes-sure = I have read that, and want it saved like this
# How many members were suspended at the meeting, where a rule asks for a share of all members.
record-suspended = Members who were suspended then
record-suspended-note = How many, and nobody’s name. Our documents count all members for this vote, with those who can’t vote.
record-by-today = That goes by our documents as they are today. They have changed since this meeting.
# Of a motion that sent something to a committee, or ended the meeting, and of one that something like that was done with.
record-done-there = What came of it was carried out at the meeting, so nobody can change that here. If it is wrong, say in your own words what happened.
# Variables:
#   $name (String) - Somebody who was written in on a ballot.
record-may = May { $name } serve?
record-may-note = They were written in, and nobody has said that yet. It matters only where they are elected.
record-needs-may = By these votes they were elected. Say whether they may serve.
record-not-on-roll = Only somebody who was there and could vote can have answered. Correct who was there first, or turn down the answer.
# Refused, as the count or our documents say something else.
came-adopted = By that count it was adopted. If it wasn’t, the count is what is wrong.
came-lost = By that count and our documents it wasn’t adopted. If it was, the count is what is wrong.
came-not-yet = By that count it had the votes, though it doesn’t count yet. If it didn’t, the count is what is wrong.
came-must-count = Our documents have this counted, so nobody can say without a count that it was adopted.
came-elected = By the votes somebody else was elected, or nobody was. If that is wrong, the votes are what is wrong.
came-earlier = By those votes the ballots after it would have been about something else. Say in your own words what happened.
# As the minutes are approved, or a suggestion is put into the record.
came-otherwise = One of the corrections says what came of a vote, and by the votes and our documents that was something else. Change that one, or turn it down.
corrections-clash = Two of the corrections say something different about the same thing. Change one of them, or turn it down.
# As the minutes are approved with a correction of what something changed, and that change is not on the list any more.
# As the minutes are approved.
too-many-together = With all the corrections there were more votes than people who could vote. Change one of them, or turn it down.
way-is-gone = One of the corrections is about a change that was taken off the list since. Say it again, or turn it down.
came-too-few = By our documents that wasn’t enough with so few there, however they voted.
record-adopted = Adopted
record-lost = Lost
record-not-yet = Had the votes, but didn’t count yet
record-withdrawn = Withdrawn
record-unseconded = Nobody seconded it
record-postponed = Postponed
record-referred = Sent to a committee
record-tabled = Laid on the table
record-dropped = Dropped
# Under what a motion changes once it is adopted, before anybody has voted on it.
motion-then-done = The meeting then votes on the exact change. Once that is adopted, an officer puts a change to your documents into force in Procedure, and a service does its part by itself.

## What should carry out a decision, as somebody says that what does is not what was decided

# Under a policy that somebody writes, over the box for what it should say.
record-way-words = Say it in your own words. Whoever writes the policy puts it into the words that belong there.
# $when is "done" once it is so, "to-come" until then, and "not" where it won't be: it was given up, or something else is in force.
# Variables:
#   $when (String) - Whether it is so by now.
#   $what (String) - What in the documents: “Dues: How much are they for a year?”
#   $from (String) - What it was: “$25”.
#   $to (String) - What it is: “$30”.
means-setting = { $when ->
    [done] The apps go by { $to } instead of { $from } for “{ $what }”.
    [not] The apps were to go by { $to } instead of { $from } for “{ $what }”.
   *[to-come] The apps will go by { $to } instead of { $from } for “{ $what }”.
  }
# Variables:
#   $when (String) - Whether it is so by now, as above.
#   $what (String) - What Members does: “Put a membership on hold (Whose: Dan W.)”.
means-service = { $when ->
    [done] Members did this: { $what }.
    [not] Members was to do this: { $what }.
   *[to-come] Members will do this: { $what }.
  }
# Variables:
#   $when (String) - Whether it is so by now, as above.
#   $title (String) - What the policy, or its draft, is called.
means-draft = { $when ->
    [done] The documents changed: “{ $title }”.
    [not] The documents were to change: “{ $title }”.
   *[to-come] The documents will change: “{ $title }”.
  }
means-written = Somebody writes the policy in the documents.
# Variables:
#   $when (String) - Whether it is so by now, as above.
means-voted = { $when ->
    [done] The documents changed, in the words that were voted on.
    [not] The documents were to change, in the words that were voted on.
   *[to-come] The documents will change, in the words that were voted on.
  }
# Variables:
#   $who (String) - Whose it is: “Treasurer”, or a name.
means-hand = Somebody does it by hand: { $who }.
means-somebody = Somebody does it by hand. Nobody has said who.
means-nothing = It changes nothing in the apps. Its words are kept with the decisions.
correct-people = Who was there
# Of what a decision was taken to mean.
# Variables:
#   $title (String) - What was decided: “Dues”.
correct-way = { $title }: what it was taken to mean
correct-else = Something else in them
correct-else-note = It is written down in words, beside the minutes.
correct-as-it-was = What happened
correct-besides = Anything else about it
correct-words = What should it say?
needs-correction = Write what it should say.

## The files beside something

change-see = Read How It Was Written Down
# By the kind of template and what is in its first blank.
# Variables:
#   $what (String) - "two combination locks"
title-buy = Buy { $what }
title-project = Take on { $what }
title-event = Hold { $what }
# The same for the two for a committee, with who it is.
# Variables:
#   $what (String) - "Eva Lindgren"
title-join = { $what } joins the committee
title-leave = { $what } leaves the committee

## What a committee says of what it was sent

says-what = What does the committee recommend?
says-adopt = Adopt it
says-other-words = Adopt it with other words
says-other-draft = Its words are changed in Procedure, where the draft is.
says-not = Don’t adopt it
says-more-time = Nothing yet: it needs more time
says-only = Nothing: this is only what we found out
says-instead = How it should read
says-instead-note = Only for other words. Change what should be different.
says-report = What did you find out?
says-report-note = What people should know before they vote. Leave an empty line between paragraphs.
task-done-on = Done on
task-in-the-way = What is in the way, or anything else to say
needs-recommends = Say what the committee recommends.
needs-report = Write what you found out.
needs-other-words = Write how it should read.
other-words-same = This is how it reads already. Change what should be different.
task-not-a-day = This is not a day.
task-not-yet = This day is still to come.
taken-back-there = Whoever sent this took it back, so there is nothing to decide about it any more.
is-awaited = The committee has yet to report on it. Decide first whether to take it up all the same.

## Where not even everybody is enough to decide anything, by what our documents ask

never-title = Nothing can be decided at this meeting.
# Variables:
#   $needed (Number) - How many have to be there.
#   $voters (Number) - How many there are who could be.
never-count = { $voters ->
    [one] Our documents ask for { $needed } of us to be there, and only one has a vote.
   *[other] Our documents ask for { $needed } of us to be there, and only { $voters } have a vote.
  }
never-whoever = Even with all of us there, what our documents ask for isn’t met.
