import { describe, expect, it } from 'vitest'
import type { Blank } from '@fairgarden/meetings/lib/blanks'
import { carriedOver, endedWith, onTheTable, type LastItem, type LastMeeting, type Line } from '@fairgarden/meetings/lib/carry-over'

/** The agenda of a new meeting, from what became of the last one. */

const BLANK: LastItem = {
  id: '',
  position: 0,
  state: 'on',
  outcome: 'done',
  kind: 'motion',
  title: null,
  motion: null,
  about: null,
  mover: null,
  moverName: null,
  reporter: null,
  report: null,
  draft: null,
  minutesOf: null,
  fromOutcome: null,
  fromCommittee: null,
  minutes: null,
  effect: null,
}
const item = (id: string, position: number, more: Partial<LastItem> = {}): LastItem => ({ ...BLANK, id, position, title: id, ...more })

const SECTIONS = [
  { id: 's1', position: 10, name: 'Approval of the minutes' },
  { id: 's2', position: 20, name: 'Reports' },
  { id: 's3', position: 30, name: 'Unfinished business' },
  { id: 's4', position: 40, name: 'New business' },
]
const meeting = (items: LastItem[], more: Partial<LastMeeting> = {}): LastMeeting => ({ code: 'k7m2qp', state: 'adjourned', sections: SECTIONS, items, ...more })

/** Each line in a word or two: a section by its name, and what it is of the last meeting. */
const read = (lines: readonly Line[]) => lines.map((line) => ('section' in line ? `# ${line.section}` : [line.item.kind, line.item.title ?? line.item.minutesOf ?? line.item.reporter, line.item.fromOutcome].filter(Boolean).join(' ')))

