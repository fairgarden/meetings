import { beforeAll, describe, expect, it } from 'vitest'
import { begunFrom, type Filled } from '@fairgarden/meetings/lib/blanks'
import { calledAfter, madeOf, movedIn, titleFromBlanks, titleFromWords, type Made, type MovingContext } from '@fairgarden/meetings/lib/live/moving'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { templatesOf } from '@fairgarden/meetings/lib/templates'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'

/** What a form for a motion says, as somebody moves it at the meeting. */

useDatabase()
useNeighbors()
let site: Site
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})

const context: MovingContext = { people: [{ account: 'dan', name: 'Dan W.' }], committees: [{ id: 'tool', name: 'Tool Committee' }], locale: 'en', day: '2027-01-12', by: 'ben' }
const formOf = (says: Record<string, string>): FormData => {
  const form = new FormData()
  for (const [name, value] of Object.entries(says)) form.append(name, value)
  return form
}
const says = (made: Made, form: Record<string, string>, more: Partial<MovingContext> = {}) => movedIn(formOf(form), made, { ...context, ...more })
const templateFrom = async (id: string) => (await templatesOf(site, 'en')).find((one) => one.id === id)!

describe('what there is to move', () => {
  it('is a kind of the book’s or a template, and no vote that is taken again', async () => {
    expect(await madeOf(site, 'membership', 'recess', 'en')).toEqual({ kind: 'recess' })
    expect(await madeOf(site, 'membership', 'buy', 'en')).toMatchObject({ template: { id: 'buy' } })
    for (const none of ['divide-assembly', 'close-nominations', 'nothing', 'constructor', 'join', '']) expect(await madeOf(site, 'membership', none, 'en'), none).toBeUndefined()
    expect(await madeOf(site, 'committee:tool', 'join', 'en')).toMatchObject({ template: { people: { how: 'joined', committee: { id: 'tool' } } } })
  })
})

describe('one in somebody’s own words', () => {
  const main: Made = { kind: 'main' }
  it('reads on from “moved that”, however it was said, and is called by its first words', async () => {
    expect(await says(main, { motion: 'I move that the organization have a bake table in May.' })).toEqual({ kind: 'main', words: 'the organization have a bake table in May.', title: 'Have a bake table in May' })
    expect(await titleFromWords('the gate be locked at dusk; everybody has a key.', 'en')).toBe('The gate be locked at dusk; everybody has a key')
    const long = await titleFromWords('the organization ask the city for a second water line along the north fence, before the summer', 'en')
    expect([long, long.length <= 61]).toEqual(['Ask the city for a second water line along the north fence…', true])
  })
  it('can be on the screen before it has words, where the secretary is still writing them', async () => {
    expect(await says(main, { motion: '' }, { canWait: true })).toEqual({ kind: 'main', words: null, title: null })
    expect(await says(main, { motion: ' ' })).toEqual({ wrong: { motion: 'needs-motion' } })
  })
})

describe('one that is about another', () => {
  it('says what its box is for, and what is wrong with it', async () => {
    const reads = 'the organization have benches.'
    expect(await says({ kind: 'amend' }, { words: 'the organization have three benches.' }, { reads })).toEqual({ kind: 'amend', words: 'the organization have three benches.' })
    expect(await says({ kind: 'amend' }, { words: `${reads} ` }, { reads })).toEqual({ wrong: { words: 'same-words' } })
    expect(await says({ kind: 'amend' }, {}, { reads })).toEqual({ wrong: { words: 'needs-new-words' } })
    expect(await says({ kind: 'refer' }, { committee: 'tool', words: 'find out what it costs' })).toEqual({ kind: 'refer', committee: 'Tool Committee', words: 'find out what it costs', until: null })
    expect(await says({ kind: 'refer' }, { committee: 'tool', until: '2027-02-09' })).toMatchObject({ committee: 'Tool Committee', until: '2027-02-09' })
    // One that is only made with this.
    expect(await says({ kind: 'refer' }, { committee: 'Gate Committee' })).toMatchObject({ committee: 'Gate Committee' })
    expect(await says({ kind: 'refer' }, {})).toEqual({ wrong: { committee: 'needs-committee' } })
    expect(await says({ kind: 'postpone' }, { until: 'later' })).toEqual({ kind: 'postpone', until: 'later' })
    expect(await says({ kind: 'postpone' }, { until: 'never' })).toEqual({ kind: 'postpone', until: 'next' })
    expect(await says({ kind: 'recess' }, { lasts: '10' })).toEqual({ kind: 'recess', lasts: 10 })
    expect(await says({ kind: 'recess' }, { lasts: '900' })).toEqual({ wrong: { lasts: 'not-minutes' } })
    expect(await says({ kind: 'reconsider' }, {})).toEqual({ wrong: { on: 'needs-which' } })
    expect(await says({ kind: 'take-from-table' }, {})).toEqual({ wrong: { item: 'needs-which' } })
    expect(await says({ kind: 'point-of-order' }, { words: 'we have no quorum' })).toEqual({ kind: 'point-of-order', words: 'we have no quorum' })
  })
})

describe('one from a template', () => {
  it('takes whatever is known, leaves the rest open, and stops at what is no answer', async () => {
    const template = await templateFrom('buy')
    const [amount, what] = template.blanks.map(({ name }) => name)
    const some = await says({ template }, { [`is:${what}`]: 'two combination locks' })
    expect(some).toMatchObject({ kind: 'main', title: 'Buy two combination locks', filled: { blanks: [{ is: null }, { is: { words: 'two combination locks' } }] } })
    expect(await says({ template }, { [`is:${amount}`]: 'a lot' })).toEqual({ wrong: { [`is:${amount}`]: expect.any(String) } })
  })
  it('is called after what is filled in for as long as nobody called it something else', async () => {
    const template = await templateFrom('buy')
    const open = begunFrom(template)
    const locks: Filled = { ...open, blanks: open.blanks.map((blank) => (blank.kind === 'money' ? blank : { ...blank, is: { words: 'locks' } })) }
    expect(await titleFromBlanks(open, template.name, 'en')).toBe(template.name)
    expect(await calledAfter({ title: template.name, filled: open }, locks, template.name, 'en')).toBe('Buy locks')
    expect(await calledAfter({ title: 'The shed', filled: open }, locks, template.name, 'en')).toBe('The shed')
  })
})
