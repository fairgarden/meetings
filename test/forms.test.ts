import { describe, expect, it } from 'vitest'
import { lineIn, linkIn, numberIn, oneOf, wordsIn } from '@fairgarden/meetings/lib/form-fields'
import { draftAt, effectIn, theirsOf, moverIn, positionIn, takesIn, type Changeable, type EffectHow } from '@fairgarden/meetings/lib/item-forms'
import { motionIn } from '@fairgarden/meetings/lib/motion-sentences'
import { accountIn, saidIn } from '@fairgarden/meetings/lib/meeting-forms'

/** What somebody typed into a form, as it is kept. */

const form = (fields: Record<string, string | string[]>): FormData => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) for (const one of [value].flat()) data.append(name, one)
  return data
}
const box = (value: string) => form({ box: value })

describe('one box', () => {
  it('has a line, or paragraphs, without what is around them', () => {
    expect(lineIn(box('  The tool\n shed  '), 'box', 100)).toBe('The tool shed')
    expect(wordsIn(box(' One.\r\n\r\nTwo.\r '), 'box', 100)).toBe('One.\n\nTwo.')
    expect(lineIn(box('abcdef'), 'box', 3)).toBe('abc')
    // The same letter, however a keyboard puts it together.
    expect(lineIn(box('Ame\u0301lie'), 'box', 100)).toBe('Am\u00e9lie')
  })

  it('that is empty, is not there, or has a file in it, is nothing', () => {
    const file = new FormData()
    file.set('box', new File(['x'], 'x.txt'))
    for (const one of [box(''), box(' \n '), form({}), file]) expect([lineIn(one, 'box', 10), wordsIn(one, 'box', 10)]).toEqual([null, null])
  })

  it('has one of those there are, or none', () => {
    expect([oneOf(box('b'), 'box', ['a', 'b']), oneOf(box('c'), 'box', ['a', 'b']), oneOf(form({}), 'box', ['a'])]).toEqual(['b', undefined, undefined])
  })

  it('has a whole number, nothing, or something else', () => {
    expect(['15', '', '0', '601', '1.5', '-3', 'ten', '1e2'].map((typed) => numberIn(box(typed), 'box', 600))).toEqual([15, null, undefined, undefined, undefined, undefined, undefined, undefined])
  })

  it('has the address of a call, as a browser or a person says it', () => {
    expect(linkIn(box('https://meet.example.org/garden?pwd=1'), 'box')).toBe('https://meet.example.org/garden?pwd=1')
    expect(linkIn(box('meet.example.org/garden'), 'box')).toBe('https://meet.example.org/garden')
    expect(linkIn(box(' '), 'box')).toBeNull()
    for (const typed of ['http://meet.example.org', 'javascript:alert(1)', 'ask Ben', 'localhost', 'https://ben:secret@example.org/', 'mailto:ben@example.org']) expect(linkIn(box(typed), 'box'), typed).toBeUndefined()
  })
})

describe('what is said of a meeting', () => {
  it('is in one line, and takes as long as a meeting can', () => {
    expect(saidIn(form({ title: 'Spring meeting', link: '', lasts: '90' }))).toEqual({ title: 'Spring meeting', joinUrl: null, lasts: 90 })
    expect(['', '5', '9999', 'long'].map((lasts) => saidIn(form({ lasts })).lasts)).toEqual([120, 15, 120, 120])
  })

  it('names who runs it, by a name on its list', () => {
    const people = [
      { account: 'ana', name: 'Ana R.' },
      { account: 'ben', name: 'Ben O.' },
      { account: 'ben-2', name: 'Ben O.' },
      { account: null, name: 'Rosa from next door' },
      { account: 'someone', name: null },
    ]
    const who = (typed: string, now: string | null = null) => accountIn(box(typed), 'box', people, now)
    expect([who('ana r.'), who('')]).toEqual(['ana', null])
    // Nobody of that name, two of them, or somebody with no account to do it with.
    expect([who('Zoe'), who('Ben O.'), who('Rosa from next door')]).toEqual([undefined, undefined, undefined])
    // It says the name of whoever does it already, and nothing was changed about that.
    expect([who('Ben O.', 'ben-2'), who('Ana R.', 'ben')]).toEqual(['ben-2', 'ana'])
  })
})

describe('what is said of something for the agenda', () => {
  it('is its motion, but for the words the box began with', async () => {
    for (const nothing of ['', 'the organization ', 'I move that', 'I move that the organization']) expect(await motionIn(nothing, 'en'), nothing).toBeNull()
    for (const typed of [' the organization buy two hoses. ', 'I move that the organization buy two hoses.']) expect(await motionIn(typed, 'en')).toBe('the organization buy two hoses.')
  })

  it('is whose it is: somebody on the list, or a name', () => {
    const people = [{ account: 'ana', name: 'Ana R.' }, { account: 'ben', name: 'Ben O.' }, { account: 'ben-2', name: 'Ben O.' }, { account: null, name: 'Rosa' }]
    const who = (mover: string) => moverIn(form({ mover }), people)
    expect(who('')).toBeUndefined()
    expect(who('Ana R.')).toEqual({ mover: 'ana', moverName: null })
    for (const name of ['Ben O.', 'Rosa', 'Zoe K.']) expect(who(name)).toEqual({ mover: null, moverName: name })
  })

  it('is how many minutes it may take', () => {
    expect([takesIn(form({ minutes: '15' })), takesIn(form({})), takesIn(form({ minutes: 'a while' }))]).toEqual([{ minutes: 15 }, { minutes: null }, { wrong: { minutes: 'not-minutes' } }])
  })

  it('is a change to the documents, by the address of any page of it', () => {
    const at = (address: string) => draftAt(address, 'https://garden.example.org/procedure')
    expect([at('https://garden.example.org/procedure/drafts/plot-sizes/comments'), at('garden.example.org/procedure/drafts/plot%20sizes')]).toEqual(['plot-sizes', 'plot sizes'])
    for (const address of ['https://elsewhere.example.org/drafts/plot-sizes', 'https://garden.example.org/procedure/policies', 'the plots']) expect(at(address), address).toBeUndefined()
  })

  it('is a position the documents have, or one by its name', () => {
    const known = [{ id: 'treasurer', title: 'Treasurer' }]
    expect(['treasurer', 'Keeper of the Keys', '', '!'].map((typed) => positionIn(box(typed), 'box', known))).toEqual([known[0], { id: 'keeper-of-the-keys', title: 'Keeper of the Keys' }, undefined, undefined])
  })
})

