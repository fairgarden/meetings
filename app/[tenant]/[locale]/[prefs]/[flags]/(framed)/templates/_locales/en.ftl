# What a motion can be made from, for whoever chairs a body, keeps its minutes, or
# is an officer. What a member fills in is in the words that every page has.

lede = What somebody picks from when they add a motion. Each has its words written already, with blanks to fill in.
label = Templates
add = Add a Template
# Variables:
#   $what (String) - "the project document"
goes-with = Goes with { $what }.
# Under one of the two that take somebody into a committee, or let them go.
for-committees = Only a committee is offered it, at its own meetings.
begun = Not finished, so nobody is offered it yet.

## Putting them in order

# Names of buttons on each row. $name is what the template is called.
move-name-up = Move { $name } up
move-name-down = Move { $name } down
# Said after one was moved, to somebody who can't see it.
moved-name = { $name }, { $place } of { $count }
no-script = Moving things here takes JavaScript. Without it, open one and move it from its own page.
order = Its place on the list
# Variables:
#   $place (Number) - Where it is on the list, counted from the top.
#   $count (Number) - How many there are.
place-of = Number { $place } of { $count }.
move-up = Move Up
move-down = Move Down
moved = Moved.

## One that is made, or changed

new-title = Add a template
new-lede = Its name and its words come first, and then what each blank in them asks for.
name = What is it called?
name-note = What a motion like it does: “Give to another group”.
motion = The motion, with its blanks
motion-note = It goes on from the words above. Put what is different each time between square brackets, by a name that fits in the sentence: “the organization give [how much] to [whom].”
# Under it, where nothing in it is between brackets.
no-blanks = Nothing in it is between square brackets, so every motion made from it says the same.
next = Next
kind = What goes in it?
kind-words = Words
kind-money = An amount of money
kind-date = A date
kind-number = A number
kind-person = A member
kind-committee = A committee
help = A word of help
help-note = It is under the box: “What the shop asks for it, with tax”.
can-wait = It can be left open until the meeting
document = A document goes with it
document-name = What is that called?
document-name-note = As in a sentence: “the project document”, “the quote”.
# Over the form that is beside this one, with nothing that can be pressed.
preview = What a member fills in
preview-more = With it go a title, why, and files, as with every motion.
save = Save
finish = Save the Template
saved = Saved.
# Over one with a blank in it that nobody was asked about yet.
ask-of-each = Say what each blank asks for, and save it.

## One that is there

# Under the title of one that comes with the app.
given = It comes with this site, so it can’t be changed. You can start one of your own from it.
given-for-committees = It comes with this site, so it can’t be changed. Only a committee is offered it, at its own meetings: it takes people in and lets them go itself.
start-from = Start From This One
# At the end of the trail, and as the title there.
start-title = Start a template from “{ $name }”
leave-out = Leave It Out
leave-out-note = Nobody would be offered it then. You can put it back at any time.
left-out = Left out
left-out-note = These come with this site, and nobody is offered them.
put-back = Put It Back
was-left-out = It is left out, so nobody is offered it.
take-away = Take it away
take-away-button = Take It Away
take-away-sure = Take this template away?
take-away-note = Nobody could make a motion from it then. A motion that was made from it stays as it is.
keep = Keep It

## What is wrong with a box

needs-name = Say what it is called.
needs-words = Write what the group is to do, such as “the organization give [how much] to [whom].”
# Variables:
#   $name (String) - What stands after the bracket: "how much".
not-closed = The bracket before “{ $name }” is not closed. Put a ] after its name.
not-closed-empty = A bracket is not closed. Put a name after it, and then a ].
not-opened = A bracket is closed that was not opened. Put a [ before the name.
no-name = There is nothing between two of the brackets. Give that blank a name, such as [how much].
# Variables:
#   $name (String) - "how much"
long-name = “{ $name }” is too long for a name. Keep it to a few words.
twice = Two blanks are called “{ $name }”. Give each a name of its own.
too-many = That is more blanks than a motion can have. Write some of it out.
needs-document-name = Say what the document is called.

## What is to come of a motion made from it

# Of one of the two that take somebody into a committee, or let them go.
adopted-people = Once the meeting is over and whoever kept it has looked it over, Members is told who joined or left.
adopted-by-hand = Somebody does it by hand, and it stays on Decisions until that is done.
adopted-open = Nobody has said so far. After each meeting, the chair and the secretary choose how it is carried out.
adopted-say = Say What Happens Then
adopted-add = Add Something Else

# Of a template that is made of a motion.
of-decision-lede = What the next motion of the kind says otherwise is a blank, by its name between square brackets. What came of this one comes of every one made from it.
# What a blank is called in a template that is made of a motion, by what it asks for.
called-money = amount
called-number = number
called-date = day
called-person = person
called-committee = committee
