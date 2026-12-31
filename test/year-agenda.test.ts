import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, putBack, setAside, takeUp } from '@fairgarden/meetings/lib/agenda'
import type { BodyRef } from '@fairgarden/meetings/lib/bodies'
import { endedWith } from '@fairgarden/meetings/lib/carry-over'
import { itemInWords } from '@fairgarden/meetings/lib/in-words'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { addDays, asMonth, monthOn, MONTHS, wallAt } from '@fairgarden/meetings/lib/times'
import { cancelMeeting, missingIn, sendNotice, withoutCommittee, withoutWords } from '@fairgarden/meetings/lib/notices'
import { previousOf, scheduleMeeting, wholeMeeting, type Item } from '@fairgarden/meetings/lib/meetings'
import { changeWork, workWritten } from '@fairgarden/meetings/lib/referrals/working'
import { boxesOf, chosenIn, NONE, UNSAID } from '@fairgarden/meetings/lib/referrals/work-boxes'
import type { Who } from '@fairgarden/meetings/lib/rights'
import { monthsAheadOf } from '@fairgarden/meetings/lib/year/ahead'
import { bringYear, daysItWaitsFor } from '@fairgarden/meetings/lib/year/bringing'
import { couldApproveFor, couldBeSame, decideSame, handTo, takenOffAt } from '@fairgarden/meetings/lib/year/deciding'
import { byMeeting, dueWithoutMeeting, wordsToWrite } from '@fairgarden/meetings/lib/year/waiting'
import { TENANT } from './helpers/neighbors'
import { BLANK, useMeetings, ZONE } from './helpers/meeting'
import { ana, ben, dan, finn } from './helpers/people'
import { documents, mondayOf, monthOf, theGardensYear, wasHeld } from './helpers/season'
import { COMPOST_YEAR, EXECUTIVE_YEAR, MEETS, MEMBERS_YEAR } from './helpers/year'

/** What whoever keeps an agenda does with what the year brought, and what everybody reads of it. */

vi.mock('@fairgarden/meetings/lib/policy', async (load) => ({ ...(await load<object>()), askRules: async (...asked: Parameters<typeof import('./helpers/season').answer>) => (await import('./helpers/season')).answer(...asked) }))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob(), delete: async () => undefined }) }))

const { database, siteOf } = useMeetings()
beforeEach(() => {
  documents.year = theGardensYear
  documents['order-of-business'] = { terms: { order: ['Minutes', 'Reports', 'Unfinished business', 'New business'] } }
})

