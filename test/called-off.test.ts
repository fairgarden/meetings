import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { keep } from '@fairgarden/meetings/lib/files'
import { scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { approvedWhere } from '@fairgarden/meetings/lib/minutes/approved-where'
import { cancelMeeting, sendNotice } from '@fairgarden/meetings/lib/notices'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { TENANT } from './helpers/neighbors'
import { BLANK, useMeetings, ZONE } from './helpers/meeting'
import { ben, eva } from './helpers/people'

/** A meeting is called off when the one after it is there already: its agenda goes there. */

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

const { siteOf, database, begun, counted } = useMeetings()
beforeEach(() => {
  store.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

const schedule = (days: number) => scheduleMeeting(siteOf(), ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, days), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const on = async (code: string) => (await whole(code)).items.filter(({ state }) => state === 'on')

/** One that was held, and the two after it. */
const three = async () => {
  const its = await begun({ title: 'The dues', motion: 'the dues be $30 a year.', mover: 'eva' }, { title: 'The gate', motion: 'the gate be painted.', mover: 'dan' })
  await counted(its, its.ids[0], ['5', '1'])
  await its.press('step', { step: 'adjourn' })
  await its.press('adjourn')
  await database.pool.query("update meetings_meetings set starts_at = starts_at - interval '7 days', ends_at = ends_at - interval '7 days', started_at = started_at - interval '7 days' where code = $1", [its.code])
  return { first: its.code, second: await schedule(10), third: await schedule(40) }
}

describe('a meeting that is called off with the next one scheduled', () => {
  it('leaves what was on its agenda to that, with the minutes to approve, who asked for it, and its files', async () => {
    const { first, second, third } = await three()
    const { id } = await addItem(siteOf(), second, eva, { ...BLANK, kind: 'motion', title: 'A sign', motion: 'the organization buy a sign.', mover: 'eva' })
    await keep('a-sign', new Uint8Array([1]), 'image/png')
    await database.pool.query("insert into meetings_files (tenant, item, kind, name, type, size, key, position, added_by) values ($1, $2, 'document', 'sign.png', 'image/png', 1, 'a-sign', 1024, 'eva')", [TENANT, id])
    expect((await on(third)).filter(({ minutesOf }) => minutesOf === second)).toHaveLength(1)
    await cancelMeeting(siteOf(), second, ben, 'Snow.')

    const items = await on(third)
    expect(items.filter(({ kind }) => kind === 'minutes').map(({ minutesOf }) => minutesOf)).toEqual([first])
    expect(items.map(({ title }) => title)).toEqual(expect.arrayContaining(['The gate', 'A sign']))
    const sign = items.find(({ title }) => title === 'A sign')!
    expect(sign).toMatchObject({ askedBy: 'eva', mover: 'eva', sent: null })
    expect((await whole(third)).files.filter(({ item }) => item === sign.id)).toMatchObject([{ name: 'sign.png' }])
    expect((await approvedWhere(TENANT, first))?.code).toBe(third)
  })

  it('adds nothing twice, and asks for what was only asked for', async () => {
    const { second, third } = await three()
    await addItem(siteOf(), second, eva, { ...BLANK, kind: 'motion', title: 'A sign', motion: 'the organization buy a sign.', mover: 'eva' })
    await database.pool.query("update meetings_items set state = 'asked' where meeting = $1 and title = 'A sign'", [second])
    await cancelMeeting(siteOf(), second, ben, null)
    const { items } = await whole(third)
    expect(items.filter(({ title }) => title === 'A sign')).toMatchObject([{ state: 'asked', askedBy: 'eva' }])
    expect(items.filter(({ title, state }) => title === 'The gate' && state === 'on')).toHaveLength(1)
  })

  it('is added after its notice where everybody has that already', async () => {
    const { second, third } = await three()
    await sendNotice(siteOf(), third, ben)
    await cancelMeeting(siteOf(), second, ben, null)
    const gate = (await on(third)).find(({ title }) => title === 'The gate')!
    expect(gate.sent).toBeNull()
    expect((await whole(third)).meeting.state).toBe('noticed')
  })
})
