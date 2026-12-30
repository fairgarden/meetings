import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addFile, addItem, changeItem, fillItem, openFile, removeFile, reportOn, type Written } from '@fairgarden/meetings/lib/agenda'
import { begunFrom, boxOf, DOCUMENT, DOCUMENT_FOLLOWS, openBlanks, type Filled } from '@fairgarden/meetings/lib/blanks'
import { documentIn, filledIn, type FillingContext } from '@fairgarden/meetings/lib/filling'
import { itemInWords, namesAt, type Around } from '@fairgarden/meetings/lib/in-words'
import { changesOf, scheduleMeeting, wholeMeeting, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { missingIn } from '@fairgarden/meetings/lib/notices'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import { noticeAsksForWords } from '@fairgarden/meetings/lib/planning-rules'
import { keepsTemplates } from '@fairgarden/meetings/lib/rights'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { askedBox, blanksIn, documentOf, wordsOfTemplate } from '@fairgarden/meetings/lib/template-forms'
import { beginTemplate, changeTemplate, moveTemplate, offerTemplate, removeTemplate, templateOf, templatesAt, templatesOf, type TemplateSaid } from '@fairgarden/meetings/lib/templates'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { useDatabase } from './helpers/database'
import { TENANT, useNeighbors } from './helpers/neighbors'
import { ana, ben, dan, eva, finn, vera } from './helpers/people'

/** What a motion is made from, and what becomes of its blanks from the form it is written in to the meeting. */

vi.mock('@fairgarden/meetings/lib/storage', () => {
  const kept = new Map<string, Buffer>()
  return {
    storage: async () => ({
      upload: async (key: string, content: Buffer) => void kept.set(key, content),
      download: async (key: string) => new Blob([new Uint8Array(kept.get(key)!)]),
      delete: async (key: string) => void kept.delete(key),
    }),
  }
})

const database = useDatabase()
useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)
const NOW = new Date('2027-01-05T15:00:00Z')

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_templates, meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
})

const form = (boxes: Record<string, string | undefined>): FormData => {
  const filled = new FormData()
  for (const [name, value] of Object.entries(boxes)) if (value !== undefined) filled.set(name, value)
  return filled
}

const GIVE: TemplateSaid = {
  name: 'Give to another group',
  motion: 'the organization give [how much] to [whom].',
  blanks: [
    { name: 'how much', kind: 'money', canWait: true },
    { name: 'whom', kind: 'words', canWait: false, help: 'The name of the group.' },
  ],
  document: { name: 'the request' },
}
const ready = async (said = GIVE) => {
  const id = await beginTemplate(site, said, 'ben', 'en')
  await changeTemplate(site, id, said, { isReady: true })
  return id
}
/** What the members are offered at a meeting of theirs. */
const listed = async (of: Pick<Site, 'tenant'> = site) => (await templatesOf(of, 'en')).filter(({ isOffered, isForCommittees }) => isOffered && !isForCommittees).map(({ name }) => name)

