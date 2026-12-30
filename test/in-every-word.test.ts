import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BALLOT_METHODS } from '@fairgarden/meetings/lib/ballots/kinds'
import type { Outcome } from '@fairgarden/meetings/lib/kinds'
import { BECAUSE } from '@fairgarden/meetings/lib/live/kinds'
import type { Minutes, Said, SaidElection, SaidMotion } from '@fairgarden/meetings/lib/minutes/kinds'
import { asText } from '@fairgarden/meetings/lib/minutes/text'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import { MOTION_KINDS } from '@fairgarden/meetings/lib/order/motions'
import { METHODS } from '@fairgarden/meetings/lib/order/votes'
import { ROOT } from './helpers/database'

/** Whatever something is called in here, somebody who reads about it has it in words: each kind there is, and each reason. */

const OUTCOMES = ['adopted', 'lost', 'withdrawn', 'unseconded', 'postponed', 'dropped', 'referred', 'tabled', 'done', 'unreached'] as const satisfies readonly Outcome[]
const UNTIL = ['next', 'later', 'the first Monday of May']
/** What only the code calls it: with a hyphen between two words of ours, or by itself between quotes, or as a whole sentence. */
const CODES: string[] = [...MOTION_KINDS, ...METHODS, ...BECAUSE, ...OUTCOMES, ...BALLOT_METHODS, 'membership', 'board', 'executive', 'next', 'later', 'regular', 'special', 'annual', 'term', 'vacancy']
const HYPHENATED = CODES.filter((one) => one.includes('-')).filter((one) => one !== 'roll-call')
const codesIn = (words: string): string[] => [
  ...HYPHENATED.filter((one) => new RegExp(`(?<![\\w-])${one}(?![\\w-])`).test(words)),
  ...CODES.filter((one) => words.includes(`“${one}`) || words.split(/(?<=[.:]) |\n+/).some((sentence) => sentence.replace(/[.:]$/, '') === one)),
  ...(words.match(/committee:\S+|undefined|\[object|\bnull\b/g) ?? []),
]

const CALLED = { kind: 'motion', title: 'Benches', motion: 'the organization have two benches.', filled: null, mover: null, moverName: null, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null } as const
const motion = (its: Partial<SaidMotion>): SaidMotion => ({ said: 'motion', id: 'one', kind: 'main', by: { name: 'Dan W.' }, called: CALLED, words: null, committee: null, until: null, lasts: null, on: null, end: { outcome: 'adopted' }, method: 'voice', count: null, ballot: null, dropped: [], roll: null, ruling: null, letThrough: null, ...its })
const election = (its: Partial<SaidElection>): SaidElection => ({ said: 'election', position: 'Secretary', seats: 1, stood: ['Ana R.', 'Ben O.'], rounds: [], dropped: [], declared: [], elected: [], refused: [], from: null, until: null, left: 0, ...its })
const minutes = (said: Said[], its: Partial<Minutes> = {}): Minutes => ({
  body: 'membership',
  bodyName: null,
  kind: 'regular',
  title: null,
  purpose: null,
  timeZone: 'America/New_York',
  startsAt: '2027-01-12T23:30:00Z',
  startedAt: '2027-01-12T23:31:00Z',
  adjournedAt: '2027-01-13T01:00:00Z',
  place: null,
  byCall: true,
  chair: { name: 'Ana R.', positions: ['President'] },
  secretary: { name: null, positions: [] },
  there: 6,
  online: 1,
  guests: 0,
  quorum: null,
  names: null,
  opening: [],
  parts: [{ section: null, entries: [{ id: 'item', called: CALLED, said, summary: null, report: null, documents: [], photos: [], change: null }] }],
  left: [CALLED],
  next: null,
  dates: {},
  ...its,
})
const read = async (said: Said[], its?: Partial<Minutes>) => asText(await writtenMinutes(minutes(said, its), 'en'))

describe('the minutes', () => {
  it('have each kind of motion in words, whatever became of it', async () => {
    for (const kind of MOTION_KINDS) {
      for (const outcome of OUTCOMES) {
        const said = await read([motion({ kind, called: kind === 'main' ? CALLED : null, end: { outcome } })])
        expect(codesIn(said), `${kind}, ${outcome}: ${said}`).toEqual([])
      }
    }
  })
  it('say why something came to nothing, in words of their own for each reason', async () => {
    const plain = await read([motion({ end: { outcome: 'postponed', until: 'next' } })])
    const all = await Promise.all(BECAUSE.map((why) => read([motion({ why, end: { outcome: 'postponed', until: 'next' } })])))
    for (const [nth, said] of all.entries()) expect([codesIn(said), said === plain], `${BECAUSE[nth]}: ${said}`).toEqual([[], false])
    expect(new Set(all).size).toBe(BECAUSE.length)
  })
  it('say how it was voted on, until when it was put off, and by which ballot', async () => {
    for (const method of METHODS) expect(codesIn(await read([motion({ method, count: { for: 4, against: 1, abstained: 1 } })])), method).toEqual([])
    for (const until of UNTIL) expect(codesIn(await read([motion({ end: { outcome: 'postponed', until } }), motion({ kind: 'postpone', called: null, until })])), until).toEqual([])
    for (const method of BALLOT_METHODS) {
      const round = { method, lines: [{ name: 'Ana R.', votes: 3 }], tellers: { cast: 5, needed: 3, blank: 1, notCounted: 1, whyNotCounted: 'It had two names.' }, elected: ['Ana R.'] }
      expect(codesIn(await read([election({ rounds: [{ ...round, nth: 1 }, { ...round, nth: 2 }], elected: ['Ana R.'], left: 1, belongs: true })])), method).toEqual([])
    }
  })
  it('say who met, whichever body and kind of meeting it was', async () => {
    for (const [body, bodyName] of [['membership', null], ['board', null], ['executive', null], ['committee:tool', 'Tool Committee']] as const) {
      for (const kind of ['regular', 'annual', 'special'] as const) expect(codesIn(await read([motion({})], { body, bodyName, kind })), `${body}, ${kind}`).toEqual([])
    }
  })
})

/** Every word that something in these is refused with, as it stands in the code. */
const refusedIn = (...folders: string[]): Map<string, string> => {
  const found = new Map<string, string>()
  for (const folder of folders) {
    for (const file of readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })) {
      if (!file.endsWith('.ts')) continue
      const code = readFileSync(path.join(ROOT, folder, file), 'utf8')
      const those = [...code.matchAll(/(?:NotDone|NotTaken)(\([^)]*\))/g), ...code.matchAll(/(?:NotTaken\(|wrong: )(\{[^}]*\})/g)]
      for (const [, says] of those) for (const [, word] of says.matchAll(/(?:^\(|[?:] )'([a-z-]+)'(?=\s*[,})]| :(?! '))/g)) found.set(word, `${folder}/${file}`)
    }
  }
  return found
}
/** What a page has a sentence for: its words need a page around them, so they are found in its code too. */
const saidBy = (page: string, called: string): string[] => {
  const code = readFileSync(path.join(ROOT, 'app/[tenant]/[locale]/[prefs]/[flags]', page), 'utf8')
  const from = code.indexOf(`const ${called} =`)
  return [...code.slice(from, code.indexOf('\n})', from)).matchAll(/^ {2}'?([a-z-]+)'?: await/gm)].map(([, word]) => word)
}
describe('what whoever keeps the meeting is told where something was not done', () => {
  it('has a sentence for each reason that anything at a meeting is refused for', () => {
    const says = [...saidBy('(window)/[code]/keep/_ui/words.tsx', 'saysHere'), ...saidBy('_referral/Says.tsx', 'wordsOfSaying')]
    expect(says).toContain('no-quorum')
    /** These the form itself has a sentence for, on any page. */
    const OF_FORMS = ['gone', 'not-yours', 'over', 'wrong', 'outdated', 'failed']
    /** These are said to whoever votes, on other pages. */
    const ELSEWHERE = ['not-from-home', 'on-the-device', 'on-their-own', 'turn-gone']
    expect([...refusedIn('lib/live', 'lib/ballots')].filter(([word]) => ![...says, ...OF_FORMS, ...ELSEWHERE].includes(word))).toEqual([])
  })
})
