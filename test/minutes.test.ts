import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Written } from '@fairgarden/meetings/lib/agenda'
import { lookOver, sendTellings } from '@fairgarden/meetings/lib/ballots/telling'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import { correctRecord, makeIt, type Press } from '@fairgarden/meetings/lib/live/deeds'
import type { Moved } from '@fairgarden/meetings/lib/live/doing'
import { topOf, type Held } from '@fairgarden/meetings/lib/live/held'
import { heldAt, lastDone, takeNotes, takeSummary, undo } from '@fairgarden/meetings/lib/live/holding'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { changesOf, scheduleMeeting, wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { toGiveByHand } from '@fairgarden/meetings/lib/minutes/drafting'
import { approvedWhere, correctedSince, couldApprove, moveToCorrect, nextToAsk, putForApproval } from '@fairgarden/meetings/lib/minutes/approved-where'
import { putMotionRight, putPeopleRight } from '@fairgarden/meetings/lib/minutes/correcting'
import { moverOf } from '@fairgarden/meetings/lib/minutes/in-record'
import { minutesEmail } from '@fairgarden/meetings/lib/minutes/mailing'
import { approvedOf, draftOf, draftsSent, keptOf, printAndSendMinutes, putIn, rightNow, sayRight, sendDraft, waitsForTheirs, wasSentAsItIs, withoutMinutes, type DraftNow } from '@fairgarden/meetings/lib/minutes/keeping'
import { pastMeetings } from '@fairgarden/meetings/lib/minutes/past'
import { putRight } from '@fairgarden/meetings/lib/minutes/putting-right'
import { asText } from '@fairgarden/meetings/lib/minutes/text'
import { writtenMinutes } from '@fairgarden/meetings/lib/minutes/written'
import type { Who } from '@fairgarden/meetings/lib/rights'
import type { Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { election, formOf, useMeetings, ZONE, type Meeting } from './helpers/meeting'
import { SITE_URL, TENANT } from './helpers/neighbors'
import { ana, ben, dan, eva, finn } from './helpers/people'
import { putElectionsVoteRight } from './helpers/put-right'

/** The minutes, from the end of a meeting until the next one has approved them. */

const { database, neighbors, siteOf, acting, begun } = useMeetings()
let site: Site
const EN = 'en' as const

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))
/** What the documents say of minutes, where a test has them say something. */
let terms: Record<string, unknown> | undefined
vi.mock('@fairgarden/meetings/lib/policy', async (own) => {
  const its = await own<typeof import('@fairgarden/meetings/lib/policy')>()
  return { ...its, askRules: ((one, question, ...more) => (question === 'minutes' && terms ? Promise.resolve({ answered: true, terms }) : its.askRules(one, question, ...more))) as typeof its.askRules }
})
beforeAll(() => void (site = siteOf()))
beforeEach(() => {
  store.clear()
  terms = undefined
})

const why = (reason: string) => expect.objectContaining({ why: reason }) as never
const top = (held: Held) => topOf(held.motions)!
const now = async (code: string) => (await heldAt(TENANT, code))!
const draft = async (code: string) => (await draftOf(site, code))!
const read = async ({ minutes }: Pick<DraftNow, 'minutes'>) => asText(await writtenMinutes(minutes, EN))

const benches = { title: 'Benches', motion: 'the organization have two benches.', mover: 'dan' }
const hoses = { title: 'Hoses', motion: 'the organization buy three hoses.', mover: 'eva' }
const secretary = election({ id: 'secretary', title: 'Secretary' })

type Its = Pick<Meeting, 'code' | 'press'>
const at = ({ press }: Its, item: string) => press('step', { step: `item:${item}` })
/** Somebody moves something else. */
const make = async ({ code }: Its, moved: Moved): Promise<Held> => {
  await makeIt({ ...acting(), code, form: formOf({}) } as Press, moved)
  return now(code)
}
/** What is before the meeting is seconded where it has to be, voted on, and decided. */
const vote = async ({ press, code }: Its, says: Record<string, string> = {}, method = 'voice'): Promise<Held> => {
  const motion = top(await now(code))
  if (!motion.seconded) await press('second', { motion: motion.id })
  await press('put-to-vote', { motion: motion.id, method })
  return press('decide', { motion: motion.id, adopted: 'yes', ...says })
}
const put = async (its: Its, item: string): Promise<Held> => {
  await at(its, item)
  return its.press('put', { item })
}
const over = async ({ press }: Its): Promise<Held> => {
  await press('step', { step: 'adjourn' })
  return press('adjourn')
}
/** On a day that is always the same one. */
const heldOn = async (code: string, day: string) =>
  database.pool.query(`update meetings_meetings set starts_at = ($2 || ' 19:00')::timestamp at time zone '${ZONE}', ends_at = ($2 || ' 21:00')::timestamp at time zone '${ZONE}', started_at = ($2 || ' 19:04')::timestamp at time zone '${ZONE}', adjourned_at = ($2 || ' 20:41')::timestamp at time zone '${ZONE}' where code = $1`, [code, day])