const schedule = (day: string, { body = 'membership', by = ben, kind = 'regular' }: { body?: BodyRef; by?: Who; kind?: 'regular' | 'annual' } = {}) =>
  scheduleMeeting(siteOf(), by, { body, kind, title: null, purpose: null, at: { day, time: '18:30' }, lasts: 60, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const itsItems = async (code: string): Promise<Item[]> => [...(await whole(code)).items].sort((one, other) => one.position - other.position)
const onIt = async (code: string) => (await itsItems(code)).filter(({ state }) => state === 'on')
const named = async (code: string, title: string) => (await itsItems(code)).find((one) => one.title === title)!
const ORDER = { mayOrder: null }
const says = async (item: Item) => itemInWords(item, { locale: 'en', timeZone: ZONE, dates: new Map(), names: new Map(), body: 'membership' })
/** The boxes of the work there is, each as it is; and what somebody made of some of them. */
const formWith = ({ work }: Item, changes: Record<string, string>) => {
  const form = new FormData()
  for (const { tasks } of work ?? [])
    for (const { id, title, due } of tasks) {
      const { what, when, month } = boxesOf(id) as Record<string, string>
      form.set(what, title)
      if (due && 'month' in due) form.set(month, chosenIn(due))
      if (due && 'day' in due) form.set(when, due.day)
    }
  for (const [name, value] of Object.entries(changes)) form.set(name, value)
  return form
}

describe('what somebody else asked for as well', () => {
  const both = async () => {
    documents.year = () => null
    const code = await schedule(mondayOf(4))
    const { id } = await addItem(siteOf(), code, ben, { ...BLANK, title: 'A planting day in the spring', motion: 'the spring planting be on April 24' })
    documents.year = theGardensYear
    await bringYear(siteOf(), 'membership')
    return { code, id }
  }
  it('is asked about, and one item once somebody says that it is the same', async () => {
    const { code, id } = await both()
    const [pair, ...more] = couldBeSame(await itsItems(code))
    expect([pair.brought.title, pair.other.id, more]).toEqual(['The spring planting', id, []])
    await decideSame(siteOf(), code, ben, pair.brought.id, true, ORDER)
    const those = await onIt(code)
    expect(those.map(({ title }) => title)).not.toContain('The spring planting')
    expect(those.find((one) => one.id === id)).toMatchObject({ motion: 'the spring planting be on April 24', year: { line: 'spring-planting', months: [monthOf(4)], policy: { title: 'The garden’s year' } } })
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    expect(couldBeSame(await itsItems(code))).toEqual([])
  })
  it('is two where they say so, and nobody asks again', async () => {
    const { code } = await both()
    const [{ brought }] = couldBeSame(await itsItems(code))
    await decideSame(siteOf(), code, ben, brought.id, false, ORDER)
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    expect(couldBeSame(await itsItems(code))).toEqual([])
    expect((await onIt(code)).map(({ title }) => title)).toEqual(expect.arrayContaining(['The spring planting', 'A planting day in the spring']))
  })
  it('is for whoever keeps the agenda to say', async () => {
    const { code } = await both()
    const [{ brought }] = couldBeSame(await itsItems(code))
    await expect(decideSame(siteOf(), code, finn, brought.id, true, ORDER)).rejects.toMatchObject({ why: 'not-yours' })
  })
})

describe('what is taken off', () => {
  it('is on the page of whoever prepares the next one, with why, and comes back if they put it back', async () => {
    const march = await schedule(mondayOf(3))
    const { id } = await named(march, 'The annual budget')
    await setAside(siteOf(), march, ben, id, 'The treasurer needs another month.', ORDER)
    const work = await named(march, 'Work for the Compost Committee')
    await setAside(siteOf(), march, ben, work.id, 'The shed is new.', ORDER)
    await wasHeld(database.pool, march)
    const april = await schedule(mondayOf(4))
    expect(takenOffAt(await previousOf(TENANT, (await whole(april)).meeting))).toEqual([
      expect.objectContaining({ title: 'The annual budget', why: 'The treasurer needs another month.' }),
      expect.objectContaining({ title: 'Ordering the plants', why: 'The shed is new.' }),
      expect.objectContaining({ title: 'Cleaning the shed', why: 'The shed is new.' }),
    ])
    // It is not brought again by itself, neither there nor here.
    expect((await onIt(april)).map(({ title }) => title)).not.toContain('The annual budget')
  })
  it('can be put back as long as the agenda is open', async () => {
    const code = await schedule(mondayOf(3))
    const { id } = await named(code, 'The annual budget')
    await setAside(siteOf(), code, ben, id, null, ORDER)
    await putBack(siteOf(), code, ben, id, ORDER)
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    expect((await onIt(code)).filter(({ title }) => title === 'The annual budget')).toHaveLength(1)
  })
})

describe('work for committees by the year', () => {
  const october = async () => {
    const code = await schedule(mondayOf(10))
    return { code, work: (await onIt(code)).find(({ work }) => work)! }
  }
  const saved = async (code: string, item: Item, changes: Record<string, string>) => {
    const { work, off, wrong } = workWritten(formWith(item, changes), item.work!)
    expect(wrong).toEqual({})
    await changeWork(siteOf(), code, ben, item, work, 'en', { off })
    return (await itsItems(code)).find(({ id }) => id === item.id)!
  }
  const taskOf = ({ work }: Item, title: string) => work!.flatMap(({ tasks }) => tasks).find((one) => one.title === title)!

  it('is explained, and read by whose it is', async () => {
    const { work } = await october()
    const { parts, notes, policies } = await says(work)
    expect(parts.map(({ name, lines }) => [name, lines.map(({ says: line }) => line)])).toEqual([
      ['Compost Committee', ['Bringing the potted plants in, in November', 'Cleaning the shed roof, in December', 'Raking the leaves, in January', 'Trimming back the grapevines, in February', 'Ordering the plants, in March']],
      ['Tool Committee', ['Putting up the decorations, in November']],
    ])
    expect(notes).toEqual(['If nobody objects, this goes on the agendas of these committees.'])
    expect(policies.map(({ title }) => title)).toEqual(['The garden’s year'])
  })
  it('goes to another committee, off, and to a month of its own, one thing at a time', async () => {
    const { code, work } = await october()
    const [leaves, roof, vines] = ['Raking the leaves', 'Cleaning the shed roof', 'Trimming back the grapevines'].map((title) => boxesOf(taskOf(work, title).id) as Record<string, string>)
    const now = await saved(code, work, { [leaves.to]: 'Tool Committee', [roof.to]: NONE, [roof.why]: 'It is new.', [vines.month]: monthOf(3, 1) })
    expect(now.work!.map(({ committee, tasks }) => [committee, tasks.map(({ title }) => title)])).toEqual([
      ['Compost Committee', ['Bringing the potted plants in', 'Trimming back the grapevines', 'Ordering the plants']],
      // Whoever it is given to does it in its month, after what comes before.
      ['Tool Committee', ['Putting up the decorations', 'Raking the leaves']],
    ])
    expect(now.year!.off).toEqual([expect.objectContaining({ title: 'Cleaning the shed roof', why: 'It is new.', line: 'roof' })])
    // The documents still have all three as they were: nothing of it comes back.
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    await wasHeld(database.pool, code)
    expect(takenOffAt(await previousOf(TENANT, (await whole(await schedule(mondayOf(3, 1)))).meeting))).toEqual([expect.objectContaining({ title: 'Cleaning the shed roof', why: 'It is new.' })])
  })
  it('is one thing where it is for several months, and stays as somebody has it who changed them', async () => {
    const snow = [{ ...MEMBERS_YEAR.find(({ id }) => id === 'leaves')!, routine: 'snow', id: 'snow', title: 'Clearing the snow', months: ['january', 'february'] }]
    documents.year = () => ({ terms: { business: snow } })
    const { code, work } = await october()
    expect((await says(work)).parts.map(({ lines }) => lines.map(({ says: line }) => line))).toEqual([['Clearing the snow, in January and February']])
    const { month } = boxesOf(taskOf(work, 'Clearing the snow').id)
    // Nothing was changed in the form: the box has both of them.
    expect(taskOf(await saved(code, work, {}), 'Clearing the snow').due).toEqual({ month: monthOf(2, 1), also: [monthOf(1, 1)] })
    expect(taskOf(await saved(code, work, { [month]: monthOf(1, 1) }), 'Clearing the snow').due).toEqual({ month: monthOf(1, 1) })
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
  })
  it('is asked about where no committee is named for it, and holds nothing up', async () => {
    documents.year = () => ({ terms: { business: MEMBERS_YEAR.filter(({ id }) => id !== 'plant-order').map((one) => ('to' in one && one.id === 'shed' ? { ...one, to: undefined } : one)) } })
    const code = await schedule(mondayOf(3))
    const all = await whole(code)
    expect(withoutCommittee(all.items).map(({ title }) => title)).toEqual(['Cleaning the shed'])
    expect(missingIn(all)).toContain('whose')
    const item = all.items.find(({ work }) => work)!
    expect((await says(item)).parts).toMatchObject([{ name: 'No committee yet' }])
    const { to } = boxesOf(item.work![0].tasks[0].id) as Record<string, string>
    expect((await saved(code, item, { [to]: UNSAID })).work).toMatchObject([{ committee: '' }])
    expect((await saved(code, item, { [to]: 'Tool Committee' })).work).toMatchObject([{ committee: 'Tool Committee', tasks: [{ title: 'Cleaning the shed' }] }])
  })
})

describe('a motion that nobody has written yet', () => {
  it('says so everywhere, and the notice goes all the same', async () => {
    const code = await schedule(mondayOf(4))
    const all = await whole(code)
    expect(withoutWords(all.items).map(({ title }) => title)).toEqual(['The spring planting', 'The spring projects'])
    expect(missingIn(all)).toContain('words')
    expect(await says(await named(code, 'The spring projects'))).toMatchObject({ from: 'Brought by the Tool Committee', notes: ['What there is to vote on is still to be added.'] })
    await sendNotice(siteOf(), code, ben)
    expect(missingIn(await whole(code))).not.toContain('words')
    expect((await says(await named(code, 'The spring projects'))).notes).not.toContain('What there is to vote on is still to be added.')
  })
  it('is on the first page of whoever brings it from when they are told, and on nobody else’s', async () => {
    const code = await schedule(mondayOf(4))
    expect(await wordsToWrite(TENANT, dan, ZONE)).toEqual([])
    await database.pool.query(`update meetings_items set year = jsonb_set(year, '{askedAt}', '"2026-01-01T09:00:00.000Z"') where year ? 'askedAt'`)
    expect((await wordsToWrite(TENANT, dan, ZONE)).map(({ item, meeting }) => [item.title, meeting.code])).toEqual([['The spring projects', code]])
    expect(await wordsToWrite(TENANT, finn, ZONE)).toEqual([])
    await sendNotice(siteOf(), code, ben)
    expect(await wordsToWrite(TENANT, dan, ZONE)).toEqual([])
  })
})

describe('the notice', () => {
  const sent = async (code: string) => (await written(siteOf(), await whole(code), 'notice')).text.replace(/\s+/g, ' ')
  it('has the work of each committee, and where it is written', async () => {
    const text = await sent(await schedule(mondayOf(10)))
    expect(text).toContain('Work for the committees')
    expect(text).toContain('Raking the leaves, in January; ')
    expect(text).toMatch(/Tool Committee: Putting up the decorations, in November/)
    expect(text).toContain('From “The garden’s year”')
  })
  it('has what nobody has written yet as something to talk about', async () => {
    const text = await sent(await schedule(mondayOf(4)))
    expect(text).toContain('The spring projects')
    expect(text).not.toContain('still to be added')
  })
})

describe('what was not reached before a long time without a meeting', () => {
  it('ended there, and is put on the next agenda by whoever keeps it', async () => {
    const october = await schedule(mondayOf(10))
    const { id } = await addItem(siteOf(), october, ben, { ...BLANK, title: 'The gate', motion: 'the gate be painted.' })
    await wasHeld(database.pool, october)
    await database.pool.query("update meetings_items set outcome = 'unreached' where id = $1", [id])
    const march = await schedule(mondayOf(3, 1))
    expect((await itsItems(march)).map(({ title }) => title)).not.toContain('The gate')
    const last = await previousOf(TENANT, (await whole(march)).meeting)
    expect(endedWith(last, mondayOf(3, 1)).map(({ title }) => title)).toContain('The gate')
    await takeUp(siteOf(), march, ben, id, ORDER)
    await takeUp(siteOf(), march, ben, id, ORDER)
    expect((await onIt(march)).filter(({ title }) => title === 'The gate')).toMatchObject([{ motion: 'the gate be painted.', fromItem: id, outcome: null }])
  })
})

describe('a meeting that is planned long ahead', () => {
  const HANDED = 'The minutes of this meeting'
  const titles = async (code: string) => (await onIt(code)).map(({ title }) => title)
  it('leaves the ones before it as they are: their next meeting is on the next regular day, planned or not', async () => {
    const [march, october] = [await schedule(mondayOf(3)), await schedule(mondayOf(10), { kind: 'annual' })]
    await bringYear(siteOf(), 'membership')
    // Its minutes wait for April, and October's for nobody before the spring.
    expect(await titles(march)).not.toContain(HANDED)
    expect(await titles(october)).toContain(HANDED)
    const april = await schedule(mondayOf(4))
    await bringYear(siteOf(), 'membership')
    expect(await titles(april)).not.toContain(HANDED)
  })
  it('has others approve the minutes of one where all are called off that would have come soon after it', async () => {
    const march = await schedule(mondayOf(3))
    for (const month of [4, 5, 6]) await cancelMeeting(siteOf(), await schedule(mondayOf(month)), ben, null)
    await schedule(mondayOf(10), { kind: 'annual' })
    await bringYear(siteOf(), 'membership')
    expect(await titles(march)).toContain(HANDED)
  })
  it('says which days its agenda waits for, as long as something of it is due on those', async () => {
    const waits = async (code: string) => daysItWaitsFor(siteOf(), (await whole(code)).meeting)
    await schedule(mondayOf(3))
    const october = await schedule(mondayOf(10), { kind: 'annual' })
    await bringYear(siteOf(), 'membership')
    expect(await titles(october)).toContain('The spring planting')
    expect(await waits(october)).toEqual([4, 5, 6, 7, 8, 9].map((month) => mondayOf(month)))
    const april = await schedule(mondayOf(4))
    await bringYear(siteOf(), 'membership')
    expect([await titles(april), await titles(october)]).toEqual([expect.arrayContaining(['The spring planting']), expect.not.arrayContaining(['The spring planting'])])
    expect([await waits(april), (await waits(october))[0]]).toEqual([[], mondayOf(5)])
    for (const month of [5, 6, 7, 8, 9]) await schedule(mondayOf(month))
    await bringYear(siteOf(), 'membership')
    expect(await waits(october)).toEqual([])
  })
  it('waits for none where nothing of the year is due by then', async () => {
    documents.year = () => ({ terms: { business: [] } })
    const october = await schedule(mondayOf(10), { kind: 'annual' })
    expect(await daysItWaitsFor(siteOf(), (await whole(october)).meeting)).toEqual([])
  })
})

describe('minutes that others approve', () => {
  /** The last meeting before the winter is over, and the members said that the executive committee approves its minutes. */
  const handed = async ({ isAdopted = true } = {}) => {
    const october = await schedule(mondayOf(10))
    await wasHeld(database.pool, october)
    await database.pool.query("update meetings_items set outcome = $2 where meeting = $1 and year->>'as' = 'minutes'", [october, isAdopted ? 'adopted' : 'lost'])
    return october
  }
  const minutesAt = async (code: string) => (await itsItems(code)).filter(({ kind }) => kind === 'minutes').map(({ minutesOf, state }) => [minutesOf, state])
  it('are on the agenda of their next meeting, and not on the members’', async () => {
    const october = await handed()
    const march = await schedule(mondayOf(3, 1))
    expect(await minutesAt(march)).toEqual([[october, 'on']])
    const theirs = await schedule(mondayOf(1, 1), { body: 'executive' })
    expect(await minutesAt(theirs)).toEqual([[october, 'on']])
    expect(await minutesAt(march)).toEqual([[october, 'aside']])
    // One that is put before that has them instead.
    const sooner = await schedule(mondayOf(11), { body: 'executive' })
    expect([await minutesAt(sooner), await minutesAt(theirs), await minutesAt(march)]).toEqual([[[october, 'on']], [[october, 'aside']], [[october, 'aside']]])
    await cancelMeeting(siteOf(), sooner, ben, null)
    expect((await minutesAt(theirs)).filter(([, state]) => state === 'on')).toEqual([[october, 'on']])
    await cancelMeeting(siteOf(), theirs, ben, null)
    expect(await minutesAt(march)).toEqual([[october, 'on']])
  })
  it('are on no agenda once they are approved, nor on that of one that is scheduled later', async () => {
    const october = await handed()
    const theirs = await schedule(mondayOf(1, 1), { body: 'executive' })
    await wasHeld(database.pool, theirs, { outcome: 'adopted' })
    await database.pool.query('insert into meetings_minutes (tenant, meeting, approved_at, approved_by) values ($1, $2, now(), $3)', [TENANT, october, theirs])
    expect(await minutesAt(await schedule(mondayOf(3, 1)))).toEqual([])
    expect(await minutesAt(await schedule(mondayOf(2, 1), { body: 'executive' }))).toEqual([[theirs, 'on']])
  })
  it('stay the members’ own where they voted it down', async () => {
    const october = await handed({ isAdopted: false })
    expect(await minutesAt(await schedule(mondayOf(1, 1), { body: 'executive' }))).toEqual([])
    expect(await minutesAt(await schedule(mondayOf(3, 1)))).toEqual([[october, 'on']])
  })
  it('can be for a committee instead, as whoever keeps the agenda has it', async () => {
    const october = await schedule(mondayOf(10))
    const item = await named(october, 'The minutes of this meeting')
    const those = await couldApproveFor(siteOf(), { body: 'membership' }, { ref: item.year!.to })
    expect(those.map(({ ref }) => ref)).toEqual(['executive', 'committee:tool', 'committee:compost'])
    await handTo(siteOf(), october, ben, item.id, those[1], 'en')
    expect(await bringYear(siteOf(), 'membership')).toBe(false)
    expect(await named(october, 'The minutes of this meeting')).toMatchObject({ motion: 'the Tool Committee approve the minutes of this meeting', year: { to: 'committee:tool' } })
    await wasHeld(database.pool, october, { outcome: 'adopted' })
    expect(await minutesAt(await schedule(mondayOf(1, 1), { body: 'committee:tool', by: dan }))).toEqual([[october, 'on']])
  })
})

describe('the year ahead', () => {
  const bodies = [{ ref: 'membership', name: null }, { ref: 'executive', name: null }, { ref: 'committee:compost', name: 'Compost Committee' }] as const
  const now = new Date()
  /** Which of the months to come one is, by its number. */
  const thisMonth = asMonth(now.toLocaleDateString('en-CA', { timeZone: ZONE }).slice(0, 7)).value.toISOString().slice(0, 7)
  it('has each regular day, planned or not, with what comes before it, and nothing twice', async () => {
    const months = await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)
    expect(months).toHaveLength(12)
    expect(months[0].month).toBe(thisMonth)
    const members = months.flatMap(({ meetings }) => meetings).filter(({ body, day }) => body === 'membership' && day)
    // Eight months of a season, whichever month this is.
    expect(members.length).toBeGreaterThanOrEqual(7)
    expect(members.every(({ planned }) => planned === null)).toBe(true)
    const lines = members.flatMap((one) => one.lines.map(({ title, by }) => `${title} ${by ?? ''}`.trim()))
    // Their day of this month may be over, and there is no other in the year.
    const isAhead = (month: string) => !thisMonth.endsWith(month)
    const yearly = [['04', 'The spring projects the Tool Committee'], ['09', 'Nominations for the officers'], ['10', 'The election of the officers']].flatMap(([month, line]) => (isAhead(month) ? [line] : []))
    expect(lines).toEqual(expect.arrayContaining(yearly))
    expect(lines.filter((one) => one.startsWith('The spring projects')).length).toBeLessThanOrEqual(1)
    const work = members.flatMap((one) => one.work.flatMap((part) => part.lines.map(({ says: line }) => `${part.name}: ${line}`)))
    if (isAhead('10')) expect(work).toContain('Compost Committee: Raking the leaves, in January')
    // What is for a March is with the first meeting that there is, and for the March after it with the last before the winter.
    const isOnceAYear = (one: string) => !one.endsWith('in March')
    expect(new Set(work.filter(isOnceAYear)).size).toBe(work.filter(isOnceAYear).length)
  })
  it('has the days before one that is planned long ahead, and what comes before each of those stays there', async () => {
    const theirs = async () => (await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)).flatMap(({ meetings }) => meetings).filter(({ body, day }) => body === 'membership' && day)
    const before = await theirs()
    const [soon, yearly] = [before[0].day!, before.at(-1)!.day!]
    await schedule(soon)
    // The yearly one has its day as soon as anybody knows it.
    await schedule(yearly, { kind: 'annual' })
    await bringYear(siteOf(), 'membership')
    const planned = await theirs()
    expect(planned.map(({ day, planned }) => [day, planned !== null])).toEqual(before.map(({ day }) => [day, day === soon || day === yearly]))
    expect(planned.map(({ lines }) => lines.map(({ title }) => title))).toEqual(before.map(({ lines }) => lines.map(({ title }) => title)))
  })
  it('has no day to plan again on which a meeting was called off, and what was due there is at the next', async () => {
    const theirs = async () => (await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)).flatMap(({ meetings }) => meetings).filter(({ body, day }) => body === 'membership' && day)
    const [first, second, third] = (await theirs()).map(({ day }) => day!)
    const code = await schedule(second)
    await schedule(third)
    await cancelMeeting(siteOf(), code, ben, null)
    expect((await theirs()).slice(0, 2).map(({ day }) => day)).toEqual([first, third])
  })
  it('has the day that a meeting was moved from as planned, and the next month’s for somebody to plan', async () => {
    documents['when-the-members-meet'] = { terms: { ...MEETS, week: 'last', months: undefined } }
    const theirs = async () => (await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)).flatMap(({ meetings }) => meetings).filter(({ body, day }) => body === 'membership' && day).map(({ day, planned }) => [day!, planned !== null] as const)
    const before = (await theirs()).map(([day]) => day)
    // One that a week later is in the month after.
    const at = before.findIndex((day, nth) => nth > 0 && addDays(day, 7).slice(0, 7) !== day.slice(0, 7))
    const later = addDays(before[at], 7)
    await schedule(later)
    expect((await theirs()).slice(at - 1, at + 2)).toEqual([[before[at - 1], false], [later, true], [before[at + 1], false]])
    delete documents['when-the-members-meet']
  })
  it('has what is due while nobody plans to meet under its month', async () => {
    const months = await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)
    const without = months.flatMap(({ month, meetings }) => meetings.filter(({ day }) => day === null).map(({ body, lines }) => [month.slice(5), body, lines.map(({ title }) => title)]))
    expect(without).toEqual(expect.arrayContaining([['11', 'executive', ['The treasurer’s report']], ['02', 'executive', ['The treasurer’s report']], ['03', 'committee:compost', ['Asking for the hydrant permit']]]))
    // The next month of theirs that is not this one, whose day may be over.
    const is = Number(thisMonth.slice(5))
    const month = is === 2 ? 11 : 2
    const theirs = await schedule(mondayOf(month, month > is ? -1 : 0), { body: 'executive', by: ana })
    const after = await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)
    const its = after.flatMap(({ meetings }) => meetings).filter(({ planned }) => planned?.code === theirs)
    expect(its).toMatchObject([{ lines: [{ title: 'The treasurer’s report', by: 'the treasurer' }] }])
    expect(after.flatMap(({ month, meetings }) => meetings.filter(({ day, body }) => day === null && body === 'executive').map(() => month.slice(5)))).not.toContain(String(month).padStart(2, '0'))
  })
  it('is their meetings alone where the documents have nothing for them', async () => {
    documents.year = () => null
    const months = await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)
    expect(months.flatMap(({ meetings }) => meetings).every(({ body, lines, work }) => body === 'membership' && lines.length + work.length === 0)).toBe(true)
    documents.year = () => undefined
    expect((await monthsAheadOf(siteOf(), [...bodies], 'en', ZONE)).flatMap(({ meetings }) => meetings)).toEqual([])
  })
})

