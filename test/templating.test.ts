import { beforeAll, describe, expect, it, vi } from 'vitest'
import { choose } from '@fairgarden/meetings/lib/decisions/carrying'
import { beginningFrom } from '@fairgarden/meetings/lib/decisions/beginning'
import type { ServiceAction, Setting, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { closeTo, templateFrom, tiesFrom, type Names } from '@fairgarden/meetings/lib/decisions/templating'
import type { Site } from '@fairgarden/meetings/lib/site'
import type { Template } from '@fairgarden/meetings/lib/templates'
import { useMeetings } from './helpers/meeting'
import { ben } from './helpers/people'

/** From a motion in somebody's own words to a template, and back. */

const { siteOf, begun, counted, overAndSent } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined }) }))

const DUES: Setting = { name: 'dues/amount', title: 'Dues', label: 'How much are the dues for a year?', type: 'money', value: 25, bylaws: false }
const WORK: Setting = { name: 'work-days/how-many', title: 'Work days', label: 'How many work days does a member come to in a year?', type: 'number', value: 3, bylaws: false }
const HOLD: ServiceAction = { service: 'members', id: 'put-on-hold', title: 'Suspend a membership', undo: true, asks: [{ name: 'member', kind: 'person', title: 'Who' }, { name: 'because', kind: 'words', title: 'Why' }, { name: 'until', kind: 'date', title: 'Until', optional: true }] } as ServiceAction
const NAMES: Names = { money: 'amount', number: 'number', date: 'day', person: 'person', committee: 'committee' }
const known = { people: [{ account: 'finn', name: 'Finn L.' }, { account: 'eva', name: 'Eva S.' }], committees: [{ id: 'tool', name: 'Tool Committee' }], positions: [], locale: 'en' } as never

const one = (name: string, motion: string, changes: Tie[], more: Partial<Template> = {}) => ({ name, motion, changes, isOffered: true, ...more })
const dues = one('Change the dues', 'the annual dues be [amount].', [{ what: 'setting', setting: DUES, value: { blank: 'amount' } }])
const suspend = one('Suspend a membership', 'the membership of [who] be suspended until [day].', [{ what: 'service', action: HOLD, values: { member: { blank: 'who' }, until: { blank: 'day' } } }])
const thanks = one('Say thank you', 'the organization thank [whom].', [])

describe('a template that comes close', () => {
  const all = [suspend, dues, thanks]
  it('is one that says nearly the same, the closest first', () => {
    expect(closeTo('the dues be $30 a year from March 1.', all, 'en')).toEqual([dues])
    expect(closeTo('Finn L.’s membership be suspended for a month.', all, 'en')).toEqual([suspend])
    expect(closeTo('the annual dues of whoever is suspended be $5.', all, 'en')).toEqual([dues, suspend])
  })
  it('is none that has nothing to do with it, that nobody is offered, or that says nothing of what is to come of it', () => {
    expect(closeTo('the organization thank the library.', all, 'en')).toEqual([])
    expect(closeTo('the annual dues be $30.', [{ ...dues, isOffered: false }], 'en')).toEqual([])
    expect(closeTo('', all, 'en')).toEqual([])
  })
  it('is filled in with what the motion has once, and with nothing that it might mean', async () => {
    expect(await tiesFrom(dues.changes, 'the dues be $30 a year from March 1.', known)).toEqual([{ what: 'setting', setting: DUES, value: { is: 30, says: '$30' } }])
    // Which of the two it is, somebody has to say.
    expect(await tiesFrom(dues.changes, 'the dues go from $25 to $30.', known)).toEqual([])
    expect(await tiesFrom(suspend.changes, 'Finn L.’s membership be suspended until June 1.', known)).toEqual([{ what: 'service', action: HOLD, values: { member: { is: 'finn', says: 'Finn L.' } } }])
    expect(await tiesFrom(suspend.changes, 'as Eva S. asked, Finn L.’s membership be suspended.', known)).toEqual([{ what: 'service', action: HOLD, values: {} }])
  })
})

