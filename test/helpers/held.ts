import type { Filled } from '@fairgarden/meetings/lib/blanks'
import type { Held } from '@fairgarden/meetings/lib/live/held'
import type { Attendee, Item, Meeting } from '@fairgarden/meetings/lib/meetings'

/** A meeting of the garden's members that is about to begin, in rows alone: for what reads and writes no database. */

export const NOW = new Date('2027-01-12T23:30:00Z')
const TENANT = '11th.garden'
const CODE = 'k7m2qp'

export const person = (account: string, name: string, more: Partial<Attendee> = {}): Attendee => ({
  tenant: TENANT,
  meeting: CODE,
  id: `person-${account}`,
  account,
  name,
  positions: [],
  votes: true,
  status: 'expected',
  said: null,
  reason: null,
  onBody: true,
  markedAt: null,
  markedBy: null,
  ...more,
})
export const item = (id: string, position: number, more: Partial<Item> = {}): Item => ({
  tenant: TENANT,
  meeting: CODE,
  id,
  position,
  kind: 'motion',
  title: id,
  motion: `the organization have ${id}.`,
  filled: null,
  about: null,
  mover: 'dan',
  moverName: null,
  askedBy: 'dan',
  askedAt: new Date('2026-12-20T12:00:00Z'),
  state: 'on',
  asideNote: null,
  goneByItself: false,
  saidAt: null,
  reporter: null,
  report: null,
  draft: null,
  minutesOf: null,
  fromItem: null,
  fromOutcome: null,
  fromCommittee: null,
  minutes: null,
  changes: null,
  effect: null,
  notes: null,
  summary: null,
  outcome: null,
  under: null,
  corrections: [],
  sent: null,
  bylaws: false,
  belongs: null,
  approvals: null,
  wordForWord: null,
  heldTo: null,
  version: null,
  backOn: null,
  referral: null,
  asks: null,
  recommends: null,
  work: null,
  tasks: null,
  year: null,
  ...more,
})
const meeting = (more: Partial<Meeting> = {}): Meeting => ({
  tenant: TENANT,
  code: CODE,
  body: 'membership',
  bodyName: null,
  kind: 'regular',
  title: null,
  purpose: null,
  startsAt: NOW,
  endsAt: new Date('2027-01-13T01:30:00Z'),
  place: null,
  placeId: null,
  placeIs: null,
  bookers: [],
  nobodyOpens: null,
  joinUrl: null,
  state: 'noticed',
  revision: 0,
  step: null,
  chair: 'ana',
  secretary: 'ben',
  agendaClosesAt: null,
  noticeDays: 7,
  noticeInDocuments: false,
  noticeGoesAt: null,
  noticedAt: new Date('2027-01-02T12:00:00Z'),
  told: null,
  startedAt: null,
  adjournedAt: null,
  cancelledAt: null,
  cancelledBecause: null,
  previous: null,
  scheduledBy: 'ben',
  rosterAt: null,
  withoutAccount: 0,
  suspended: null,
  quorum: null,
  quorumSeen: null,
  over: null,
  calling: null,
  shown: null,
  agendaApprovedAt: null,
  noticeHours: null,
  preview: false,
  createdAt: new Date('2026-12-01T12:00:00Z'),
  ...more,
})

export const hoses = (is: Partial<Record<'how much' | 'what', { money: number; currency: string } | { words: string }>> = {}): Filled => ({
  from: 'buy',
  words: 'the organization allocate [how much] to the purchase of [what].',
  blanks: [
    { name: 'how much', kind: 'money', canWait: true, is: is['how much'] ?? null, waits: is['how much'] ? null : { for: 'meeting' } },
    { name: 'what', kind: 'words', canWait: false, is: is.what ?? { words: 'two hoses' }, waits: null },
  ],
})

/** The minutes, a report, and two motions, in the sections they belong to; and seven people. */
export const garden = (more: { meeting?: Partial<Meeting>; items?: Item[]; attendees?: Attendee[] } = {}): Held => ({
  meeting: meeting(more.meeting),
  sections: [
    { tenant: TENANT, meeting: CODE, id: 'reports', position: 2, name: 'Reports' },
    { tenant: TENANT, meeting: CODE, id: 'new', position: 4, name: 'New business' },
  ],
  items: more.items ?? [
    item('minutes', 1, { kind: 'minutes', title: null, motion: null, mover: null, minutesOf: 'before' }),
    item('money', 3, { kind: 'report', title: null, motion: null, mover: null, reporter: 'Treasurer' }),
    item('benches', 5),
    item('hoses', 6, { motion: null, filled: hoses() }),
  ],
  attendees: more.attendees ?? [
    person('ana', 'Ana R.', { positions: ['President'] }),
    person('ben', 'Ben O.', { positions: ['Secretary'] }),
    person('cleo', 'Cleo M.'),
    person('dan', 'Dan W.'),
    person('eva', 'Eva S.'),
    person('finn', 'Finn L.'),
    person('gia', 'Gia B.', { votes: false }),
  ],
  motions: [],
  votes: [],
  hands: [],
  elections: [],
  candidates: [],
  ballots: [],
  turns: [],
  counts: [],
  files: [],
})

/** An election of the garden's at that meeting, up and open, with everybody but Cleo and Gia there. */
export const electing = (more: Partial<Held['elections'][number]> = {}): Held => {
  const from = garden({ meeting: { state: 'inSession', step: 'item:vote', quorum: 3, quorumSeen: { voters: 6, inDocuments: true, had: true }, startedAt: NOW }, items: [item('vote', 1, { kind: 'election', title: 'Secretary', motion: null, mover: null, effect: { what: 'office', position: { id: 'secretary', title: 'Secretary' }, how: 'elected', who: [], seats: more.seats ?? 1 } }), item('benches', 5)] })
  return {
    ...from,
    attendees: from.attendees.map((one) => ({ ...one, status: one.account === 'cleo' ? 'absent' : one.account === 'gia' ? 'excused' : 'here' })),
    elections: [{ tenant: TENANT, id: 'vote', meeting: CODE, position: 'secretary', title: 'Secretary', sits: ['officers'], seats: 1, kind: 'term', from: null, until: null, needsSecond: false, state: 'planned', ...more }],
  }
}
