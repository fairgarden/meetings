import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { begunFrom, type Blank, type Filled, type Value } from '@fairgarden/meetings/lib/blanks'
import { actionsOf } from '@fairgarden/meetings/lib/decisions/actions'
import { ALWAYS, AT_ONCE, askedOfSetting, choiceIn, fromMotion, howsAt, OF_BLANK, type Around } from '@fairgarden/meetings/lib/decisions/choosing'
import type { ServiceAction, Setting, Tie } from '@fairgarden/meetings/lib/decisions/kinds'
import { settingsOf } from '@fairgarden/meetings/lib/decisions/settings'
import { isOfBylaws, withBlanks, withTie, withoutTie } from '@fairgarden/meetings/lib/decisions/ties'
import { tiesInWords } from '@fairgarden/meetings/lib/decisions/words'
import { makeIt, tieTo, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { mustCount, topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, lastDone, undo } from '@fairgarden/meetings/lib/live/holding'
import { showing } from '@fairgarden/meetings/lib/live/showing'
import { written } from '@fairgarden/meetings/lib/mailings-written'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import type { Site } from '@fairgarden/meetings/lib/site'
import { templatesOf, tieTemplate } from '@fairgarden/meetings/lib/templates'
import { useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ben } from './helpers/people'

/** What a motion changes once it is adopted, as somebody says before the vote: how it is chosen, how everybody is told, and what becomes of it as the motion changes. */

const { neighbors, siteOf, acting, planned, begun, noticed } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))
vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined }) }))

const LOCALE = 'en'
const setting = async (name = 'dues/amount'): Promise<Setting> => (await settingsOf(site)).find((one) => one.name === name)!
const action = async (id = 'put-on-hold'): Promise<ServiceAction> => (await actionsOf(site, 'membership', LOCALE)).actions.find((one) => one.id === id)!
const to = (is: number, says = `$${is}`) => ({ is, says })
const FEE: Pick<Blank, 'name' | 'kind'>[] = [{ name: 'the fee', kind: 'money' }, { name: 'the day', kind: 'date' }, { name: 'why', kind: 'words' }]
const around = (more: Partial<Around> = {}): Around => ({ blanks: [], people: [{ account: 'finn', name: 'Finn L.' }, { account: 'eva', name: 'Eva S.' }], positions: [{ id: 'treasurer', title: 'Treasurer' }], committees: [], locale: LOCALE, day: '2027-01-12', ...more }) as Around
const chosen = async (path: string, says: Record<string, string>, more: Partial<Around> = {}, where: 'motion' | 'template' | 'decision' = 'motion') => {
  const form = new FormData()
  for (const [name, value] of Object.entries(says)) form.append(name, value)
  return choiceIn(site, form, { body: 'membership', where, path }, around(more))
}
const wrong = (is: Record<string, string>) => expect.objectContaining({ says: { wrong: is } }) as never
const fee = (is: Record<string, Value | null>, more: Partial<Filled> = {}): Filled =>
  ({ from: null, words: 'the fee be [the fee] from [the day] on.', blanks: Object.entries(is).map(([name, value]) => ({ name, kind: name === 'the fee' ? 'money' : 'date', canWait: true, is: value, waits: value ? null : { for: 'meeting' } })), ...more }) as Filled
const MARCH = { date: '2027-03-01' }
const now = async (code: string): Promise<Held> => (await heldAt(TENANT, code))!

