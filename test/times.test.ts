import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, instantAt, isDay, isInSeason, isLongUntil, isRegularDay, isTime, isTimeZone, monthOn, nameOfZone, nextOn, nextRegular, daysLeft, regularDaysIn, standFor, timeZoneIn, wallAt, weekdayOf, type Regular } from '@fairgarden/meetings/lib/times'
import { isCode, newCode } from '@fairgarden/meetings/lib/code'

/** Days and times where the organization is, whatever the clocks do meanwhile. */

const NEW_YORK = 'America/New_York'
const SECOND_TUESDAY: Regular = { often: 'monthly', week: 'second', day: 'tuesday', starts: '18:30' }

describe('a time on a clock there', () => {
  it('is an instant, in the winter and in the summer', () => {
    expect(instantAt({ day: '2027-01-12', time: '18:30' }, NEW_YORK).toISOString()).toBe('2027-01-12T23:30:00.000Z')
    expect(instantAt({ day: '2027-07-13', time: '18:30' }, NEW_YORK).toISOString()).toBe('2027-07-13T22:30:00.000Z')
    expect(instantAt({ day: '2027-07-13', time: '18:30' }, 'Asia/Kolkata').toISOString()).toBe('2027-07-13T13:00:00.000Z')
    expect(wallAt(new Date('2027-01-12T04:30:00Z'), NEW_YORK)).toEqual({ day: '2027-01-11', time: '23:30' })
  })

  it('on the day the clocks change is on the side it is on', () => {
    // At two in the morning of March 14 it is three, and of November 7 one.
    expect(instantAt({ day: '2027-03-14', time: '01:30' }, NEW_YORK).toISOString()).toBe('2027-03-14T06:30:00.000Z')
    expect(instantAt({ day: '2027-03-14', time: '18:30' }, NEW_YORK).toISOString()).toBe('2027-03-14T22:30:00.000Z')
    expect(instantAt({ day: '2027-11-07', time: '18:30' }, NEW_YORK).toISOString()).toBe('2027-11-07T23:30:00.000Z')
    // One that is left out is as much later, and one that comes twice is the first of the two.
    expect(instantAt({ day: '2027-03-14', time: '02:30' }, NEW_YORK).toISOString()).toBe('2027-03-14T07:30:00.000Z')
    expect(instantAt({ day: '2027-11-07', time: '01:30' }, NEW_YORK).toISOString()).toBe('2027-11-07T05:30:00.000Z')
  })

  it('stays what it says from one meeting to the next, though the clocks changed', () => {
    const [february, march] = ['2027-03-09', '2027-04-13'].map((day) => instantAt({ day, time: '18:30' }, NEW_YORK))
    expect([wallAt(february, NEW_YORK).time, wallAt(march, NEW_YORK).time]).toEqual(['18:30', '18:30'])
    expect((march.getTime() - february.getTime()) / 3_600_000).toBe(35 * 24 - 1)
  })

  it('is only one there is', () => {
    expect(['2027-02-29', '2027-13-01', '27-01-01', '', undefined].map(isDay)).toEqual([false, false, false, false, false])
    expect([isDay('2028-02-29'), isTime('00:00'), isTime('23:59'), isTime('24:00'), isTime('7:00')]).toEqual([true, true, true, false, false])
    expect([isTimeZone(NEW_YORK), isTimeZone('America/Nowhere'), isTimeZone('')]).toEqual([true, false, false])
  })
})

describe('a time zone', () => {
  it('is called what people call it', () => {
    expect([nameOfZone(NEW_YORK), nameOfZone('America/Indiana/Knox')]).toEqual(['New York (Eastern Time)', 'Knox (Central Time)'])
  })

  it('is the one that was picked, or typed', () => {
    expect(['New York (Eastern Time)', ' new  york ', 'America/New York', NEW_YORK, 'UTC'].map(timeZoneIn)).toEqual([NEW_YORK, NEW_YORK, NEW_YORK, NEW_YORK, 'UTC'])
    expect(['', 'Eastern Time', 'Mars/Crater', '(New York)'].map(timeZoneIn)).toEqual([undefined, undefined, undefined, undefined])
    // Every one in the list is the one it says.
    for (const zone of Intl.supportedValuesOf('timeZone')) expect(timeZoneIn(nameOfZone(zone))).toBe(zone)
  })

  it('is found by any name of its city, since browsers have the one or the other', () => {
    const [one, other] = [timeZoneIn('Kolkata (India Standard Time)'), timeZoneIn('Calcutta')]
    expect(one).toBeDefined()
    expect(one).toBe(other)
  })
})

