# What everybody reads on their own page while a meeting is held, mostly on a phone.

live = At the meeting
not-open-yet = This page opens an hour before the meeting begins.
to-meeting = The Meeting’s Page
keep-it = Hold the Meeting

## Being there

im-here = I’m Here
im-online = I’m on the Call
said-here = You said that you are here.
said-online = You said that you are on the call.
said-wait = The secretary marks it when the roll is called.
marked-here = You are marked as here.
marked-online = You are marked as on the call.
marked-other = The roll says that you are not here. If you are, tell the secretary.
not-on-list = You are not on the list for this meeting, so you can follow it here, and not take part.
no-vote = You can listen and speak here, and have no vote. Please don’t say “aye” or “no”, or raise your hand when we vote.

## Speaking

raise = Raise Your Hand
lower = Lower Your Hand
# Variables:
#   $place (Number) - 1 for the first.
hand-up = Your hand is up. You are number { $place } in line.
hand-note = Wait until the chair calls your name.
write = Write a Motion

## A vote by ballot

vote-now = Vote Now
voted = You have voted.
voted-note = If it was not you, tell the secretary now.
# For whoever pressed too late, and for whoever would rather not vote: it is no fault of either.
closed-before = The ballot closed before you voted.
closed-before-note = If you still want to vote, ask the chair now.
# To everybody who might vote on it, from when the result is declared until the next item: who voted is not known any more by then.
closed-last = If the last ballot closed before you voted, tell the chair now.
vote-passed = The secretary is passing a device around the room. Vote on it once it is handed to you.
vote-paper = You vote on paper. Mark your slip, fold it, and hand it in.
vote-paper-online = This vote is on paper, so you can’t take part in it from the call. Tell the secretary.
vote-hands = Raise your hand once the chair says the name you are for.
vote-not-marked = There is a vote now. Tell the secretary that you are here, so that you can take part.

## An election

nominate-somebody = Nominate Somebody
nominate-lede = Everybody at the meeting sees who is nominated, and by whom. Whoever you name can say no.
who-to-nominate = Who should it be?
nominate = Nominate Them
ill-stand = I’ll Stand
no-thank-you = No, Thank You
stand-down = Stand Down
# Variables:
#   $position (String) - "Secretary"
you-are-nominated = Somebody nominated you: { $position }. Would you do it?
you-stand = You stand in this election: { $position }.
needs-name = Write their name.
nominations-closed = Nominations are closed.
no-vote-no-name = You have no vote here, so you can’t nominate anybody.

## What they wrote

yours = Your motions
became = What became of your motions
waits = The secretary has it. Once the chair calls on you, say:
#   $as (String) - "to" where it says what to do ("to ask the city"), and "that" for any other.
i-move =
  { $as ->
    [to] I move { $what }
   *[that] I move that { $what }
  }
pending = It is before the meeting.
not-taken-up = It was not taken up. You can move it again later.
out-of-order = It was out of order:
over-now = The meeting ended before it was taken up.
take-back = Take It Back

## Writing one

write-title = Write a motion
write-lede = What do you want the group to do? The secretary gets it, and the room sees only that you have a motion.
more = Everything else you can move
send = Send It to the Secretary
back = Back to the Meeting
needs-second = Somebody else has to second it.
no-second = Nobody has to second it.
cant-yet = You can send it all the same: the secretary has it for when it can be.

## The agenda

agenda = Agenda
here-now = We are here
nothing-here = Nothing is on the agenda.

## What was wrong

same-words = This is how it reads already. Change what it should say.
needs-committee = Say which committee.
no-vote-no-motion = You have no vote here, so you can’t make a motion.
too-many = You have five motions waiting already. Take one back first.