describe('the templates of an organization', () => {
  it('are the three that come with the app, and their own after those once they are finished', async () => {
    expect(await listed()).toEqual(['Buy something', 'Take on a project', 'Hold an event'])
    const id = await beginTemplate(site, GIVE, 'ben', 'en')
    // Nobody has said yet what its blanks ask for.
    expect(await listed()).toHaveLength(3)
    expect(await templateOf(site, id, 'en')).toMatchObject({ isBegun: true, isOffered: false, isGiven: false })
    await changeTemplate(site, id, GIVE, { isReady: true })
    expect(await listed()).toEqual(['Buy something', 'Take on a project', 'Hold an event', 'Give to another group'])
    expect(await templateOf(site, id, 'en')).toMatchObject({ ...GIVE, isBegun: false })
    // With a new blank in it that nobody was asked about, it waits for that again.
    await changeTemplate(site, id, { ...GIVE, motion: 'the organization give [how much] to [whom] for [what].' }, { isReady: false })
    expect(await listed()).toHaveLength(3)
    expect(await listed({ tenant: '6bc.garden' })).toHaveLength(3)
  })

  it('are in the order somebody puts them in, and without those that are left out', async () => {
    const id = await ready()
    await moveTemplate(site, id, null, 'en')
    await moveTemplate(site, 'event', id, 'en')
    expect(await listed()).toEqual(['Give to another group', 'Hold an event', 'Buy something', 'Take on a project'])
    await offerTemplate(site, 'buy', false, 'en')
    expect(await listed()).toEqual(['Give to another group', 'Hold an event', 'Take on a project'])
    expect(await templateOf(site, 'buy', 'en')).toMatchObject({ isLeftOut: true, isOffered: false })
    await offerTemplate(site, 'buy', true, 'en')
    expect(await listed()).toEqual(['Give to another group', 'Hold an event', 'Buy something', 'Take on a project'])
  })

  it('are taken away where they are their own, and only left out where they come with the app', async () => {
    const id = await ready()
    await expect(offerTemplate(site, id, false, 'en')).rejects.toMatchObject({ why: 'gone' })
    await expect(removeTemplate(site, 'buy')).rejects.toMatchObject({ why: 'gone' })
    await expect(changeTemplate(site, 'buy', GIVE, { isReady: true })).rejects.toMatchObject({ why: 'gone' })
    await removeTemplate(site, id)
    await expect(removeTemplate(site, id)).rejects.toMatchObject({ why: 'gone' })
    expect(await listed()).toHaveLength(3)
  })

  it('are two more for a committee, for its own people', async () => {
    const at = async (body: string) => (await templatesAt(site, body, 'en')).map(({ name }) => name)
    expect([await at('membership'), await at('committee:tool')]).toEqual([['Buy something', 'Take on a project', 'Hold an event'], ['Buy something', 'Take on a project', 'Hold an event', 'Add somebody to a committee', 'Somebody leaves a committee']])
    await offerTemplate(site, 'join', false, 'en')
    expect(await at('committee:tool')).not.toContain('Add somebody to a committee')
  })

  it('are for whoever chairs a body or keeps its minutes, and any officer', () => {
    expect([ana, ben, vera, dan, eva, finn].map(keepsTemplates)).toEqual([true, true, true, true, false, false])
  })
})

describe('what somebody writes for one', () => {
  const STARTS = { plain: 'I move that', named: 'moves that', word: 'to', begins: 'the organization' }
  const words = (motion: string, name = 'Lend something') => wordsOfTemplate(form({ name, motion }), STARTS)

  it('has its blanks found in it, each with a name that has nothing around it', () => {
    expect(words('I move that the organization lend [ what ]\nto ［whom］')).toEqual({ name: 'Lend something', motion: 'the organization lend [what] to [whom].' })
    // Without any blank it says the same each time, which is allowed.
    expect(words('the organization thank its volunteers.')).toEqual({ name: 'Lend something', motion: 'the organization thank its volunteers.' })
  })

  it('is told what is wrong with a bracket, and by which name', () => {
    expect(words('the organization lend [what to [whom].').wrong).toEqual({ why: 'not-closed', name: 'what to' })
    expect(words('lend [what] to [What]').wrong).toEqual({ why: 'twice', name: 'What' })
    for (const nothing of ['', '  ', 'the organization ']) expect(words(nothing).wrong).toEqual({ why: 'needs-words' })
    expect(words('lend [what]', ' ').name).toBeNull()
  })

  it('says of each blank what it asks for; one that the form had no boxes for is still to be asked about', () => {
    const [what, whom] = [askedBox('what'), askedBox('whom')]
    const motion = 'lend [what] to [whom].'
    const boxes = { [what.kind]: 'words', [what.help]: ' A tool ', [whom.kind]: 'person', [whom.waits]: 'yes' }
    expect(blanksIn(form(boxes), motion, [])).toEqual({ isWhole: true, blanks: [{ name: 'what', kind: 'words', help: 'A tool', canWait: false }, { name: 'whom', kind: 'person', help: null, canWait: true }] })
    expect(blanksIn(form({ [what.kind]: 'number' }), motion, [{ name: 'Whom', kind: 'committee', canWait: true }])).toEqual({ isWhole: false, blanks: [{ name: 'what', kind: 'number', help: null, canWait: false }, { name: 'whom', kind: 'committee', help: null, canWait: true }] })
    expect(blanksIn(form({ [what.kind]: 'nonsense', [whom.kind]: 'date' }), motion, []).blanks.map(({ kind }) => kind)).toEqual(['words', 'date'])
    expect([documentOf(form({})), documentOf(form({ document: 'yes' })), documentOf(form({ document: 'yes', 'document-name': 'the quote' }))]).toEqual([null, undefined, { name: 'the quote' }])
  })
})