describe('a template of what was made of a motion', () => {
  it('has a blank where that motion had a value, and what came of it goes by that', () => {
    expect(templateFrom('The dues', 'the dues be $30 a year from March 1.', [{ what: 'setting', setting: DUES, value: { is: 30, says: '$30' }, begins: { is: '2027-03-01', says: 'Monday, March 1, 2027' } }], NAMES, 'en')).toEqual({
      name: 'The dues',
      motion: 'the dues be [amount] a year from [day].',
      blanks: [{ name: 'amount', kind: 'money', canWait: false }, { name: 'day', kind: 'date', canWait: false }],
      document: null,
      changes: [{ what: 'setting', setting: DUES, value: { blank: 'amount' }, begins: { blank: 'day' } }],
    })
    expect(templateFrom('Work days', 'every member come to 4 work days, and not 3.', [{ what: 'setting', setting: WORK, value: { is: 4, says: '4' } }], NAMES, 'en')).toMatchObject({ motion: 'every member come to [number] work days, and not 3.', changes: [{ value: { blank: 'number' } }] })
  })
  it('leaves for each motion whom it is about and until when, and keeps what the words don’t have otherwise', () => {
    const values = { member: { is: 'finn', says: 'Finn L.' }, because: { is: 'As agreed.', says: 'As agreed.' }, until: { is: '2027-06-01', says: 'Tuesday, June 1, 2027' } }
    const before: Tie[] = [{ what: 'service', action: HOLD, values }]
    expect(templateFrom('On hold', 'Finn L.’s membership be suspended.', before, NAMES, 'en')).toMatchObject({ motion: '[person]’s membership be suspended.', changes: [{ values: { member: { blank: 'person' }, because: { is: 'As agreed.' } } }] })
    expect(templateFrom('On hold', 'one membership be suspended.', before, NAMES, 'en').changes).toEqual([{ what: 'service', action: HOLD, values: { because: values.because } }])
    // The dues are the same for the next as long as nobody says that they are not.
    expect(templateFrom('Dues', 'the dues go up.', [{ what: 'setting', setting: DUES, value: { is: 30, says: '$30' } }], NAMES, 'en')).toMatchObject({ motion: 'the dues go up.', blanks: [], changes: [{ value: { is: 30 } }] })
    // Where another amount was chosen than the only one in the words, it is the words that the next one says it in.
    expect(templateFrom('Dues', 'the dues be $30.', [{ what: 'setting', setting: DUES, value: { is: 35, says: '$35' } }], NAMES, 'en')).toMatchObject({ motion: 'the dues be [amount].', changes: [{ value: { blank: 'amount' } }] })
  })
  it('has somebody write the policy where one was written', () => {
    expect(templateFrom('Plots', 'plots be smaller.', [{ what: 'draft', draft: 'plot-sizes', title: 'Smaller plots' }, { what: 'write' }], NAMES, 'en').changes).toEqual([{ what: 'write' }])
  })

  it('begins from the decision itself, for whoever can see that', async () => {
    const its = await begun({ title: 'The dues', motion: 'the dues be $30 a year.', mover: 'eva' })
    await counted(its, its.ids[0], ['5', '1'])
    await overAndSent(its)
    const setting = (await settingsOf(site)).find(({ name }) => name === 'dues/amount')!
    await choose(site, ben, its.ids[0], { what: 'setting', setting, value: { is: 30, says: '$30' } })
    const from = () => beginningFrom(site, ben, ['decision', its.ids[0]], 'en')
    expect(await from()).toMatchObject({ name: 'The dues', motion: 'the dues be [amount] a year.', blanks: [{ name: 'amount', kind: 'money' }], changes: [{ what: 'setting', value: { blank: 'amount' } }] })
    for (const path of [['decision', 'nothing'], ['decision', its.ids[0], 'more'], ['another', its.ids[0]], ['nothing']]) expect(await beginningFrom(site, ben, path, 'en')).toBeUndefined()
    // What another template has goes with it too.
    expect(await beginningFrom(site, ben, ['buy'], 'en')).toMatchObject({ changes: [] })
  })
})