describe('days', () => {
  it('are counted by the calendar', () => {
    expect([addDays('2027-03-13', 2), addDays('2027-01-01', -1), daysBetween('2027-03-01', '2027-04-01'), weekdayOf('2027-01-12')]).toEqual(['2027-03-15', '2026-12-31', 31, 'tuesday'])
    expect([nextOn('2027-01-12', 'tuesday'), nextOn('2027-01-13', 'tuesday')]).toEqual(['2027-01-12', '2027-01-19'])
  })
})

describe('the day somebody meets by itself', () => {
  it('is the first of a month, the fourth, or the last, whichever that is', () => {
    const the = (year: number, month: number, week: Regular['week'], day: Regular['day'] = 'tuesday') => regularDaysIn(year, month, { week, day })
    expect([the(2027, 1, 'first'), the(2027, 0, 'fourth')]).toEqual([['2027-02-02'], ['2027-01-26']])
    // The last is the fourth in one month, and the fifth in another; and can be the month's last day.
    expect([the(2027, 1, 'last'), the(2027, 2, 'last'), the(2027, 7, 'last')]).toEqual([['2027-02-23'], ['2027-03-30'], ['2027-08-31']])
    expect(the(2027, 12, 'last', 'monday')).toEqual(['2028-01-31'])
    expect([the(2027, 1, 'first-and-third'), the(2027, 1, 'second-and-fourth')]).toEqual([
      ['2027-02-02', '2027-02-16'],
      ['2027-02-09', '2027-02-23'],
    ])
    // Every week, there are four in one month and five in another, and none is of the month after.
    expect([the(2027, 1, null), the(2027, 2, null)]).toEqual([
      ['2027-02-02', '2027-02-09', '2027-02-16', '2027-02-23'],
      ['2027-03-02', '2027-03-09', '2027-03-16', '2027-03-23', '2027-03-30'],
    ])
  })

  it('is told from any other', () => {
    const is = (day: string, week: Regular['week']) => isRegularDay(day, { week, day: 'tuesday' })
    expect([is('2027-01-12', 'second'), is('2027-01-05', 'second'), is('2027-01-13', 'second')]).toEqual([true, false, false])
    expect([is('2027-01-19', 'first-and-third'), is('2027-01-12', 'first-and-third')]).toEqual([true, false])
    expect([is('2027-03-30', null), is('2027-03-31', null)]).toEqual([true, false])
  })

  it('is the next that has not begun', () => {
    const next = (now: string, last?: string) => nextRegular(SECOND_TUESDAY, { now: new Date(now), timeZone: NEW_YORK, ...(last ? { last } : {}) })
    expect(next('2027-01-01T12:00:00Z')).toEqual({ day: '2027-01-12', time: '18:30' })
    // An hour before it, it is still today; and after it, next month.
    expect(next('2027-01-12T22:30:00Z')).toEqual({ day: '2027-01-12', time: '18:30' })
    expect(next('2027-01-12T23:30:00Z')).toEqual({ day: '2027-02-09', time: '18:30' })
    // The one of this month is there already.
    expect(next('2027-01-01T12:00:00Z', '2027-01-12')).toEqual({ day: '2027-02-09', time: '18:30' })
    // One that was held on another day of the same month.
    expect(next('2027-01-06T12:00:00Z', '2027-01-05')).toEqual({ day: '2027-02-09', time: '18:30' })
  })

  const nextOf = (regular: Partial<Regular>, now: string, last?: string) => nextRegular({ ...SECOND_TUESDAY, ...regular }, { now: new Date(`${now}T12:00:00Z`), timeZone: NEW_YORK, ...(last ? { last } : {}) })?.day

  it('is in the months that the word means, whenever the last one was', () => {
    const next = (often: Regular['often'], now: string, last?: string) => nextOf({ often }, now, last)
    expect([next('every-two-months', '2027-01-20'), next('quarterly', '2027-01-20'), next('yearly', '2027-01-20')]).toEqual(['2027-03-09', '2027-04-13', '2028-01-11'])
    expect([next('every-two-months', '2027-01-01'), next('quarterly', '2026-11-20'), next('yearly', '2026-02-01')]).toEqual(['2027-01-12', '2027-01-12', '2027-01-12'])
    expect([next('every-two-months', '2027-01-01', '2027-01-12'), next('quarterly', '2027-01-01', '2027-01-12'), next('yearly', '2027-01-01', '2027-01-12')]).toEqual(['2027-03-09', '2027-04-13', '2028-01-11'])
    // January's was held a month late, and only that one is: the next is in April still.
    expect(next('quarterly', '2027-02-10', '2027-02-09')).toBe('2027-04-13')
    expect(next('every-two-months', '2027-02-10', '2027-02-09')).toBe('2027-03-09')
    expect(next('yearly', '2027-03-20', '2027-03-16')).toBe('2028-01-11')
    // As it is planned, before it is held.
    expect(next('quarterly', '2027-01-05', '2027-02-09')).toBe('2027-04-13')
    // The last was longer ago than that.
    expect(next('quarterly', '2027-01-20', '2026-04-14')).toBe('2027-04-13')
  })

  it('is every week, over the end of a month and of a year', () => {
    const next = (now: string, last?: string) => nextOf({ often: 'weekly', week: null }, now, last)
    expect([next('2027-01-26'), next('2027-01-27'), next('2026-12-30'), next('2027-03-31')]).toEqual(['2027-01-26', '2027-02-02', '2027-01-05', '2027-04-06'])
    // This week's is there already, and the one of the week after as well.
    expect([next('2026-12-28', '2026-12-29'), next('2026-12-28', '2027-01-05')]).toEqual(['2027-01-05', '2027-01-12'])
    // This week's is on Thursday this once: the next is on a Tuesday again.
    expect(next('2027-01-25', '2027-01-28')).toBe('2027-02-02')
  })

  it('is twice a month, over the end of one and of a year', () => {
    const [odd, even] = (['first-and-third', 'second-and-fourth'] as const).map((week) => (now: string, last?: string) => nextOf({ often: 'twice-a-month', week }, now, last))
    expect([odd('2027-01-01'), odd('2027-01-06'), odd('2027-01-20'), odd('2026-12-16')]).toEqual(['2027-01-05', '2027-01-19', '2027-02-02', '2027-01-05'])
    expect([even('2027-01-01'), even('2027-01-13'), even('2026-12-23')]).toEqual(['2027-01-12', '2027-01-26', '2027-01-12'])
    expect([odd('2027-01-01', '2027-01-05'), odd('2027-01-01', '2027-01-19'), even('2026-12-01', '2026-12-22')]).toEqual(['2027-01-19', '2027-02-02', '2027-01-12'])
    // The first was held a week late.
    expect(odd('2027-01-13', '2027-01-12')).toBe('2027-01-19')
  })

  it('is after one that was moved over the end of a month, or of half of one', () => {
    const last = { week: 'last', day: 'monday' } as const
    // April's was moved from the 26th by a week, and May has its own still.
    expect(nextOf(last, '2027-04-20', '2027-05-03')).toBe('2027-05-31')
    // The third Tuesday's was moved to the day before the half of the month is over.
    expect(nextOf({ often: 'twice-a-month', week: 'first-and-third' }, '2027-01-06', '2027-01-14')).toBe('2027-02-02')
    // Farther away than a week, it is one of the month that it is in.
    expect(nextOf(last, '2027-04-20', '2027-05-04')).toBe('2027-06-28')
  })

  it('is what a meeting stands for that was moved: the nearest, and each of them for one', () => {
    const stand = (days: readonly string[], regular: Partial<Regular> = {}) => [...standFor(days, { ...SECOND_TUESDAY, ...regular })].sort()
    const last = { week: 'last', day: 'monday' } as const
    expect(stand(['2027-05-03'], last)).toEqual([['2027-05-03', '2027-04-26']])
    expect(stand(['2027-05-03', '2027-05-31'], last)).toEqual([['2027-05-03', '2027-04-26'], ['2027-05-31', '2027-05-31']])
    // One more in the same month is for no other month.
    expect(stand(['2027-01-12', '2027-01-26'])).toEqual([['2027-01-12', '2027-01-12']])
    expect(stand(['2027-01-26'])).toEqual([['2027-01-26', '2027-01-12']])
    // What was held late in a quarter, or a year, is that one's.
    expect([stand(['2027-03-16'], { often: 'quarterly' }), stand(['2027-10-05'], { often: 'yearly' })]).toEqual([[['2027-03-16', '2027-01-12']], [['2027-10-05', '2027-01-12']]])
    expect(stand(['2027-04-06'], { often: 'quarterly' })).toEqual([['2027-04-06', '2027-04-13']])
    // A week is nobody else's: Saturday's is this Tuesday's, though the next one is nearer.
    expect(stand(['2027-01-16'], { often: 'weekly', week: null })).toEqual([['2027-01-16', '2027-01-12']])
    // In a month in which nobody meets it is for none.
    expect(stand(['2027-12-21'], { months: ['march', 'april'] })).toEqual([])
  })

  it('is left for as long as no meeting stands for it', () => {
    const left = (days: readonly string[], more: { until: string; last?: string } | { most: number }) => daysLeft(SECOND_TUESDAY, days, { now: new Date('2027-01-01T12:00:00Z'), timeZone: NEW_YORK, ...more })
    expect(left([], { until: '2027-04-13' })).toEqual(['2027-01-12', '2027-02-09', '2027-03-09', '2027-04-13'])
    expect(left(['2027-02-10', '2027-04-13'], { until: '2027-04-30' })).toEqual(['2027-01-12', '2027-03-09'])
    expect(left(['2027-02-10'], { most: 2 })).toEqual(['2027-01-12', '2027-03-09'])
    expect(left([], { until: '2027-03-31', last: '2027-01-12' })).toEqual(['2027-02-09', '2027-03-09'])
  })

  it('is in the months that are said, whatever the word means', () => {
    const season = { months: ['march', 'april', 'may', 'june', 'july', 'august', 'september', 'october'] } as const
    const next = (regular: Partial<Regular>, now: string, last?: string) => nextOf(regular, now, last)
    expect([next(season, '2027-09-20'), next(season, '2027-10-20', '2027-10-12'), next(season, '2027-12-01'), next(season, '2027-03-01')]).toEqual(['2027-10-12', '2028-03-14', '2028-03-14', '2027-03-09'])
    // One that was held in December is not March's.
    expect(next(season, '2027-12-20', '2027-12-14')).toBe('2028-03-14')
    // Over a winter, in the order they are said in.
    const winter = { months: ['october', 'november', 'december', 'january', 'february', 'march'] } as const
    expect([next(winter, '2027-12-20', '2027-12-14'), next(winter, '2027-03-20', '2027-03-09')]).toEqual(['2028-01-11', '2027-10-12'])
    const four = { often: 'every-two-months', months: ['march', 'may', 'july', 'september'] } as const
    expect([next(four, '2027-01-20'), next(four, '2027-03-20', '2027-03-09'), next(four, '2027-09-20', '2027-09-14')]).toEqual(['2027-03-09', '2027-05-11', '2028-03-14'])
    // Three of them that are not in a row; May's was held in June, and the next is September's.
    const three = { often: 'quarterly', months: ['march', 'june', 'september'] } as const
    expect([next(three, '2027-03-20', '2027-03-09'), next(three, '2027-07-07', '2027-07-06')]).toEqual(['2027-06-08', '2027-09-14'])
    expect([next({ often: 'weekly', week: null, ...season }, '2027-10-27', '2027-10-26'), next({ often: 'twice-a-month', week: 'first-and-third', ...season }, '2027-10-20', '2027-10-19')]).toEqual(['2028-03-07', '2028-03-07'])
    expect([isRegularDay('2027-12-14', { week: 'second', day: 'tuesday' }), isRegularDay('2027-12-14', { week: 'second', day: 'tuesday', ...season }), isInSeason('2027-12-14', season), isInSeason('2027-10-01', season), isInSeason('2027-12-14', {})]).toEqual([true, false, false, true, true])
  })

  it('is far off where it is later than in the third month after', () => {
    expect([isLongUntil('2027-10-11', '2028-01-31'), isLongUntil('2027-10-11', '2028-02-01'), isLongUntil('2027-10-31', '2028-03-13'), isLongUntil('2027-01-01', '2027-04-30')]).toEqual([false, true, true, false])
    expect([monthOn('2027-10-11', 5), monthOn('2027-10-11'), monthOn('2027-01-11', -1)]).toEqual(['2028-03', '2027-10', '2026-12'])
  })

  it('is a day alone where nothing says at what time, and not one that has begun', () => {
    const next = (now: string) => nextRegular({ ...SECOND_TUESDAY, starts: null }, { now: new Date(now), timeZone: NEW_YORK })
    expect(next('2027-01-11T12:00:00Z')).toEqual({ day: '2027-01-12', time: null })
    expect(next('2027-01-12T12:00:00Z')).toEqual({ day: '2027-02-09', time: null })
  })
})

describe('what a meeting goes by', () => {
  it('is six letters and numbers that nobody takes for another, one of them always a number', () => {
    const codes = Array.from({ length: 500 }, newCode)
    for (const code of codes) expect(code).toMatch(/^(?=.*\d)[a-hjkmnp-z2-9]{6}$/)
    expect(new Set(codes).size).toBe(500)
    expect([isCode(codes[0]), isCode('past'), isCode('policy'), isCode('abcdef'), isCode('K7M2QP')]).toEqual([true, false, false, false, false])
  })
})