describe('choosing', () => {
  it('takes what can be the value there, and says at once what can’t', async () => {
    expect(await chosen('setting/dues/amount', { 'is:value': '30', begins: AT_ONCE })).toEqual({ what: 'setting', setting: await setting(), value: to(30) })
    expect(await chosen('setting/dues/amount', { 'is:value': '30.50', begins: ALWAYS, 'begins-on': '2027-03-01' })).toMatchObject({ value: { is: 30.5, says: '$30.50' }, begins: { is: '2027-03-01', says: expect.stringContaining('March 1, 2027') } })
    for (const [says, is] of [
      [{ 'is:value': '', begins: AT_ONCE }, { 'is:value': 'needs-money-now' }],
      [{ 'is:value': 'a lot', begins: AT_ONCE }, { 'is:value': 'not-money' }],
      [{ 'is:value': '25', begins: AT_ONCE }, { 'is:value': 'is-already' }],
      // Nobody picks a day beforehand: one in the motion that nobody looks for is lost.
      [{ 'is:value': '30' }, { begins: 'needs-begins' }],
      [{ 'is:value': '30', begins: ALWAYS }, { 'begins-on': 'needs-date' }],
      [{ 'is:value': '30', begins: ALWAYS, 'begins-on': '2027-01-11' }, { 'begins-on': 'begins-before' }],
    ] as const)
      await expect(chosen('setting/dues/amount', says), JSON.stringify(says)).rejects.toThrow(wrong(is as never))
  })

  it('goes by what the documents take there', async () => {
    const wait = (value: string) => chosen('setting/who-may-vote/wait', { 'is:value': value, begins: AT_ONCE })
    expect(askedOfSetting(await setting('who-may-vote/wait'))).toMatchObject({ kind: 'number', least: 0, most: 24, whole: true })
    expect(await wait('2')).toMatchObject({ value: { is: 2, says: '2 months' } })
    await expect(wait('25')).rejects.toThrow(wrong({ 'is:value': 'not-taken-there' }))
    await expect(wait('1.5')).rejects.toThrow(wrong({ 'is:value': 'not-whole' }))
    expect(await chosen('setting/quiet-hours/from', { 'is:value': '21:30', begins: AT_ONCE })).toMatchObject({ value: { is: '21:30', says: '9:30 PM' } })
    expect(await chosen('setting/guests/alone', { 'is:value': 'yes', begins: AT_ONCE })).toMatchObject({ value: { is: true, says: 'Yes' } })
  })

  it('goes by a blank of the motion, where it is one that can be it', async () => {
    const blanks = FEE
    expect(await chosen('setting/dues/amount', { 'from:value': `${OF_BLANK}the fee`, begins: `${OF_BLANK}the day` }, { blanks })).toMatchObject({ value: { blank: 'the fee' }, begins: { blank: 'the day' } })
    await expect(chosen('setting/dues/amount', { 'from:value': `${OF_BLANK}why`, begins: `${OF_BLANK}why` }, { blanks })).rejects.toThrow(wrong({ 'is:value': 'needs-money-now', begins: 'needs-begins' }))
  })

  it('asks for all that a service does, and only on a template can some of it stay open', async () => {
    const path = 'service/members/put-on-hold'
    expect(await chosen(path, { 'is:member': 'finn l.', 'is:because': 'As agreed.', begins: AT_ONCE })).toMatchObject({ what: 'service', action: { id: 'put-on-hold' }, values: { member: { is: 'finn', says: 'Finn L.' }, because: { is: 'As agreed.' } } })
    await expect(chosen(path, { 'is:member': 'Gia B.', begins: AT_ONCE })).rejects.toThrow(wrong({ 'is:member': 'not-person', 'is:because': 'needs-value' }))
    expect(await chosen(path, { begins: AT_ONCE }, { isTemplate: true }, 'template')).toMatchObject({ values: {} })
  })

  it('has nothing at an address that is made up, and says it where the service can’t be reached', async () => {
    for (const path of ['setting/dues/none', 'service/finances/pay', 'service/members/none', 'hand/anybody', 'draft/none']) await expect(chosen(path, { begins: AT_ONCE }), path).rejects.toThrow()
    expect(await chosen('keep', {}, {}, 'template')).toEqual({ what: 'keep' })
    // Keeping it here is for what was adopted, and for what a template makes: nobody votes on it.
    await expect(chosen('keep', {})).rejects.toThrow(expect.objectContaining({ why: 'gone' }) as never)
    neighbors.instead = () => ({ status: 503 })
    await expect(chosen('setting/dues/amount', { 'is:value': '30', begins: AT_ONCE })).rejects.toThrow(expect.objectContaining({ says: { error: 'not-asked' } }) as never)
  })

  it('offers what there is on this site', async () => {
    expect((await howsAt(site, 'motion', 'membership', LOCALE)).hows).toEqual(['people', 'setting', 'draft', 'service'])
    expect((await howsAt(site, 'template', null, LOCALE)).hows).toEqual(['setting', 'service', 'write', 'keep'])
    expect((await howsAt(site, 'decision', 'membership', LOCALE)).hows).toEqual(['service', 'setting', 'write', 'draft', 'hand', 'keep'])
    const url = process.env.FG_MEETINGS_PROCEDURE_URL
    process.env.FG_MEETINGS_PROCEDURE_URL = ''
    try {
      expect((await howsAt(site, 'decision', 'membership', LOCALE)).hows).not.toContain('setting')
    } finally {
      process.env.FG_MEETINGS_PROCEDURE_URL = url
    }
  })

  it('takes over what the motion has for it, but for words, which could be any of them', async () => {
    const { asks } = await action()
    const asked = [askedOfSetting(await setting()), ...asks.map(({ optional, ...one }) => ({ ...one, isOptional: optional === true }))]
    expect(fromMotion(asked, { blanks: [...fee({ 'the fee': { money: 32, currency: 'USD' } }).blanks, { name: 'why', kind: 'words', canWait: false, is: { words: 'the water' }, waits: null } as never] }, LOCALE)).toEqual({ value: to(32) })
  })
})