const COMMITTEES = [{ id: 'tool', name: 'Tool Committee' }]
const context: FillingContext = { people: [{ account: 'dan', name: 'Dan W.' }, { account: null, name: 'Rosa Lind' }], committees: COMMITTEES, locale: 'en', day: '2027-01-12', by: 'eva', now: NOW }
const is = (name: string) => boxOf(name).is
const begun = async (id: string) => begunFrom((await templateOf(site, id, 'en'))!)
const fill = (filled: Filled, boxes: Record<string, string | undefined>, more: { openOnly?: boolean } = {}) => filledIn(form(boxes), filled, context, more)
const read = async (filled: Filled) => {
  const around: Around = { locale: 'en', timeZone: ZONE, dates: new Map(), names: new Map([['eva', 'Eva S.']]), body: 'membership' }
  const { motion, atMeeting, notes } = await itemInWords({ kind: 'motion', title: 'One', motion: null, mover: 'eva', moverName: null, reporter: null, minutesOf: null, fromOutcome: null, fromCommittee: null, effect: null, filled }, around)
  return [motion, atMeeting, ...notes]
}
const read1 = async (id: string, boxes: Record<string, string | undefined>, document?: Record<string, string>) => {
  const from = await begun(id)
  const done = fill(from, boxes)
  if ('wrong' in done) return done.wrong
  const its = document && from.document ? documentIn(form(document), from.document, context, { hasScript: true }) : { document: from.document }
  return 'wrong' in its ? its.wrong : read({ ...done.filled, document: its.document })
}
const AT_MEETING = (name: string) => ({ [boxOf(name).open]: 'yes', [boxOf(name).waits]: 'meeting' })
const BY_TOOLS = (name: string) => ({ [boxOf(name).open]: 'yes', [boxOf(name).waits]: 'committee', [boxOf(name).committee]: 'tool' })