/** One that was held, with one thing adopted at it. */
const held = async (...things: Partial<Written>[]) => {
  const its = await begun(benches, ...things)
  await put(its, its.ids[0])
  await vote(its)
  return its
}
const bothSay = async (code: string) => {
  const { digest } = await draft(code)
  await sayRight(site, code, ana, 'chair', digest)
  await sayRight(site, code, ben, 'secretary', digest)
  return digest
}
/** Two of them have said that they are right, and everybody is sent them. */
const sent = async (code: string) => (await sendDraft(site, code, ben, await bothSay(code)))!
const letters = () => neighbors.kept.filter(({ to }) => to === 'delivery').map(({ body }) => body!.spec as Record<string, any>)
const printed = async () => new Uint8Array(Buffer.from('%PDF-1.7 the minutes'))

/** The next one of the members, that has begun, with the minutes of the last on its agenda. */
const next = async () => {
  const code = await scheduleMeeting(site, ben, { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 9), time: '18:30' }, lasts: 120, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
  return code
}
const opened = async (code: string, does: Meeting['press']): Promise<Meeting['press']> => {
  await database.pool.query("update meetings_meetings set starts_at = now() + interval '30 minutes', ends_at = now() + interval '2 hours' where code = $1", [code])
  let is = await does('open')
  await does('step', { step: 'order' })
  for (const { id } of is.attendees) is = await does('mark', { person: id, as: 'here' })
  return does
}
const pressAt = (code: string): Meeting['press'] => async (does, says = {}, who = ben) => {
  const { doIt } = await import('@fairgarden/meetings/lib/live/deeds')
  await doIt({ ...acting(who), code, form: formOf({ do: does, ...says }) } as Press)
  return now(code)
}
/** The next meeting is at the minutes of this one. */
const approving = async (of: string) => {
  const code = await next()
  const press = await opened(code, pressAt(code))
  const item = (await now(code)).items.find(({ kind, minutesOf }) => kind === 'minutes' && minutesOf === of)!.id
  await press('step', { step: `item:${item}` })
  return { code, press, item }
}

