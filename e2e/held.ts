import { expect, test, type Locator, type Page } from '@playwright/test'
import { add, button, isTaken, schedule, title } from './steps'

/** What tests of a meeting do while it is held. */

/** No page of a test has an error that nobody caught. */
export const noErrors = () => {
  const thrown: string[] = []
  test.beforeEach(({ context }) => {
    context.on('weberror', (error) => thrown.push(error.error().message))
  })
  test.afterEach(() => {
    expect(thrown.splice(0)).toEqual([])
  })
}

/** What the page is about: its own heading, and not one in the small picture of the screen. */
export const heading = (page: Page) => page.getByRole('heading', { level: 1 }).filter({ visible: true })
/** A button, and what comes of it: whoever presses two at once has the second go to where the first was. */
export const press = async (page: Page, name: string) => {
  const one = button(page, name).first()
  await isTaken(one)
  await one.click()
  await expect(page.locator('form[aria-busy="true"]')).toHaveCount(0)
}
/** Tick a box as from a keyboard: that finds it wherever the page has got to by then. */
export const tick = async (box: Locator) => {
  await box.press('Space')
  await expect(box).toBeChecked()
}
/** Pick one of a few that have no box to press, by its words. */
export const choose = (page: Page, what: string) => page.getByRole('radiogroup').getByText(what, { exact: true }).click()
/** The same without JavaScript: the browser's own lies over the words then, and is what is pressed. */
export const choosePlain = (page: Page, what: string) => page.getByRole('radio', { name: what, exact: true }).check()
/** Which of its steps the meeting is at, by the one whose link leads to where it is. Two can have one name: the minutes of two meetings on one day. */
const stepAt = (page: Page) => page.locator('a[href$="/keep"], a[href*="/keep/at/"]').evaluateAll((all) => all.findIndex((one) => one.getAttribute('href')!.endsWith('/keep')))
/** Go on to what is next. */
export const onward = async (page: Page) => {
  const at = await stepAt(page)
  await press(page, 'Next')
  await expect.poll(() => stepAt(page)).toBeGreaterThan(at)
}
/** Go on until the meeting is at something. */
export const onTo = async (page: Page, what: string) => {
  // Whatever was adjourned while the other tests ran has its minutes on the way there.
  for (let steps = 0; steps < 20; steps += 1) {
    if ((await heading(page).innerText()).includes(what)) return
    await onward(page)
  }
  await expect(heading(page)).toContainText(what)
}
/** What somebody answers as their name is called; whoever is not in it is here. */
export type Answers = Readonly<Record<string, 'Online' | 'Excused' | 'Absent'>>
/** Call every name there is still to be called. */
export const callRoll = async (page: Page, answers: Answers = {}) => {
  while (await button(page, 'Here').isVisible()) {
    const name = await heading(page).innerText()
    await button(page, answers[name] ?? 'Here').first().click()
    await expect(heading(page)).not.toHaveText(name, { timeout: 20_000 })
  }
}
/** Type after what is in a box already. */
export const typeOn = async (box: Locator, words: string) => {
  await box.press('ControlOrMeta+End')
  await box.pressSequentially(words, { delay: 10 })
}
export const goTo = async (page: Page, path: string) => {
  // Where the page before is still getting something, Firefox and Safari begin once more.
  await expect(() => page.goto(path)).toPass()
  await expect(heading(page)).toBeVisible()
}

export interface About {
  name: string
  /** What is on its agenda, with the motion of each. */
  items?: [what: string, motion: string][]
  /** The drafts in Procedure that are on it after those, by their titles. */
  changes?: string[]
  /** Who is elected at it after those, by the ids of the positions. */
  elections?: string[]
  body?: string
  /** In how many it begins: two of one body never at once. */
  minutes?: number
}
/** One of the garden's that begins in twenty minutes, with its secretary at a laptop. */
export const about = async (page: Page, { name, items = [], changes = [], elections = [], body = 'membership', minutes = 20 }: About): Promise<string> => {
  const code = await schedule(page, { name, body, minutes })
  for (const [what, motion] of items) await add(page, code, what, motion)
  for (const change of changes) {
    await goTo(page, `/${code}/add/amendment`)
    await page.getByRole('radio', { name: change }).click()
    await page.getByLabel('Whose motion is it?').fill('Dan W.')
    await button(page, 'Add to the Agenda').click()
    await title(page, change)
  }
  for (const position of elections) {
    await goTo(page, `/${code}/add/election/${position}`)
    await button(page, 'Add to the Agenda').click()
    await expect(page).toHaveURL(/\/items\//)
  }
  return code
}
export const BENCHES: [string, string] = ['Benches', 'the organization buy two benches, for up to $120.']
export const SEEDS: [string, string] = ['Seed swap', 'the organization hold a seed swap in March.']

/** One that is called to order, with everybody here but whoever answers otherwise, at the first thing on its agenda. */
export const begun = async (keep: Page, its: About, answers: Answers = {}): Promise<string> => begin(keep, await about(keep, its), answers, its.items?.[0][0])
/** The same with a meeting that is there already: as far as something on its agenda. */
export const begin = async (keep: Page, code: string, answers: Answers = {}, first?: string): Promise<string> => {
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await press(keep, 'Next')
  await press(keep, 'Next')
  await press(keep, 'Next')
  await callRoll(keep, answers)
  if (first) await onTo(keep, first)
  return code
}
/** Moved and adopted by whatever way the vote is taken there: a small board or committee needs no second. */
export const adopt = async (keep: Page) => {
  await press(keep, 'It Was Moved')
  const vote = button(keep, 'Put It to a Vote')
  await expect(button(keep, 'Somebody Seconds It').or(vote).first()).toBeVisible()
  if (!(await vote.isVisible())) await press(keep, 'Somebody Seconds It')
  await press(keep, 'Put It to a Vote')
  await press(keep, 'Adopted')
}
export const end = async (keep: Page) => {
  await onTo(keep, 'Adjourn')
  await press(keep, 'End the Meeting')
}

/** Its window, from the button on the page that keeps the meeting. */
export const openScreen = async (keep: Page): Promise<Page> => {
  const opens = keep.waitForEvent('popup')
  await keep.getByRole('link', { name: 'Open the Screen' }).click()
  const room = await opens
  await expect(heading(room)).toBeVisible()
  return room
}
