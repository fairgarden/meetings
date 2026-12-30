import { describe, expect, it } from 'vitest'
import type { Due, Task } from '@fairgarden/meetings/lib/kinds'
import { inMonths, inOrder, monthsOf, onceEach } from '@fairgarden/meetings/lib/referrals/in-order'
import { taskInWords, workMoved } from '@fairgarden/meetings/lib/referrals/in-words'
import { chosenIn, monthsFor, monthsIn } from '@fairgarden/meetings/lib/referrals/work-boxes'

/** In which order there is something to do, and in which months. */

const task = (title: string, due: Due | null, more: Partial<Task> = {}): Task => ({ id: `${title}/${JSON.stringify(due)}`, title, due, ...more })
const snow = (...months: string[]) => task('Clearing the snow', inMonths(months))
const says = (due: Due | null) => taskInWords({ title: 'clearing the snow', due }, 'en')

describe('what comes first', () => {
  it('is first, also over the end of a year; a day comes before the rest of its month, and what has no time is last', () => {
    const those = [task('No time', null), snow('2027-01', '2027-02'), task('December', { month: '2026-12' }), task('A day', { day: '2027-01-20' }), task('November', { month: '2026-11' })]
    expect(inOrder(those).map(({ title }) => title)).toEqual(['November', 'December', 'A day', 'Clearing the snow', 'No time'])
  })
})

describe('the same in several months', () => {
  it('is there once, however it was written down', () => {
    const [one, other, ...more] = onceEach([snow('2027-01'), task('Raking', { month: '2027-01' }), task('clearing the snow.', { month: '2027-02' })])
    expect([one, other.title, more]).toEqual([{ ...snow('2027-01'), due: { month: '2027-02', also: ['2027-01'] } }, 'Raking', []])
  })
  it('is two where one is by a day, or by the documents', () => {
    const byDay = task('Clearing the snow', { day: '2027-02-03' })
    const byYear = task('Clearing the snow', { month: '2027-02' }, { year: { routine: 'snow', line: 'snow', months: ['2027-02'], said: { title: 'Clearing the snow', committee: '' } } })
    expect(onceEach([snow('2027-01'), byDay])).toHaveLength(2)
    expect(onceEach([snow('2027-01'), byYear])).toHaveLength(2)
  })
  it('is in the months it is done in, each of them once', () => {
    expect([inMonths([]), inMonths(['2027-01']), inMonths(['2027-02', '2027-01', '2027-02'])]).toEqual([null, { month: '2027-01' }, { month: '2027-02', also: ['2027-01'] }])
    expect([monthsOf(null), monthsOf({ day: '2027-01-20' }), monthsOf({ month: '2027-02', also: ['2027-01'] })]).toEqual([[], [], ['2027-01', '2027-02']])
  })
  it('is one of the months to choose from, beside each by itself', () => {
    const both = snow('2027-01', '2027-02').due
    expect(monthsIn(chosenIn(both))).toEqual(['2027-01', '2027-02'])
    expect(monthsFor('2026-10-12', both).filter((one) => one.startsWith('2027-0')).slice(0, 3)).toEqual(['2027-01', '2027-01,2027-02', '2027-02'])
    expect(monthsFor('2026-10-12', snow('2027-01').due)).toHaveLength(13)
  })
  it('is said in one sentence', async () => {
    expect(await Promise.all([says({ month: '2027-01' }), says(inMonths(['2027-01', '2027-02'])), says(inMonths(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03'])), says(inMonths(['2026-11', '2027-01', '2027-02'])), says(null)])).toEqual([
      'Clearing the snow, in January',
      'Clearing the snow, in January and February',
      'Clearing the snow, from November to March',
      'Clearing the snow, in November, January, and February',
      'Clearing the snow',
    ])
    expect(await workMoved([{ committee: 'Tool Committee', tasks: [snow('2027-01', '2027-02')] }], (one) => `the ${one}`, 'en')).toBe('the following be referred to the Tool Committee: clearing the snow (in January and February).')
  })
})