describe('what is in the minutes', () => {
  it('says what was done, in the past, and what became of each', async () => {
    const its = await begun(
      { kind: 'report', reporter: 'Treasurer', report: 'We have $2,140.' },
      benches,
      hoses,
      { title: 'Two beehives', motion: 'the organization keep two beehives.', mover: 'finn' },
      { title: 'Rain barrels', motion: 'the organization have rain barrels.', mover: 'dan' },
      { title: 'A sign', motion: 'the organization have a sign.', mover: 'dan' },
      { title: 'The gate', motion: 'the gate be open on Thursdays.', mover: 'eva' },
      { title: 'A walk', about: 'What the garden looks like.' },
      { title: 'Compost', motion: 'the compost be turned every week.', mover: 'finn' }
    )
    const [report, bench, hose, bees, barrels, sign, gate] = its.ids
    await at(its, report)
    await put(its, bench)
    await its.press('second', { motion: top(await now(its.code)).id })
    await make(its, { kind: 'amend', words: 'the organization have one bench.', mover: 'eva' })
    await vote(its)
    await vote(its, { for: '5', against: '1' }, 'counted')
    await put(its, hose)
    await vote(its, { adopted: 'no', for: '2', against: '4' }, 'counted')
    await put(its, bees)
    await its.press('second', { motion: top(await now(its.code)).id })
    await make(its, { kind: 'refer', committee: 'Tool Committee', mover: 'eva' })
    await vote(its)
    await put(its, barrels)
    await its.press('second', { motion: top(await now(its.code)).id })
    await make(its, { kind: 'postpone', until: 'next', mover: 'eva' })
    await vote(its)
    await put(its, sign)
    await its.press('second', { motion: top(await now(its.code)).id })
    await make(its, { kind: 'table', mover: 'eva' })
    await vote(its)
    // It was made and taken back: that is nothing the minutes need.
    await put(its, gate)
    await its.press('withdraw', { motion: top(await now(its.code)).id })
    await over(its)
    await heldOn(its.code, '2027-01-12')
    expect(await read(await draft(its.code))).toMatchInlineSnapshot(`
      "A regular meeting of the members was held on Tuesday, January 12, 2027. It was called to order at 7:04 PM. Ana R., President, chaired it, and Ben O., Secretary, kept the minutes.

      6 people who have a vote were there. That was enough to decide something: it took 5.

      Report of the Treasurer

      Cleo M. gave it, and it is attached.

      We have $2,140.

      Benches

      Dan W. moved that the organization have one bench. Adopted as amended. 5 for, 1 against.

      Hoses

      Eva S. moved that the organization buy three hoses. Lost. 2 for, 4 against.

      Two beehives

      Finn L. moved that the organization keep two beehives. Sent to the Tool Committee.

      Rain barrels

      Dan W. moved that the organization have rain barrels. Postponed until the next meeting.

      A sign

      Dan W. moved that the organization have a sign. Laid on the table.

      The meeting did not get to these, so they go to the next one:

      A walk

      Compost

      The meeting was adjourned at 8:41 PM."
    `)
  })

  it('has who answered what as the roll was called, a ballot with its tellers, and who was elected by how many votes', async () => {
    const its = await begun(benches, hoses, secretary)
    await put(its, its.ids[0])
    let is = top(await now(its.code))
    await its.press('second', { motion: is.id })
    await its.press('put-to-vote', { motion: is.id, method: 'roll-call' })
    const { attendees } = await now(its.code)
    for (const { id, name } of attendees) await its.press('answer', { motion: is.id, person: id, as: name === 'Finn L.' ? 'no' : name === 'Eva S.' ? 'abstain' : 'yes' })
    await its.press('decide', { motion: is.id, adopted: 'yes' })
    await put(its, its.ids[1])
    is = top(await now(its.code))
    await its.press('second', { motion: is.id })
    let ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Eva S.', 'teller-2': 'Finn L.' })).ballots.at(-1)!
    await its.press('count-ballot', { ballot: ballot.id, ballots: '6', blank: '1', 'not-counted': '1', 'why-not-counted': 'both boxes were marked', 'votes-yes': '3', 'votes-no': '1' })
    await its.press('declare-ballot', { ballot: ballot.id, adopted: 'yes' })
    await at(its, its.ids[2])
    await its.press('ask-names', { item: its.ids[2] })
    await its.press('nominate', { item: its.ids[2], candidate: 'Dan W.' })
    is = top(await now(its.code))
    const both = await its.press('nominate', { item: its.ids[2], candidate: 'Cleo M.' })
    for (const { id } of both.candidates) await its.press('stands', { candidate: id })
    await its.press('close-names', { item: its.ids[2] })
    ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Eva S.', 'teller-2': 'Finn L.' })).ballots.at(-1)!
    const [one, other] = ballot.choices
    await its.press('count-ballot', { ballot: ballot.id, ballots: '6', blank: '0', 'not-counted': '0', [`votes-${one.id}`]: '4', [`votes-${other.id}`]: '2' })
    await its.press('declare-ballot', { ballot: ballot.id })
    await over(its)
    await heldOn(its.code, '2027-01-12')
    const [past] = await pastMeetings(site, finn)
    expect(past.decided.map(({ title, outcome, elected }) => [title, outcome, elected])).toEqual([['Benches', 'adopted', []], ['Hoses', 'adopted', []], ['Secretary', 'done', [one.name]]])
    expect(await read(await draft(its.code))).toMatchInlineSnapshot(`
      "A regular meeting of the members was held on Tuesday, January 12, 2027. It was called to order at 7:04 PM. Ana R., President, chaired it, and Ben O., Secretary, kept the minutes.

      6 people who have a vote were there. That was enough to decide something: it took 5.

      Benches

      Dan W. moved that the organization have two benches. Adopted. 4 for, 1 against, 1 abstained. Yes: Ana R., Ben O., Cleo M., and Dan W. No: Finn L. Abstained: Eva S.

      Hoses

      Eva S. moved that the organization buy three hoses. Adopted. By ballot. 3 for, 1 against. 5 votes were cast. One ballot was blank. One could not be counted: “both boxes were marked.”

      Secretary

      Dan W. and Cleo M. stood. Dan W. was elected.

      Ballot 1: Dan W. 4. Cleo M. 2. 6 votes were cast. It took 4 votes to be elected.

      The meeting was adjourned at 8:41 PM."
    `)
  })

  it('never says who seconded, who stayed away or why, or that a report was accepted, and who was there only where the documents want that', async () => {
    const its = await begun(benches, { kind: 'report', reporter: 'Treasurer', report: 'We have $2,140.' })
    const { attendees } = its.now
    await its.press('mark', { person: attendees.find(({ name }) => name === 'Finn L.')!.id, as: 'absent' })
    await database.pool.query("update meetings_attendees set reason = 'He is in the hospital.', said = 'no' where account = 'finn'")
    await put(its, its.ids[0])
    await vote(its)
    await at(its, its.ids[1])
    await over(its)
    const is = await draft(its.code)
    const [says, kept] = [await read(is), JSON.stringify(is.minutes)]
    for (const never of ['second', 'Finn', 'hospital', 'accept', 'excused', 'absent']) expect(says.toLowerCase(), never).not.toContain(never.toLowerCase())
    // Neither do they keep whose account any of it is.
    for (const account of ['"dan"', '"finn"', '"ana"', 'hospital']) expect(kept, account).not.toContain(account)
    expect(is.minutes.names).toBeNull()
    terms = { 'list-names': true }
    expect(await read(await draft(its.code))).toContain('Who was there: Ana R., Ben O., Cleo M., Dan W., and Eva S.\n')
  })

  it('leaves out what whoever writes them leaves out, and puts in what they put in, until it is as the book has it again', async () => {
    const its = await begun(benches, hoses)
    await put(its, its.ids[1])
    const { id } = top(await now(its.code))
    await its.press('withdraw', { motion: id })
    await over(its)
    const has = async () => (await read(await draft(its.code))).includes('three hoses')
    expect(await has()).toBe(false)
    await putIn(site, its.code, ben, id, true)
    expect(await has()).toBe(true)
    await putIn(site, its.code, ben, id, null)
    expect(await has()).toBe(false)
    await expect(putIn(site, its.code, dan, id, true)).rejects.toThrow(why('not-yours'))
  })

  it('keeps what two people type of one thing at once', async () => {
    const its = await held()
    // The notes are for the two of them alone, and are in nothing that anybody is sent.
    await takeNotes(site, its.code, ben, its.ids[0], { from: '', to: 'Finn was loud.' })
    await over(its)
    const item = its.ids[0]
    await takeSummary(site, its.code, ben, item, { from: '', to: 'They stand by the pond.\n\nThe shed has the paint.' })
    const from = 'They stand by the pond.\n\nThe shed has the paint.'
    const [one, other] = await Promise.all([
      takeSummary(site, its.code, ben, item, { from, to: 'They stand by the pond.\n\nThe shed has the paint and the brushes.' }),
      takeSummary(site, its.code, ana, item, { from, to: 'From May on, they stand by the pond.\n\nThe shed has the paint.' }),
    ])
    const both = (await now(its.code)).items.find(({ id }) => id === item)!.summary
    expect([one, other]).toContain(both)
    expect(both).toBe('From May on, they stand by the pond.\n\nThe shed has the paint and the brushes.')
    expect(await read(await draft(its.code))).not.toContain('loud')
  })
})

