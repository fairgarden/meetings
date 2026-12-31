import pg from 'pg'
import { expect, test, type Browser, type BrowserContext, type BrowserContextOptions, type Locator, type Page } from '@playwright/test'
import { inDays } from './in-days'
import type { Kept } from './neighbors'
import { MOCK_ID, signInOn } from './sign-in'

/** What tests of a meeting do again and again. */

/** In the name of what a test makes, so that no two runs have the same. */
export const RUN = Date.now().toString(36)
export { inDays }
/** Its day and its time, that many minutes from now. */
const inMinutes = (minutes: number): [day: string, time: string] => {
  const at = new Date(Date.now() + minutes * 60_000)
  return [at.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), at.toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })]
}
export const CALL = 'https://meet.example.org/garden'

export const title = (page: Page, name: string) => expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible()
export const button = (where: Page | Locator, name: string) => where.getByRole('button', { name, exact: true })
/** The page's scripts have what is there, or it has none: before that the browser itself sends a form, and gets another page. */
export const isTaken = (what: Locator): Promise<void> =>
  expect.poll(() => what.evaluate((node) => !('__next_f' in window) || Object.keys((node as Partial<HTMLButtonElement>).form ?? node).some((key) => key.startsWith('__react')))).toBe(true)
/** Do something that the page saves by itself, and wait until it is. */
export const isSaved = async (page: Page, does: () => Promise<unknown>) => {
  const answer = page.waitForResponse((response) => response.request().method() === 'POST')
  await does()
  expect(await (await answer).finished()).toBeNull()
}
/** What is under a heading. */
export const sectionOf = (page: Page, name: string) => page.locator('section', { has: page.getByRole('heading', { name, exact: true }) })
/** Nothing runs over the side of the page. */
export const fits = async (page: Page, what = page.url()) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), what).toBeLessThanOrEqual(0)

/** Everybody that one test has. */
let there: { test: string; browsers: BrowserContext[] } = { test: '', browsers: [] }
/** A browser of somebody's own. Firefox has no phones to act as, and takes their size and their touch alone. */
export const deviceOf = async (browser: Browser, { isMobile, ...options }: BrowserContextOptions = {}): Promise<Page> => {
  const { testId } = test.info()
  if (there.test !== testId) {
    // Whoever was in the test before goes home: a page of a meeting that stays open asks for what is on the screen all the time.
    const { browsers } = there
    there = { test: testId, browsers: [] }
    await Promise.all(browsers.map((one) => one.close()))
  }
  const context = await browser.newContext({ timezoneId: 'America/New_York', ...options, ...(isMobile && browser.browserType().name() !== 'firefox' ? { isMobile } : {}) })
  const slower = Number(process.env.E2E_SLOWER ?? 1)
  if (slower > 1) context.on('page', async (page) => (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slower }).catch(() => undefined))
  there.browsers.push(context)
  return context.newPage()
}
/** Somebody with a browser of their own. */
export const as = async (browser: Browser, who: string, options?: BrowserContextOptions): Promise<Page> => signInOn(await deviceOf(browser, options), who)
/** Their browser has letters of that size by itself. No other than Chromium lets a test say so. */
export const withLetters = async (page: Page, size: number): Promise<Page> => {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium', 'only Chromium has letters of another size for a test')
  const its = await page.context().newCDPSession(page)
  await its.send('Page.enable')
  await its.send('Page.setFontSizes', { fontSizes: { standard: size, fixed: Math.round((size * 13) / 16) } })
  return page
}
export const PHONE: BrowserContextOptions = { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true }

/** What the delivery service was sent about a meeting, by its name. */
export const delivered = async (name: string): Promise<Record<string, any>[]> => {
  const kept = (await (await fetch(`${MOCK_ID}/test/kept`)).json()) as Kept[]
  return kept.flatMap(({ to, path, body }) => (to === 'delivery' && path === 'mailings' && String(body?.spec.subject).includes(name) ? [body!.spec] : []))
}