describe('an agenda that starts from the last one', () => {
  it('has its minutes, the reports it had, and what it left undone, each in its section', () => {
    const last = meeting([
      item('old minutes', 11, { kind: 'minutes', title: null, minutesOf: 'aaaaa2', outcome: 'adopted' }),
      item('treasurer', 21, { kind: 'report', title: null, reporter: 'Treasurer', report: 'We have 412 dollars.', motion: 'That it be filed.', about: 'For this month', minutes: 5, outcome: 'adopted' }),
      item('work day', 41, { motion: 'That we hold a work day.', outcome: 'adopted' }),
      item('hoses', 42, { motion: 'That we buy two hoses.', about: 'They leak.', mover: 'finn', minutes: 10, outcome: 'postponed' }),
      item('sign', 43, { outcome: 'unreached' }),
      item('bench', 43.5, { outcome: 'passed' }),
      item('fence', 43.6, { outcome: 'let-go' }),
      item('shed', 44, { motion: 'the organization fix the shed.', about: 'It needs a roof.', mover: 'eva', fromCommittee: 'Tool Committee', outcome: 'referred' }),
      item('seed swap', 45, { outcome: 'lost' }),
      item('benches', 46, { outcome: 'dropped' }),
      item('gate', 47, { outcome: 'tabled' }),
      item('compost', 48, { state: 'aside', outcome: null }),
      item('potluck', 49, { state: 'withdrawn', outcome: null }),
    ])
    const lines = carriedOver(last)
    expect(read(lines)).toEqual(['# Approval of the minutes', 'minutes k7m2qp', '# Reports', 'report Treasurer', 'motion shed referred', '# Unfinished business', 'motion hoses postponed', 'motion sign unreached', 'motion bench passed', '# New business'])
    const items = lines.flatMap((line) => ('item' in line ? [line.item] : []))
    // What is put off is as it was, by whoever it is from; and it is known where it came from, for its files.
    expect(items.find(({ title }) => title === 'hoses')).toMatchObject({ motion: 'That we buy two hoses.', about: 'They leak.', mover: 'finn', minutes: 10, fromItem: 'hoses', fromOutcome: 'postponed' })
    // A report that is given each time has none of what was said last time.
    expect(items.find(({ reporter }) => reporter === 'Treasurer')).toMatchObject({ report: null, motion: null, about: null, minutes: 5, fromItem: null, fromOutcome: null })
    // What a committee was sent comes back once: the motion as it was, for that committee to say on it what it found out.
    const those = items.filter(({ title }) => title === 'shed')
    expect(those).toHaveLength(1)
    expect(those[0]).toMatchObject({ kind: 'motion', report: null, motion: 'the organization fix the shed.', about: 'It needs a roof.', mover: 'eva', fromCommittee: 'Tool Committee', fromItem: 'shed', fromOutcome: 'referred' })
  })

  it('has the blanks of what a committee was sent as they were, and what is still open for the meeting', () => {
    const blanks: Blank[] = [
      { name: 'how much', kind: 'money', canWait: true, is: null, waits: { for: 'committee', committee: 'Tool Committee' } },
      { name: 'what', kind: 'words', canWait: false, is: { words: 'paperclips' }, waits: null },
    ]
    const filled = { from: 'buy', words: 'the organization allocate [how much] to the purchase of [what].', blanks }
    const [motion, ...others] = carriedOver(meeting([item('clips', 41, { filled, fromCommittee: 'Tool Committee', outcome: 'referred' })])).flatMap((line) => ('item' in line && line.item.kind !== 'minutes' ? [line.item] : []))
    expect(others).toEqual([])
    expect(motion.filled).toEqual({ ...filled, blanks: [{ ...blanks[0], waits: { for: 'meeting' } }, blanks[1]] })
    // One that was only put off is as it was.
    const [later] = carriedOver(meeting([item('clips', 41, { filled, outcome: 'postponed' })])).flatMap((line) => ('item' in line && line.item.kind !== 'minutes' ? [line.item] : []))
    expect(later.filled).toEqual(filled)
  })

  it('leaves what lies on the table there, for somebody to take up', () => {
    const last = meeting([item('gate', 41, { outcome: 'tabled' }), item('sign', 42, { outcome: 'tabled' }), item('hoses', 43, { state: 'aside', outcome: 'tabled' })])
    expect(read(carriedOver(last)).join()).not.toMatch(/gate|sign/)
    expect(onTheTable(last).map(({ id }) => id)).toEqual(['gate', 'sign'])
    expect(onTheTable(last, ['gate', null]).map(({ id }) => id)).toEqual(['sign'])
    expect(onTheTable(undefined)).toEqual([])
  })

  it('has whoever keeps the next one choose again, a long time later, whoever waits for it', () => {
    const asked = { what: 'report', body: 'membership', bodyName: null, by: null } as unknown as LastItem['asks']
    const last = meeting([item('gate', 41, { outcome: 'tabled' }), item('pond', 42, { outcome: 'tabled', asks: asked }), item('shed', 43, { outcome: 'unreached', asks: asked }), item('older', 11, { kind: 'minutes', title: 'older', minutesOf: 'aaaaa2', outcome: 'tabled' })], { day: '2026-10-12' })
    // A committee is waited for all the same, so what it only didn't get to goes on by itself.
    expect(read(carriedOver(last, { day: '2027-03-08' })).filter((line) => / (?:gate|pond|shed|older) /.test(line))).toEqual(['motion shed unreached'])
    expect(endedWith(last, '2027-03-08').map(({ id }) => id)).toEqual(['older', 'gate', 'pond'])
    expect(endedWith(last, '2027-03-08', ['pond']).map(({ id }) => id)).toEqual(['older', 'gate'])
    expect(endedWith(last, '2026-11-09')).toEqual([])
  })

  it('has a report that was sent to a committee as a report of that committee, and not again once it was given', () => {
    const [report] = carriedOver(meeting([item('roof', 21, { kind: 'report', reporter: 'Treasurer', about: 'It leaks.', report: 'It is old.', fromCommittee: 'Tool Committee', outcome: 'referred' })])).flatMap((line) => ('item' in line && line.item.kind !== 'minutes' ? [line.item] : []))
    expect(report).toMatchObject({ kind: 'report', reporter: 'Tool Committee', about: 'It leaks.', report: null, fromItem: 'roof', fromOutcome: 'referred' })
    const given = item('roof', 21, { kind: 'report', reporter: 'Tool Committee', fromCommittee: 'Tool Committee', fromOutcome: 'referred', outcome: 'done' })
    expect(read(carriedOver(meeting([given]))).join()).not.toContain('roof')
    // Nobody got to it: it is there once more, and only then.
    expect(read(carriedOver(meeting([{ ...given, outcome: 'unreached' }]))).filter((line) => line.includes('roof'))).toEqual(['report roof unreached'])
    expect(read(carriedOver(meeting([{ ...given, fromOutcome: 'unreached' }]))).join()).not.toContain('roof')
  })

  it('has what a committee wrote on something that nobody got to', () => {
    const [shed] = carriedOver(meeting([item('shed', 21, { motion: 'the organization fix the shed.', fromCommittee: 'Tool Committee', fromOutcome: 'referred', report: 'Two boards are rotten.', outcome: 'unreached' })])).flatMap((line) => ('item' in line && line.item.kind !== 'minutes' ? [line.item] : []))
    expect(shed).toMatchObject({ report: 'Two boards are rotten.', fromCommittee: 'Tool Committee', fromOutcome: 'unreached' })
  })

  it('has every minutes that are still to be approved, the oldest first', () => {
    const last = meeting([item('older', 11, { kind: 'minutes', title: null, minutesOf: 'aaaaa2', outcome: 'postponed' })])
    expect(read(carriedOver(last, { special: ['bbbbb3', 'ccccc4'] })).slice(0, 5)).toEqual(['# Approval of the minutes', 'minutes aaaaa2 postponed', 'minutes k7m2qp', 'minutes bbbbb3', 'minutes ccccc4'])
  })

  it('has everything of one that was called off, and no minutes of it', () => {
    const last = meeting([item('older', 11, { kind: 'minutes', title: null, minutesOf: 'aaaaa2', outcome: null }), item('treasurer', 21, { kind: 'report', reporter: 'Treasurer', outcome: null }), item('hoses', 41, { outcome: null })], { state: 'cancelled' })
    expect(read(carriedOver(last))).toEqual(['# Approval of the minutes', 'minutes aaaaa2 unreached', '# Reports', 'report treasurer', '# Unfinished business', 'motion hoses unreached', '# New business'])
  })

  it('goes by the last one’s sections, else by the documents’, and has none where neither has', () => {
    const plain = meeting([item('hoses', 5, { outcome: 'postponed' }), item('sign', 6, { outcome: 'postponed' })], { sections: [] })
    expect(read(carriedOver(plain))).toEqual(['minutes k7m2qp', 'motion hoses postponed', 'motion sign postponed'])
    expect(read(carriedOver(plain, { order: ['Reports', 'New business'] }))).toEqual(['minutes k7m2qp', 'motion hoses postponed', 'motion sign postponed', '# Reports', '# New business'])
    // One of its own, where the last meeting had others than the documents.
    const own = meeting([item('hoses', 11, { outcome: 'postponed' })], { sections: [{ id: 's1', position: 10, name: 'Plots' }] })
    expect(read(carriedOver(own, { order: ['Reports'] }))).toEqual(['minutes k7m2qp', '# Plots', 'motion hoses postponed'])
  })

  it('is the documents’ sections for the first one there is, or nothing', () => {
    expect(read(carriedOver(undefined, { order: ['Reports', 'New business'] }))).toEqual(['# Reports', '# New business'])
    expect(carriedOver(undefined)).toEqual([])
  })
})