describe('this is right', () => {
  it('takes two people, each once, and goes with any word that changes', async () => {
    const its = await held()
    await expect(sayRight(site, its.code, ana, 'chair', 'anything')).rejects.toThrow(why('too-early'))
    await over(its)
    const { digest } = await draft(its.code)
    await expect(sayRight(site, its.code, dan, 'chair', digest)).rejects.toThrow(why('not-yours'))
    await expect(sayRight(site, its.code, ana, 'secretary', digest)).rejects.toThrow(why('not-yours'))
    await expect(sayRight(site, its.code, ana, 'chair', 'what it was before')).rejects.toThrow(why('changed-since'))
    await sayRight(site, its.code, ana, 'chair', digest)
    await expect(sendDraft(site, its.code, ana, digest)).rejects.toThrow(why('not-right-yet'))
    expect([await waitsForTheirs(site, its.code, ben), await waitsForTheirs(site, its.code, ana)]).toEqual([true, false])
    await sayRight(site, its.code, ben, 'secretary', digest)
    // One more word, and it is nothing that either of them has looked at.
    await takeSummary(site, its.code, ben, its.ids[0], { from: '', to: 'They stand by the pond.' })
    const is = await draft(its.code)
    expect(rightNow(await keptOf(TENANT, its.code), is.digest)).toEqual({ chair: null, secretary: null })
    await expect(sendDraft(site, its.code, ben, digest)).rejects.toThrow(why('changed-since'))
    await expect(sendDraft(site, its.code, ben, is.digest)).rejects.toThrow(why('not-right-yet'))
    // Taken back to the letter, it is what they said that of.
    await takeSummary(site, its.code, ben, its.ids[0], { from: 'They stand by the pond.', to: '' })
    expect(rightNow(await keptOf(TENANT, its.code), (await draft(its.code)).digest)).toMatchObject({ chair: { account: 'ana', name: 'Ana R.' }, secretary: { account: 'ben' } })
  })

  it('is never for one person to say as both, also where one ran the meeting and kept the minutes', async () => {
    const its = await held()
    await over(its)
    await database.pool.query("update meetings_meetings set secretary = 'ana' where code = $1", [its.code])
    const { digest } = await draft(its.code)
    await sayRight(site, its.code, ana, 'chair', digest)
    await expect(sayRight(site, its.code, ana, 'secretary', digest)).rejects.toThrow(why('same-person'))
    // Whoever keeps minutes for the members can, though it was not them that evening.
    await sayRight(site, its.code, ben, 'secretary', digest)
    expect((await sendDraft(site, its.code, ana, digest))?.edition).toBeDefined()
  })
})

describe('sending the draft', () => {
  it('goes once, with the PDF and what was decided, to everybody who was invited, required, and as a draft', async () => {
    const its = await held(hoses)
    await over(its)
    await next()
    const digest = await bothSay(its.code)
    neighbors.kept.length = 0
    const [one, other] = await Promise.all([sendDraft(site, its.code, ben, digest), sendDraft(site, its.code, ana, digest)])
    expect([one, other].filter(Boolean)).toHaveLength(1)
    await printAndSendMinutes(site, (one ?? other)!, printed)
    await sendMailings(site)
    const those = letters()
    expect(those).toHaveLength(1)
    const [{ from, category, recipients, subject, files, text }] = those
    expect({ from, category, subject }).toMatchObject({ category: 'Required', subject: expect.stringContaining('Draft minutes: General meeting') })
    expect(JSON.stringify(from)).toContain('minutes')
    expect(JSON.stringify(recipients)).toContain('finn')
    expect(JSON.stringify(files)).toContain('minutes (draft).pdf')
    expect(text).toContain('This is a draft.')
    expect(text).toContain('two benches')
    expect(text).toContain(`${SITE_URL}/${its.code}/minutes`)
    expect((await changesOf(TENANT, its.code)).filter(({ what }) => what === 'minutes-sent')).toHaveLength(1)
    // Those very minutes go to nobody twice.
    expect(await sendDraft(site, its.code, ben, digest)).toBeUndefined()
  })

  it('says what is different where another draft follows, and has the first one as it was', async () => {
    const its = await held()
    await over(its)
    await printAndSendMinutes(site, await sent(its.code), printed)
    await sendMailings(site)
    neighbors.kept.length = 0
    await takeSummary(site, its.code, ben, its.ids[0], { from: '', to: 'They stand by the pond.' })
    expect(await wasSentAsItIs(site, its.code)).toBe('other')
    await printAndSendMinutes(site, await sent(its.code), printed)
    await sendMailings(site)
    const [{ text }] = letters()
    expect(text).toContain('They stand by the pond.')
    expect(text).toMatch(/different/i)
    const drafts = await draftsSent(TENANT, its.code)
    expect(drafts.map(({ nth, minutes }) => [nth, minutes.parts[0].entries[0].summary])).toEqual([[1, null], [2, 'They stand by the pond.']])
    for (const change of ["update meetings_minutes_editions set minutes = '{}'", 'delete from meetings_minutes_editions']) await expect(database.pool.query(change)).rejects.toMatchObject({ code: 'FGM02' })
  })

  it('goes on trying while Delivery is away, and goes without the PDF where nothing prints', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const its = await held()
    await over(its)
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    const is = await sent(its.code)
    await printAndSendMinutes(site, is, async () => {
      throw new Error('there is no browser')
    })
    await sendMailings(site)
    expect((await database.pool.query('select sent_at, attempts from meetings_mailings')).rows).toEqual([expect.objectContaining({ sent_at: null, attempts: expect.any(Number) })])
    neighbors.kept.length = 0
    neighbors.instead = () => undefined
    // A day later it is there again.
    await database.pool.query("update meetings_mailings set next_at = now() where next_at is not null")
    await sendMailings(site)
    const [letter] = letters()
    expect(letter.files ?? []).toEqual([])
    expect(letter.text).toContain('two benches')
    quiet.mockRestore()
  })
})

