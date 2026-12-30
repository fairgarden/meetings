import { expect, test, type Page } from '@playwright/test'
import { goTo, heading, noErrors } from './held'
import { add, as, asksNow, button, fits, PHONE, RUN, schedule, title } from './steps'
import { BUDGET, INSURANCE, MONTH, POLICY, PROJECTS } from './year'

/** What comes up every year: on the agenda by itself, written by whoever brings it, taken off, and seen a year ahead. */

test.describe.configure({ mode: 'serial' })

noErrors()

/** A line of an agenda, as far as anybody sees it. */
const line = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const IVY = `Clearing the ivy ${RUN}`

test('the year ahead has what is due before anybody plans to meet for it', async ({ browser }) => {
  const [ben, finn] = [await as(browser, 'ben'), await as(browser, 'finn', PHONE)]
  await ben.getByRole('link', { name: 'The year ahead' }).click()
  await title(ben, 'The year ahead')
  const month = ben.locator('section', { has: ben.getByRole('heading', { name: new RegExp(`^${MONTH} \\d{4}$`), level: 2 }) })
  await expect(month.getByText(BUDGET)).toBeVisible()
  await expect(month.getByText('by the treasurer').first()).toBeVisible()
  await fits(ben)
  await ben.setViewportSize({ width: 320, height: 640 })
  await fits(ben)
  // Somebody who plans nothing has no use for it.
  await expect(finn.getByRole('link', { name: 'The year ahead' })).toHaveCount(0)
  expect((await finn.goto('/year'))!.status()).toBe(404)
})

test('what the year brings is on the agenda once, and its keeper and whoever brings it see to it', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ben, cleo] = [await as(browser, 'ben'), await as(browser, 'cleo')]
  const code = await schedule(ben, { name: `Every year ${RUN}`, body: 'board', days: 100 })
  await goTo(ben, `/${code}`)
  for (const name of [BUDGET, PROJECTS, INSURANCE]) await expect(line(ben, name)).toHaveCount(1)
  await fits(ben)

  // What somebody adds beside it is theirs, and there is one of each when they come back.
  await add(ben, code, IVY, 'the board have the ivy by the fence cleared.')
  await goTo(ben, `/${code}`)
  for (const name of [BUDGET, PROJECTS, INSURANCE, IVY]) await expect(line(ben, name)).toHaveCount(1)
  // Whoever scheduled the meeting asked for that one, and for nothing of the year's.
  await goTo(ben, `/${code}/add/report`)
  await expect(ben.getByRole('heading', { name: 'What you asked for' })).toBeVisible()
  await expect(line(ben, IVY)).toHaveCount(1)
  for (const name of [BUDGET, PROJECTS, INSURANCE]) await expect(line(ben, name)).toHaveCount(0)

  await goTo(ben, `/${code}`)
  await line(ben, BUDGET).click()
  await title(ben, BUDGET)
  await expect(ben.getByRole('link', { name: `From “${POLICY}”` })).toHaveAttribute('href', /\/policies\/the-boards-year$/)

  // It has no words yet: whoever brings it is told, and writes them.
  await goTo(cleo, '/')
  const wanted = cleo.getByRole('link', { name: new RegExp(`^Say what there is to vote on by .*: ${PROJECTS}$`) })
  await expect(wanted).toHaveCount(0)
  await asksNow(code)
  await goTo(cleo, '/')
  await wanted.click()
  await title(cleo, PROJECTS)
  await cleo.getByLabel('The motion').fill('the board build two raised beds, for up to $300.')
  await button(cleo, 'Save').first().click()
  await expect(cleo.getByText('the board build two raised beds, for up to $300.', { exact: false }).first()).toBeVisible()
  await goTo(cleo, '/')
  await expect(wanted).toHaveCount(0)

  // It is taken off with why, isn't brought again, and whoever prepares the next one reads that.
  await goTo(ben, `/${code}`)
  await line(ben, INSURANCE).click()
  await title(ben, INSURANCE)
  await button(ben, 'Set it aside').click()
  await ben.getByLabel('Why is it taken off?').fill('It was renewed for two years.')
  await button(ben, 'Set Aside').click()
  await expect(button(ben, 'Put It Back')).toBeVisible()
  await goTo(ben, `/${code}`)
  await expect(line(ben, INSURANCE)).toHaveCount(0)
  const next = await schedule(ben, { name: `After every year ${RUN}`, body: 'board', days: 135 })
  await goTo(ben, `/${next}/agenda`)
  await expect(ben.getByText(`Taken off in ${MONTH}`)).toBeVisible()
  await expect(ben.getByText('It was renewed for two years.')).toBeVisible()
  await expect(line(ben, INSURANCE)).toHaveCount(0)
  await goTo(ben, '/year')
  await expect(line(ben, `Every year ${RUN}`)).toBeVisible()
  await expect(heading(ben)).toHaveText('The year ahead')
})
