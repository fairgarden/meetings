import { describe, expect, it } from 'vitest'
import { committeesIn, isBodyRef, isSameBody, nameOfBody, seatsByName } from '@fairgarden/meetings/lib/bodies'

/** Who sits on what by what their roles are called, for an organization whose documents do not say: see `policy.test.ts` for one whose do. */

const COMMITTEES = [
  { id: 'tools', name: 'Tool Committee' },
  { id: 'membership', name: 'Membership' },
  { id: 'huerta', name: 'Comité de la Huerta' },
]

/**
 * The table of cases that the members service has as well, in its
 * `test/seats.test.ts`: the two read a role alike. Here everybody is among the
 * members, and an officer is that rather than on a body of them.
 */
const seats = (...roles: string[]) => {
  const { bodies, chairs, keepsMinutes, officer } = seatsByName(roles, COMMITTEES)
  return { bodies: bodies.filter((body) => body !== 'membership').sort(), chairs: chairs.sort(), keepsMinutes: keepsMinutes.sort(), officer }
}

describe('a role by its name', () => {
  it.each(['Tool Committee', 'the tool committee', 'Tools', 'tools', 'Tools Committee', 'Tool Committee Member', 'Member of the Tool Committee'])('puts somebody on a committee: %s', (role) => {
    expect(seats(role)).toEqual({ bodies: ['committee:tools'], chairs: [], keepsMinutes: [], officer: false })
  })

  it.each(['Tool Committee Head', 'Tool Committee Chair', 'Head of the Tool Committee', 'Chairperson of Tools', 'Tools Lead', 'Co-Chair of the Tool Committee'])('has them run it: %s', (role) => {
    expect(seats(role)).toEqual({ bodies: ['committee:tools'], chairs: ['committee:tools'], keepsMinutes: [], officer: false })
  })

  it('has them keep its minutes', () => {
    expect(seats('Tool Committee Secretary')).toEqual({ bodies: ['committee:tools'], chairs: [], keepsMinutes: ['committee:tools'], officer: false })
    // Who looks after the list of members keeps nobody's minutes, and is on nothing by that alone.
    expect(seats('Membership Secretary')).toEqual({ bodies: [], chairs: [], keepsMinutes: [], officer: false })
  })

  it('is read as the documents have it, in any language', () => {
    expect(seats('Comité de la Huerta')).toEqual({ bodies: ['committee:huerta'], chairs: [], keepsMinutes: [], officer: false })
  })

  it('makes an officer, who runs what the members and the officers do', () => {
    expect(seats('President')).toEqual({ bodies: ['executive'], chairs: ['executive', 'membership'], keepsMinutes: [], officer: true })
    expect(seats('The Secretary')).toEqual({ bodies: ['executive'], chairs: [], keepsMinutes: ['executive', 'membership'], officer: true })
    expect(seats('treasurer')).toEqual({ bodies: ['executive'], chairs: [], keepsMinutes: [], officer: true })
    expect(seats('officers')).toEqual({ bodies: ['executive'], chairs: [], keepsMinutes: [], officer: true })
  })

  it('puts them on the board, which the president runs where they are on it', () => {
    expect(seats('Board Member')).toEqual({ bodies: ['board'], chairs: [], keepsMinutes: [], officer: false })
    expect(seats('Chair of the Board')).toEqual({ bodies: ['board'], chairs: ['board'], keepsMinutes: [], officer: false })
    expect(seats('Board Secretary')).toEqual({ bodies: ['board'], chairs: [], keepsMinutes: ['board'], officer: false })
    expect(seats('Director', 'President').chairs).toEqual(['board', 'executive', 'membership'])
    expect(seats('President').bodies).not.toContain('board')
  })

  it('is nothing in particular, for most of them', () => {
    expect(seats('Compost Turner', 'Head Gardener', '', '花')).toEqual({ bodies: [], chairs: [], keepsMinutes: [], officer: false })
  })
})

describe('a committee that no document has', () => {
  it('goes by its name, without that word', () => {
    expect(committeesIn(['Tool Committee Head', 'Member of the Compost and Soil Committee', 'Recording Secretary of the Events Committee', 'tool committee']).map(({ id }) => id)).toEqual(['tool', 'compost-and-soil', 'event'])
    expect(seatsByName(['Tool Committee Head', 'Compost and Soil Committee'])).toEqual({
      bodies: ['membership', 'committee:tool', 'committee:compost-and-soil'],
      chairs: ['committee:tool'],
      keepsMinutes: [],
      officer: false,
    })
  })

  it('is none where nobody calls it that, and never the executive committee', () => {
    expect(committeesIn(['Tools Lead', 'Committee', 'Executive Committee', 'Head Gardener', '会長', ''])).toEqual([])
    expect(seatsByName(['Executive Committee']).bodies).toEqual(['membership', 'executive'])
    // Who helps a committee's chair is on that one, and makes no other.
    expect(committeesIn(['Vice-Chair of the Tool Committee']).map(({ id }) => id)).toEqual(['tool'])
  })
})

describe('a body', () => {
  it('is one of four kinds, by its name', () => {
    for (const ref of ['membership', 'board', 'executive', 'committee:tool-shed']) expect(isBodyRef(ref), ref).toBe(true)
    for (const ref of ['committee:', 'committee:Tool', 'committee:-a', 'officers', '', null, 3, 'committee:a/b']) expect(isBodyRef(ref), String(ref)).toBe(false)
  })

  it('is the same one when a document gives it another name later', () => {
    expect(isSameBody('committee:tool', 'committee:tools')).toBe(true)
    expect(isSameBody('committee:events', 'committee:events-committee')).toBe(true)
    expect(isSameBody('committee:tool', 'committee:toolshed')).toBe(false)
    expect(isSameBody('board', 'executive')).toBe(false)
  })

  it('is called what the documents call it, or what its id says', () => {
    const known = [{ ref: 'committee:tools', name: 'Tools and Sheds' }, { ref: 'membership', name: 'Members' }, { ref: 'board', name: null }] as const
    expect(nameOfBody('committee:tool', known)).toBe('Tools and Sheds')
    expect(nameOfBody('membership', known)).toBe('Members')
    expect(nameOfBody('board', known)).toBeNull()
    expect(nameOfBody('committee:compost-and-soil', known)).toBe('Compost and Soil Committee')
    expect(nameOfBody('committee:events-committee', [])).toBe('Events Committee')
  })
})
