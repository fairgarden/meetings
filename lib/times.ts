/**
 * Days and times as they are on a calendar and a clock where the organization
 * is, and which instant that is. A meeting is at half past six there, whoever
 * looks at it from wherever, and however the clocks are changed until then.
 *
 * Free of anything a browser does not have: a form reads a time as the server
 * does.
 */

export const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
export type Day = (typeof DAYS)[number]

/** A day as `2027-03-09`, and a time of day as `18:30`. */
export interface Wall {
  day: string
  time: string
}

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

const two = (value: number) => String(value).padStart(2, '0')
const dateOf = (day: string) => new Date(`${day}T00:00:00Z`)
const dayFrom = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Whether it is one there is: not the 30th of February. */
export const isDay = (value: unknown): value is string => typeof value === 'string' && /^[12]\d{3}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && dayFrom(Date.parse(`${value}T00:00:00Z`)) === value
export const isTime = (value: unknown): value is string => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)

export const isTimeZone = (value: unknown): value is string => {
  if (typeof value !== 'string' || value === '') return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

const generic = new Map<string, string>()
/** A time zone as people say it: "New York (Eastern Time)", whichever half of the year it is. */
export const nameOfZone = (timeZone: string, locale = 'en'): string => {
  const key = `${locale} ${timeZone}`
  let name = generic.get(key)
  if (name === undefined) {
    const parts = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: 'longGeneric' }).formatToParts(new Date())
    name = `${timeZone.split('/').at(-1)!.replaceAll('_', ' ')} (${parts.find(({ type }) => type === 'timeZoneName')!.value})`
    generic.set(key, name)
  }
  return name
}

