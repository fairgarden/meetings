import { expect, test, type Page } from '@playwright/test'
import { as, button, early, inDays, PHONE, RUN, schedule, title } from './steps'

/** What somebody types, picks, and presses before the page's scripts are there, as on a slow phone: none of it is lost once they come. */

test.describe.configure({ mode: 'parallel' })

const box = (page: Page, name: string) => page.getByLabel(new RegExp(`^${name.replace(/[?.]/g, '\\$&')}(?: \\(optional\\))?$`)).and(page.locator('input:visible, textarea:visible'))
const picked = (page: Page, name: string) => page.getByRole('radio', { name, exact: true })
/** What the page sends as somebody presses a button, by the name of each box. */
const sent = async (page: Page, press: string): Promise<string> => {
  const [request] = await Promise.all([page.waitForRequest((request) => request.method() === 'POST'), button(page, press).click()])
  return request.postDataBuffer()?.toString() ?? ''
}

test('keeps all that is said of a meeting, and schedules that one', async ({ browser }) => {
  const page = await as(browser, 'ben', PHONE)
  const letGo = await early(page, '/new/board')
  const [name, day] = [`Early ${RUN}`, inDays(33)]
  await page.getByText('Special', { exact: true }).click()
  await box(page, 'What is it called for?').fill('The water.\nIt was shut off.')
  await box(page, 'Day').fill(day)
  await box(page, 'Starts at').fill('18:45')
  await page.getByText('3 hours', { exact: true }).click()
  await page.getByText('Only a call', { exact: true }).click()
  await box(page, 'Link to the call').fill('meet.example.org/early')
  await box(page, 'A name of its own').fill(name)
  await letGo()
  await expect(picked(page, 'Special')).toBeChecked()
  await expect(picked(page, '3 hours')).toBeChecked()
  await expect(picked(page, 'Only a call')).toBeChecked()
  for (const [label, is] of [['What is it called for?', 'The water.\nIt was shut off.'], ['Day', day], ['Starts at', '18:45'], ['Link to the call', 'meet.example.org/early'], ['A name of its own', name]]) await expect(box(page, label), label).toHaveValue(is)
  await button(page, 'Schedule the Meeting').click()
  await title(page, name)
  await expect(page.getByText(/6:45.*9:45.*PM ET$/)).toBeVisible()
  await expect(page.getByText('It was shut off.')).toBeVisible()
})

test('keeps what is said of a place, with the cursor in the box somebody is in', async ({ browser }) => {
  const page = await as(browser, 'vera', PHONE)
  const letGo = await early(page, '/places/new')
  await page.getByText('Only some meetings', { exact: true }).click()
  await page.getByText('The annual meeting', { exact: true }).click()
  await box(page, 'What is it called?').fill(`The greenhouse ${RUN}`)
  const note = page.getByLabel('A note for whoever books it')
  await note.fill('They lock up at nine.')
  await note.focus()
  await note.evaluate((node: HTMLTextAreaElement) => node.setSelectionRange(5, 9))
  await letGo()
  await expect(note).toBeFocused()
  expect(await note.evaluate((node: HTMLTextAreaElement) => [node.selectionStart, node.selectionEnd])).toEqual([5, 9])
  await expect(note).toHaveValue('They lock up at nine.')
  await expect(picked(page, 'Only some meetings')).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'The annual meeting' })).toBeChecked()
  // What it sends, and no further: every test has the one list of places.
  await page.route('**/places/new', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  const form = await sent(page, 'Add the Place')
  for (const part of [`The greenhouse ${RUN}`, 'They lock up at nine.', 'annual']) expect(form).toContain(part)
})

test('keeps what is filled in of a motion, and can be sent again once it was refused', async ({ browser }) => {
  test.slow()
  const [ben, dan] = await Promise.all([as(browser, 'ben'), as(browser, 'dan', PHONE)])
  const code = await schedule(ben, { name: `Early motions ${RUN}` })
  const letGo = await early(dan, `/${code}/add/event`)
  await box(dan, 'What').fill('a seed swap')
  await dan.getByText("I don’t know yet", { exact: true }).click()
  await box(dan, 'Why?').fill('It is spring.\nWe have seeds.')
  await letGo()
  await expect(box(dan, 'What')).toHaveValue('a seed swap')
  await expect(box(dan, 'Why?')).toHaveValue('It is spring.\nWe have seeds.')
  await expect(dan.getByRole('checkbox', { name: "I don’t know yet" })).toBeChecked()
  // The sentence goes along with what was typed before there was anything to write it.
  await expect(dan.getByText('Dan W. moves that the organization hold a seed swap on', { exact: false })).toBeVisible()

  // Without what it is about it is refused, and somebody is in that box; then it is sent again.
  await button(dan, 'Add to the Agenda').click()
  await expect(dan.getByText('Say in a few words what it is about.')).toBeVisible()
  await expect(box(dan, 'What is it about?')).toBeFocused()
  await button(dan, 'Add to the Agenda').click()
  await expect(dan.getByText('Say in a few words what it is about.')).toBeVisible()
  await expect(box(dan, 'What is it about?')).toBeFocused()
  await box(dan, 'What is it about?').fill('Seed swap')
  await button(dan, 'Add to the Agenda').click()
  await title(dan, 'Seed swap')
  await expect(dan.getByRole('paragraph').filter({ hasText: 'We have seeds.' })).toBeVisible()
  await expect(dan.getByText('To be filled in at the meeting: the date.')).toBeVisible()
})

test('takes a press of the button before that, and says what will not do with all of it there', async ({ browser }) => {
  test.slow()
  const [ben, dan] = await Promise.all([as(browser, 'ben'), as(browser, 'dan', PHONE)])
  const code = await schedule(ben, { name: `Early press ${RUN}` })
  const letGo = await early(dan, `/${code}/add/motion`)
  await box(dan, 'What is it about?').fill('A gate')
  await box(dan, 'Why?').fill('The old one is stuck.')
  await button(dan, 'Add to the Agenda').click()
  await expect(dan.getByText('If there is nothing to decide, give a report instead.', { exact: false })).toBeVisible()
  // Its label goes on to what the box is the end of: “Dan W. moves that”.
  const motion = dan.locator('textarea[name="motion"]')
  await motion.fill('the organization buy a gate')
  await letGo()
  await expect(box(dan, 'What is it about?')).toHaveValue('A gate')
  await expect(box(dan, 'Why?')).toHaveValue('The old one is stuck.')
  await expect(motion).toHaveValue('the organization buy a gate')
  await button(dan, 'Add to the Agenda').click()
  await title(dan, 'A gate')
})

test('keeps an amount that is typed before that, in the words of the motion and in what is sent', async ({ browser }) => {
  test.slow()
  const [ben, dan] = await Promise.all([as(browser, 'ben'), as(browser, 'dan', PHONE)])
  const code = await schedule(ben, { name: `Early amount ${RUN}` })
  const letGo = await early(dan, `/${code}/add/buy`)
  await box(dan, 'What').fill('two hoses')
  await box(dan, 'How much').fill('90')
  await letGo()
  await expect(box(dan, 'What')).toHaveValue('two hoses')
  await expect(box(dan, 'How much')).toHaveValue(/^90(?:\.00)?$/)
  await expect(dan.getByText('Dan W. moves that the organization allocate $90 to the purchase of two hoses.', { exact: false })).toBeVisible()
  await box(dan, 'What is it about?').fill('Hoses')
  await button(dan, 'Add to the Agenda').click()
  await title(dan, 'Hoses')
  await expect(dan.getByText('$90', { exact: false }).first()).toBeVisible()
})
