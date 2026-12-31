# The page the notice of a meeting is read on before it is sent, and what has
# become of it since. What the email says is in app/_locales.

title = Send the notice
title-sent = The notice
# In place of all of it, once the meeting has begun or its time has gone by.
never-sent = Nobody was sent a notice of this meeting.
# After that, where nobody opened it.
never-sent-note = Its time has gone by. Give it another day, and the notice can go out for that.
lede = Everybody who is invited gets this by email: when and where the meeting is, and its agenda.
lede-printed = No service sends email for this site. Print the notice, give it to everybody, and say here that you did.

## When it is due

# Variables:
#   $days (Number) - How many days before the meeting everybody is told.
#   $by (Date) - The last day for that.
due-documents = Your documents ask for { $days ->
    [one] one day
   *[other] { $days } days
  }. Send it by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
# Where they say it by the hour.
# Variables:
#   $hours (Number) - How many hours before the meeting everybody is told.
#   $at (Date) - The moment after which it is too late.
due-hours = Your documents ask for { $hours ->
    [one] one hour
   *[other] { $hours } hours
  }. Send it by { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }.
due-usual = Your documents don’t say how early to send it. { $days ->
    [one] One day
   *[other] { $days } days
  } is usual, which is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
due-past-usual = Your documents don’t say how early to send it, so it isn’t late. { $days ->
    [one] One day
   *[other] { $days } days
  } is usual, so send it soon.
late-title = This is late.
late-hours = Your documents ask for { $hours ->
    [one] one hour
   *[other] { $hours } hours
  }, so it was due by { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }. You can still send it. Somebody may object to what is decided at the meeting, so think about moving it.
late = Your documents ask for { $days ->
    [one] one day
   *[other] { $days } days
  }, so it was due by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }. You can still send it. Somebody may object to what is decided at the meeting, so think about moving it.

# Under what is different, where everybody is to be told of another purpose: what they were told, and what they are told now.
purpose-was = It was called for
purpose-is = It is called for now
purpose-late-title = It is too late for the new purpose.
# Variables:
#   $by (Date) - The last day for that, by the documents.
purpose-late = Everybody would have had to know of it by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, by your documents, so the meeting is held for what they were told. Put that back, or pick a later day.

## What the documents don't have of it

# Where the meeting has a link to a call.
elsewhere-no = The notice says how to join from somewhere else, and your documents don’t have anybody take part that way.
elsewhere-call = The notice says how to join from somewhere else. Your documents have a whole meeting on a call, and don’t say that somebody can join one at a place that way.
elsewhere-unread = The notice says how to join from somewhere else. Your documents can’t be read just now, so nobody can tell whether they have that.
# Where it goes by email.
by-post = Your documents have a notice go by post or by hand, and not by email. Print it, and give it to everybody that way too.

## When it goes

when = When does it go out?
when-day = On a day
when-now = Now
# Under the two of them, where the second is chosen already.
now-last-day = “Now” is chosen, since today is the last day that your documents give you.
now-last-day-usual = “Now” is chosen, since today is the last day that is usual.
now-late = “Now” is chosen, since the last day for it is over.
now-late-usual = “Now” is chosen, since it is less than what is usual already.
# In the same place, once one was taken back: the day and the time are filled in with those.
when-had = It is set to when the notice was to go before.
day = Day
time = Time
# Variables:
#   $zone (String) - A time zone: "New York (Eastern Time)".
time-note = The time in { $zone }.
letters-note = Letters can be printed as soon as you schedule it. Mail them by the day the notice goes out.
needs-day = Give a day.
needs-time = Give a time.
is-past = That is over already.
# Variables:
#   $by (Date) - The last day.
too-late = That is too late for your documents. The last day is { DATETIME($by, weekday: "long", month: "long", day: "numeric") }.
too-late-hour = That is too late for your documents. Pick an earlier time, or the day before.
after-it = The meeting has begun by then.
# Variables:
#   $days (Number) - How long it can wait at most.
too-far = That is too far away. The notice can wait for { $days } days at most.
# Over the button, once: the page was opened before it was late.
late-since = It has become late since you opened this page: the time that your documents ask for is over. Press the button again to go on.
schedule = Schedule the Notice
scheduling = Scheduling…
scheduled-toast = The notice is scheduled.
# Over the button that schedules it, or sends it.
not-scheduled = The service that delivers the notice could not be reached, so it is not scheduled. Try again in a few minutes.
turned-away = The service that delivers the notice did not take it, so it is not scheduled. Somebody who looks after this site can see why.