describe('a motion that is made from one', () => {
  it('to buy something says how much and what, or leaves how much open', async () => {
    const what = { [is('what')]: 'paperclips' }
    expect(await read1('buy', { [is('how much')]: '5', ...what })).toEqual(['Eva S. moves that the organization allocate $5 to the purchase of paperclips.', null])
    expect(await read1('buy', { ...AT_MEETING('how much'), ...what })).toEqual(['Eva S. moves that the organization allocate ______ (how much: to be filled in at the meeting) to the purchase of paperclips.', 'To be filled in at the meeting: how much.'])
    expect(await read1('buy', { ...BY_TOOLS('how much'), ...what })).toEqual(['Eva S. moves that the organization allocate ______ (how much) to the purchase of paperclips.', null, 'Eva S. suggests that the Tool Committee works out how much.'])
    // What it is about can't wait, and nothing is no amount for it.
    expect(await read1('buy', { ...AT_MEETING('how much'), ...AT_MEETING('what') })).toEqual({ [is('what')]: 'needs-words' })
    expect(await read1('buy', { [is('how much')]: '0', ...what })).toEqual({ [is('how much')]: 'needs-money-now' })
  })

  it('to take on a project has its budget and its document, each open by itself', async () => {
    const name = { [is('name')]: 'Cold frame' }
    const there = { [DOCUMENT_FOLLOWS]: 'yes' }
    expect(await read1('project', { ...name, [is('how much')]: '1,250.50' }, there)).toEqual(['Eva S. moves that the organization take on the project “Cold frame”, with an overall budget of $1,250.50, as its document has it.', null, 'Still to be added: the project document.'])
    expect(await read1('project', { ...name, [is('how much')]: '0' }, there)).toContain('Eva S. moves that the organization take on the project “Cold frame”, at no cost, as its document has it.')
    expect(await read1('project', { ...name, ...AT_MEETING('how much') }, BY_TOOLS(DOCUMENT))).toEqual([expect.stringContaining('______ (how much: to be filled in at the meeting)'), 'To be filled in at the meeting: how much.', 'Eva S. suggests that the Tool Committee writes the project document.'])
    // One committee is asked for all of it in one sentence.
    expect(await read1('project', { ...name, ...BY_TOOLS('how much') }, BY_TOOLS(DOCUMENT))).toEqual([expect.stringContaining('______ (how much)'), null, 'Eva S. suggests that the Tool Committee works out how much, and writes the project document.'])
    expect(await read1('project', { ...name, [is('how much')]: '90' }, AT_MEETING(DOCUMENT))).toContain('To be brought to the meeting: the project document.')
    // Neither there nor said to be still to be written.
    expect(await read1('project', { ...name, [is('how much')]: '90' }, {})).toEqual({ [is(DOCUMENT)]: 'needs-document' })
  })

  it('to hold an event says what and when, or leaves the date open', async () => {
    const what = { [is('what')]: 'a seed swap' }
    expect(await read1('event', { ...what, [is('the date')]: '2027-05-15' })).toEqual(['Eva S. moves that the organization hold a seed swap on Saturday, May 15, 2027.', null])
    expect(await read1('event', { ...what, ...AT_MEETING('the date') })).toEqual(['Eva S. moves that the organization hold a seed swap on ______ (the date: to be filled in at the meeting).', 'To be filled in at the meeting: the date.'])
    expect(await read1('event', { ...what, ...BY_TOOLS('the date') })).toContain('Eva S. suggests that the Tool Committee works out the date.')
  })

  it('is told what is wrong with an amount, a date, a number, or a name', async () => {
    const wrong = async (id: string, name: string, typed: string) => {
      const done = fill(await begun(id), { [is(name)]: typed, [is('what')]: 'chairs' })
      return 'wrong' in done ? done.wrong[is(name)] : undefined
    }
    for (const typed of ['five', '-5', '5.555', '12,34', '1e6', '99999999999']) expect(await wrong('buy', 'how much', typed), typed).toBe('not-money')
    for (const typed of ['tomorrow', '2027-02-30', '05/15/2027']) expect(await wrong('event', 'the date', typed), typed).toBe('not-date')
    expect(await wrong('event', 'the date', '2027-01-11')).toBe('date-over')
    expect([await wrong('buy', 'how much', ''), await wrong('event', 'the date', '')]).toEqual(['needs-money', 'needs-date'])
    const one: Filled = { from: 'x', words: 'have [who] ask [which one] for [how many].', blanks: [{ name: 'who', kind: 'person' as const }, { name: 'which one', kind: 'committee' as const }, { name: 'how many', kind: 'number' as const }].map((blank) => ({ ...blank, canWait: false, is: null, waits: null })) }
    expect(fill(one, { [is('who')]: 'Nobody', [is('how many')]: 'a few' })).toEqual({ wrong: { [is('who')]: 'not-person', [is('which one')]: 'needs-committee', [is('how many')]: 'not-number' } })
    expect(await read((fill(one, { [is('who')]: 'dan w.', [is('which one')]: 'tool', [is('how many')]: '1,200' }) as { filled: Filled }).filled)).toEqual(['Eva S. moves that have Dan W. ask Tool Committee for 1,200.', null])
  })

  it('has something filled in, where that is all that is asked', async () => {
    const { filled } = fill(await begun('buy'), { ...AT_MEETING('how much'), [is('what')]: 'paperclips' }) as { filled: Filled }
    const nothing = { [is('how much')]: ' ' }
    expect(fill(filled, nothing, { openOnly: true })).toEqual({ wrong: { [is('how much')]: 'needs-money-now' } })
    const { filled: now } = fill(filled, { [is('how much')]: '5' }, { openOnly: true }) as { filled: Filled }
    // Once something was in it, nothing leaves it open again.
    expect((fill(now, nothing, { openOnly: true }) as { filled: Filled }).filled.blanks[0].is).toBeNull()
  })

  it('knows who filled a blank in and when, and goes on knowing where nothing is another', async () => {
    const boxes = { [is('how much')]: '5', [is('what')]: 'paperclips' }
    const { filled } = fill(await begun('buy'), boxes) as { filled: Filled }
    expect(filled.blanks[0]).toMatchObject({ is: { money: 5, currency: 'USD' }, by: 'eva', at: NOW.toISOString() })
    const again = filledIn(form({ ...boxes, [is('what')]: 'pens' }), filled, { ...context, by: 'ben', now: new Date('2027-01-06T15:00:00Z') }) as { filled: Filled }
    expect(again.filled.blanks.map(({ by }) => by)).toEqual(['eva', 'ben'])
  })
})

