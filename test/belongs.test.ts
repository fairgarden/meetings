import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, type Written } from '@fairgarden/meetings/lib/agenda'
import { doIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import { topOf } from '@fairgarden/meetings/lib/live/held'
import { scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { sendNotice } from '@fairgarden/meetings/lib/notices'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { TENANT } from './helpers/neighbors'
import { BLANK, election, formOf, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { ben } from './helpers/people'

/** A special meeting is held against what it was called for: somebody says of each thing that its notice did not have whether it belongs to that. */

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

const { siteOf, database, acting, inSession, now } = useMeetings()
beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined))

const schedule = (kind: 'regular' | 'special', days: number) => scheduleMeeting(siteOf(), ben, { body: 'membership', kind, title: null, purpose: kind === 'special' ? 'To paint the shed.' : null, at: { day: addDays(wallAt(new Date(), ZONE).day, days), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
const special = async (later: Partial<Written>[] = []) => {
  const code = await schedule('special', 3)
  const { id: shed } = await addItem(siteOf(), code, ben, { ...BLANK, kind: 'motion', title: 'The shed', motion: 'the shed be painted.', mover: 'dan' })
  await sendNotice(siteOf(), code, ben)
  const ids: string[] = []
  for (const one of later) ids.push((await addItem(siteOf(), code, ben, { ...BLANK, ...one })).id)
  await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
  const press: Meeting['press'] = async (does, says = {}, who = ben) => {
    await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
    return now(code)
  }
  await inSession({ code, ids: [], press })
  return { code, shed, press, ids }
}

describe('a special meeting', () => {
  it('decides on what its notice had, with nobody asked', async () => {
    const { press, shed } = await special()
    await press('step', { step: `item:${shed}` })
    const motion = topOf((await press('put', { item: shed })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'voice' })
    expect((await press('decide', { motion, adopted: 'yes' })).motions[0].outcome).toBe('adopted')
  })

  it('has somebody say that something new belongs to what it was called for, before it is put to a vote', async () => {
    const { code, press } = await special()
    const lease = (await press('add', { title: 'The brushes', kind: 'motion' })).items.find(({ title }) => title === 'The brushes')!
    await press('step', { step: `item:${lease.id}` })
    await database.pool.query("update meetings_items set motion = 'the organization buy brushes.' where id = $1", [lease.id])
    await expect(press('put', { item: lease.id })).rejects.toThrow('needs-purpose')
    const after = await press('belongs', { item: lease.id, is: 'yes' })
    expect(after.items.find(({ id }) => id === lease.id)!.belongs).toMatchObject({ by: 'ben', name: 'Ben O.' })
    const motion = topOf((await press('put', { item: lease.id })).motions)!.id
    await press('second', { motion })
    await press('put-to-vote', { motion, method: 'voice' })
    await press('decide', { motion, adopted: 'yes' })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    const { parts } = await writtenMinutes((await draftOf(siteOf(), code))!.minutes, 'en')
    expect(JSON.stringify(parts)).toContain('It was taken to belong to what the meeting was called for.')
  })

  it('leaves what does not belong to it to the next meeting, whose it is and why with it', async () => {
    const next = await schedule('regular', 40)
    const { code, press } = await special()
    await press('step', { step: 'agenda' })
    // Somebody moves it from the floor.
    const { makeIt } = await import('@fairgarden/meetings/lib/live/deeds')
    const made = await makeIt({ ...acting(ben), code, form: formOf({}) } as Press, { kind: 'main', title: 'The lease', words: 'the organization end the lease.', mover: 'dan', moverName: null })
    const motion = topOf(made.motions)!
    await press('second', { motion: motion.id })
    await expect(press('put-to-vote', { motion: motion.id, method: 'voice' })).rejects.toThrow('needs-purpose')
    await expect(press('open-ballot', { method: 'own-devices' })).rejects.toThrow('needs-purpose')
    const after = await press('belongs', { item: motion.item!, is: 'no' })
    expect(after.motions.find(({ id }) => id === motion.id)).toMatchObject({ state: 'decided', outcome: 'postponed', why: 'purpose', ruling: null })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    expect((await wholeMeeting(TENANT, next))!.items).toEqual(expect.arrayContaining([expect.objectContaining({ title: 'The lease', mover: 'dan', motion: 'the organization end the lease.' })]))
    const { parts } = await writtenMinutes((await draftOf(siteOf(), code))!.minutes, 'en')
    expect(JSON.stringify(parts)).toContain('The meeting was not called for it.')
  })

  it('elects nobody that it was not called to elect', async () => {
    const { code, press, ids: [id] } = await special([election({ id: 'treasurer', title: 'Treasurer' } as never)])
    if ((await now(code)).items.find((one) => one.id === id)!.state === 'asked') await press('take-on', { item: id })
    await press('step', { step: `item:${id}` })
    await press('ask-names', { item: id })
    await press('nominate', { item: id, candidate: 'Dan W.' })
    await press('close-names', { item: id })
    await expect(press('declare-alone', { item: id })).rejects.toThrow('needs-purpose')
    await expect(press('open-ballot', { method: 'own-devices' })).rejects.toThrow('needs-purpose')
    await press('belongs', { item: id, is: 'yes' })
    await press('declare-alone', { item: id })
  })
})