describe('until when they are to be sent', () => {
  it('reminds nobody where no document says when', async () => {
    const its = await held()
    await over(its)
    expect((await database.pool.query("select sub from meetings_emails where about->>'what' = 'minutes-due'")).rows).toEqual([])
    // They are still to be written.
    expect((await withoutMinutes(TENANT, ben)).map(({ code }) => code)).toEqual([its.code])
  })

  it('reminds both before, on the day, and after, and nobody once they are sent', async () => {
    terms = { 'draft-due': 14, remind: 3 }
    const its = await held()
    await over(its)
    const due = async () => (await database.pool.query("select sub, next_at as at from meetings_emails where about->>'what' = 'minutes-due' order by next_at, sub")).rows as { sub: string; at: Date }[]
    const today = wallAt(new Date(), ZONE).day
    const times = (await due()).map(({ sub, at: when }) => `${sub} ${wallAt(when, ZONE).day}`)
    expect(times.slice(0, 6)).toEqual([11, 14, 21].flatMap((days) => ['ana', 'ben'].map((sub) => `${sub} ${addDays(today, days)}`)))
    expect((await withoutMinutes(TENANT, ben)).map(({ code }) => code)).toEqual([its.code])
    expect(await withoutMinutes(TENANT, dan)).toEqual([])
    neighbors.kept.length = 0
    await sayRight(site, its.code, ana, 'chair', (await draft(its.code)).digest)
    await database.pool.query("update meetings_emails set next_at = now() where about->>'what' = 'minutes-due' and next_at = (select min(next_at) from meetings_emails where about->>'what' = 'minutes-due')")
    await sendEmails(site)
    const those = letters()
    expect(those).toHaveLength(2)
    expect(those.map(({ text }) => text).join('\n')).toContain('Ben O. still has to say that it is right.')
    expect(those.map(({ text }) => text).join('\n')).toContain('You still have to say that it is right.')
    const { digest } = await draft(its.code)
    await sayRight(site, its.code, ben, 'secretary', digest)
    await sendDraft(site, its.code, ben, digest)
    expect(await due()).toEqual([])
    expect(await withoutMinutes(TENANT, ben)).toEqual([])
  })
})