## While it waits

being-scheduled-title = It is being scheduled.
being-scheduled = The agenda is being printed to go with it. That takes a minute or two. Load the page again to see how far it is.
# After how many letters there are to mail.
waits-mail-by = Mail them by the day it goes out.
# To the page of it at the service that delivers it, where they are printed.
see-letters = See the Letters
change-when = Change when it goes
change-when-note = It says the same, and the letters stay good.
change-when-button = Change When
change-when-toast = The notice goes at another time.
send-it-now = Send it now
send-it-now-note = Everybody gets it by email at once. Mail the letters that are left today.
send-it-now-note-no-letters = Everybody gets it by email at once.
send-it-now-button = Send It Now
take-back = Take it back
not-reached = The service that delivers the notice could not be reached, so nothing has changed. Try again in a few minutes.
# Once it is.
# Variables:
#   $count (Number) - How many had been mailed.
back-mailed = { $count ->
    [one] One letter of it was mailed by then. The new notice tells whoever has it what is different.
   *[other] { $count } letters of it were mailed by then. The new notice tells whoever has one what is different.
  }
# The same where nothing that it says has changed since.
back-mailed-right = { $count ->
    [one] One letter of it was mailed by then. What it says is still right, so whoever has it needs no other.
   *[other] { $count } letters of it were mailed by then. What they say is still right, so whoever has one needs no other.
  }
# The same while nobody gets in at the place.
back-mailed-stop = { $count ->
    [one] One letter of it was mailed by then. Don’t mail any more until this is settled.
   *[other] { $count } letters of it were mailed by then. Don’t mail any more until this is settled.
  }
back-nobody = Nobody has it.
going-back = The service that delivers it could not be told yet, so it could still go out at its time. That is tried again by itself, and the notice can be scheduled again after that.

## What is missing

not-yet = It can’t go yet.
missing-where = Nobody knows where the meeting is. Give it a place, a link to a call, or both.
# Variables:
#   $place (String) - What the place is called.
missing-place = { $place } isn’t booked yet, so nobody can be told that the meeting is there.
missing-place-sought = Nobody knows yet where the meeting is.
# Variables:
#   $place (String) - What the place is called, within a sentence: "the tool shed".
missing-opens = Nobody who can open { $place } is coming, so everybody would stand before a locked door.
# After either: how long that has been waited for.
# Variables:
#   $place (String) - What the place is called.
#   $since (Date) - When somebody asked there.
place-asked-since = { $place } was asked on { DATETIME($since, month: "long", day: "numeric") }, and has yet to answer.
place-asked-nobody = Nobody has been asked yet.
missing-purpose = A special meeting has to say what it is called for.
# Where the documents, or Robert's Rules, ask that everybody is told what is to be decided.
# Variables:
#   $count (Number) - How many.
#   $titles (String) - What each is called: "“New tools” and “A shed”".
missing-blanks = { $count ->
    [one] The notice has to say what is to be decided, and { $titles } still has a blank.
   *[other] The notice has to say what is to be decided, and { $titles } still have a blank.
  }
# What the organization has every year, for the meeting to vote on, and nobody has written on what.
# Variables:
#   $count (Number) - How many.
#   $titles (String) - What each is called.
missing-words = Nobody has said yet what there is to vote on for { $titles }. Without that, { $count ->
    [one] it is
   *[other] they are
  } there to be talked about, and the notice says so.
add-words = Add the Words
# What is to be sent to a committee, and nobody has said to which.
missing-whose = No committee is down for { $titles }.
say-whose = Say Whose It Is
# One of those names.
# Variables:
#   $title (String)
quoted = “{ $title }”
# Over what a vote takes longer for than a meeting: changes to the bylaws, each by its title.
# Variables:
#   $count (Number) - How many there are.
longer-for = { $count ->
    [one] A change to the bylaws takes longer.
   *[other] Changes to the bylaws take longer.
  }
had-better = Look at this first.
missing-agenda = Nothing is on the agenda yet.
missing-chair = Nobody is down as the chair.
missing-secretary = Nobody is down as the secretary.
put-right = Change the Meeting
see-agenda = See the Agenda

## Who gets it

to = Who gets it
to-count = { $count ->
    [0] Nobody
    [one] One person
   *[other] { $count } people
  }
