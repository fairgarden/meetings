import { expect, test, type Page } from '@playwright/test'
import { about, adopt, begin, BENCHES, callRoll, choose, end, goTo, noErrors, onTo, press } from './held'
import { add, as, button, delivered, fits, inDays, PHONE, RUN, schedule, sendNow, title } from './steps'

/** What is other than everybody was told: something that came up after the notice, another purpose, and a later decision about the same. */

test.describe.configure({ mode: 'parallel' })

noErrors()

/** Have the notice go now, also where that asks once more. */
const notify = async (page: Page, code: string) => {
  await page.goto(`/${code}/notice`)
  await sendNow(page)
  const sure = button(page.getByRole('alertdialog'), 'Send the Notice')
  const sent = page.getByRole('heading', { level: 1, name: 'The notice', exact: true })
  await expect(sure.or(sent).first()).toBeVisible()
  if (await sure.isVisible()) await sure.click()
  await expect(sent).toBeVisible()
}

test('a special meeting asks of what came up at it whether it belongs to what it was called for, before anybody moves it', async ({ browser }) => {
  test.setTimeout(120_000)
  const keep = await as(browser, 'ben')
  const code = await schedule(keep, { name: `Paths ${RUN}`, purpose: 'The paths after the flood', minutes: 20 })
  await add(keep, code, 'Gravel', 'the organization buy gravel, for up to $80.')
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await press(keep, 'Next')
  await press(keep, 'Next')
  await button(keep, 'Add to It').click()
  for (const what of ['A gate', 'A sign']) {
    await keep.getByLabel('What is it about?').fill(what)
    await press(keep, 'Add It to the Agenda')
    await expect(keep.locator('main').getByText(what, { exact: false }).filter({ visible: true }).first()).toBeVisible()
  }
  await press(keep, 'Next')
  await callRoll(keep)
  const asks = keep.getByText('Does this belong to it?', { exact: false })
  await onTo(keep, 'Gravel')
  await expect(asks).toHaveCount(0)
  await onTo(keep, 'A gate')
  await expect(keep.getByText('This meeting was called for: “The paths after the flood', { exact: false })).toBeVisible()
  await expect(button(keep, 'It Was Moved')).toHaveCount(0)
  await press(keep, 'Yes, It Does')
  await expect(asks).toHaveCount(0)
  await onTo(keep, 'A sign')
  await press(keep, 'No, Put It on the Next Agenda')
  await expect(keep.getByText('Put off to the next meeting').filter({ visible: true }).first()).toBeVisible()
  await fits(keep)
})

test('another purpose of a special meeting is told to everybody, and a day that is too soon is asked about once', async ({ browser }) => {
  test.setTimeout(150_000)
  const keep = await as(browser, 'ben')
  const name = `Called for ${RUN}`
  const code = await schedule(keep, { name, purpose: 'The paths', days: 40 })
  await notify(keep, code)
  await expect.poll(async () => (await delivered(name)).length, { timeout: 60_000 }).toBe(1)
  await goTo(keep, `/${code}/change`)
  await expect(keep.getByText('Everybody was told this.', { exact: false })).toBeVisible()
  await keep.getByLabel('What is it called for?').fill('The paths, and the gate')
  await button(keep, 'Save').click()
  await expect(keep).not.toHaveURL(/\/change$/)
  await goTo(keep, `/${code}/notice`)
  await expect(keep.getByText('it has a new purpose', { exact: false }).first()).toBeVisible()
  await fits(keep)

  await goTo(keep, `/${code}/change`)
  await keep.getByLabel('What is it called for?').fill('The paths')
  await keep.getByLabel('Day', { exact: true }).fill(inDays(4))
  await button(keep, 'Save').click()
  await expect(keep.getByText('By your documents it is too late to tell everybody of that day.', { exact: false })).toBeVisible()
  await keep.getByRole('checkbox', { name: 'Our documents allow this: change it' }).check()
  await button(keep, 'Save').click()
  await expect(keep).not.toHaveURL(/\/change$/)
})

test('a decision has a later one in its place once whoever kept the meeting says so, for good', async ({ browser }) => {
  test.setTimeout(200_000)
  const [ben, finn] = [await as(browser, 'ben'), await as(browser, 'finn', PHONE)]
  const what = `Dues for a while ${RUN}`
  const label = 'How much are the dues for a year?'
  const code = await schedule(ben, { name: `In its place ${RUN}`, minutes: 20 })
  await add(ben, code, what, 'the dues be $28 a year.')
  await ben.getByRole('link', { name: 'Say What It Changes' }).click()
  await ben.getByRole('link', { name: 'Change One of Our Settings' }).click()
  await ben.getByRole('link', { name: label }).click()
  await ben.getByRole('textbox', { name: label }).fill('28')
  await choose(ben, 'As soon as it is adopted')
  await press(ben, 'Choose This')
  await title(ben, what)
  await begin(ben, code, {}, what)
  await adopt(ben)
  await end(ben)
  await goTo(ben, '/decisions')
  await ben.getByRole('link', { name: what, exact: true }).first().click()
  await title(ben, what)
  const at = new URL(ben.url()).pathname
  await expect(async () => {
    await goTo(ben, at)
    await expect(button(ben, 'A Later Decision Took Its Place')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 60_000 })
  await goTo(finn, at)
  await expect(button(finn, 'A Later Decision Took Its Place')).toHaveCount(0)

  const instead = `Dues as they were ${RUN}`
  const later = await schedule(ben, { name: `The one after ${RUN}`, minutes: 25 })
  await add(ben, later, instead, 'the dues stay $25 a year.')
  await begin(ben, later, {}, instead)
  await adopt(ben)
  await end(ben)
  await goTo(ben, at)
  await button(ben, 'A Later Decision Took Its Place').click()
  await choose(ben, instead)
  await button(ben, 'It Took Its Place').click()
  await button(ben.getByRole('alertdialog'), 'It Took Its Place').click()
  // In those letters: the form that is still there while it is sent has the same words, in capitals.
  await expect(ben.getByText('A later decision took its place', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await goTo(finn, at)
  // Said once, and with the way to it.
  await expect(finn.getByText('took its place', { exact: false }).filter({ visible: true })).toHaveCount(1)
  await fits(finn)
  await finn.getByRole('link', { name: instead, exact: false }).click()
  await title(finn, instead)
  await goTo(finn, '/decisions')
  await expect(finn.getByRole('link', { name: what, exact: true })).toHaveCount(0)
})

test('votes from home that nobody opened are said before the meeting ends, and end with it', async ({ browser }) => {
  test.setTimeout(150_000)
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Unopened ${RUN}`, items: [BENCHES], elections: ['secretary'] })
  await notify(keep, code)
  const eva = await as(browser, 'eva', PHONE)
  await goTo(eva, `/${code}`)
  await eva.getByRole('link', { name: 'Election of the Secretary', exact: true }).first().click()
  await expect(eva).toHaveURL(/\/items\//)
  await button(eva, 'I’ll Stand').click()
  await expect(eva.getByText('You stand in this election.')).toBeVisible()
  await eva.getByRole('link', { name: 'Vote from Home' }).click()
  await choose(eva, 'Eva S.')
  await press(eva, 'Cast Your Ballot')
  await press(eva, 'Yes, Send It')
  await begin(keep, code, { 'Eva S.': 'Absent' }, 'Benches')
  await onTo(keep, 'Adjourn')
  await expect(keep.getByText('Votes from home were not opened: Election of the Secretary')).toBeVisible()
  await press(keep, 'End the Meeting')
  await expect(keep.getByText('The meeting is over.').first()).toBeVisible()
})