const BLANK: Written = { kind: 'motion', title: null, motion: null, about: null, mover: null, moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }
const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: { at: 'new', said: { ...UNSAID, name: 'The tool shed', ours: true }, isListed: false }, joinUrl: null, timeZone: ZONE }
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const itemOf = async (code: string, id: string) => (await whole(code)).items.find((one) => one.id === id)!
const said = async (code: string, id: string) => {
  const { attendees, meeting } = await whole(code)
  const { motion, atMeeting, notes, since } = await itemInWords(await itemOf(code, id), { locale: 'en', timeZone: ZONE, dates: new Map(), names: namesAt(attendees), body: meeting.body })
  return { motion, atMeeting, notes, since }
}
const PDF = Buffer.from('%PDF-1.4\n%%EOF\n')
/** One on an agenda, made from a template by Eva with what is open left to the meeting. */
const put = async (code: string, id: string, boxes: Record<string, string>) => {
  const { filled } = fill(await begun(id), boxes) as { filled: Filled }
  return (await addItem(site, code, eva, { ...BLANK, title: 'One', mover: 'eva', filled })).id
}
const CLIPS = { ...AT_MEETING('how much'), [is('what')]: 'paperclips' }
const fillAt = (code: string, who: typeof eva, id: string, typed: string) =>
  fillItem(site, code, who, id, (filled, says) => (filledIn(form({ [is('how much')]: typed }), filled, { ...context, by: who.sub, says }, { openOnly: true }) as { filled: Filled }).filled)

