import { decodeJwt } from 'jose'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { addItem, addSection, setAside, type Written } from '@fairgarden/meetings/lib/agenda'
import { sendEmails } from '@fairgarden/meetings/lib/emails'
import type { Told } from '@fairgarden/meetings/lib/kinds'
import { sendMailings } from '@fairgarden/meetings/lib/mailings'
import { inOne, whatChanged } from '@fairgarden/meetings/lib/mailings-written'
import { answerFor, changeDetails, changedSince, scheduleMeeting, wholeMeeting, type Details, type ToSchedule } from '@fairgarden/meetings/lib/meetings'
import { canGo, cancelMeeting, missingIn, printAndSend, reachOf, sendCorrection, sendNotice, stepsBefore, wasTold, withBlanks } from '@fairgarden/meetings/lib/notices'
import { NoPrinterError } from '@fairgarden/meetings/lib/pdf'
import { noticeDueOn } from '@fairgarden/meetings/lib/planned-ahead'
import { readToken, setReminders, tokenFor } from '@fairgarden/meetings/lib/reminders'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { addDays, wallAt } from '@fairgarden/meetings/lib/times'
import { tryAgain, unsentIn, unsentOf } from '@fairgarden/meetings/lib/unsent'
import { UNSAID } from '@fairgarden/meetings/lib/place-forms'
import type { Where } from '@fairgarden/meetings/lib/placing'
import { inOtherWordsAt, lookAtDrafts } from '@fairgarden/meetings/lib/sent'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors } from './helpers/neighbors'
import { ana, ben, finn } from './helpers/people'

/** What everybody a meeting is of is told of it, and what whoever keeps it is: to whom, when, and once. */

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
const ZONE = 'America/New_York'
const inDays = (days: number) => addDays(wallAt(new Date(), ZONE).day, days)

const store = new Map<string, Buffer>()
vi.mock('@fairgarden/meetings/lib/storage', () => ({
  storage: async () => ({
    upload: async (key: string, content: Buffer) => void store.set(key, content),
    download: async (key: string) => new Blob([new Uint8Array(store.get(key)!)]),
    delete: async (key: string) => void store.delete(key),
  }),
}))

beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret', FG_POLICY_BUNDLE: 'none' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})
beforeEach(async () => {
  await database.pool.query('truncate meetings_meetings, meetings_settings, meetings_people, meetings_emails cascade')
  store.clear()
  // The id service, which is asked what the site is called, is not there.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

/** A place that nobody has to be asked for. */
const shed = (name = 'The tool shed'): Where => ({ at: 'new', said: { ...UNSAID, name, ours: true }, isListed: false })
const MONTHLY: ToSchedule = { body: 'membership', kind: 'regular', title: null, purpose: null, at: { day: inDays(20), time: '18:30' }, lasts: 120, where: shed(), joinUrl: 'https://call.example.org/garden', timeZone: ZONE }
const schedule = (more: Partial<ToSchedule> = {}) => scheduleMeeting(site, ben, { ...MONTHLY, ...more })
const whole = async (code: string) => (await wholeMeeting(TENANT, code))!
const DETAILS: Details = { title: null, purpose: null, at: MONTHLY.at, lasts: 120, where: MONTHLY.where, joinUrl: MONTHLY.joinUrl, chair: 'ana', secretary: 'ben' }
const HOSES: Written = { kind: 'motion', title: 'Two new hoses', motion: 'the organization buy two hoses.', about: null, mover: 'finn', moverName: null, reporter: null, report: null, draft: null, minutes: null, effect: null }

const sent = () => neighbors.kept.filter(({ to }) => to === 'delivery').map(({ path, body }) => ({ path, ...body!.spec }) as Record<string, any>)
const forget = () => void (neighbors.kept.length = 0)
const printed = async () => new Uint8Array(Buffer.from('%PDF-1.7 the agenda'))
/** As a page does it: the notice, and what is printed with it. */
const notice = async (code: string, print = printed) => {
  const mailing = await sendNotice(site, code, ben)
  if (mailing) await printAndSend(site, mailing, print)
}
/** What is written down to be sent, and when, on the clock there. */
const emails = async () =>
  (await database.pool.query('select sub, about, next_at from meetings_emails order by next_at, sub')).rows.map(({ sub, about, next_at: at }) => {
    const { day, time } = wallAt(at, ZONE)
    return [about.what, sub, day, time]
  })
const mailings = async () => (await database.pool.query('select what, nth, next_at, sent_at, sent_to, attempts from meetings_mailings order by what, nth')).rows

describe('the notice', () => {
  it('goes to everybody once, with the agenda, however often it is pressed', async () => {
    const code = await schedule()
    await addSection(site, code, ben, 'New business', { mayOrder: null })
    const { id } = await addItem(site, code, finn, HOSES)
    await Promise.all([notice(code), notice(code)])
    await sendMailings(site)
    expect(sent()).toHaveLength(1)
    const [{ path, recipients, category, from, subject, html, text, files, expiresAt, idempotencyKey, digest }] = sent()
    expect([path, category, from, digest]).toEqual(['mailings', 'Required', { mailbox: 'notices' }, undefined])
    expect(recipients.map(({ account }: { account: string }) => account).sort()).toEqual(['ana', 'ben', 'cleo', 'dan', 'eva', 'finn'])
    expect(decodeJwt(recipients[0].proof)).toMatchObject({ iss: SITE_URL, aud: `https://${TENANT}/id` })
    const { meeting, items } = await whole(code)
    expect(expiresAt).toBe(meeting.startsAt.toISOString())
    expect(idempotencyKey).toMatch(/^notice-/)
    expect(subject).toMatch(/^General meeting on \w+day, \w+ \d+$/)
    for (const words of [html, text]) {
      expect(words).toContain('The tool shed')
      expect(words).toContain('New business')
      expect(words).toContain('Two new hoses')
      expect(words).toContain('Finn L. moves that the organization buy two hoses.')
      // By the motion already.
      expect(words).not.toContain('From Finn L.')
      expect(words).toContain(`${SITE_URL}/${code}`)
    }
    expect(text).toMatch(/6:30.*8:30.PM ET/)
    expect(html).toContain('https://call.example.org/garden')
    expect(files).toEqual([{ name: `Agenda ${inDays(20)}.pdf`, contentType: 'application/pdf', content: Buffer.from('%PDF-1.7 the agenda').toString('base64') }])
    expect(items[0].id).toBe(id)
    // It stays, to say when it went and to how many.
    const all = (await whole(code)).mailings
    expect(all.find(({ what }) => what === 'notice')).toMatchObject({ nth: 1, sentTo: 6, nextAt: null, attempts: 1 })
    expect(meeting).toMatchObject({ state: 'noticed', told: { place: 'The tool shed' } })
  })

  it('goes without its agenda as a file where there is nothing to print it with, or nobody did', async () => {
    const code = await schedule()
    await notice(code, () => Promise.reject(new NoPrinterError('none')))
    expect(sent()[0].files).toBeUndefined()
    expect(sent()[0].text).not.toContain('attached')
    const other = await schedule({ at: { day: inDays(25), time: '18:30' } })
    await sendNotice(site, other, ben)
    await sendMailings(site)
    expect(sent()).toHaveLength(1)
    // A minute and a half later it does not wait any more.
    await database.pool.query("update meetings_mailings set next_at = now() where what = 'notice' and sent_at is null")
    await sendMailings(site)
    expect(sent()).toHaveLength(2)
  })

  it('does not go without a place or a call, nor by somebody who does not keep it', async () => {
    const code = await schedule({ where: { at: 'call' }, joinUrl: null })
    expect(missingIn(await whole(code))).toEqual(['where', 'agenda'])
    expect([canGo(['agenda', 'chair']), canGo(['where'])]).toEqual([true, false])
    await expect(sendNotice(site, code, ben)).rejects.toMatchObject({ why: 'wrong' })
    await expect(sendNotice(site, code, finn)).rejects.toMatchObject({ why: 'not-yours' })
    expect((await whole(code)).meeting.state).toBe('planned')
  })

  it('has a line to write on for what is still open in a motion, and says who might find out', async () => {
    const code = await schedule({ kind: 'special', purpose: 'To buy hoses.' })
    const blank = { is: null, waits: null, canWait: false }
    const filled = {
      from: 'buy',
      words: 'the organization allocate [how much] to the purchase of [what].',
      blanks: [
        { ...blank, name: 'how much', kind: 'money' as const, canWait: true, waits: { for: 'committee' as const, committee: 'Tool Committee' } },
        { ...blank, name: 'what', kind: 'words' as const, is: { words: 'two hoses' } },
      ],
      document: null,
    }
    await addItem(site, code, finn, { ...HOSES, motion: null, filled })
    const now = await whole(code)
    expect(withBlanks(now.items)).toEqual(now.items)
    const missing = missingIn(now, { asksForWords: true })
    // It is said, and holds nothing up.
    expect([missing.includes('blanks'), canGo(missing), missingIn(now).includes('blanks')]).toEqual([true, true, false])
    await notice(code)
    const [{ html, text }] = sent()
    expect(text.replaceAll(/\s+/g, ' ')).toContain('Finn L. moves that the organization allocate ______ (how much) to the purchase of two hoses.')
    for (const words of [html, text]) expect(words.replaceAll(/\s+/g, ' ')).toContain('Finn L. suggests that the Tool Committee works out how much.')
  })

  it('of a special meeting says what it is about, and has an agenda only where there is one', async () => {
    const code = await schedule({ kind: 'special', purpose: 'To decide on the empty lot next door.' })
    await notice(code)
    const [{ text }] = sent()
    expect(text).toContain('To decide on the empty lot next door.')
    expect(text).not.toMatch(/^Agenda$/m)
  })

  it('has whoever joined since, and says how many it can’t reach', async () => {
    neighbors.people = neighbors.people.slice(0, 3)
    const code = await schedule()
    expect(reachOf(await whole(code))).toEqual({ to: 3, without: 2, names: [] })
    neighbors.people = [...neighbors.people, { account: 'gus', name: null, roles: [], bodies: ['membership'] }]
    await notice(code)
    expect(sent()[0].recipients).toHaveLength(4)
  })

  it('is marked as given where nothing delivers email', async () => {
    const code = await schedule()
    vi.stubEnv('FG_MEETINGS_DELIVERY_URL', '')
    expect(await sendNotice(site, code, ben)).toBeUndefined()
    await sendMailings(site)
    vi.unstubAllEnvs()
    expect([(await whole(code)).meeting.state, sent()]).toEqual(['noticed', []])
  })

  it('is tried again where the service is away, and is the same one', async () => {
    const code = await schedule()
    neighbors.instead = ({ to }) => (to === 'delivery' ? { status: 503 } : undefined)
    await notice(code)
    expect((await mailings()).find(({ what }) => what === 'notice')).toMatchObject({ attempts: 2, sent_at: null })
    neighbors.instead = () => undefined
    await database.pool.query("update meetings_mailings set next_at = now() where what = 'notice'")
    await sendMailings(site)
    expect(sent().map(({ idempotencyKey }) => idempotencyKey)).toHaveLength(1)
  })
})

describe('what there is to do before a meeting', () => {
  const steps = async (code: string) => stepsBefore(await whole(code)).map(({ what, is }) => `${what} ${is}`)

  it('is in order, and done once it is', async () => {
    const code = await schedule({ where: { at: 'call' }, joinUrl: null })
    expect(await steps(code)).toEqual(['where to-do', 'agenda to-do', 'notice to-do', 'print to-do'])
    const call: Details = { ...DETAILS, where: { at: 'call' } }
    await changeDetails(site, code, ben, call)
    await addItem(site, code, ben, HOSES)
    expect(await steps(code)).toEqual(['agenda to-do', 'notice to-do', 'print to-do'])
    await notice(code)
    await addItem(site, code, finn, { ...HOSES, title: 'Benches' })
    await changeDetails(site, code, ben, { ...call, joinUrl: 'https://call.example.org/shed' })
    expect(await steps(code)).toEqual(['agenda done', 'notice done', 'correction to-do', 'waiting to-do', 'print to-do'])
  })

  it('has no agenda to order for a special one, and nothing once it began', async () => {
    const code = await schedule({ kind: 'special', purpose: 'The empty lot.', at: { day: inDays(3), time: '18:30' } })
    expect(await steps(code)).toEqual(['notice to-do', 'print to-do'])
    await database.pool.query("update meetings_meetings set state = 'inSession'")
    expect(await steps(code)).toEqual([])
  })
  it('has nothing once its time has come, as nobody can be told of it any more', async () => {
    const code = await schedule({ at: { day: inDays(3), time: '18:30' } })
    expect(await steps(code)).not.toEqual([])
    await database.pool.query("update meetings_meetings set starts_at = now() - interval '1 minute' where code = $1", [code])
    expect(await steps(code)).toEqual([])
  })
})

describe('a correction', () => {
  it('is only of what is not as everybody was told, and says what it was', async () => {
    const code = await schedule()
    await notice(code)
    forget()
    expect(await sendCorrection(site, code, ben)).toBeUndefined()
    await changeDetails(site, code, ben, { ...DETAILS, at: { day: inDays(21), time: '18:30' }, where: shed('The greenhouse') })
    expect(changedSince((await whole(code)).meeting)).toEqual(['startsAt', 'endsAt', 'place'])
    await printAndSend(site, (await sendCorrection(site, code, ben))!, printed)
    const [{ subject, text, category }] = sent()
    expect([subject.startsWith('Changed: General meeting on '), category]).toEqual([true, 'Required'])
    expect(text).toMatch(/What is different: it is now on \w+day, \w+ \d+, not \w+day, \w+ \d+; it is now at The greenhouse, not The tool shed\./)
    // Everybody knows now.
    expect([changedSince((await whole(code)).meeting), await sendCorrection(site, code, ben)]).toEqual([[], undefined])
  })
})

describe('a draft that reads otherwise than it was sent', () => {
  const PLOTS: Written = { ...HOSES, kind: 'amendment', title: 'Smaller plots', motion: null, draft: 'plot-sizes', mover: 'ana' }
  const draft = () => neighbors.drafts.get('plot-sizes')!
  const its = async (code: string) => (await whole(code)).items.find(({ draft: one }) => one !== null)!
  const toDo = async (code: string) => stepsBefore(await whole(code)).some(({ what, is }) => what === 'correction' && is === 'to-do')
  beforeEach(() => void Object.assign(draft(), { version: 'sha256-one', wordForWord: true }))

  it('is something to tell everybody, who have the new words from then on', async () => {
    const code = await schedule()
    await addItem(site, code, ana, PLOTS)
    await notice(code)
    expect([(await its(code)).sent, await toDo(code)]).toEqual([{ version: 'sha256-one' }, false])
    forget()
    expect(await sendCorrection(site, code, ben)).toBeUndefined()

    draft().version = 'sha256-two'
    await lookAtDrafts(site, [code])
    expect([await toDo(code), [...(await inOtherWordsAt(TENANT, [code]))]]).toEqual([true, [code]])
    await printAndSend(site, (await sendCorrection(site, code, ben))!, printed)
    expect(sent()[0].text).toContain('What is different: the words of “Smaller plots” have changed.')
    expect([(await its(code)).sent, await toDo(code), await sendCorrection(site, code, ben)]).toEqual([{ version: 'sha256-two' }, false, undefined])
  })

  it('is what procedure says as it goes, whatever was known here', async () => {
    const code = await schedule()
    await addItem(site, code, ana, PLOTS)
    await notice(code)
    draft().version = 'sha256-two'
    expect(await sendCorrection(site, code, ben)).toBeDefined()
    expect((await its(code)).sent).toEqual({ version: 'sha256-two' })
  })
})

describe('what is different, in one sentence', () => {
  const WAS: Told = { startsAt: '2027-01-12T23:30:00.000Z', endsAt: '2027-01-13T01:30:00.000Z', place: 'The library', joinUrl: 'https://call.example.org/a' }
  const [locale, timeZone] = ['en', 'America/New_York'] as const
  it.each<[string, Partial<Told>, string, { isSought?: boolean }?]>([
    ['the day', { startsAt: '2027-01-14T23:30:00.000Z', endsAt: '2027-01-15T01:30:00.000Z' }, 'it is now on Thursday, January 14, not Tuesday, January 12.'],
    // The clock says the same, though summer time began in between.
    ['a day in summer', { startsAt: '2027-04-13T22:30:00.000Z', endsAt: '2027-04-14T00:30:00.000Z' }, 'it is now on Tuesday, April 13, not Tuesday, January 12.'],
    ['the day and the time', { startsAt: '2027-01-15T00:00:00.000Z', endsAt: '2027-01-15T02:00:00.000Z' }, 'it is now on Thursday, January 14 at 7:00 PM, not Tuesday, January 12 at 6:30 PM.'],
    ['the time', { startsAt: '2027-01-13T00:00:00.000Z', endsAt: '2027-01-13T02:00:00.000Z' }, 'it now begins at 7:00 PM, not 6:30 PM.'],
    ['how long it is', { endsAt: '2027-01-13T02:30:00.000Z' }, 'it now ends at 9:30 PM, not 8:30 PM.'],
    ['the place', { place: 'The shed' }, 'it is now at The shed, not The library.'],
    ['a place nobody has yet', { place: null }, 'it is not at The library, and nobody knows yet where it is.', { isSought: true }],
    ['a call alone', { place: null }, 'it is now only a call, not at The library.'],
    ['the place, and no call', { place: 'The shed', joinUrl: null }, 'it is now at The shed, not The library; there is no call any more.'],
    ['the call', { joinUrl: 'https://call.example.org/b' }, 'there is a new link for the call.'],
  ])('%s', async (_, now, says, how) => {
    expect((await inOne(await whatChanged(WAS, { ...WAS, ...now }, { locale, timeZone }, how), { locale })).replaceAll('\u202f', ' ')).toBe(says)
  })
})

describe('calling it off', () => {
  it('tells whoever was told of it, and why', async () => {
    const code = await schedule()
    await addItem(site, code, ben, HOSES)
    await notice(code)
    forget()
    await cancelMeeting(site, code, ben, 'The shed is flooded.')
    await sendMailings(site)
    await sendEmails(site)
    const [{ subject, text }, ...others] = sent()
    expect([subject.startsWith('Cancelled: General meeting on '), others]).toEqual([true, []])
    expect(text).toContain('The shed is flooded.')
    expect(text).toContain('goes to the next meeting')
    // No reminder of it, and no other notice.
    expect((await mailings()).map(({ what, next_at: next }) => [what, next])).toEqual([
      ['cancellation', null],
      ['notice', null],
    ])
    await expect(cancelMeeting(site, code, ben, null)).rejects.toMatchObject({ why: 'over' })
  })

  it('tells nobody where nobody was told', async () => {
    const code = await schedule()
    await cancelMeeting(site, code, ana, null)
    await sendMailings(site)
    await sendEmails(site)
    expect([sent(), await mailings(), await emails(), wasTold(await whole(code))]).toEqual([[], [], [], false])
  })
})

describe('the reminder', () => {
  /** As if it were the day before. */
  const theDayBefore = async () => {
    await database.pool.query("update meetings_mailings set next_at = now() where what = 'reminder' and sent_at is null")
    await sendMailings(site)
  }

  it('goes a day before, to whoever may come and wants one', async () => {
    const code = await schedule()
    await notice(code)
    const { meeting, mailings: all } = await whole(code)
    expect(all.find(({ what }) => what === 'reminder')?.nextAt?.getTime()).toBe(meeting.startsAt.getTime() - 86_400_000)
    forget()
    await answerFor(site, code, finn, { coming: false, reason: null }, 'Finn L.')
    await setReminders(TENANT, 'eva', false)
    await theDayBefore()
    await theDayBefore()
    expect(sent()).toHaveLength(1)
    const [{ category, recipients, unsubscribe, secretValues, subject, expiresAt }] = sent()
    expect([category, unsubscribe, secretValues]).toEqual(['AtOnce', `${SITE_URL}/api/webhooks/reminders?who={{who}}`, ['who']])
    expect([subject.startsWith('Reminder: General meeting on '), expiresAt]).toEqual([true, meeting.startsAt.toISOString()])
    expect(recipients.map(({ account }: { account: string }) => account).sort()).toEqual(['ana', 'ben', 'cleo', 'dan'])
    expect(await readToken(TENANT, recipients.find(({ account }: { account: string }) => account === 'dan').values.who)).toBe('dan')
  })

  it('goes again where the meeting was moved after it, and not where it is near already', async () => {
    const code = await schedule()
    await notice(code)
    await theDayBefore()
    await changeDetails(site, code, ben, { ...DETAILS, at: { day: inDays(27), time: '18:30' } })
    expect((await mailings()).filter(({ what }) => what === 'reminder').map(({ nth, sent_at: at }) => [nth, at !== null])).toEqual([[1, true], [2, false]])
    const soon = new Date(Date.now() + 5 * 3_600_000)
    const near = await schedule({ at: wallAt(soon, ZONE) })
    await notice(near)
    expect((await whole(near)).mailings.map(({ what }) => what)).toEqual(['notice'])
  })

  it('is turned off by what was made for that alone', async () => {
    const token = await tokenFor(TENANT, 'ana')
    expect([await readToken(TENANT, token), await readToken('elm.example', token), await readToken(TENANT, 'ana')]).toEqual(['ana', undefined, undefined])
  })
})

describe('what whoever keeps it is told', () => {
  it('is that the notice is due, three days before its last day and one, in the morning there', async () => {
    const code = await schedule()
    const { meeting } = await whole(code)
    expect(noticeDueOn(meeting, ZONE)).toBe(inDays(13))
    expect(await emails()).toEqual([
      ['notice-due', 'ana', inDays(10), '09:00'],
      ['notice-due', 'ben', inDays(10), '09:00'],
      ['notice-due', 'ana', inDays(12), '09:00'],
      ['notice-due', 'ben', inDays(12), '09:00'],
    ])
    // It is moved, and so are these; planned twice, they are there once.
    await changeDetails(site, code, ben, { ...DETAILS, at: { day: inDays(30), time: '18:30' } })
    expect((await emails()).map(([, , day]) => day)).toEqual([inDays(20), inDays(20), inDays(22), inDays(22)])
    await notice(code)
    expect(await emails()).toEqual([])
  })

  it('says when it is, and by which day, and nothing once it went', async () => {
    const code = await schedule()
    await database.pool.query('update meetings_emails set next_at = now()')
    await sendEmails(site)
    const [{ subject, text, recipient }] = sent()
    expect(['ana', 'ben']).toContain(recipient.account)
    expect(subject).toMatch(/^Send the notice by \w+day, \w+ \d+: General meeting$/)
    expect(text).toContain('7 days is usual')
    expect(text).toContain(`${SITE_URL}/${code}/notice`)
  })

  it('is what was asked for within a few minutes, in one email', async () => {
    const code = await schedule()
    await database.pool.query('delete from meetings_emails')
    await addItem(site, code, finn, HOSES)
    await addItem(site, code, finn, { ...HOSES, title: 'A seed swap' })
    await sendEmails(site)
    expect(sent()).toEqual([])
    await database.pool.query("update meetings_emails set next_at = now(), about = jsonb_set(about, '{since}', to_jsonb((now() - interval '1 minute')::text))")
    await sendEmails(site)
    expect(sent().map(({ recipient, subject }) => [recipient.account, subject]).sort()).toEqual([
      ['ana', '2 things were added to the agenda'],
      ['ben', '2 things were added to the agenda'],
    ])
    expect(sent()[0].text).toContain('Finn L. asked for “Two new hoses”.')
  })

  it('and whoever asked for something is told that it was set aside, and why', async () => {
    const code = await schedule()
    const { id } = await addItem(site, code, finn, HOSES)
    await database.pool.query('delete from meetings_emails')
    await setAside(site, code, ben, id, 'We have some.', { mayOrder: null })
    await sendEmails(site)
    const [{ recipient, subject, text }] = sent()
    expect([recipient.account, subject]).toEqual(['finn', 'Not on the agenda: Two new hoses'])
    expect(text).toContain('They wrote: “We have some.”')
    expect(text).toContain(`${SITE_URL}/${code}/items/${id}`)
  })
})


describe('what waits to be sent', () => {
  const unsent = async (code: string) => unsentOf(await whole(code)).map(({ what, is }) => `${what} ${is}`)
  const step = async (code: string, which: string) => stepsBefore(await whole(code)).find(({ what }) => what === which)?.is
  const away = (status = 503) => void (neighbors.instead = ({ to }) => (to === 'delivery' ? { status, body: JSON.stringify({ kind: 'Status', status: 'Failure', code: status, reason: 'Invalid', message: 'Not that.' }) } : undefined))
  const back = () => void (neighbors.instead = () => undefined)
  /** As if it were time to try again. */
  const later = async () => {
    await database.pool.query('update meetings_mailings set next_at = now() where next_at is not null')
    await sendMailings(site)
  }

  it('is the notice, until the service that delivers it has taken it', async () => {
    const code = await schedule()
    expect(await unsent(code)).toEqual([])
    const before = Date.now()
    const mailing = (await sendNotice(site, code, ben))!
    const after = Date.now()
    expect([await unsent(code), await step(code, 'notice')]).toEqual([['notice printing'], 'unsent'])
    away()
    await printAndSend(site, mailing, printed)
    expect([await unsent(code), await step(code, 'notice')]).toEqual([['notice waiting'], 'unsent'])
    const { meeting } = await whole(code)
    const [{ since }] = unsentOf(await whole(code))
    for (const when of [since, meeting.noticedAt!]) expect(before - 1 <= when.getTime() && when.getTime() <= after + 1).toBe(true)
    expect((await unsentIn(TENANT, [meeting])).get(code)).toEqual([{ what: 'notice', is: 'waiting', since }])
    back()
    await later()
    expect([await unsent(code), await step(code, 'notice')]).toEqual([[], 'done'])
    expect((await unsentIn(TENANT, [meeting])).get(code)).toEqual([])
  })

  it('is one that was turned away too, which goes once somebody tries it again', async () => {
    const code = await schedule()
    away(422)
    await notice(code)
    expect(await unsent(code)).toEqual(['notice over'])
    back()
    // By itself it is not tried any more.
    await sendMailings(site)
    expect(await unsent(code)).toEqual(['notice over'])
    await expect(tryAgain(site, code, finn)).rejects.toMatchObject({ why: 'not-yours' })
    await tryAgain(site, code, ben)
    expect(await unsent(code)).toEqual([])
    forget()
    await tryAgain(site, code, ben)
    expect(sent()).toEqual([])
  })

  it('is a correction, and that the meeting is cancelled', async () => {
    const code = await schedule()
    await notice(code)
    away()
    await changeDetails(site, code, ben, { ...DETAILS, at: { day: inDays(21), time: '18:30' } })
    expect(await step(code, 'correction')).toBe('to-do')
    await printAndSend(site, (await sendCorrection(site, code, ben))!, printed)
    expect([await unsent(code), await step(code, 'correction'), await step(code, 'notice')]).toEqual([['correction waiting'], 'unsent', 'done'])
    back()
    await later()
    expect([await unsent(code), await step(code, 'correction')]).toEqual([[], undefined])
    away()
    await cancelMeeting(site, code, ben, null)
    await sendMailings(site)
    expect(await unsent(code)).toEqual(['cancellation waiting'])
    back()
    await tryAgain(site, code, ben)
    expect(await unsent(code)).toEqual([])
  })

  it('is nothing where there is nobody to send it to', async () => {
    const code = await schedule()
    await database.pool.query('update meetings_attendees set account = null')
    await notice(code)
    expect(await unsent(code)).toEqual([])
  })
})
