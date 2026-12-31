import { expect, test, type Page } from '@playwright/test'
import { about, BENCHES, goTo, heading, noErrors, press } from './held'
import { as, button, fits, PHONE, RUN } from './steps'

/** Somebody is signed out, or the meeting is no longer for them, while a page of it is open. */

test.describe.configure({ mode: 'parallel' })

noErrors()

const SIGNED_OUT = 'You’re signed out.'
const NO_CONNECTION = 'There is no connection just now, so what is here may be old.'

/** Their session is over, whoever ended it, and it is a while since they signed in: nobody is sent there twice in a minute. */
const isSignedOut = (page: Page) => page.context().clearCookies({ name: /^fg_meetings_(?:session|came)$/ })
/** How often a page asks what is on the screen in five seconds: every second and a half, as long as it does. */
const asksIn5s = async (page: Page): Promise<number> => {
  const asked: string[] = []
  page.on('request', (request) => request.url().endsWith('/screen') && asked.push(request.url()))
  await page.waitForTimeout(5_000)
  return asked.length
}
/** They look at it again. A test has every page be looked at, always. */
const looksAt = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')))

test('says so to a member on their phone, has nothing to press any more, and comes back to the same page', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Signed out on a phone ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan', PHONE)
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await goTo(dan, `/${code}/live`)
  await expect(button(dan, 'I’m Here')).toBeVisible()

  await isSignedOut(dan)
  await expect(dan.getByText(SIGNED_OUT, { exact: true })).toBeVisible()
  await expect(dan.getByText(NO_CONNECTION)).toHaveCount(0)
  await expect(button(dan, 'I’m Here')).toBeHidden()
  await fits(dan)
  expect(await asksIn5s(dan)).toBe(0)

  // Their account still knows them, so they are in at once, and where they were.
  await dan.getByRole('link', { name: 'Sign In', exact: true }).click()
  await expect(dan).toHaveURL(new RegExp(`/${code}/live$`))
  await press(dan, 'I’m Here')
  await expect(dan.getByText('You said that you are here.')).toBeVisible()
})

test('says so to whoever keeps the meeting, and what they typed is there again once they are back', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Signed out in the chair ${RUN}`, items: [BENCHES] })
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await press(keep, 'Next')
  await press(keep, 'Next')
  await button(keep, 'Add to It').click()
  await keep.getByLabel('What is it about?').fill('A bell for the gate')

  await isSignedOut(keep)
  await expect(keep.getByText(SIGNED_OUT, { exact: true })).toBeVisible()
  await expect(keep.getByText('What you wrote is still here.')).toBeVisible()
  await expect(button(keep, 'Next')).toBeHidden()
  await expect(keep.getByText(NO_CONNECTION)).toHaveCount(0)
  expect(await asksIn5s(keep)).toBe(0)

  const opens = keep.waitForEvent('popup')
  await keep.getByRole('link', { name: 'Sign In in a New Tab' }).click()
  const beside = await opens
  await expect(beside).toHaveURL(new RegExp(`/${code}/keep`))
  await beside.close()
  await looksAt(keep)
  await expect(keep.getByText(SIGNED_OUT, { exact: true })).toHaveCount(0)
  await expect(keep.getByLabel('What is it about?')).toHaveValue('A bell for the gate')
  await press(keep, 'Add It to the Agenda')
  await expect(keep.getByText('A bell for the gate').first()).toBeVisible()
})

test('says on the screen in the room, large, that it has stopped, for whoever stands before it', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Signed out in the room ${RUN}`, items: [BENCHES] })
  const room = await as(browser, 'ana')
  await room.goto(`/${code}/screen`)
  await expect(heading(room)).toContainText('Welcome')

  await isSignedOut(room)
  await expect(heading(room)).toHaveText('This screen has stopped')
  await expect(room.getByText('Sign in on this device to go on.')).toBeVisible()
  // Nothing on it says "you", as nobody in particular looks at it.
  expect(await room.locator('main').innerText()).not.toMatch(/\byou(?:r|’re)?\b/i)
  expect(await asksIn5s(room)).toBe(0)
  await room.getByRole('link', { name: 'Sign In', exact: true }).click()
  await expect(room).toHaveURL(new RegExp(`/${code}/screen$`))
  await expect(heading(room)).toContainText('Welcome')
})

test('says that the meeting is not theirs any more, where this app says that; and that there is no connection, where something else does', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Not theirs ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan')
  const answers = (status: number, body: string, contentType: string) => dan.route('**/api/v1alpha1/meetings/*/screen', (route) => route.fulfill({ status, body, contentType }))

  // A page of a proxy on the way has the same number, and says nothing of the meeting.
  await answers(404, '<h1>Not found</h1>', 'text/html')
  await goTo(dan, `/${code}/live`)
  await expect(dan.getByText(NO_CONNECTION)).toBeVisible({ timeout: 30_000 })
  await expect(dan.getByText('This meeting isn’t open to you any more')).toHaveCount(0)

  await dan.unrouteAll({ behavior: 'wait' })
  await answers(404, JSON.stringify({ apiVersion: 'v1', kind: 'Status', status: 'Failure', reason: 'NotFound', code: 404 }), 'application/json')
  await dan.reload()
  await expect(dan.getByText('This meeting isn’t open to you any more')).toBeVisible({ timeout: 20_000 })
  await expect(dan.getByText(NO_CONNECTION)).toHaveCount(0)
  await expect(dan.getByRole('link', { name: 'Go to Meetings' })).toBeVisible()
})
