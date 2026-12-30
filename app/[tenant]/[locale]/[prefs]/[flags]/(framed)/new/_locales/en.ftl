# The page on which a meeting is scheduled.

title = Schedule a meeting
# The end of the way to this page, over its title.
which = Whose meeting is it?
which-lede = Only the bodies whose meetings you keep are here.
none = You don’t keep the meetings of any body
none-note = Whoever chairs a body, or keeps its minutes, schedules its meetings. You can add to the agenda of the ones you are at.

## What kind it is

kind = What kind of meeting is it?
kind-regular = Regular
kind-annual = Annual
kind-special = Special

## When it is

when = When is it?
# One of the days to pick from.
# Variables:
#   $at (Date) - The day and the time.
when-offer = { DATETIME($at, weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit") }
when-other = Another day
# Under a day to pick: why it is offered.
# Variables:
#   $week (String) - Which weeks of a month. Empty where it is every week.
#   $day (Date) - A day of the week.
#   $often (String) - How often.
#   $months (String) - How the months are said: `usual` where that is all that how often means.
#   $from (Date) - The first month of the season.
#   $to (Date) - Its last.
#   $names (String) - Every month by its name.
because-documents = { $week ->
    [first] The first
    [second] The second
    [third] The third
    [fourth] The fourth
    [last] The last
    [first-and-third] The first and third
    [second-and-fourth] The second and fourth
   *[every] Every
  } { DATETIME($day, weekday: "long") }{ $months ->
    [row] { $often ->
        [weekly] {""}
       *[other] {" "}of every month
      } from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
    [other] {" "}of every other month from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
    [some] { $often ->
        [weekly] {" "}in
       *[other] {" "}of
      } { $names }
   *[usual] {""}
  }, as in your documents.
# After that, where those say the day alone.
because-last-time = The time is the last meeting’s.
# Variables:
#   $free (Number) - How many are free then.
#   $answered (Number) - How many have said when they are free.
because-free = { $free } of the { $answered } who have said when they are free could come.
# After either: the last day the notice can go.
# Variables:
#   $by (Date) - That day.
notice-by = Send the notice by { DATETIME($by, month: "long", day: "numeric") }.
notice-late = It is too late for the notice your documents ask for.
# Under all of the days.
# Variables:
#   $days (Number) - How long before a meeting everybody is told.
notice-documents = Your documents ask for { $days ->
    [one] one day
   *[other] { $days } days
  } of notice.
# Where they say it by the hour.
# Variables:
#   $hours (Number) - How many hours before a meeting everybody is told.
notice-hours = Your documents ask for { $hours ->
    [one] one hour
   *[other] { $hours } hours
  } of notice.
notice-usual = Your documents don’t say how long before a meeting everybody is told. Robert’s Rules ask for a reasonable time, and { $days ->
    [one] one day
   *[other] { $days } days
  } is usual.
notice-none = Your documents ask for no notice before it.
zone = Which time zone are you in?
zone-note = Every time of every meeting is in this one, so it is asked only now. Type a large city near you.
zone-clear = Clear
zone-none = Nothing by that name. Try a larger city.

## When people are free

free = See when people are free
free-caption = How many people are free
# The first column: the time a meeting would start at.
free-starts = Starts
free-hour = { DATETIME($at, hour: "numeric") }
free-time = { DATETIME($at, hour: "numeric", minute: "2-digit") }
# The name of a day, over a narrow column.
free-day = { DATETIME($day, weekday: "short") }
# Under the table. { $length } is how long the meeting is planned for: 2 hours.
free-note = { $answered } of { $of } have said when they are free. Each number is how many of them could come to a meeting of { $length } that starts then. Nobody is told who.
free-scroll = Scroll for the other days
# How many have is not known, as that alone would tell something about somebody.
free-too-few = Fewer than three people have said when they are free. There is something to see here once three have.
# The count would tell when somebody is free who was not in the last one.
free-too-alike = There is nothing to see here for a few days: next to the last count, a new one would give away when somebody is free.
free-not-asked = When people are free could not be looked up just now. You can pick a day without it.
# To the page where each person says so.
free-say = Say When You Are Free

## The button, and what comes of it

# The same of a special meeting.
agenda-special = Its agenda is what it is called for, and nothing from the last meeting’s. Nobody is told of it until you send the notice.
agenda-next = Its agenda starts from the last meeting’s. Nobody is told of it until you send the notice.
agenda-first = You put its agenda together next. Nobody is told of it until you send the notice.
schedule = Schedule the Meeting
scheduling = Scheduling…
needs-purpose = Say what it is called for. A special meeting has to say so.
needs-zone = Pick your city from the list, or a large one near it, such as New York.
# Under the name of a body, on the list of them.
# Variables:
#   $week (String) - Which weeks of a month. Empty where it is every week.
#   $day (Date) - A day of the week.
#   $often (String) - How often. Which months it is in is part of what each word means.
#   $months (String) - How the months are said: `usual` where that is all that the word means.
#   $from (Date) - The first month of the season.
#   $to (Date) - Its last.
#   $names (String) - Every month by its name: March, June, and September.
regular-day = { $often ->
    [weekly] Meets every { DATETIME($day, weekday: "long") }{ $months ->
        [row] {" "}from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
        [usual] {""}
       *[some] {" "}in { $names }
      }
   *[other] Meets on the { $week ->
        [first] first
        [second] second
        [third] third
        [fourth] fourth
        [first-and-third] first and third
        [second-and-fourth] second and fourth
       *[last] last
      } { DATETIME($day, weekday: "long") } of { $months ->
        [row] every month from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
        [other] every other month from { DATETIME($from, month: "long") } to { DATETIME($to, month: "long") }
        [some] { $names }
       *[usual] { $often ->
            [every-two-months] January, March, May, July, September, and November
            [quarterly] January, April, July, and October
            [yearly] January
           *[monthly] every month
          }
      }
  }
