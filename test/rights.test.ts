import { describe, expect, it } from 'vitest'
import type { Seats } from '@fairgarden/meetings/lib/bodies'
import { bookersOf, hasToDoWith, isAgendaOpen, isOpened, keeps, may, seesItem, type Action, type Asked, type Its, type Who } from '@fairgarden/meetings/lib/rights'

/** Who may do what with a meeting: each thing by somebody who may, and by somebody who may not. */

const seats = (more: Partial<Seats> = {}): Seats => ({ bodies: ['membership'], chairs: [], keepsMinutes: [], officer: false, ...more })
const president: Who = { sub: 'ana', seats: seats({ bodies: ['membership', 'board'], chairs: ['membership', 'board'], officer: true }) }
const secretary: Who = { sub: 'ben', seats: seats({ bodies: ['membership', 'board'], keepsMinutes: ['membership', 'board'], officer: true }) }
const treasurer: Who = { sub: 'cleo', seats: seats({ officer: true }) }
const head: Who = { sub: 'dan', seats: seats({ bodies: ['membership', 'committee:tools'], chairs: ['committee:tools'] }) }
const member: Who = { sub: 'finn', seats: seats() }

const now = new Date('2027-01-05T12:00:00Z')
const meeting = (more: Partial<Its> = {}): Its => ({ body: 'membership', state: 'planned', startsAt: new Date('2027-01-12T23:30:00Z'), chair: 'ana', secretary: 'ben', agendaClosesAt: null, ...more })
const own = { askedBy: 'finn', mover: 'finn', state: 'on' } as const

const can = (action: Action, who: Who, its: Its = meeting(), asked: Asked = {}) => may(action, who, its, { now, ...asked })
/** Of these five, the ones who may. */
const those = (action: Action, its?: Its, asked?: Asked) => [president, secretary, treasurer, head, member].filter((who) => can(action, who, its, asked)).map(({ sub }) => sub)

describe('a meeting of the members', () => {
  it('is for every member to see, to answer and to ask something of', () => {
    for (const action of ['see', 'answer', 'ask'] as const) expect(those(action), action).toEqual(['ana', 'ben', 'cleo', 'dan', 'finn'])
  })

  it('is changed, told of, and called off by whoever keeps it', () => {
    for (const action of ['order', 'change', 'send-notice', 'cancel'] as const) expect(those(action, undefined, { mayOrder: null }), action).toEqual(['ana', 'ben'])
  })

  it('is also kept by whoever runs this one', () => {
    const lent = meeting({ chair: 'finn' })
    expect(those('change', lent)).toEqual(['ana', 'ben', 'finn'])
    expect([keeps(member, lent), keeps(member, meeting())]).toEqual([true, false])
  })
})

describe('a meeting of a few', () => {
  const tools = meeting({ body: 'committee:tools', chair: 'dan', secretary: null })

  it('is seen by whoever is on it, and by the officers', () => {
    expect(those('see', tools)).toEqual(['ana', 'ben', 'cleo', 'dan'])
    expect(can('see', member, tools, { isExpected: true })).toBe(true)
  })

  it('is answered, and asked something of, by whoever is on it alone', () => {
    expect(those('answer', tools)).toEqual(['dan'])
    expect(those('ask', tools)).toEqual(['dan'])
    expect(can('ask', member, tools, { isExpected: true })).toBe(true)
  })

  it('is the same committee by the name it went by before', () => expect(can('change', head, meeting({ body: 'committee:tool' }))).toBe(true))
})

describe('booking its place', () => {
  const lent = meeting({ bookers: [{ account: 'finn', title: 'Host' }] })

  it('is for whoever’s job it is, for whoever keeps the meeting, and for the officers, where no document says', () => {
    expect(those('book', undefined, { mayBook: null })).toEqual(['ana', 'ben', 'cleo'])
    expect(those('book', lent, { mayBook: null })).toEqual(['ana', 'ben', 'cleo', 'finn'])
    // The head of a committee for that one, and for no other.
    expect(those('book', meeting({ body: 'committee:tools', chair: 'dan', secretary: null }), { mayBook: null })).toEqual(['ana', 'ben', 'cleo', 'dan'])
  })

  it('is as the documents say, and only for who runs this one where they could not be read', () => {
    expect([those('book', lent, { mayBook: false }), those('book', lent, { mayBook: true })]).toEqual([[], ['ana', 'ben', 'cleo', 'dan', 'finn']])
    expect(those('book', lent, { mayBook: undefined })).toEqual(['ana', 'ben'])
  })

  it('is over with the meeting, but for telling a place that it is cancelled', () => {
    expect(those('book', meeting({ state: 'cancelled' }), { mayBook: null })).toEqual(['ana', 'ben', 'cleo'])
    expect(those('book', meeting({ state: 'adjourned' }), { mayBook: true })).toEqual([])
  })

  it('is somebody’s job always: the secretary’s, the chair’s, or that of whoever scheduled it', () => {
    const whose = (more: object) => bookersOf({ bookers: [], secretary: 'ben', chair: 'ana', scheduledBy: 'dan', ...more })
    expect([whose({ bookers: [{ account: 'vera', title: null }] }), whose({}), whose({ secretary: null }), whose({ secretary: null, chair: null })]).toEqual([['vera'], ['ben'], ['ana'], ['dan']])
  })
})

