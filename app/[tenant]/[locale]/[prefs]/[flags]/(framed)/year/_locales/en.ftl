# The year ahead: what comes up at which meeting, for whoever plans them.

# Beside a meeting that has only its day, by the documents.
not-planned = Not planned yet
schedule-it = Schedule It
# The same for somebody who hears the page, where there is one beside each.
# Variables:
#   $name (String) - "General meeting"
#   $date (Date) - Its day.
schedule-this = Schedule It: { $name }, { DATETIME($date, month: "long", day: "numeric") }
# In the place of the day, over what is due in a month in which there is no meeting for it.
no-day = No day yet
no-meeting-note = This is due this month, and no meeting is planned for it.
# Variables:
#   $who (String) - Who brings it, within a sentence: "the treasurer".
by = by { $who }
nobody-meets = Nobody meets this month.
nothing = Nothing is known of the year ahead
nothing-note = As soon as a document says when you meet, or what comes up every year, it is here.