describe('a motion with a blank on an agenda', () => {
  it('keeps its words and its blanks, whatever becomes of its template', async () => {
    const code = await scheduleMeeting(site, ben, MONTHLY)
    const template = await ready()
    const id = await put(code, template, { ...AT_MEETING('how much'), [is('whom')]: 'the shelter' })
    const before = await said(code, id)
    expect(before.motion).toBe('Eva S. moves that the organization give ______ (how much: to be filled in at the meeting) to the shelter.')
    await changeTemplate(site, template, { ...GIVE, motion: 'the organization donate [a sum] to [whom].' }, { isReady: true })
    expect(await said(code, id)).toEqual(before)
    await removeTemplate(site, template)
    expect(await said(code, id)).toEqual(before)
    await fillAt(code, eva, id, '40')
    expect((await said(code, id)).motion).toBe('Eva S. moves that the organization give $40 to the shelter.')
  })

  it('is filled in by whoever moved it, or keeps the meeting, and by nobody else', async () => {
    const code = await scheduleMeeting(site, ben, MONTHLY)
    const id = await put(code, 'buy', CLIPS)
    await expect(fillAt(code, finn, id, '5')).rejects.toMatchObject({ why: 'not-yours' })
    await fillAt(code, eva, id, '5')
    expect(openBlanks((await itemOf(code, id)).filled!)).toEqual([])
    // Whoever keeps it puts it right, and can leave it open again.
    await fillAt(code, ben, id, '6')
    expect((await itemOf(code, id)).filled!.blanks[0]).toMatchObject({ is: { money: 6, currency: 'USD' }, by: 'ben' })
    await fillAt(code, ben, id, '')
    expect((await said(code, id)).atMeeting).toBe('To be filled in at the meeting: how much.')
    expect((await changesOf(TENANT, code)).filter(({ what }) => what === 'item-filled')).toHaveLength(3)
    // Once the meeting has begun it is filled in there.
    await database.pool.query("update meetings_meetings set state = 'open' where code = $1", [code])
    await expect(fillAt(code, eva, id, '7')).rejects.toMatchObject({ why: 'over' })
  })

  it('is one of the things a notice says too little about, where it has to say what is decided', async () => {
    const special = await scheduleMeeting(site, ben, { ...MONTHLY, kind: 'special', purpose: 'To buy paperclips.' })
    const id = await put(special, 'buy', CLIPS)
    const missing = async (code: string) => {
      const all = await whole(code)
      return missingIn(all, { asksForWords: await noticeAsksForWords(site, 'membership', all.meeting.kind) })
    }
    expect(await missing(special)).toEqual(['blanks'])
    await fillAt(special, eva, id, '5')
    expect(await missing(special)).toEqual([])
    const regular = await scheduleMeeting(site, ben, MONTHLY)
    await put(regular, 'buy', CLIPS)
    expect(await missing(regular)).toEqual([])
  })

  it('has its document by the file that it is, and is without one again once that is taken away', async () => {
    const code = await scheduleMeeting(site, ben, MONTHLY)
    const id = await put(code, 'project', { [is('name')]: 'Cold frame', [is('how much')]: '90' })
    await addFile(site, eva, id, { name: 'Sketch.pdf', bytes: PDF })
    expect((await itemOf(code, id)).filled!.document).toEqual({ name: 'the project document', file: null, waits: null })
    await addFile(site, eva, id, { name: 'Cold frame.pdf', bytes: PDF, isDocument: true })
    const { files } = await whole(code)
    const { document } = (await itemOf(code, id)).filled!
    expect(files.find((one) => one.id === document!.file)?.name).toBe('Cold frame.pdf')
    expect((await said(code, id)).notes).toEqual([])
    await expect(addFile(site, finn, id, { name: 'Mine.pdf', bytes: PDF, isDocument: true })).rejects.toMatchObject({ why: 'not-yours' })
    await removeFile(site, code, eva, { item: id, id: document!.file! })
    expect((await said(code, id)).notes).toEqual(['Still to be added: the project document.'])
    // A motion that asks for none has no place for it.
    const other = await put(code, 'buy', CLIPS)
    await expect(addFile(site, eva, other, { name: 'Quote.pdf', bytes: PDF, isDocument: true })).rejects.toMatchObject({ why: 'wrong' })
  })
})