# Under that, of whoever nothing is sent to.
# Variables:
#   $names (String) - Those that the meeting's own list has.
without = { $names } can’t be reached by email.
# Of the others, whose names only the Members app has.
# Variables:
#   $count (Number) - How many.
without-others = { $count ->
    [one] One person on the members’ list has no account. Members has the name.
   *[other] { $count } people on the members’ list have no account. Members has their names.
  }
# After either.
without-note = Print it for them.
closes = The agenda closes with this. Anything asked for after that waits for the meeting to decide.
# The same where the documents have a day of their own for that.
# Variables:
#   $on (Date) - The last day to add something.
closes-on = The agenda stays open until { DATETIME($on, weekday: "long", month: "long", day: "numeric") }.

# Over the button that sends it, and in the question after that: something that a committee approves first, and has yet to.
# Variables:
#   $title (String) - "Smaller plots"
#   $who (String) - "the Tool Committee", "the Tool Committee and the Pond Committee"
#   $count (Number) - How many there are in that.
not-in-it = “{ $title }” is not in it: { $who } { $count ->
    [one] has
   *[other] have
  } not approved it yet.

## The email, and sending it

email = The email
# Before its subject.
subject = Subject
send = Send the Notice
sending = Sending…
sure = { $count ->
    [one] Send the notice to one person?
   *[other] Send the notice to { $count } people?
  }
sure-note = The notice goes out by email at once. It can’t be taken back, but you can send a correction.
not-now = Not Yet
sent-toast = The notice is on its way.
given = Say That It Was Given
print = Print It

## After it

went-title = It has gone.
# Variables:
#   $at (Date) - When it went.
#   $count (Number) - To how many people.
went = On { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }, to { $count ->
    [one] one person
   *[other] { $count } people
  }.
# Over how many letters there still are, once the notice has gone.
letters-late = Not every letter is mailed.
was-given = It was given on { DATETIME($at, weekday: "long", month: "long", day: "numeric") }.
# Of a meeting that was cancelled before its notice went.
never-went = The notice had not gone when the meeting was cancelled, so nobody was sent either.
try-again = Try Again
trying-again = Trying…
try-again-toast = It was tried again.
# A list of what was sent since.
since = Also sent
since-correction = A correction
since-cancellation = That it is cancelled
since-reminder = The reminder of the day before
since-minutes = A draft of the minutes
# Beside one of those.
since-at = { DATETIME($at, month: "long", day: "numeric") }, to { $count ->
    [one] one person
   *[other] { $count } people
  }

## Somebody joined since

# Over whoever joined once the notice was scheduled, or went.
joined = Joined since
# Variables:
#   $count (Number) - How many joined once it went.
not-on-title = { $count ->
    [one] Somebody is not on the notice.
   *[other] { $count } people are not on the notice.
  }
# Variables:
#   $names (String) - Who joined: "Gia P. and Hugo B.".
not-on = { $names } joined after it went.
# After that, where our documents have a last day for it.
# Variables:
#   $by (Date) - That day.
not-on-late = Your documents ask for it by { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, so theirs is late. That doesn’t make the notice of the meeting late.
send-to-them = Send It to Them
sent-to-them-toast = The notice is on its way to them.
# While it waits for its time.
not-on-yet = { $names } joined since it was scheduled. They get it when everybody does, once the service that sends it can be reached.
# Beside the name of somebody who joined since.
besides-goes = Gets it when everybody does
besides-on-its-way = On its way
# Variables:
#   $at (Date) - When it went.
besides-went = Sent on { DATETIME($at, month: "long", day: "numeric") }
# Variables:
#   $by (Date) - The last day for it in our documents.
besides-late = after the last day in your documents, { DATETIME($by, month: "long", day: "numeric") }

## Something changed since

changed-title = What is different from the notice:
correction = The correction
# Of new words for a change to the documents that everybody has to have had the words of beforehand.
# Variables:
#   $by (Date) - The last day the notice could go.
draft-late = The last day for the notice was { DATETIME($by, weekday: "long", month: "long", day: "numeric") }, so by our documents it may be too late for new words to be voted on. Everybody knows of them this way, and what can be done about them is asked at the meeting.
correction-note = It says what has changed, and everything else again.
send-correction = Send the Correction
correction-sure = { $count ->
    [one] Send the correction to one person?
   *[other] Send the correction to { $count } people?
  }
correction-toast = The correction is on its way.