describe('approving them', () => {
  it('has nothing to correct for that the next meeting was put on another day since', async () => {
    const its = await held()
    const code = await next()
    await over(its)
    await sent(its.code)
    expect((await draftsSent(TENANT, its.code))[0].minutes.next).not.toBeNull()
    await opened(code, pressAt(code))
    expect(await wasSentAsItIs(site, its.code)).toBe('same')
  })

  it('has them as they were sent, with each correction that was agreed to, and none that was not', async () => {
    const its = await held(hoses)
    await over(its)
    await heldOn(its.code, '2026-12-01')
    await printAndSendMinutes(site, await sent(its.code), printed)
    const { press, item, code } = await approving(its.code)
    const [motion] = (await now(its.code)).motions
    // In words alone, beside what there are fields for.
    const correct = (about: string, says: Record<string, string>) => correctRecord({ ...acting(), code, form: formOf(says) } as Press, item, about, null)
    await correct(motion.id, { mover: moverOf(await now(its.code), motion), correction: 'It was one bench, and not two.' })
    await correct('else', { correction: 'The meeting began at 7:10 PM.' })
    let is = await now(code)
    const [one, other] = is.items.find(({ id }) => id === item)!.corrections
    await expect(press('approve-minutes', { item })).rejects.toThrow(why('corrections-open'))
    await press('settled', { item, which: one.id, end: 'agreed' })
    await press('settled', { item, which: other.id, end: 'rejected' })
    expect(await approvedOf(site, its.code)).toBeUndefined()
    is = await press('approve-minutes', { item })
    const approved = (await approvedOf(site, its.code))!
    expect(approved.approved).toEqual({ by: code, on: wallAt(new Date(), ZONE).day, corrections: [{ words: 'It was one bench, and not two.', about: 'Benches', motion: motion.id, end: 'agreed' }] })
    expect(approved.minutes).toEqual((await draftsSent(TENANT, its.code))[0].minutes)
    expect([approved.chair?.account, approved.secretary?.account]).toEqual(['ana', 'ben'])
    // Taken back at that meeting they are a draft again, and approved once more it is what they are.
    const last = (await lastDone(TENANT, code))!
    await undo(site, code, ben, last.revision)
    expect(await approvedOf(site, its.code)).toBeUndefined()
    await press('approve-minutes', { item })
    expect((await approvedOf(site, its.code))?.approved?.corrections).toHaveLength(1)
  })

  it('waits for that meeting to be over, or nobody could ever end it', async () => {
    const its = await begun({ kind: 'motion', title: 'Benches', motion: 'the organization buy two benches.' })
    const { press, item } = await approving(its.code)
    await expect(press('approve-minutes', { item })).rejects.toThrow(why('theirs-not-over'))
    // It is on the next agenda again, as long as nobody approved them.
    expect((await now(its.code)).meeting.state).toBe('inSession')
    await over(its)
    expect((await press('approve-minutes', { item })).items.find(({ id }) => id === item)!.outcome).toBe('adopted')
  })

  it('refuses every change to that meeting afterwards, by whatever way it comes', async () => {
    const its = await held(secretary)
    await at(its, its.ids[1])
    await its.press('ask-names', { item: its.ids[1] })
    await its.press('nominate', { item: its.ids[1], candidate: 'Dan W.' })
    await its.press('close-names', { item: its.ids[1] })
    await its.press('declare-alone', { item: its.ids[1] })
    await over(its)
    await its.press('tell', { seen: (await lookOver(site, its.code)).digest })
    await sendTellings(site)
    await sent(its.code)
    const { press, item } = await approving(its.code)
    await press('approve-minutes', { item })
    const { digest } = await draft(its.code)
    const [motion] = (await now(its.code)).motions
    const approved = why('minutes-approved')
    await expect(takeSummary(site, its.code, ben, its.ids[0], { from: '', to: 'More.' })).rejects.toThrow(approved)
    await expect(putIn(site, its.code, ben, motion.id, false)).rejects.toThrow(approved)
    await expect(sayRight(site, its.code, ana, 'chair', digest)).rejects.toThrow(approved)
    await expect(sendDraft(site, its.code, ben, digest)).rejects.toThrow(approved)
    await expect(putRight(site, its.code, ben, { of: `motion:${motion.id}`, about: 'Benches', why: 'It was lost.' }, (is, doing) => putMotionRight(is, motion.id, { text: 'the organization have two benches.', outcome: 'lost', count: null }, doing))).rejects.toThrow(approved)
    const last = await lastDone(TENANT, its.code)
    if (last) await expect(undo(site, its.code, ben, last.revision)).rejects.toThrow(approved)
    // And where nothing of the app asked first, the tables do.
    const { rows } = await database.pool.query<{ name: string }>("select tgrelid::regclass::text as name from pg_trigger where tgname like '%_keep_approved'")
    expect(rows.map(({ name }) => name.replaceAll('"', '')).sort()).toEqual(['ballot_counts', 'ballot_turns', 'ballots', 'candidates', 'changes', 'elections', 'files', 'items', 'meetings', 'motions', 'sections', 'votes', 'attendees'].map((name) => `meetings_${name}`).sort())
    const its_ = [its.code]
    for (const [change, values] of [
      ["update meetings_meetings set adjourned_at = now() where code = $1", its_],
      ["update meetings_items set outcome = 'lost' where meeting = $1", its_],
      ["update meetings_items set summary = 'x' where meeting = $1", its_],
      ["update meetings_motions set outcome = 'lost' where meeting = $1", its_],
      ["update meetings_attendees set status = 'absent' where meeting = $1", its_],
      ["update meetings_sections set name = 'x' where meeting = $1", its_],
      ["update meetings_elections set seats = 3 where meeting = $1", its_],
      ["update meetings_candidates set round = null where election in (select id from meetings_elections where meeting = $1)", its_],
      ["update meetings_changes set detail = '{}' where meeting = $1", its_],
      ["delete from meetings_motions where meeting = $1", its_],
      ["delete from meetings_attendees where meeting = $1", its_],
      ["delete from meetings_meetings where code = $1", its_],
    ] as [string, string[]][]) await expect(database.pool.query(change, values), change).rejects.toMatchObject({ code: 'FGM01' })
  })

  it('has something found later moved at the next meeting, and says it beside minutes that stay as they are', async () => {
    const its = await held()
    await over(its)
    await expect(moveToCorrect(site, finn, its.code, 'anything')).rejects.toThrow(why('too-early'))
    await sent(its.code)
    const { press, item, code } = await approving(its.code)
    await press('approve-minutes', { item })
    await over({ press, code })
    // There is no next one yet.
    expect(await nextToAsk(TENANT, finn, { code: its.code, body: 'membership' })).toBeUndefined()
    await expect(moveToCorrect(site, finn, its.code, 'anything')).rejects.toThrow(why('gone'))
    const third = await next()
    const words = 'the minutes of January 12, 2027 be corrected: It was one bench.'
    expect(await moveToCorrect(site, finn, its.code, words)).toMatchObject({ meeting: third })
    const before = (await approvedOf(site, its.code))!
    expect(await correctedSince(TENANT, its.code)).toEqual([])
    const does = await opened(third, pressAt(third))
    const asked = (await now(third)).items.find(({ minutesOf, kind }) => minutesOf === its.code && kind === 'motion')!
    expect([asked.motion, asked.mover]).toEqual([words, 'finn'])
    await put({ code: third, press: does }, asked.id)
    await vote({ code: third, press: does })
    expect((await correctedSince(TENANT, its.code)).map(({ item: { motion }, meeting }) => [motion, meeting.code])).toEqual([[words, third]])
    expect(await approvedOf(site, its.code)).toEqual(before)
  })

  it('is for another body where there is no next one of the same people, and never has all the members go over what a committee did', async () => {
    const its = await held()
    await over(its)
    await bothSay(its.code)
    await sendDraft(site, its.code, ben, (await draft(its.code)).digest)
    /** The first sentence of the email, which the page has as well. */
    const until = async () => (await minutesEmail(site, (await draftsSent(TENANT, its.code))[0], (await wholeMeeting(TENANT, its.code))!, { hasPrinted: false })).lede![0]
    const says = (inDays: number) => `This is a draft. The meeting on ${new Date(`${addDays(wallAt(new Date(), ZONE).day, inDays)}T12:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })} approves it.`
    expect(await approvedWhere(TENANT, its.code)).toBeUndefined()
    expect(await until()).toBe('This is a draft until a meeting approves it.')
    const board = await scheduleMeeting(site, ben, { body: 'board', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 5), time: '18:30' }, lasts: 60, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    expect((await couldApprove(TENANT, ben, { code: its.code, body: 'membership' })).map(({ code }) => code)).toEqual([board])
    expect(await couldApprove(TENANT, ben, { code: 'another', body: 'committee:tool' })).toHaveLength(1)
    const members = await next()
    expect((await couldApprove(TENANT, ben, { code: 'another', body: 'board' })).map(({ code }) => code)).toEqual([board])
    // The next one of the members has them by itself.
    expect((await approvedWhere(TENANT, its.code))?.code).toBe(members)
    await database.pool.query("update meetings_items set state = 'removed' where meeting = $1 and kind = 'minutes'", [members]).catch(() => database.pool.query("delete from meetings_items where meeting = $1 and kind = 'minutes'", [members]))
    await expect(putForApproval(site, dan, its.code, board)).rejects.toThrow(why('not-yours'))
    await putForApproval(site, ben, its.code, board)
    await putForApproval(site, ben, its.code, board)
    expect((await now(board)).items.filter(({ minutesOf }) => minutesOf === its.code)).toHaveLength(1)
    expect((await approvedWhere(TENANT, its.code))?.code).toBe(board)
    // It is that one that everybody is told of, and not the next of the members.
    expect(await until()).toBe(says(5))
    // A day after its time nobody opens it any more: there is another to put them on, and nothing is said of the one that passed.
    const isOver = (ago: string) => database.pool.query('update meetings_meetings set starts_at = now() - $2::interval - interval \'1 hour\', ends_at = now() - $2::interval where code = $1', [board, ago])
    await isOver('20 hours')
    expect((await approvedWhere(TENANT, its.code))?.code).toBe(board)
    await isOver('25 hours')
    expect(await approvedWhere(TENANT, its.code)).toBeUndefined()
    expect(await until()).toBe('This is a draft until a meeting approves it.')
    const later = await scheduleMeeting(site, ben, { body: 'board', kind: 'regular', title: null, purpose: null, at: { day: addDays(wallAt(new Date(), ZONE).day, 12), time: '18:30' }, lasts: 60, where: { at: 'call' }, joinUrl: 'https://meet.example.org/garden', timeZone: ZONE })
    await putForApproval(site, ben, its.code, later)
    expect((await approvedWhere(TENANT, its.code))?.code).toBe(later)
    // One that somebody opened has them for as long as it isn't over.
    await database.pool.query("update meetings_meetings set state = 'gathering' where code = $1", [board])
    expect((await approvedWhere(TENANT, its.code))?.code).toBe(board)
  })
})

describe('putting right what was written down', () => {
  it('changes the record, says why, and takes both of them again', async () => {
    const its = await begun(benches)
    await put(its, its.ids[0])
    await vote(its, { for: '5', against: '1' }, 'counted')
    await over(its)
    await bothSay(its.code)
    const [motion] = (await now(its.code)).motions
    const reads = 'the organization have two benches.'
    const right = (is: Parameters<typeof putMotionRight>[2], reason = 'It was counted wrong.') => putRight(site, its.code, ben, { of: `motion:${motion.id}`, about: 'Benches', why: reason }, (held_, doing) => putMotionRight(held_, motion.id, is, doing))
    await expect(right({ text: reads, outcome: 'adopted', count: { for: 5, against: 1 } })).rejects.toThrow(why('nothing-other'))
    await expect(right({ text: reads, outcome: 'adopted', count: { for: 9, against: 1 } })).rejects.toThrow(why('too-many-votes'))
    await expect(right({ text: '', outcome: 'adopted', count: { for: 4, against: 2 } })).rejects.toThrow(why('needs-words'))
    await right({ text: 'the organization have three benches.', outcome: 'adopted', count: { for: 4, against: 2 }, mover: { mover: 'eva', moverName: null } })
    const is = await draft(its.code)
    expect(await read(is)).toContain('Eva S. moved that the organization have three benches. Adopted. 4 for, 2 against.')
    expect(rightNow(await keptOf(TENANT, its.code), is.digest)).toEqual({ chair: null, secretary: null })
    expect((await changesOf(TENANT, its.code))[0]).toMatchObject({ what: 'record-corrected', by: 'ben', detail: { about: 'Benches', why: 'It was counted wrong.' } })
    await right({ text: 'the organization have three benches.', outcome: 'lost', count: { for: 2, against: 4 } })
    expect((await now(its.code)).items[0].outcome).toBe('lost')
  })

  it('tells the other services once more who was elected, before the approval', async () => {
    const its = await begun(secretary)
    const [item] = its.ids
    await at(its, item)
    await its.press('ask-names', { item })
    for (const candidate of ['Dan W.', 'Eva S.']) await its.press('nominate', { item, candidate })
    for (const { id } of (await now(its.code)).candidates) await its.press('stands', { candidate: id })
    await its.press('close-names', { item })
    const ballot = (await its.press('open-ballot', { method: 'paper', 'teller-1': 'Cleo M.', 'teller-2': 'Finn L.' })).ballots.at(-1)!
    const [one, other] = ballot.choices
    await its.press('count-ballot', { ballot: ballot.id, ballots: '6', blank: '0', 'not-counted': '0', [`votes-${one.id}`]: '4', [`votes-${other.id}`]: '2' })
    await its.press('declare-ballot', { ballot: ballot.id })
    await over(its)
    await its.press('tell', { seen: (await lookOver(site, its.code)).digest })
    await sendTellings(site)
    const told = () => neighbors.kept.filter(({ path }) => /results$/.test(path)).map(({ body }) => body!.spec as { revision: number; takesOffice: { account: string }[] })
    expect(told().map(({ revision, takesOffice }) => [revision, takesOffice.map(({ account }) => account)])).toEqual([[1, [one.name === 'Dan W.' ? 'dan' : 'eva']]])
    const votes = { [`${ballot.id} ${one.id}`]: 2, [`${ballot.id} ${other.id}`]: 4 }
    await putElectionsVoteRight(site, its.code, ben, { election: item, about: 'Secretary', why: 'The two were mixed up.' }, () => ({ votes }))
    await sendTellings(site)
    expect(told().map(({ revision, takesOffice }) => [revision, takesOffice.map(({ account }) => account)]).at(-1)).toEqual([2, [other.name === 'Dan W.' ? 'dan' : 'eva']])
    expect(await read(await draft(its.code))).toContain(`${other.name} was elected`)
  })

  it('counts whoever was there after all', async () => {
    const its = await held()
    await over(its)
    const { attendees } = await now(its.code)
    const doing = { besides: [{ name: 'Gia B.', votes: true }], there: attendees.filter(({ name }) => name !== 'Finn L.').map(({ id }) => id) }
    await putRight(site, its.code, ben, { of: 'people', about: null, why: 'Finn left before it began.' }, (is, how) => putPeopleRight(is, doing, how))
    const is = await now(its.code)
    expect(is.attendees.map(({ name, status }) => [name, status])).toEqual(expect.arrayContaining([['Finn L.', 'absent'], ['Gia B.', 'here']]))
    expect((await draft(its.code)).minutes.there).toBe(6)
  })
})

describe('the meetings that are over', () => {
  it('has what was decided at each, by the newest, and finds a motion and what everybody was sent of it', async () => {
    const first = await held(hoses)
    await put(first, first.ids[1])
    await vote(first, { adopted: 'no' })
    await over(first)
    await takeSummary(site, first.code, ben, first.ids[0], { from: '', to: 'They stand by the café.' })
    await heldOn(first.code, '2026-11-10')
    const past = (who: Who, find?: string) => pastMeetings(site, who, find ? { find } : {})
    expect((await past(finn)).map(({ year, minutes, decided }) => [year, minutes, decided.map(({ title, outcome }) => `${title}: ${outcome}`)])).toEqual([[2026, null, ['Benches: adopted', 'Hoses: lost']]])
    // Nobody was sent that yet, so it is not to be found.
    expect(await past(finn, 'cafe')).toEqual([])
    await sent(first.code)
    expect((await past(finn, 'CAFE pond')).length).toBe(0)
    expect((await past(finn, 'cafe')).map(({ minutes, found }) => [minutes, found])).toEqual([['draft', [{ title: 'Benches', text: 'They stand by the café.' }]]])
    expect((await past(finn, 'three hoses'))[0].found).toEqual([{ title: 'Hoses', text: 'Eva S. moved that the organization buy three hoses.' }])
  })
})

describe('who is given a copy on paper', () => {
  it('is whoever was there and has no account, and nobody who was only invited', () => {
    const of = (account: string | null, status: 'here' | 'online' | 'left' | 'absent' | 'excused') => ({ account, status })
    expect(toGiveByHand([of(null, 'here'), of(null, 'left'), of(null, 'absent'), of(null, 'excused'), of('ana', 'here')])).toBe(2)
  })
})