describe('something somebody asked for', () => {
  it('is theirs to change until the agenda is closed, and whoever keeps the meeting’s until it begins', () => {
    expect(those('change-item', undefined, { item: own })).toEqual(['ana', 'ben', 'finn'])
    expect(those('change-item', meeting({ state: 'noticed' }), { item: own })).toEqual(['ana', 'ben'])
    // One that waits for the meeting nobody was told of.
    expect(those('change-item', meeting({ state: 'noticed' }), { item: { ...own, state: 'asked' } })).toEqual(['ana', 'ben', 'finn'])
    expect(those('change-item', meeting({ state: 'gathering' }), { item: own })).toEqual([])
  })

  it('is theirs alone to take back, and only once', () => {
    expect(those('take-back', undefined, { item: own })).toEqual(['finn'])
    expect(those('take-back', undefined, { item: { ...own, state: 'withdrawn' } })).toEqual([])
    expect(can('take-back', member)).toBe(false)
  })

  it('that was set aside is read by them, and by whoever keeps the meeting', () => {
    const read = (state: 'on' | 'asked' | 'aside' | 'withdrawn', askedBy = 'finn') => [president, treasurer, member, head].filter((who) => seesItem(who, meeting(), { askedBy, mover: null, state })).map(({ sub }) => sub)
    expect(read('on')).toEqual(['ana', 'cleo', 'finn', 'dan'])
    expect(read('asked')).toEqual(['ana', 'cleo', 'finn', 'dan'])
    expect(read('aside')).toEqual(['ana', 'finn'])
    expect(read('withdrawn')).toEqual(['ana', 'finn'])
  })

  it('that is a report with nothing in it says so to whoever gives it, and to whoever keeps the meeting', () => {
    const told = (askedBy: string, mover: string | null) => [president, treasurer, member, head].filter((who) => hasToDoWith(who, meeting(), { askedBy, mover })).map(({ sub }) => sub)
    expect(told('finn', 'finn')).toEqual(['ana', 'finn'])
    // Put on it by somebody else in their name.
    expect(told('ben', 'cleo')).toEqual(['ana', 'cleo'])
  })
})

describe('the order of the agenda', () => {
  it('is whoever’s the documents say, and only then somebody else’s', () => {
    expect(can('order', member, meeting(), { mayOrder: true })).toBe(true)
    expect(can('order', president, meeting(), { mayOrder: false })).toBe(false)
    expect(can('order', treasurer, meeting(), { mayOrder: null })).toBe(false)
  })

  it('is for whoever runs this one alone, where the documents could not be read', () => {
    expect(those('order', meeting({ chair: 'finn', secretary: null }), { mayOrder: undefined })).toEqual(['finn'])
  })
})

describe('once it has begun, or is called off', () => {
  it('nobody is asked whether they come to one whose time went by, though nobody opened it', () => {
    const at = (endsAt: string) => those('answer', meeting({ state: 'noticed', endsAt: new Date(endsAt) }), { now: new Date('2027-01-12T21:00Z') })
    expect([at('2027-01-12T22:00Z'), at('2027-01-12T21:00Z')]).toEqual([['ana', 'ben', 'cleo', 'dan', 'finn'], []])
  })

  it('there is nothing to plan, and everybody can still see it', () => {
    for (const state of ['gathering', 'inSession', 'adjourned', 'cancelled'] as const) {
      expect(those('see', meeting({ state }))).toHaveLength(5)
      for (const action of ['answer', 'ask', 'change-item', 'take-back', 'order', 'change', 'send-notice', 'cancel'] as const) expect(those(action, meeting({ state }), { item: own, mayOrder: true }), `${action} ${state}`).toEqual([])
    }
  })

  it('there is no notice to send of one whose time has come', () => {
    const late = { now: new Date('2027-01-13T00:00:00Z') }
    expect(those('send-notice', undefined, late)).toEqual([])
    expect(those('change', undefined, late)).toEqual(['ana', 'ben'])
  })
})

describe('the meeting', () => {
  it('can be opened from an hour before it, until it is over', () => {
    const at = (time: string, state: Its['state'] = 'noticed') => isOpened(meeting({ state }), new Date(time))
    expect([at('2027-01-12T22:29:59Z'), at('2027-01-12T22:30:00Z'), at('2027-01-13T01:00:00Z', 'inSession')]).toEqual([false, true, true])
    expect([at('2027-01-12T23:00:00Z', 'cancelled'), at('2027-01-13T02:00:00Z', 'adjourned')]).toEqual([false, false])
  })
})

describe('the agenda', () => {
  it('is open until the notice goes out, or as long as the documents say', () => {
    expect(isAgendaOpen({ state: 'planned', agendaClosesAt: null }, now)).toBe(true)
    expect(isAgendaOpen({ state: 'noticed', agendaClosesAt: null }, now)).toBe(false)
    const closes = { agendaClosesAt: new Date('2027-01-06T00:00:00Z') }
    expect(isAgendaOpen({ state: 'noticed', ...closes }, now)).toBe(true)
    expect(isAgendaOpen({ state: 'planned', ...closes }, new Date('2027-01-06T00:00:00Z'))).toBe(false)
    expect(isAgendaOpen({ state: 'cancelled', ...closes }, now)).toBe(false)
  })
})
