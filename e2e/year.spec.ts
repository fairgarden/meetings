import { expect, test, type Page } from '@playwright/test'
import { goTo, heading, noErrors } from './held'
import { add, as, asksNow, button, fits, inDays, leave, PHONE, RUN, schedule, title, withLetters } from './steps'
import { THREE } from './votes'
import { BUDGET, INSURANCE, MONTH, POLICY, PROJECTS } from './year'

/** What comes up every year: on the agenda by itself, written by whoever brings it, taken off, and seen a year ahead. */

test.describe.configure({ mode: 'serial' })

noErrors()

/** A line of an agenda, as far as anybody sees it. */
const line = (page: Page, name: string) => page.getByRole('link', { name, exact: true })
const IVY = `Clearing the ivy ${RUN}`

test('the year ahead has what is due before anybody plans to meet for it', async ({ browser }) => {
  const [ben, finn] = [await as(browser, 'ben'), await as(browser, 'finn', PHONE)]
  await ben.getByRole('navigation', { name: 'Meetings' }).getByRole('link', { name: 'The year ahead' }).click()
  await title(ben, 'The year ahead')
  const month = ben.locator('section', { has: ben.getByRole('heading', { name: new RegExp(`^${MONTH} \\d{4}$`), level: 2 }) })
  await expect(month.getByText(BUDGET)).toBeVisible()
  await expect(month.getByText('by the treasurer').first()).toBeVisible()
  await fits(ben)
  await ben.setViewportSize({ width: 320, height: 640 })
  await fits(ben)
  // Each day of the documents that nobody has planned a meeting for can be picked, and is the one that is offered first.
  const those = ben.getByRole('link', { name: /^Schedule It: General meeting, / })
  const later = those.nth(2)
  const day = (await later.getAttribute('aria-label'))!.split(', ')[1]
  await later.click()
  await title(ben, 'Schedule a meeting')
  await expect(ben.getByRole('radio', { name: new RegExp(`${day}\\b`) }).first()).toBeChecked()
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
  // The box is far down on the page, and that is where it leads.
  await expect(cleo.getByLabel('The motion')).toBeInViewport()
  await cleo.getByLabel('The motion').fill('the board build two raised beds, for up to $300.')
  await button(cleo, 'Save').first().click()
  await expect(cleo.getByText('the board build two raised beds, for up to $300.', { exact: false }).first()).toBeVisible()
  await goTo(cleo, '/')
  await expect(wanted).toHaveCount(0)

  // With letters twice as large the arrows leave the words their room.
  const large = await withLetters(await as(browser, 'ben', { viewport: { width: 390, height: 800 } }), 32)
  await goTo(large, `/${code}/agenda`)
  await fits(large)
  for (const row of await large.getByRole('listitem').filter({ has: large.getByRole('button', { name: /^Move .* up$/ }) }).all()) {
    const [words, up] = [await row.locator('> :nth-child(2)').boundingBox(), await row.getByRole('button', { name: /^Move .* up$/ }).boundingBox()]
    expect(up!.y, 'the arrows are under the words').toBeGreaterThanOrEqual(words!.y + words!.height)
  }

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

test('what is over by the next meeting, where the one that had it is called off, is offered there and not asked', async ({ browser }) => {
  test.setTimeout(120_000)
  const ben = await as(browser, 'ben', { viewport: { width: 390, height: 800 } })
  const [roof, day] = [`patching the shed roof ${RUN}`, inDays(165)]
  const code = await schedule(ben, { name: `Called off ${RUN}`, body: 'board', days: 160 })
  await goTo(ben, `/${code}/add/work`)
  await ben.getByRole('radio', { name: 'Compost Committee' }).click()
  await ben.getByLabel('What is to be done?').first().fill(roof)
  await ben.getByText('By a day', { exact: true }).first().click()
  await ben.getByLabel('By which day?').first().fill(day)
  await button(ben, 'Add to the Agenda').click()
  await title(ben, 'Work for the Compost Committee')
  const next = await schedule(ben, { name: `After that one ${RUN}`, body: 'board', days: 200 })
  await goTo(ben, `/${code}/change`)
  await button(ben, 'Cancel the meeting').click()
  await button(ben, 'Cancel the Meeting').click()
  await button(ben.getByRole('alertdialog'), 'Cancel the Meeting').click()
  await expect(ben.getByText('This meeting is cancelled.')).toBeVisible()

  await goTo(ben, `/${next}`)
  await expect(ben.getByRole('link', { name: /^Work for the / })).toHaveCount(0)
  await goTo(ben, `/${next}/agenda`)
  const month = new Date(`${inDays(160)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })
  const late = ben.locator('section', { has: ben.getByRole('heading', { name: `Work that nobody was asked for in ${month}`, exact: true }) })
  await expect(late.getByText('That meeting was called off', { exact: false })).toBeVisible()
  await expect(late.getByRole('heading', { name: new RegExp(roof, 'i') })).toBeVisible()
  await fits(ben)
  await button(late, 'Add It').click()
  await expect(late).toHaveCount(0)
  // The button is gone with the list. That it was added is said, and whoever goes by the keyboard is at what is there now.
  await expect(ben.getByText(/^Added: /).first()).toBeAttached()
  await expect(ben.locator('main h1')).toBeFocused()
  await goTo(ben, `/${next}`)
  await line(ben, 'Work for the Compost Committee').click()
  await expect(ben.getByText(roof, { exact: false }).first()).toBeVisible()
})

test('where the documents ask for more people than there are, the meeting’s page and the notice’s say so', async ({ browser }) => {
  const [ben, vera] = [await as(browser, 'ben', { viewport: { width: 320, height: 640 } }), await as(browser, 'vera')]
  const code = await schedule(ben, { name: `Two of three ${RUN}`, body: 'board', days: 240 })
  await goTo(ben, `/${code}`)
  await expect(ben.getByText('Nothing can be decided at this meeting')).toHaveCount(0)
  await leave(code, 'ana', 'cleo')
  for (const [page, path] of [[ben, `/${code}`], [ben, `/${code}/notice`], [vera, `/${code}`]] as const) {
    await goTo(page, path)
    const why = page.getByRole('note').filter({ hasText: 'Nothing can be decided at this meeting' })
    await expect(why).toContainText('Our documents ask for 3 of us to be there, and only 2 have a vote.')
    await expect(why).toContainText(THREE)
    await fits(page)
  }
})
