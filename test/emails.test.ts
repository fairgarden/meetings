import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { decodeJwt } from 'jose'
import { deliver, deliverToMany, standOf } from '@fairgarden/meetings/lib/delivering'
import { doWhatIsDue } from '@fairgarden/meetings/lib/afterwards'
import { db } from '@fairgarden/meetings/lib/db'
import { sendAfter, sendEmails, writeTo } from '@fairgarden/meetings/lib/emails'
import { WRITERS, type Written } from '@fairgarden/meetings/lib/emails-written'
import { resolveSite, type Site } from '@fairgarden/meetings/lib/site'
import { forgetWhatWasLeft, whatWasLeft } from './helpers/after'
import { useDatabase } from './helpers/database'
import { SITE_URL, TENANT, useNeighbors } from './helpers/neighbors'

vi.mock('next/server', async (original) => (await import('./helpers/after')).nextServer(original as () => Promise<object>))

/** Email, from where something comes about until the service that delivers it has it. */

const database = useDatabase()
const neighbors = useNeighbors()
let site: Site
beforeAll(() => {
  Object.assign(process.env, { FG_MEETINGS_ID_URL: 'https://{tenant}/id', FG_MEETINGS_SECRET: 'a test secret' })
  site = resolveSite(`host~${TENANT}`, new Headers({ host: TENANT }))!
})