describe('more than one', () => {
  it('has each once, and only what is still there once blanks are called something else', async () => {
    const [dues, hold] = [await setting(), await action()]
    const fees: Tie = { what: 'setting', setting: dues, value: { blank: 'the fee' }, begins: { blank: 'the day' } }
    const holds: Tie = { what: 'service', action: hold, values: { member: { is: 'finn', says: 'Finn L.' }, until: { blank: 'the day' } } }
    expect(withTie([fees, holds], { ...fees, value: to(30) })).toEqual([{ ...fees, value: to(30) }, holds])
    expect(withoutTie([fees, holds], 'setting/dues/amount')).toEqual([holds])
    const blanks = [{ name: 'the fee' }, { name: 'the day' }]
    expect(withBlanks([fees, holds], blanks, ['the dues', 'the day'])).toEqual([{ ...fees, value: { blank: 'the dues' } }, holds])
    // Without its day it would begin too early, and without its value nobody knows what it is.
    expect(withBlanks([fees, holds], blanks, ['the fee'])).toEqual([{ ...holds, values: { member: { is: 'finn', says: 'Finn L.' } } }])
    expect(withBlanks([fees], blanks, ['the day'])).toEqual([])
  })
  it('is of the bylaws where one of them is, or takes the exact words', async () => {
    const tie = async (name: string, more: Partial<Setting> = {}): Promise<Tie> => ({ what: 'setting', setting: { ...(await setting(name)), ...more }, value: to(1) })
    expect([isOfBylaws([await tie('dues/amount')]), isOfBylaws([await tie('dues/amount'), await tie('who-may-vote/wait')]), isOfBylaws([await tie('dues/amount', { wordForWord: true })])]).toEqual([false, true, true])
  })
})

