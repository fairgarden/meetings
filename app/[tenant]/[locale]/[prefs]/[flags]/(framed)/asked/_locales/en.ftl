### Something that a committee was sent by another meeting, for whoever is on that committee.

# What there is above its title.
# Variables:
#   $name (String) - What the meeting is called: "General meeting".
#   $date (Date) - When it was, or will be.
from = { $name } on { DATETIME($date, month: "long", day: "numeric") }
ended-title = Nothing is asked of you any more.
ended-note = What you said is there, and nobody waits for more.
what = What is asked
# How the motion stands, beside it.
asked = Sent to you
draft = The draft
# Variables:
#   $committee (String) - "the Tool Committee"
draft-note = Whoever is on { $committee } and didn’t write the draft can approve it in Procedure, on the page of the draft. How many of you that takes is said there. Nothing has to be said here.
approved = You approved this draft.
approved-note = If its words change before the meeting, you are asked again.
where = On your agenda
# Variables:
#   $date (Date) - When the committee meets.
on-theirs = Your meeting on { DATETIME($date, weekday: "long", month: "long", day: "numeric") }
on-theirs-note = What you decide there is your answer by itself, once that meeting is over.
on-theirs-work = Say there how it stands. Whoever asked hears that by itself.
on-none = No meeting of yours is scheduled.
on-none-note = It goes on the agenda of the next one by itself. Whoever heads the committee can also answer here.
on-none-approval = It goes on the agenda of the next one by itself. It can be approved without a meeting.
schedule = Schedule a Meeting
say = What you say
say-nothing = Nobody has said anything yet.
write = Write It
write-note = This is for what the committee has agreed on without a meeting.
change = Change It
save = Save
saved = Saved
work = How the work stands
say-work = Say How It Stands
# Of what one can open: the item on the agenda of the meeting that asked.
see-with-them = See It on Their Agenda