describe('what is due and nobody plans to meet for', () => {
  const monthIn = (add: number) => MONTHS[Number(monthOn(wallAt(new Date(), ZONE).day, add).slice(5)) - 1]
  const due = (add: number[]) => (body: unknown) => {
    const months = add.map(monthIn)
    return { terms: { business: body === 'executive' ? [{ ...EXECUTIVE_YEAR[0], months }] : body === 'committee:tool' ? [{ ...COMPOST_YEAR[0], to: 'committee:tool', months }] : [] } }
  }
  const already = async () => {
    const code = await schedule(mondayOf(6))
    await database.pool.query("update meetings_meetings set starts_at = now() - interval '1 year', ends_at = now() - interval '1 year' + interval '1 hour', state = 'adjourned', started_at = now() - interval '1 year', adjourned_at = now() - interval '1 year' where code = $1", [code])
  }
  it('is on the first page of whoever heads those whose it is, with its month, until they plan to', async () => {
    documents.year = due([0])
    expect(await dueWithoutMeeting(siteOf(), ana, ZONE)).toEqual([])
    await already()
    expect(await dueWithoutMeeting(siteOf(), ana, ZONE)).toMatchObject([{ body: 'executive', isLate: false, isToDo: false, titles: ['The treasurer’s report'] }])
    expect(await dueWithoutMeeting(siteOf(), finn, ZONE)).toEqual([])
    expect(await dueWithoutMeeting(siteOf(), ben, ZONE)).toEqual([])
  })
  it('stays once the month went by, and says so', async () => {
    documents.year = due([-1])
    await already()
    expect(await dueWithoutMeeting(siteOf(), ana, ZONE)).toMatchObject([{ isLate: true, titles: ['The treasurer’s report'] }])
    documents.year = due([-5])
    expect(await dueWithoutMeeting(siteOf(), ana, ZONE)).toEqual([])
  })
  it('is one thing to see to for all that one meeting does, and what committees do by themselves is each its own', async () => {
    documents.year = due([-1, 0, 1])
    await already()
    const those = byMeeting([...(await dueWithoutMeeting(siteOf(), ana, ZONE)), ...(await dueWithoutMeeting(siteOf(), dan, ZONE))])
    expect(those.map((row) => row.map(({ body, isLate }) => [body, isLate]))).toEqual([[['executive', true], ['executive', false], ['executive', false]], [['committee:tool', false]], [['committee:tool', false]]])
  })
  it('is what a committee does by itself, where it has no regular day', async () => {
    documents.year = due([1])
    await already()
    expect(await dueWithoutMeeting(siteOf(), dan, ZONE)).toMatchObject([{ body: 'committee:tool', bodyName: 'Tool Committee', isToDo: true, titles: ['Asking for the hydrant permit'] }])
  })
})