describe('in words', () => {
  const said = (ties: readonly Tie[], filled: Filled | null = null, days?: ReadonlyMap<string, string>) => tiesInWords(ties, { filled, days, locale: LOCALE })
  it('says what each would be, from when, and what is still open', async () => {
    const dues = await setting()
    expect(await said([{ what: 'setting', setting: dues, value: to(30), begins: { is: '2027-03-01', says: '' } }])).toEqual([expect.stringMatching(/Dues.*\$25.*\$30/), expect.stringMatching(/March 1, 2027/)])
    const open: Tie = { what: 'setting', setting: dues, value: { blank: 'the fee' }, begins: { blank: 'the day' } }
    expect(await said([open], fee({ 'the fee': null, 'the day': null }))).toEqual([expect.stringContaining('the fee'), expect.stringContaining('the day')])
    expect(await said([open], fee({ 'the fee': { money: 32, currency: 'USD' }, 'the day': MARCH }))).toEqual([expect.stringContaining('$32'), expect.stringMatching(/March 1, 2027/)])
    expect(await said([{ what: 'draft', draft: 'dogs', title: 'Dogs' }], null, new Map([['dogs', '2027-04-01']]))).toEqual([expect.stringContaining('Dogs'), expect.stringMatching(/April 1, 2027/)])
    expect(await said([{ what: 'service', action: await action(), values: { member: { is: 'finn', says: 'Finn L.' } } }])).toEqual([expect.stringContaining('Finn L.')])
    expect(await said([{ what: 'keep' }])).toEqual([])
  })
})

describe('on a template', () => {
  it('goes along with each motion that is made of it, also one that comes with the app', async () => {
    const holds: Tie = { what: 'service', action: await action(), values: {} }
    await tieTemplate(site, 'event', (ties) => withTie(ties, holds), LOCALE)
    const event = (await templatesOf(site, LOCALE)).find(({ id }) => id === 'event')!
    expect([event.isGiven, event.changes, begunFrom(event).changes]).toEqual([true, [holds], [holds]])
    await tieTemplate(site, 'event', (ties) => withoutTie(ties, 'service/members/put-on-hold'), LOCALE)
    const again = (await templatesOf(site, LOCALE)).find(({ id }) => id === 'event')!
    expect([again.changes, begunFrom(again)]).toEqual([[], expect.not.objectContaining({ changes: expect.anything() })])
  })
})

