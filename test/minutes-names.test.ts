import { describe, expect, it } from 'vitest'
import { namesIn, putInstead, type Named } from '@fairgarden/meetings/lib/minutes/names'

const person = (name: string, ...positions: string[]): Named => ({ name, positions })
const PEOPLE = [person('Ana C.', 'Treasurer'), person('Ben O’Hara', 'Secretary'), person('José Peña'), person('May R.'), person('Rose Lindqvist'), person('Mary-Ann T.'), person('Li W.'), person('Ana R.', 'President')]
/** What it finds, as it is typed there, and whose it is. */
const found = (text: string, people = PEOPLE) => namesIn(text, people).map(({ from, to, who }) => [text.slice(from, to), ...who.map(({ name }) => name)])

describe('names in a summary', () => {
  it('finds a whole name, and a first or a last one by itself', () => {
    expect(found('Ana C. has the price, and Ben counts the money.')).toEqual([['Ana C.', 'Ana C.'], ['Ben', 'Ben O’Hara']])
    expect(found('Lindqvist and O’Hara measure the fence.')).toEqual([['Lindqvist', 'Rose Lindqvist'], ['O’Hara', 'Ben O’Hara']])
  })

  it('says that it can be either of two with one first name', () => {
    expect(found('Ana asks again.')).toEqual([['Ana', 'Ana C.', 'Ana R.']])
    expect(found('Ana R asks again.')).toEqual([['Ana R', 'Ana R.']])
  })

  it('finds one that goes on after an apostrophe, a comma, or a bracket', () => {
    expect(found('It is Ana’s hose (Ben’s is broken), and José, too.').map(([typed]) => typed)).toEqual(['Ana', 'Ben', 'José'])
  })

  it('finds it whatever accents, capitals, and apostrophes it is typed with', () => {
    for (const typed of ['Jose', 'JOSÉ', 'jose', 'Jose\u0301', 'Pena', 'PEÑA']) expect(found(`Ask ${typed} about it.`), typed).toEqual([[typed, 'José Peña']])
    expect(found("Ask O'Hara about it.")).toEqual([["O'Hara", 'Ben O’Hara']])
  })

  it('finds it with letters of another alphabet that look the same', () => {
    expect(found('\u0410n\u0430 has the price.')).toEqual([['\u0410n\u0430', 'Ana C.', 'Ana R.']])
    expect(found('A\u200bna has the price.')).toEqual([['A\u200bna', 'Ana C.', 'Ana R.']])
  })

  it('leaves alone what is a word of the language, unless a last name comes after it', () => {
    expect(found('It may rain in May. A rose grows by the gate, and the Rose Garden is closed.')).toEqual([])
    expect(found('May R. and Rose L. water it.')).toEqual([['May R.', 'May R.'], ['Rose L.', 'Rose Lindqvist']])
  })

  it('takes one that is hardly ever a word for the name it is', () => {
    expect(found('They stand by the pond, and Dan paints them.', [person('Dan W.')])).toEqual([['Dan', 'Dan W.']])
  })

  it('leaves alone a name inside another word, and one that is somebody else’s', () => {
    expect(found('Bananas, a bench, and Benches for Anabel.')).toEqual([])
    expect(found('Ana-Maria was not there. The Ana-led group was.')).toEqual([['Ana', 'Ana C.', 'Ana R.']])
    expect(found('Mary-Ann brings the chairs.')).toEqual([['Mary-Ann', 'Mary-Ann T.']])
  })

  it('takes two letters for a name only with what comes after them', () => {
    expect(found('Li says so.')).toEqual([])
    expect(found('Li W. says so.')).toEqual([['Li W.', 'Li W.']])
  })

  it('keeps the period of a letter in the name, and leaves the one that ends the sentence', () => {
    expect(found('It was sent to Ana C.')).toEqual([['Ana C', 'Ana C.']])
  })

  it('finds nothing where nobody was there, and in nothing', () => {
    expect(found('Ana asks.', [])).toEqual([])
    expect(found('', PEOPLE)).toEqual([])
    expect(found('Somebody asks.', [person(''), person('...')])).toEqual([])
  })
})

describe('what is put there instead', () => {
  const instead = (text: string, words: string) => putInstead(text, namesIn(text, PEOPLE)[0], words)
  it('reads on, with a capital where the sentence begins', () => {
    expect(instead('Ana C. has the price.', 'the treasurer')).toBe('The treasurer has the price.')
    expect(instead('The fence is open. Ben’s keys are lost.', 'the secretary')).toBe('The fence is open. The secretary’s keys are lost.')
    expect(instead('The price is with Ana C.', 'a member')).toBe('The price is with a member.')
  })
})
