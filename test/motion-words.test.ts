import { describe, expect, it } from 'vitest'
import { itemInWords, type Around } from '@fairgarden/meetings/lib/in-words'
import { saidChange } from '@fairgarden/meetings/lib/live/aloud'
import { titleFromWords } from '@fairgarden/meetings/lib/live/moving'
import { motionIn, startsIn, thatIs } from '@fairgarden/meetings/lib/motion-sentences'
import { aroundWhat, asThing, ended, HOLES, motionFrom, withOneEnd } from '@fairgarden/meetings/lib/motion-words'

describe('something to do, within a sentence', () => {
  it.each([
    ['Raking the leaves', 'raking the leaves'],
    ['raking the leaves', 'raking the leaves'],
    ['Swapping seeds with the other gardens', 'swapping seeds with the other gardens'],
    ['Sterling silver for the sign', '“Sterling silver for the sign”'],
    ['Fall cleanup', '“Fall cleanup”'],
    ['MLT license', '“MLT license”'],
  ])('%s', (called, within) => {
    expect(asThing(called, 'en')).toBe(within)
  })
})

const kept = (typed: string) => motionIn(typed, 'en')

describe('the words of a motion', () => {
  it('are kept without whatever somebody typed before them', async () => {
    const TYPED = ['I move that', 'i move that:', 'I move That', 'I’d like to move that', "I'd like to move that", 'I would like to move that', 'Move that', 'moves that', 'moved that', 'that', 'Dan W. moves that', 'Eva Santos-Diaz moved that', 'O’Neil moves that,', 'It was moved that', 'that I move that', '']
    for (const start of TYPED) expect(await kept(`  ${start} the organization buy two hoses.`), start).toBe('the organization buy two hoses.')
  })

  it('are to do something where that is how somebody put it', async () => {
    for (const start of ['I move to', 'I’d like to move to', 'move to', 'Move to', 'moves to', 'moved to', 'to', 'Ben O. moves to', 'I move that I move to']) expect(await kept(`${start} ask the city for a second line.`), start).toBe('to ask the city for a second line.')
  })

  it('are nothing as long as nothing is said of what to do', async () => {
    for (const typed of ['', '  ', 'I move that', 'the organization ', 'I move that the organization', 'Dan W. moves that']) expect(await kept(typed), typed).toBeNull()
  })

  it('are left alone where they only begin the same, or say of somebody else that they moved', async () => {
    for (const typed of ['I move thatch from the shed', 'move the shed to the corner', 'the committee that moved to the shed be thanked', 'tools be lent for a week', 'Dan and the people that moved that shed be thanked']) expect(await kept(typed)).toBe(typed)
  })

  it('go on in the sentence: what a phone begins with a capital has none there', async () => {
    expect(await kept('The organization buy two hoses.')).toBe('the organization buy two hoses.')
    expect(await kept('I move that Eva S. be thanked.')).toBe('Eva S. be thanked.')
  })

  it('end a sentence, whoever typed them', () => {
    expect(['the organization buy two hoses', 'the organization buy “two hoses.”', 'are the hoses to be bought?'].map(ended)).toEqual(['the organization buy two hoses.', 'the organization buy “two hoses.”', 'are the hoses to be bought?'])
  })

  it('have one end with whoever or whatever they end in', () => {
    expect(['It was Dan W..', 'Look at “Who may vote?”. Then go on...', 'It is $25.50 for “the hose”.'].map(withOneEnd)).toEqual(['It was Dan W.', 'Look at “Who may vote?” Then go on...', 'It is $25.50 for “the hose”.'])
  })

  it('go where a language has them, by whether they are something to do', async () => {
    const around: Around = { locale: 'en', timeZone: 'America/New_York', dates: new Map(), names: new Map(), body: 'membership' }
    const reads = async (typed: string, by: string | null, is: { isMade?: boolean; isPast?: boolean } = {}) => (await itemInWords({ kind: 'motion', title: 'It', motion: await kept(typed), mover: null, moverName: by, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null }, around, is)).motion
    const both = async (by: string | null, is: { isMade?: boolean; isPast?: boolean } = {}) => [await reads('the organization buy two hoses', by, is), await reads('I move to ask the city for a second line', by, is)]
    expect(await both('Dan W.')).toEqual(['Dan W. moves that the organization buy two hoses.', 'Dan W. moves to ask the city for a second line.'])
    expect(await both('Dan W.', { isMade: true })).toEqual(['Dan W. moved that the organization buy two hoses.', 'Dan W. moved to ask the city for a second line.'])
    expect(await both(null, { isPast: true })).toEqual(['It was moved that the organization buy two hoses.', 'It was moved to ask the city for a second line.'])
    expect(await both(null)).toEqual(['Motion: that the organization buy two hoses.', 'Motion: to ask the city for a second line.'])
    const [one, other] = ['the organization buy two hoses.', 'to ask the city for a second line.']
    expect([await thatIs(one, 'en'), await thatIs(other, 'en')]).toEqual(['That the organization buy two hoses.', 'To ask the city for a second line.'])
    expect([await titleFromWords(one, 'en'), await titleFromWords(other, 'en')]).toEqual(['Buy two hoses', 'Ask the city for a second line'])
    expect(aroundWhat({ that: `That ${HOLES.what}: so moves ${HOLES.name}`, to: '', word: 'to' }, '$& Co.', '')).toEqual(['That ', ': so moves $& Co.'])
  })

  it('are the same as they are typed and as they are kept', async () => {
    const starts = await startsIn('en')
    for (const typed of ['Dan W. moves to ask the city.', 'that  the organization\nbuy two hoses', 'I move that']) expect(motionFrom(typed, starts) || null).toBe(await kept(typed))
  })
})

describe('what somebody says to change a motion', () => {
  const said = (was: string, now: string) => saidChange(was, now)
  const BENCHES = 'the organization buy two benches for the front bed, for up to $120.'

  it('is the words that go and those that come', () => {
    expect(said(BENCHES, BENCHES.replace('two', 'three'))).toEqual({ was: 'two benches', now: 'three benches', after: 'the organization buy' })
    expect(said(BENCHES, BENCHES.replace('front bed', 'back fence'))).toMatchObject({ was: 'front bed', now: 'back fence' })
    expect(said(BENCHES, BENCHES.replace('$120.', '$150.'))).toMatchObject({ was: '$120', now: '$150' })
  })

  it('is only the ones or the others where nothing comes, or nothing goes', () => {
    expect(said(BENCHES, BENCHES.replace(' for the front bed,', ''))).toMatchObject({ was: 'for the front bed', now: '' })
    expect(said(BENCHES, 'the organization buy two benches for the front bed, for up to $120 in May.')).toMatchObject({ now: '$120 in May' })
    expect(said(BENCHES, BENCHES.replace('benches', 'oak benches'))).toEqual({ was: '', now: 'oak', after: 'the organization buy two' })
  })

  it('is all of it as it would be where that is too much, or there is nothing before it to find it by', () => {
    expect(said(BENCHES, 'whoever has a key to the shed lend out no more than two tools at once to anybody who has not brought the last ones back.')).toBeNull()
    expect(said(BENCHES, `for once ${BENCHES}`)).toBeNull()
  })
})