describe('at a meeting', () => {
  const own = (motion: string, more: Partial<Written> = {}): Partial<Written> => ({ mover: 'dan', motion, ...more })
  const dues = async (value = to(30)): Promise<Tie> => ({ what: 'setting', setting: await setting(), value })
  const pressing = (code: string): Press => ({ ...acting(), code, form: new FormData() }) as Press
  /** What the screen has of it: each text as it would read, and from when. */
  const shown = async (code: string) => {
    const { up } = await showing(site, await now(code), LOCALE)
    const reads = (rows: NonNullable<NonNullable<typeof up>['change']>[number]['rows']) => rows.flatMap((row) => (row.type === 'changed' ? row.segments : [row])).flatMap((one) => (one.type === 'deleted' ? [] : [one.text])).join('')
    return up?.change ? { is: up.change.map(({ title, rows }) => `${title}: ${reads(rows)}`), from: up.takesEffect } : null
  }
  const of = async (code: string, id: string) => (await now(code)).items.find((one) => one.id === id)!

  it('can be said until they vote on it, by whoever keeps it, and be taken back', async () => {
    const { code, ids, press } = await begun(own('the dues be $30 a year.'))
    await tieTo(pressing(code), ids[0], () => [{ what: 'setting', setting: neighbors.decides.settings[1] as never, value: to(30) }])
    expect((await of(code, ids[0])).changes).toHaveLength(1)
    const last = (await lastDone(TENANT, code))!
    expect(last.what).toBe('changes')
    await undo(site, code, ben, last.revision)
    expect((await of(code, ids[0])).changes).toBeNull()
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    await press('second', { motion })
    const tie = await dues()
    await tieTo(pressing(code), ids[0], () => [tie])
    await press('put-to-vote', { motion, method: 'voice' })
    await expect(tieTo(pressing(code), ids[0], () => [])).rejects.toThrow(expect.objectContaining({ why: 'vote-on' }) as never)
    await press('decide', { motion, adopted: 'yes' })
    await expect(tieTo(pressing(code), ids[0], () => [])).rejects.toThrow(expect.objectContaining({ why: 'not-pending' }) as never)
  })

  it('has to be counted where it changes the bylaws, and to have been sent in those words', async () => {
    const wait: Tie = { what: 'setting', setting: await setting('who-may-vote/wait'), value: to(2, '2 months') }
    const { code, ids, press } = await noticed(own('members may vote after two months.', { changes: [wait] }), own('the dues be $30 a year.'))
    await press('step', { step: `item:${ids[0]}` })
    let held = await press('put', { item: ids[0] })
    const motion = topOf(held.motions)!
    expect([motion.bylaws, mustCount(held, motion)]).toEqual([true, true])
    await press('second', { motion: motion.id })
    await expect(press('put-to-vote', { motion: motion.id, method: 'voice' })).rejects.toThrow(expect.objectContaining({ says: { error: 'must-count' } }) as never)
    held = await press('put-to-vote', { motion: motion.id, method: 'counted' })
    expect(topOf(held.motions)!.state).toBe('voting')
    await press('decide', { motion: motion.id, adopted: 'yes', for: '5', against: '0' })
    // One that somebody says so of only now is of the bylaws from then on, and nobody was sent it as that.
    await tieTo(pressing(code), ids[1], () => [wait])
    expect((await of(code, ids[1])).bylaws).toBe(true)
    await tieTo(pressing(code), ids[1], () => [])
    expect((await of(code, ids[1])).bylaws).toBe(false)
  })

  it('goes where somebody puts the words otherwise, as the value was of those it had', async () => {
    const { code, ids, press } = await begun(own('the dues be $30 a year.', { changes: [await dues(), { what: 'write' }] }), { mover: 'dan', filled: fee({ 'the fee': { money: 30, currency: 'USD' }, 'the day': MARCH }, { changes: [{ what: 'setting', setting: await setting(), value: { blank: 'the fee' } }] }) })
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    await press('say', { motion, mover: 'Eva S.' })
    expect((await of(code, ids[0])).changes).toHaveLength(2)
    await press('say', { motion, mover: 'Eva S.', words: 'the dues be $35 a year.' })
    expect((await of(code, ids[0])).changes).toEqual([{ what: 'write' }])
    // In blanks it goes by what is in them.
    await press('withdraw', { motion })
    await press('step', { step: `item:${ids[1]}` })
    const other = topOf((await press('put', { item: ids[1] })).motions)!.id
    await press('say', { motion: other, mover: 'Dan W.', words: 'the fee be $35 from March 1, 2027 on.' })
    expect(await shown(code)).toEqual({ is: ['Dues: The dues are $35 a year.'], from: null })
  })

  it('is on the screen as the documents would read, until the meeting has words of its own for it', async () => {
    const day = '2027-03-01'
    const { code, ids, press } = await begun(own('the dues be $30 a year.', { changes: [{ ...(await dues()), begins: { is: day, says: '' } } as Tie] }))
    await press('step', { step: `item:${ids[0]}` })
    const motion = topOf((await press('put', { item: ids[0] })).motions)!.id
    expect(await shown(code)).toEqual({ is: ['Dues: The dues are $30 a year.'], from: expect.stringContaining('March 1, 2027') })
    await press('second', { motion })
    const amendment = topOf((await makeIt({ ...acting(), code, form: new FormData() } as Press, { kind: 'amend', words: 'the dues be $28 a year.', mover: 'eva', moverName: null })).motions)!.id
    await press('second', { motion: amendment })
    await press('put-to-vote', { motion: amendment, method: 'voice' })
    await press('decide', { motion: amendment, adopted: 'yes' })
    expect(await shown(code)).toBeNull()
  })
})

describe('in the notice', () => {
  const agendaIn = async (code: string) => (await written(site, (await wholeMeeting(TENANT, code))!, 'notice')).text
  it('says what each motion changes, and leaves out what nobody can say', async () => {
    const { code } = await planned({ mover: 'dan', motion: 'the dues be $30 a year.', changes: [{ what: 'setting', setting: await setting(), value: to(30), begins: { is: '2027-03-01', says: '' } }] })
    const says = await agendaIn(code)
    for (const one of [/\$25/, /\$30/, /March 1, 2027/]) expect(says).toMatch(one)
  })
})