/** On the page of the notice: have it go now, and not on a day. */
export const sendNow = async (page: Page) => {
  await page.getByText('Now', { exact: true }).click()
  await button(page, 'Send the Notice').click()
}
/** The same on the day that is offered: three from now, or the last one there is. */
export const scheduleNotice = async (page: Page, code: string) => {
  await page.goto(`/${code}/notice`)
  await button(page, 'Schedule the Notice').click()
  await title(page, 'The notice')
}
/** Somebody at the delivery service mails letters of the notice of a meeting, by its name, or stops it. */
export const atDelivery = async (did: 'mailed' | 'stopped', name: string, many = 1) =>
  expect((await fetch(`${MOCK_ID}/test/${did}?${new URLSearchParams({ about: name, many: String(many) })}`, { method: 'POST' })).status).toBe(200)

/** What happens by itself later on, made to be due: in the database of these tests. */
const isDueNow = async (query: string, values: string[]) => {
  const own = new pg.Client({ connectionString: 'postgres://postgres:postgres@127.0.0.1:54450/postgres' })
  await own.connect()
  await own.query(query, values)
  await own.end()
}
/** Somebody joins a body, and who is on it was looked up a while ago, so that whoever comes by next has it looked up again. */
export const joins = async (sub: string, body: string, code: string) => {
  expect((await fetch(`${MOCK_ID}/test/joined?${new URLSearchParams({ sub, body })}`, { method: 'POST' })).status).toBe(200)
  await isDueNow("update meetings_meetings set roster_at = now() - interval '1 hour' where code = $1", [code])
}
/** They are off the list of who is on the body, as this meeting has it. */
export const leave = async (code: string, ...those: string[]) => {
  for (const sub of those) await isDueNow('delete from meetings_attendees where meeting = $1 and account = $2', [code, sub])
}
/** A committee is told of what a meeting sent it some minutes after that is over: they have gone by. And whether a draft has its approval is looked up again. */
export const minutesLater = (code: string) => isDueNow('update meetings_referrals set next_at = now() where meeting = $1 and next_at is not null', [code])

/** Whoever brings something without words is asked for them two weeks before the agenda closes: that is now. */
export const asksNow = (code: string) => isDueNow(`update meetings_items set year = jsonb_set(year, '{askedAt}', to_jsonb($2::text)) where meeting = $1 and year ? 'askedAt'`, [code, new Date(Date.now() - 60_000).toISOString()])

/** The election at one meeting is what another began and didn't come to the end of: whoever is elected there by now has the position. */
export const comesFrom = (code: string, before: string) => isDueNow("update meetings_items set from_item = (select id from meetings_items where meeting = $2 and kind = 'election') where meeting = $1 and kind = 'election'", [code, before])
/** Somebody's name is another: at one meeting. */
export const isCalled = (code: string, name: string, now: string) => isDueNow('update meetings_attendees set name = $3 where meeting = $1 and name = $2', [code, name, now])

/** Many more who were there and answered as the roll was called, every other one with yes, beginning with that. */
export const crowded = async (code: string, many: number) => {
  await isDueNow("insert into meetings_attendees (tenant, meeting, name, votes, status) select tenant, code, 'Neighbor ' || nth || ' ' || chr(64 + 1 + nth % 26) || '.', true, 'here' from meetings_meetings, generate_series(1, $2::int) nth where code = $1", [code, String(many)])
  await isDueNow("insert into meetings_votes (tenant, motion, person, answer) select m.tenant, m.id, a.id, case split_part(a.name, ' ', 2)::int % 2 when 1 then 'yes' else 'no' end from meetings_motions m join meetings_attendees a on a.tenant = m.tenant and a.meeting = m.meeting where m.meeting = $1 and m.method = 'roll-call' and a.name like 'Neighbor %'", [code])
}