const NOTICE: Written = {
  subject: 'The members meet on Tuesday',
  paragraphs: ['It is about the tool shed <and> the plots.', 'The agenda is on its page.'],
  leads: { to: '/abc-def', label: 'Read the Agenda' },
  as: { mailbox: 'meetings', category: 'Required', digest: 'A meeting on Tuesday', tags: ['notice'] },
}
beforeEach(async () => {
  WRITERS.notice = async ({ about }) => (about.off ? undefined : NOTICE)
  await database.pool.query('delete from meetings_emails')
  forgetWhatWasLeft()
  // The id service, which is asked what the site is called, is not there.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  delete WRITERS.notice
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const write = async (...subs: string[]) => (await db()).transaction((tx) => writeTo(tx, TENANT, subs.map((sub) => ({ sub, about: { what: 'notice' } }))))
const waiting = async () => (await database.pool.query('select sub, attempts, extract(epoch from next_at - now())::float8 as seconds from meetings_emails order by sub')).rows
const sent = () => neighbors.kept.filter(({ to }) => to === 'delivery').map(({ body }) => body!.spec)

describe('one that is written', () => {
  it('goes to the service that delivers it, by whose account it is and never by an address', async () => {
    await write('ana')
    await sendEmails(site)
    const [{ recipient, idempotencyKey, expiresAt, ...email }] = sent()
    expect(recipient.account).toBe('ana')
    // It signs that it writes to them, for the id service alone.
    expect(decodeJwt(recipient.proof)).toMatchObject({ iss: SITE_URL, aud: `https://${TENANT}/id`, sub: 'ana' })
    expect(idempotencyKey).toMatch(/^notice-[0-9a-f-]{36}$/)
    expect((Date.parse(expiresAt) - Date.now()) / 86_400_000).toBeCloseTo(3, 1)
    expect(email).toMatchObject({ method: 'Email', from: { mailbox: 'meetings' }, subject: NOTICE.subject, category: 'Required', tags: ['notice'], digest: { summary: 'A meeting on Tuesday', url: `${SITE_URL}/abc-def` } })
    expect(await waiting()).toEqual([])
  })

  it('says what it is about, and leads to its page, with pictures or without', async () => {
    await write('ana')
    await sendEmails(site)
    const [{ html, text }] = sent()
    expect(html).toContain('lang="en"')
    expect(html).toContain('It is about the tool shed &lt;and&gt; the plots.')
    expect(html).toContain(`href="${SITE_URL}/abc-def"`)
    // On the paper that the pages are on.
    expect(html).toContain('background-color:#fff7ed')
    expect(text).toContain('It is about the tool shed <and> the plots.')
    expect(text).toMatch(new RegExp(`Read the Agenda[^]*${SITE_URL}/abc-def`))
    expect(text).toContain('You can answer this email. Somebody at')
    // Said once, and not first by the line an inbox shows.
    expect(text.split('It is about the tool shed')).toHaveLength(2)
  })

  it('is written with what it is about, or not at all', async () => {
    const database_ = await db()
    await expect(
      database_.transaction(async (tx) => {
        await writeTo(tx, TENANT, [{ sub: 'ana', about: { what: 'notice' } }])
        throw new Error('It did not come about')
      })
    ).rejects.toThrow()
    await writeTo(database_, TENANT, [])
    expect(await waiting()).toEqual([])
  })

  it('is not sent where there is nothing to say any more', async () => {
    await writeTo(await db(), TENANT, [{ sub: 'ana', about: { what: 'notice', off: 1 } }])
    await sendEmails(site)
    expect([sent(), await waiting()]).toEqual([[], []])
  })

  it('that this release knows nothing of waits for one that does', async () => {
    await writeTo(await db(), TENANT, [{ sub: 'ana', about: { what: 'something new' } }])
    await sendEmails(site)
    expect(sent()).toEqual([])
    expect(await waiting()).toMatchObject([{ sub: 'ana', attempts: 2 }])
  })
})

describe('where it cannot be sent', () => {
  it('is tried again right away, and then less and less often', async () => {
    neighbors.instead = () => ({ status: 503 })
    await write('ana')
    await sendEmails(site)
    const [{ attempts, seconds }] = await waiting()
    expect(attempts).toBe(2)
    expect(seconds).toBeGreaterThan(25)
    // Back again: it goes once, and as the same one.
    neighbors.instead = () => undefined
    await sendEmails(site)
    expect(sent()).toEqual([])
    await database.pool.query('update meetings_emails set next_at = now()')
    await sendEmails(site)
    expect([sent().length, await waiting()]).toEqual([1, []])
  })

  it('is given up where the answer is no, and nobody else waits for that', async () => {
    neighbors.instead = ({ body }) => (body!.spec.recipient.account === 'ben' ? { status: 422, body: '{"kind":"Status","reason":"Invalid"}' } : undefined)
    await write('ana', 'ben', 'cleo')
    await sendEmails(site)
    expect(sent().map(({ recipient }) => recipient.account).sort()).toEqual(['ana', 'cleo'])
    expect(await waiting()).toEqual([])
    expect(console.error).toHaveBeenCalledWith('[meetings] an email about notice was turned away, and is not sent', expect.any(Error))
  })

  it('is let go of once it is old news, and at once where nobody delivers', async () => {
    await write('ana')
    await database.pool.query("update meetings_emails set expires_at = now() - interval '1 minute'")
    await sendEmails(site)
    expect([sent(), await waiting()]).toEqual([[], []])
    await write('ana')
    vi.stubEnv('FG_MEETINGS_DELIVERY_URL', '')
    await sendEmails(site)
    expect([sent(), await waiting()]).toEqual([[], []])
  })
})

describe('when they go', () => {
  it('is as somebody comes by', async () => {
    await write('ana')
    await sendAfter(site)
    expect(sent()).toHaveLength(1)
  })

  it('is as a schedule calls, on every site there is, whichever address that calls', async () => {
    await write('ana')
    await (await db()).transaction((tx) => writeTo(tx, 'elm.example', [{ sub: 'zoe', about: { what: 'notice' } }]))
    const answered = doWhatIsDue(new Request('https://x.example/api/webhooks/due', { method: 'POST', headers: { host: 'x.example' } }), 'host~x.example')
    expect(answered.status).toBe(202)
    // It answers first, and is told nothing.
    expect([await answered.text(), sent()]).toEqual(['', []])
    await whatWasLeft()
    expect(sent().map(({ recipient }) => recipient.account)).toEqual(['ana'])
    // That one is signed for as the other site, which the stand-ins are not.
    expect(await waiting()).toMatchObject([{ sub: 'zoe', attempts: 2 }])
  })

  it('leaves those of a preview to the preview', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    await write('ana')
    vi.stubEnv('VERCEL_ENV', '')
    await sendEmails(site)
    expect(sent()).toEqual([])
    expect(await waiting()).toMatchObject([{ sub: 'ana', attempts: 0 }])
  })
})

describe('the same for many', () => {
  it('is one request, and can be asked how far it is', async () => {
    const email = { subject: 'A seed swap', html: '<p>Bring {{ seeds }} and {{seeds}}.</p>', text: 'Bring {{ seeds }}.' }
    const name = await deliverToMany(site, [{ account: 'ana' }, { account: 'ben' }], email, 'seed-swap-1')
    const [{ recipients }] = sent()
    expect(recipients.map(({ account }: { account: string }) => account)).toEqual(['ana', 'ben'])
    // What only looks like a blank is itself.
    expect(recipients[0].values).toEqual({ seeds: '{{ seeds }}' })
    expect(await standOf(site, name)).toEqual({ waiting: 0, sent: 2, cancelled: 0, letters: { toMail: 0, mailed: 0 } })
  })

  it('has a way out that is each person’s own, and what goes with it', async () => {
    const email = { subject: 'Reminder', html: '<p>{{who}} brings what?</p>', text: '{{who}}?', unsubscribe: `${SITE_URL}/api/webhooks/reminders?who={who}`, files: [{ name: 'Agenda.pdf', contentType: 'application/pdf', content: Buffer.from('%PDF-') }] }
    await deliverToMany(site, [{ account: 'ana', who: 'a-token' }], email, 'reminder-1')
    // Somebody wrote what this would be called by: that stays as they wrote it.
    expect(sent()[0]).toMatchObject({
      unsubscribe: `${SITE_URL}/api/webhooks/reminders?who={{whoElse}}`,
      secretValues: ['whoElse'],
      recipients: [{ account: 'ana', values: { who: '{{who}}', whoElse: 'a-token' } }],
      files: [{ name: 'Agenda.pdf', contentType: 'application/pdf', content: Buffer.from('%PDF-').toString('base64') }],
    })
  })

  it('goes in parts to very many, each once', async () => {
    const to = Array.from({ length: 1100 }, (_, at) => ({ account: `member-${at}` }))
    const email = { subject: 'A seed swap', html: '<p>Come.</p>', text: 'Come.' }
    const name = await deliverToMany(site, to, email, 'seed-swap-2')
    expect(sent().map(({ recipients, idempotencyKey }) => [recipients.length, idempotencyKey])).toEqual([[500, 'seed-swap-2'], [500, 'seed-swap-2-2'], [100, 'seed-swap-2-3']])
    expect(await standOf(site, name)).toEqual({ waiting: 0, sent: 1100, cancelled: 0, letters: { toMail: 0, mailed: 0 } })
  })

  it('for one, says when it was to be read by', async () => {
    await deliver(site, 'ana', { subject: 'A work day', html: '<p>Come.</p>', text: 'Come.', category: 'Required', digest: { summary: 'A work day', url: SITE_URL }, readBy: new Date('2027-03-01T12:00:00Z') }, 'work-day-1')
    expect(sent()[0]).toMatchObject({ readBy: '2027-03-01T12:00:00.000Z', idempotencyKey: 'work-day-1' })
  })
})