describe('what something changes besides', () => {
  const there: Changeable = { positions: [{ id: 'treasurer', title: 'Treasurer', elected: true, on: ['officers'] }, { id: 'tool-chair', title: 'Tool Committee Chair', elected: false, on: ['committee:tool-committee'] }], bodies: [{ ref: 'membership' }, { ref: 'committee:tool-committee' }, { ref: 'committee:beds' }], committees: [{ id: 'tool-committee', name: 'Tool Committee' }, { id: 'beds', name: 'Beds Committee' }] }
  // Two have one name, and Finn is not invited to anything.
  const people = [{ account: 'cleo', name: 'Cleo V.' }, { account: 'eva', name: 'Eva S.' }, { account: 'finn', name: 'Finn A.' }, { account: 'one-ana', name: 'Ana R.' }, { account: 'other-ana', name: 'Ana R.' }]
  const said = (how: EffectHow, fields: Record<string, string>, body = 'membership') => effectIn(form(fields), how, { ...theirsOf(body, there), people })
  const tools = { id: 'tool-committee', name: 'Tool Committee' }

  it('is who holds a position', () => {
    expect(said('filled', { position: 'treasurer', who: 'cleo v.' })).toEqual({ effect: { what: 'office', position: { id: 'treasurer', title: 'Treasurer' }, how: 'filled', who: ['cleo'], names: { cleo: 'Cleo V.' } } })
    expect(said('resigned', {})).toEqual({ wrong: { position: 'needs-position', who: 'needs-who' } })
  })

  it('is a committee, new or not, and who is on it', () => {
    expect(said('created', { committee: 'Compost Committee' })).toEqual({ effect: { what: 'committee', committee: { name: 'Compost Committee' }, how: 'created', who: [], names: {} } })
    // One there is already is that one.
    expect(said('created', { committee: 'tool committee', who: 'Eva S.', others: 'Finn A.\n\nEva S.' })).toEqual({ effect: { what: 'committee', committee: tools, how: 'created', who: ['eva', 'finn'], names: { eva: 'Eva S.', finn: 'Finn A.' } } })
    expect(said('joined', { committee: 'tool-committee', who: 'Finn A.' })).toEqual({ effect: { what: 'committee', committee: tools, how: 'joined', who: ['finn'], names: { finn: 'Finn A.' } } })
    expect([said('created', {}), said('left', { committee: 'tool-committee' }), said('joined', {})]).toEqual([{ wrong: { committee: 'needs-committee' } }, { wrong: { who: 'needs-who' } }, { wrong: { who: 'needs-who', committee: 'needs-committee' } }])
  })

  it('names each by the name that is on the list, and nobody whom that could not be told of', () => {
    expect([said('joined', { committee: 'beds', who: 'Somebody Else' }), said('joined', { committee: 'beds', who: 'Ana R.' }), said('joined', { committee: 'beds', who: 'Eva S.', others: 'Nobody' })]).toEqual([{ wrong: { who: 'not-person' } }, { wrong: { who: 'two-people' } }, { wrong: { others: 'not-person' } }])
  })

  it('is only what the body has to say: a committee its own people, whom it is not asked which committee for', () => {
    const its = theirsOf('committee:tool-committee', there)
    expect([its.hows, its.positions.map(({ id }) => id), its.committees]).toEqual([['joined', 'left', 'filled', 'resigned', 'removed'], ['tool-chair'], [tools]])
    expect(said('joined', { who: 'Finn A.' }, 'committee:tool-committee')).toMatchObject({ effect: { committee: tools, who: ['finn'] } })
    expect(theirsOf('executive', there).hows).toEqual(['joined', 'left'])
  })

  it('is who fills an office that is empty, and who gave it up, for the body that the documents have fill it: and not who is removed from it', () => {
    const filling: Changeable = { ...there, fills: { treasurer: 'executive' } }
    expect(theirsOf('executive', filling).hows).toEqual(['joined', 'left', 'filled', 'resigned'])
    const which = (how: EffectHow) => theirsOf('executive', filling, how).positions.map(({ id }) => id)
    expect([which('filled'), which('resigned'), which('removed')]).toEqual([['treasurer'], ['treasurer'], []])
    // It is nobody else's by that, and the members can do it all the same.
    expect(theirsOf('committee:beds', filling, 'filled').positions).toEqual([])
    expect(theirsOf('membership', filling, 'removed').positions).toHaveLength(2)
  })
})