/** What is written of a meeting's agenda is nothing that a page can be made of, or can be again: nobody else reads that meeting. Its next `revision` with it, as one that is held is kept ready for as long as that is the same. */
const written = async (code: string, filled: string) => {
  await isDueNow(`update meetings_items set filled = ${filled} where meeting = $1 and motion is not null`, [code])
  await isDueNow('update meetings_meetings set revision = revision + 1 where code = $1', [code])
}
export const breaks = (code: string) => written(code, "'7'")
export const isWhole = (code: string) => written(code, 'null')

export interface New {
  name: string
  body?: string
  /** What a special one is called for. */
  purpose?: string
  days?: number
  /** It begins in that many minutes, so that it can be held. */
  minutes?: number
  /** Where it is, as the list has it: only a call, unless a test is about that. */
  where?: string
}
/** Schedule one, and be on its page: give back its code. */
export const schedule = async (page: Page, { name, body = 'membership', purpose, days = 40, minutes, where = 'Only a call' }: New): Promise<string> => {
  await page.goto(`/new/${body}`)
  await title(page, 'Schedule a meeting')
  if (purpose) {
    await page.getByText('Special', { exact: true }).click()
    await page.getByLabel('What is it called for?').fill(purpose)
  }
  // One the documents have a day for, or whose people said when they are free, is offered that first.
  const [another, first] = [page.getByText('Another day', { exact: true }), page.getByLabel('Day', { exact: true })]
  await expect(another.or(first).filter({ visible: true }).first()).toBeVisible()
  if (await another.isVisible()) await another.click()
  const [day, time] = minutes === undefined ? [inDays(days), '18:30'] : inMinutes(minutes)
  await first.fill(day)
  await page.getByLabel('Starts at').fill(time)
  // By its words, which is how it is picked without a script as well.
  await page.getByText(new RegExp(`^${where}`)).first().click()
  await page.getByLabel('Link to the call').fill(CALL)
  await page.getByLabel('A name of its own').fill(name)
  // Asked with the first meeting there is, whichever test that is in.
  const zone = page.getByLabel('Which time zone are you in?')
  if (await zone.isVisible()) {
    await zone.fill('New York')
    await zone.press('Tab')
  }
  await button(page, 'Schedule the Meeting').click()
  await title(page, name)
  return new URL(page.url()).pathname.slice(1)
}

/** Ask for something to be decided, in words of one's own, and be on its page. */
export const add = async (page: Page, code: string, what: string, motion: string) => {
  await page.goto(`/${code}/add/motion`)
  await page.getByLabel('What is it about?').fill(what)
  await page.getByLabel('The motion').fill(motion)
  await button(page, 'Add to the Agenda').click()
  await title(page, what)
}

export const pdf = (name: string) => ({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
/** Put files beside the item whose page this is. */
export const attach = async (page: Page, ...names: string[]) => {
  for (const name of names) {
    await page.locator('input[type=file]').setInputFiles(pdf(name))
    await expect(page.getByRole('link', { name: `${name}.pdf` })).toBeVisible()
  }
}

/** A page as it is before any script of it has come, as on a slow phone. What it gives back lets them come, and is done once they have run. */
export const early = async (page: Page, path: string): Promise<() => Promise<void>> => {
  let letGo = () => {}
  const held = new Promise<void>((done) => (letGo = done))
  await page.route('**/_next/static/**', async (route) => {
    if (route.request().resourceType() === 'script') await held
    await route.continue().catch(() => undefined)
  })
  await page.goto(path, { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
  const taken = () => page.locator('main form').evaluateAll((forms) => forms.map((form) => Object.keys(form).some((key) => key.startsWith('__react'))))
  expect(await taken()).not.toContain(true)
  return async () => {
    letGo()
    await expect.poll(taken).not.toContain(false)
    // What comes late is there too. Firefox doesn't always say so, though all of it is.
    await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => undefined)
    await page.unrouteAll({ behavior: 'wait' })
  }
}
