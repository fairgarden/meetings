import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fromElsewhere, notHad } from '@fairgarden/meetings/lib/elsewhere'
import { heldAt } from '@fairgarden/meetings/lib/live/holding'
import { draftOf } from '@fairgarden/meetings/lib/minutes/keeping'
import { asText } from '@fairgarden/meetings/lib/minutes/text'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import type { askRules } from '@fairgarden/meetings/lib/policy'
import type { Question } from '@fairgarden/meetings/lib/standards'
import type { Site } from '@fairgarden/meetings/lib/site'
import { useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'

/** Whether people may take part from somewhere else: by what real documents say, and what is said where they don't have it and somebody does. */

const { siteOf, planned } = useMeetings()
let site: Site
beforeAll(() => void (site = siteOf()))

let they: string | undefined
/** What one says that is in nobody's documents here; null where they can't be read. */
let own: Partial<Record<Question, object | null>> = {}
vi.mock('@fairgarden/meetings/lib/policy', async (is) => {
  const [its, { askingOf }] = await Promise.all([is<typeof import('@fairgarden/meetings/lib/policy')>(), import('./helpers/organizations')])
  const theirs = askingOf(() => they, its.askRules)
  const ask: typeof askRules = async (one, question, ...more) => (own[question] === null ? undefined : own[question] ? ({ answered: true, ...own[question] } as never) : theirs(one, question, ...more))
  return { ...its, askRules: ask }
})
beforeEach(() => {
  they = undefined
  own = {}
})

describe('what the documents say of taking part from somewhere else', () => {
  it('is read from the answer that a group gave, for its members and for its smaller groups', async () => {
    they = 'in-person'
    expect(await fromElsewhere(site, 'membership')).toEqual({ how: 'no', says: expect.stringContaining('in person'), isByPost: true })
    expect(await fromElsewhere(site, 'executive')).toMatchObject({ how: 'yes', isByPost: true })
    they = 'joining'
    expect(await fromElsewhere(site, 'membership')).toMatchObject({ how: 'yes', isByPost: false })
  })

  it('is nothing where they say nothing, and undefined where nobody can read them', async () => {
    they = 'usual'
    expect(await fromElsewhere(site, 'membership')).toEqual({ how: null, says: null, isByPost: false })
    own = { 'remote-participation': null }
    expect(await fromElsewhere(site, 'membership')).toBeUndefined()
  })

  it('is what a rule says that somebody wrote by hand, and neither yes nor no where that turns on what nobody here knows', async () => {
    they = 'usual'
    own = { 'remote-participation': { allow: true } }
    expect(await fromElsewhere(site, 'committee:tool')).toMatchObject({ how: 'yes' })
    own = { 'remote-participation': { allow: false, reasons: { room: 'Everybody has to be in the room.' } } }
    expect(await fromElsewhere(site, 'committee:tool')).toMatchObject({ how: 'no', says: 'Everybody has to be in the room.' })
    own = { 'remote-participation': { allow: false, missing: ['is-far-away'] } }
    expect(await fromElsewhere(site, 'committee:tool')).toMatchObject({ how: null })
  })

  it('goes for a whole meeting on a call, or for somebody who joins one at a place', () => {
    const [atPlace, onCall] = [{ place: 'The shed' }, { place: null }]
    expect([notHad({ how: 'no' }, atPlace), notHad({ how: 'no' }, onCall)]).toEqual(['no', 'no'])
    expect([notHad({ how: 'call' }, atPlace), notHad({ how: 'call' }, onCall)]).toEqual(['call', undefined])
    expect([notHad({ how: 'yes' }, atPlace), notHad({ how: null }, atPlace), notHad(undefined, atPlace)]).toEqual([undefined, undefined, undefined])
  })
})

describe('a meeting that somebody joins from somewhere else', () => {
  const says = async (code: string) => asText(await writtenMinutes((await draftOf(site, code))!.minutes, 'en'))
  const heldWith = async (as: 'online' | 'here') => {
    const { code, press } = await planned({ kind: 'report', title: 'The water', reporter: 'Dan W.' })
    let now = await press('open')
    await press('step', { step: 'order' })
    for (const [nth, { id }] of now.attendees.entries()) now = await press('mark', { person: id, as: nth === 1 ? as : 'here' })
    await press('step', { step: 'adjourn' })
    await press('adjourn')
    return code
  }

  it('is counted there, and the minutes say that the documents don’t have it', async () => {
    they = 'in-person'
    const code = await heldWith('online')
    const { meeting, attendees } = (await heldAt(TENANT, code))!
    expect([meeting.quorumSeen?.elsewhere, attendees.filter(({ status }) => status === 'online').length]).toEqual(['no', 1])
    expect(await says(code)).toContain('don’t have anybody take part from somewhere else')
  })

  it('has nothing said of it where nobody did, where the documents have it, and where they say nothing', async () => {
    they = 'in-person'
    expect(await says(await heldWith('here'))).not.toContain('from somewhere else')
    for (const name of ['joining', 'usual']) {
      they = name
      expect(await says(await heldWith('online')), name).not.toContain('from somewhere else')
    }
  })
})