describe('a motion that comes back from a committee', () => {
  const refer = async (code: string) => {
    await database.pool.query("update meetings_meetings set state = 'adjourned', starts_at = now() - interval '9 days', ends_at = now() - interval '9 days' + interval '2 hours' where code = $1", [code])
    await database.pool.query("update meetings_items set outcome = 'referred', from_committee = 'Tool Committee' where meeting = $1 and title = 'One'", [code])
  }

  it('is there again once, with its mover, its document and its blanks, and says what the committee found out', async () => {
    const first = await scheduleMeeting(site, ben, MONTHLY)
    const id = await put(first, 'project', { [is('name')]: 'Cold frame', ...BY_TOOLS('how much') })
    await addFile(site, eva, id, { name: 'Cold frame.pdf', bytes: PDF, isDocument: true })
    await refer(first)
    const next = await scheduleMeeting(site, ben, { ...MONTHLY, at: { day: inDays(50), time: '18:30' } })
    const { items, files } = await whole(next)
    const [motion, ...others] = items.filter(({ fromItem }) => fromItem === id)
    expect(others).toEqual([])
    expect(motion).toMatchObject({ kind: 'motion', fromCommittee: 'Tool Committee', mover: 'eva', report: null })
    // It was the committee's to find out, and now it is the meeting's.
    expect(await said(next, motion.id)).toMatchObject({ atMeeting: 'To be filled in at the meeting: how much.', notes: [] })
    // Its document is a copy: what becomes of the one of the last meeting is another thing.
    const { file } = motion.filled!.document!
    expect(files.find((one) => one.id === file)).toMatchObject({ item: motion.id, name: 'Cold frame.pdf' })
    expect((await openFile(site, finn, file!))?.content.equals(PDF)).toBe(true)

    // Dan heads the committee; Finn has nothing to do with it.
    await expect(fillAt(next, finn, motion.id, '380')).rejects.toMatchObject({ why: 'not-yours' })
    await fillAt(next, dan, motion.id, '380')
    expect(await said(next, motion.id)).toMatchObject({ motion: 'Eva S. moves that the organization take on the project “Cold frame”, with an overall budget of $380, as its document has it.', notes: ['The Tool Committee says: $380.'] })
    // What it wrote is for its head to write, and for whoever keeps the meeting: not for whoever moved it.
    await expect(reportOn(site, next, eva, motion.id, { report: 'It is easy.', recommends: null })).rejects.toMatchObject({ why: 'not-yours' })
    await expect(reportOn(site, next, finn, motion.id, { report: 'It is easy.', recommends: null })).rejects.toMatchObject({ why: 'not-yours' })
    await reportOn(site, next, dan, motion.id, { report: 'Two of us can build it in a day.', recommends: null })
    expect((await whole(next)).items.find(({ id: one }) => one === motion.id)?.report).toBe('Two of us can build it in a day.')
    // The committee puts its files beside it, and can take away its own and nobody else's.
    await addFile(site, dan, motion.id, { name: 'Quotes.pdf', bytes: PDF })
    const quotes = (await whole(next)).files.find(({ item, name }) => item === motion.id && name === 'Quotes.pdf')!
    await expect(removeFile(site, next, dan, { item: motion.id, id: file! })).rejects.toMatchObject({ why: 'not-yours' })
    await expect(addFile(site, finn, motion.id, { name: 'Mine.pdf', bytes: PDF })).rejects.toMatchObject({ why: 'not-yours' })
    await removeFile(site, next, dan, { item: motion.id, id: quotes.id })
    // Whoever keeps the meeting can change it, and then it is no longer what the committee said.
    await fillAt(next, ben, motion.id, '400')
    expect((await said(next, motion.id)).notes).toEqual([])
  })
})

it('a motion in somebody’s own words has none of this', async () => {
  const code = await scheduleMeeting(site, ben, MONTHLY)
  const { id } = await addItem(site, code, eva, { ...BLANK, title: 'Hoses', motion: 'the organization buy two hoses.', mover: 'eva' })
  await expect(fillAt(code, eva, id, '5')).rejects.toMatchObject({ why: 'wrong' })
  await changeItem(site, code, eva, id, { motion: 'the organization buy three hoses.' })
  expect(await said(code, id)).toMatchObject({ motion: 'Eva S. moves that the organization buy three hoses.', atMeeting: null, notes: [] })
})
