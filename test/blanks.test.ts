import { describe, expect, it } from 'vitest'
import { asLabel, followed, namesIn, numberTyped, piecesOf, readBlanks, valueInWords, type Blank, type Filled } from '../lib/blanks.ts'

const wrongIn = (motion: string) => {
  const { wrong, name } = readBlanks(motion)
  return wrong && [wrong, ...(name === undefined ? [] : [name])]
}

describe('the blanks in the words of a motion', () => {
  it('are the names between square brackets, in order', () => {
    expect(readBlanks('the organization allocate [how much] to the purchase of [what].')).toEqual({ pieces: ['the organization allocate ', { blank: 'how much' }, ' to the purchase of ', { blank: 'what' }, '.'] })
    expect(namesIn('[who] buy [how  many ] hoses')).toEqual(['who', 'how many'])
    expect(namesIn('the organization buy two hoses')).toEqual([])
    expect(readBlanks('')).toEqual({ pieces: [] })
  })

  it('are in brackets of a keyboard, narrow or wide, and in no others', () => {
    expect(namesIn('buy ［what］ for [how much]')).toEqual(['what', 'how much'])
    const others = 'buy (what) for {how much}, “that” or 【this】 <now>'
    expect(readBlanks(others)).toEqual({ pieces: [others] })
  })

  it('are found in the order somebody reads them, from the right too', () => {
    expect(readBlanks('تخصص المنظمة [كم] لشراء [ماذا].')).toEqual({ pieces: ['تخصص المنظمة ', { blank: 'كم' }, ' لشراء ', { blank: 'ماذا' }, '.'] })
    expect(namesIn('הארגון מקצה [כמה] לרכישת [מה].')).toEqual(['כמה', 'מה'])
    // As they look to somebody who reads from the right, and are not typed.
    expect(wrongIn('הארגון מקצה ]כמה[ לרכישה')).toEqual(['not-opened'])
  })

  it('say what is wrong with a bracket, by the first there is', () => {
    expect(wrongIn('give [how much to [whom].')).toEqual(['not-closed', 'how much to'])
    expect(wrongIn('give [how much')).toEqual(['not-closed', 'how much'])
    expect(wrongIn('give how much] to [whom]')).toEqual(['not-opened'])
    expect(wrongIn('give [ ] to [whom]')).toEqual(['no-name'])
    expect(wrongIn('give [how much] to [How Much]')).toEqual(['twice', 'How Much'])
    expect(wrongIn(`give [${'much '.repeat(20)}]`)?.[0]).toBe('long-name')
    expect(wrongIn(Array.from({ length: 13 }, (_, nth) => `[blank ${nth}]`).join(' '))).toEqual(['too-many'])
  })
})

const blank = (name: string, kind: Blank['kind'], is: Blank['is'] = null, more: Partial<Blank> = {}): Blank => ({ name, kind, canWait: true, is, waits: is ? null : { for: 'meeting' }, ...more })
const project = (how: Blank['is']): Filled => ({
  from: 'project',
  words: 'the organization take on the project “[name]”, with an overall budget of [how much], as its document has it.',
  atNoCost: { blank: 'how much', words: 'the organization take on the project “[name]”, at no cost, as its document has it.' },
  blanks: [blank('name', 'words', { words: 'A [new] shed' }), blank('how much', 'money', how)],
  document: { name: 'the project document', file: null, waits: null },
})

describe('the blanks of a template that is typed anew', () => {
  const was = ['how much', 'whom'].map((name) => ({ name }))
  it('keep what was said of them, by their names or by where they are', () => {
    expect(followed(['Whom', 'how much'], was)).toEqual([was[1], was[0]])
    expect(followed(['how much', 'which group'], was)).toEqual(was)
    // With one more or one less nobody can say which of them it was.
    expect(followed(['how much', 'which group', 'the date'], was)).toEqual([was[0], undefined, undefined])
    expect(followed(['which group'], was)).toEqual([undefined])
  })
})

describe('what a blank is filled in with', () => {
  it('reads as it is said', () => {
    expect(valueInWords({ money: 5, currency: 'USD' }, 'en')).toBe('$5')
    expect(valueInWords({ money: 1250.5, currency: 'USD' }, 'en')).toBe('$1,250.50')
    expect(valueInWords({ date: '2027-05-15' }, 'en')).toBe('Saturday, May 15, 2027')
    expect(valueInWords({ number: 1200 }, 'en')).toBe('1,200')
    expect(valueInWords({ person: 'Dan W.', account: 'dan' }, 'en')).toBe('Dan W.')
    expect(valueInWords({ committee: 'Tool Committee', id: 'tools' }, 'en')).toBe('Tool Committee')
  })

  it('is in its place in the motion, and what is typed there is no blank of its own', () => {
    expect(piecesOf(project({ money: 380, currency: 'USD' }), 'en').join('')).toBe('the organization take on the project “A [new] shed”, with an overall budget of $380, as its document has it.')
    expect(piecesOf(project({ money: 0, currency: 'USD' }), 'en').join('')).toBe('the organization take on the project “A [new] shed”, at no cost, as its document has it.')
    expect(piecesOf(project(null), 'en')[3]).toEqual({ name: 'how much', kind: 'money', waits: { for: 'meeting' } })
  })

  it('is a number however somebody types one', () => {
    expect(['5', '5.00', '$5', ' $1,250.50 ', '12.5 USD', 'US$ 40', '１２'].map((typed) => numberTyped(typed, 'en'))).toEqual([5, 5, 5, 1250.5, 12.5, 40, 12])
    expect(['', '-5', 'five', '1,25', '1.2.3', '5-10', '1,2345'].map((typed) => numberTyped(typed, 'en'))).toEqual(Array(7).fill(undefined))
    expect(['1.250,50', '12,5', '1.250', '1250.00'].map((typed) => numberTyped(typed, 'de'))).toEqual([1250.5, 12.5, 1250, 1250])
  })

  it('has its name for a label', () => {
    expect([asLabel('how much', 'en'), asLabel('ile', 'tr'), asLabel('كم', 'ar')]).toEqual(['How much', 'İle', 'كم'])
  })
})