/** The time zone that somebody wrote: as a list has it, or a city in it, or as it goes by. */
export const timeZoneIn = (said: string): string | undefined => {
  const name = said.replace(/\(.*$/, '').trim().replace(/\s+/g, '_')
  if (name.includes('/') || name === 'UTC') return isTimeZone(name) ? name : undefined
  if (name === '') return undefined
  const zones = Intl.supportedValuesOf('timeZone')
  const known = zones.find((zone) => zone.split('/').at(-1)!.toLowerCase() === name.toLowerCase())
  if (known) return known
  // A city that has another name in the browser than here: Kolkata, Calcutta.
  const other = [...new Set(zones.map((zone) => zone.slice(0, zone.lastIndexOf('/') + 1)))].map((region) => `${region}${name}`).find(isTimeZone)
  return other && new Intl.DateTimeFormat('en', { timeZone: other }).resolvedOptions().timeZone
}

export const minutesIn = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const timeOf = (minutes: number): string => `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`

export const addDays = (day: string, days: number): string => dayFrom(dateOf(day).getTime() + days * DAY_MS)
/** How many days it is from the one to the other, by the calendar. */
export const daysBetween = (from: string, to: string): number => Math.round((dateOf(to).getTime() - dateOf(from).getTime()) / DAY_MS)
export const weekdayOf = (day: string): Day => DAYS[(dateOf(day).getUTCDay() + 6) % 7]

const formats = new Map<string, Intl.DateTimeFormat>()
const formatIn = (timeZone: string): Intl.DateTimeFormat => {
  const known = formats.get(timeZone)
  if (known) return known
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  formats.set(timeZone, format)
  return format
}

/** What a calendar and a clock there say at an instant. */
export const wallAt = (instant: Date, timeZone: string): Wall => {
  const { year, month, day, hour, minute } = Object.fromEntries(formatIn(timeZone).formatToParts(instant).map(({ type, value }) => [type, value]))
  return { day: `${year}-${month}-${day}`, time: `${hour}:${minute}` }
}

/**
 * The instant at which they say that. An hour that comes twice, as the clocks
 * go back, is the first of the two; and one that is left out, as they go
 * forward, is as much later as they go.
 */
export const instantAt = ({ day, time }: Wall, timeZone: string): Date => {
  const asUtc = (wall: Wall) => Date.parse(`${wall.day}T${wall.time}:00Z`)
  const said = asUtc({ day, time })
  const ahead = (at: number) => asUtc(wallAt(new Date(at), timeZone)) - Math.floor(at / MINUTE_MS) * MINUTE_MS
  const [before, after] = [ahead(said - DAY_MS), ahead(said + DAY_MS)]
  const offset = [before, after].find((one) => ahead(said - one) === one) ?? before
  return new Date(said - offset)
}

/** How often a body meets by itself, from the most often to the least. */
export const OFTEN = ['weekly', 'twice-a-month', 'monthly', 'every-two-months', 'quarterly', 'yearly'] as const
export type Often = (typeof OFTEN)[number]
/** Which weeks of a month, for one that meets twice in it. */
const PAIRS = { 'first-and-third': [1, 3], 'second-and-fourth': [2, 4] } as const
export const TWICE = Object.keys(PAIRS) as (keyof typeof PAIRS)[]
export const WEEKS = ['first', 'second', 'third', 'fourth', 'last'] as const
export type WeekOfMonth = (typeof WEEKS)[number] | keyof typeof PAIRS
export const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const
export type Month = (typeof MONTHS)[number]

/** The day a body meets by itself, as its documents have it: the first Tuesday of every month, at half past six. */
export interface Regular {
  often: Often
  /** Null for one that meets every week. */
  week: WeekOfMonth | null
  day: Day
  /** Null where they say the day alone. */
  starts: string | null
  ends?: string
  /** The months it is in, first to last, where those are not all that the word means: from March to October, or from October to March. */
  months?: readonly Month[]
}

/** Every such day of a month, which is counted from 0 and can be past the year's last. */
export const regularDaysIn = (year: number, month: number, { week, day }: Pick<Regular, 'week' | 'day'>): string[] => {
  const first = nextOn(dayFrom(Date.UTC(year, month, 1)), day)
  const last = dayFrom(Date.UTC(year, month + 1, 0))
  const all = [0, 1, 2, 3, 4].map((nth) => addDays(first, 7 * nth)).filter((one) => one <= last)
  if (week === null) return all
  if (week === 'last') return all.slice(-1)
  return week in PAIRS ? PAIRS[week as keyof typeof PAIRS].map((nth) => all[nth - 1]) : [all[WEEKS.indexOf(week as (typeof WEEKS)[number])]]
}

const monthOf = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1
const daysInMonth = (month: number, regular: Pick<Regular, 'week' | 'day'>) => regularDaysIn(Math.floor(month / 12), month % 12, regular)

/** The month of a day, by its name. */
export const monthIn = (day: string): Month => MONTHS[Number(day.slice(5, 7)) - 1]
/** Whether a body meets in the month of a day at all. */
export const isInSeason = (day: string, { months }: Pick<Regular, 'months'>): boolean => months === undefined || months.includes(monthIn(day))
/** Whether a day is one of those: a second Tuesday. */
export const isRegularDay = (day: string, regular: Pick<Regular, 'week' | 'day' | 'months'>): boolean => isInSeason(day, regular) && daysInMonth(monthOf(day), regular).includes(day)

/**
 * The months it is in are part of what a word means, for whoever says it and
 * for whoever offers a date: every two months is January, March, May and so
 * on; quarterly is January, April, July and October; yearly is January.
 */
const MONTHS_APART = { monthly: 1, 'every-two-months': 2, quarterly: 3, yearly: 12 } as const
const MONDAY = '2001-01-01'
/** Which of a body's turns to meet a day is in, counted on without end: a week, half a month, a month, or as many of them as the word means. Where the months are said, each of them is one. */
const turnOf = (day: string, { often, months }: Pick<Regular, 'often' | 'months'>): number => {
  if (often === 'weekly') return Math.floor(daysBetween(MONDAY, day) / 7)
  if (often === 'twice-a-month') return monthOf(day) * 2 + (Number(day.slice(8)) > 14 ? 1 : 0)
  return months ? monthOf(day) : Math.floor(monthOf(day) / MONTHS_APART[often])
}
/** Whether it meets in a month, which is counted on without end. */
const isTurn = (month: number, { often, months }: Pick<Regular, 'often' | 'months'>): boolean => {
  if (months) return months.includes(MONTHS[month % 12])
  return often === 'weekly' || often === 'twice-a-month' || month % MONTHS_APART[often] === 0
}

/** By how many days a meeting is moved at most for it to still be the one of a turn that it is no longer in. */
const MOVED_BY = 7
/** The regular days that one on a day can stand for: those of the same turn, and those of the turns beside it that are no more than a week away. Of one that is every week only the first: it is as near to the next as to its own. */
const couldStandFor = (day: string, regular: Regular): { regularDay: string; apart: number; isBeside: boolean }[] => {
  const { often, months } = regular
  const span = months || often === 'weekly' || often === 'twice-a-month' ? 1 : MONTHS_APART[often]
  const first = Math.floor(monthOf(day) / span) * span
  return Array.from({ length: span + 2 }, (_, nth) => first - 1 + nth)
    .filter((month) => isTurn(month, regular))
    .flatMap((month) => daysInMonth(month, regular))
    .map((regularDay) => ({ regularDay, apart: Math.abs(daysBetween(day, regularDay)), isBeside: turnOf(day, regular) !== turnOf(regularDay, regular) }))
    .filter(({ apart, isBeside }) => !isBeside || (often !== 'weekly' && apart <= MOVED_BY))
}
/**
 * Which regular day each of some meetings stands for, by their own: the
 * nearest that it can, as it was moved. One that was moved from the 26th of
 * April to the 3rd of May is April's, and May has its own still. Each regular
 * day has one meeting at most, so one more in the same turn stands for none.
 */
export const standFor = (days: readonly string[], regular: Regular): ReadonlyMap<string, string> => {
  const could = [...new Set(days)].flatMap((day) => couldStandFor(day, regular).map((one) => ({ day, ...one })))
  const stands = new Map<string, string>()
  const taken = new Set<string>()
  for (const { day, regularDay } of could.sort((one, other) => one.apart - other.apart || Number(one.isBeside) - Number(other.isBeside))) {
    if (stands.has(day) || taken.has(regularDay)) continue
    stands.set(day, regularDay)
    taken.add(regularDay)
  }
  return stands
}

/**
 * The next one, which has not begun by `now`, and is not the turn of the
 * `last` there is already. That one may have been held late, or on another
 * day: the next is where it would have been anyway.
 */
export const nextRegular = (regular: Regular, { now, timeZone, last }: { now: Date; timeZone: string; /** The day of the last regular one, held or to come. */ last?: string }): { day: string; time: string | null } | undefined => {
  const { starts } = regular
  const today = wallAt(now, timeZone).day
  const was = last && (standFor([last], regular).get(last) ?? last)
  const from = monthOf(was && was > today ? was : today)
  // As far as from one yearly meeting to the next.
  for (let month = from; month <= from + 12; month += 1) {
    if (!isTurn(month, regular)) continue
    const next = daysInMonth(month, regular).find((day) => (starts ? instantAt({ day, time: starts }, timeZone) > now : day > today) && !(was && turnOf(day, regular) <= turnOf(was, regular)))
    if (next) return { day: next, time: starts }
  }
  return undefined
}

/** The regular days from now on, or after the `last` one, that none of some meetings stands for: up to a day, or so many. A body meets on them, whether or not somebody has planned to yet. */
export const daysLeft = (regular: Regular, meetings: readonly string[], { until, most = Infinity, ...from }: Parameters<typeof nextRegular>[1] & ({ until: string; most?: number } | { until?: string; most: number })): string[] => {
  const taken = new Set(standFor(meetings, regular).values())
  const left: string[] = []
  for (let day = nextRegular(regular, from)?.day; day && (until === undefined || day <= until) && left.length < most; day = nextRegular(regular, { ...from, last: day })?.day) if (!taken.has(day)) left.push(day)
  return left
}

/** How many calendar months it is from the month of one day to that of another. */
export const monthsApart = (from: string, to: string): number => monthOf(to) - monthOf(from)
/** The month of a day, some months on: `2027-03`. */
export const monthOn = (day: string, months = 0): string => {
  const at = monthOf(day) + months
  return `${Math.floor(at / 12)}-${two((at % 12) + 1)}`
}
/**
 * Whether there is no regular meeting for longer than a quarter: the next is
 * later than in the third calendar month after this one's (Robert's Rules,
 * 9:7). Whatever would go over to it does not then.
 */
export const isLongUntil = (day: string, next: string): boolean => monthsApart(day, next) > 3

/** The next day of the week from a day on, not before it. */
export const nextOn = (from: string, day: Day): string => addDays(from, (DAYS.indexOf(day) - DAYS.indexOf(weekdayOf(from)) + 7) % 7)

/** A day, and a time on it, as a message has a date: it says what the calendar and the clock say, and no other time zone comes into it. */
export const asDate = (day: string, time = '12:00'): { value: Date; timeZone: string } => ({ value: new Date(`${day}T${time}:00Z`), timeZone: 'UTC' })
/** A month, for its name: `2027-03`. */
export const asMonth = (month: string): { value: Date; timeZone: string } => asDate(`${month}-15`)
/** A day of the week, for its name. The week that starts on Monday, January 1, 2001. */
export const asWeekday = (day: Day): { value: Date; timeZone: string } => asDate(addDays('2001-01-01', DAYS.indexOf(day)))
