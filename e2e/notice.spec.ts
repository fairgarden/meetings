import { expect, test, type Page } from '@playwright/test'
import { about, adopt, begin, end, goTo, press } from './held'
import { untilItsDay } from './in-days'
import type { Kept } from './neighbors'
import { MOCK_ID } from './sign-in'
import { add, as, atDelivery, button, CALL, delivered, fits, inDays, joins, PHONE, RUN, schedule, scheduleNotice, sectionOf, sendNow, title } from './steps'

/**
 * A notice that goes out at a set time: the delivery service has it from when
 * it is scheduled, and what changes after that takes it back. Four of those
 * who are invited get it in a letter: see `mock-id.ts`.
 */

// All of it counts in days from today, so none of it can begin on one and end on the next.
test.beforeEach(async () => {
  const wait = untilItsDay()
  test.setTimeout(test.info().timeout + wait)
  await new Promise((resolve) => setTimeout(resolve, wait))
})

const sure = (page: Page) => page.getByRole('alertdialog')
/** As it is said to people: "Thursday, December 31". */
const dayInWords = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const inWords = (days: number) => dayInWords(inDays(days))
const goesOutOn = (page: Page, day: string, time = '9:00') => page.getByText(new RegExp(`^The notice goes out ${dayInWords(day)} at ${time}\\sAM\\.$`))
const goesOut = (page: Page, days = 3, time?: string) => goesOutOn(page, inDays(days), time)
const steps = (page: Page) => sectionOf(page, 'Before the meeting').getByRole('link')

test('it goes on a day, and until then there are letters to mail', async ({ browser }) => {
  test.slow()
  const [ben, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'finn')])
  const name = `On a day ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The empty lot.' })
  await add(ben, code, 'The offer', 'the organization take the lot.')
  await ben.goto(`/${code}/notice`)
  // Three days from now, in the morning: that is chosen, and is all there is to it.
  await expect(ben.getByRole('radio', { name: 'On a day' })).toBeChecked()
  await expect(ben.getByLabel('Day', { exact: true })).toHaveValue(inDays(3))
  await expect(ben.getByLabel('Time', { exact: true })).toHaveValue('09:00')
  await expect(ben.getByText('The time in New York (Eastern Time).')).toBeVisible()
  await ben.getByText('Now', { exact: true }).click()
  await expect(ben.getByLabel('Day', { exact: true })).toBeHidden()
  await expect(button(ben, 'Send the Notice')).toBeVisible()
  await ben.getByText('On a day', { exact: true }).click()
  await button(ben, 'Schedule the Notice').click()
  await expect(ben.getByText('The notice is scheduled.')).toBeVisible()
  await title(ben, 'The notice')
  await expect(goesOut(ben)).toBeVisible()
  await expect(ben.getByText('4 letters to print and mail.', { exact: false })).toBeVisible()
  await expect(ben.getByRole('link', { name: 'See the Letters' })).toHaveAttribute('href', /^http:\/\/localhost:3161\/delivery\/mailings\/[\w-]+$/)

  // It is there already, with its agenda, and when it goes.
  const [{ sendAt, timeZone, text, files }, ...more] = await delivered(name)
  expect([more.length, timeZone, files.length]).toEqual([0, 'America/New_York', 1])
  expect(new Date(sendAt).toLocaleString('en-CA', { timeZone, dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23' })).toBe(`${inDays(3)}, 09:00`)
  expect(text).toContain('Ben O. moves that the organization take the lot.')

  await atDelivery('mailed', name)
  await ben.goto(`/${code}`)
  await expect(ben.getByText('Scheduled', { exact: true })).toBeVisible()
  await expect(ben.getByText('3 letters to print and mail, 1 mailed.', { exact: false })).toBeVisible()
  await expect(steps(ben)).toHaveText(['Send the notice', 'Mail the letters', 'Print the notice'])
  await expect(steps(ben).nth(1)).toHaveAttribute('href', /delivery\/mailings\//)
  await atDelivery('mailed', name, 3)
  await ben.reload()
  await expect(ben.getByText('All 4 letters are mailed.', { exact: false })).toBeVisible()

  // Everybody else sees that the agenda is closed, and when it comes; and no letters.
  await finn.goto(`/${code}`)
  await expect(finn.getByText(`The agenda is closed, and the notice comes ${inWords(3)}.`, { exact: false })).toBeVisible()
  await expect(finn.getByText('letters', { exact: false })).toHaveCount(0)
  await add(finn, code, 'A sign for the lot', 'the organization put up a sign.')
  await expect(finn.getByText('This came after the agenda closed.')).toBeVisible()
  await ben.goto(`/${code}/notice`)
  await expect(goesOut(ben)).toBeVisible()
})

test('a change takes it back, and it is scheduled again with what is different', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const name = `Changed ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.' })
  await add(ben, code, 'The edging', 'the organization buy edging.')
  const item = new URL(ben.url()).pathname
  await scheduleNotice(ben, code)
  await atDelivery('mailed', name)
  await ben.goto(`/${code}/change`)
  await expect(goesOut(ben)).toBeVisible()
  await expect(ben.getByText('3 letters to print and mail, 1 mailed.', { exact: false })).toContainText('that takes the notice back')
  // Who runs it is nothing the notice says.
  await ben.getByRole('combobox', { name: 'Chair' }).fill('')
  await button(ben, 'Save').click()
  await title(ben, name)
  await expect(ben.getByText('Scheduled', { exact: true })).toBeVisible()

  await ben.goto(`/${code}/change`)
  await ben.getByLabel('Link to the call').fill(`${CALL}-2`)
  await button(ben, 'Save').click()
  await title(ben, 'Send the notice')
  await expect(ben.getByText('The notice was taken back.')).toBeVisible()
  await expect(ben.getByText('One letter of it was mailed by then.', { exact: false })).toBeVisible()
  await ben.goto('/')
  await expect(sectionOf(ben, 'Waiting for you').getByRole('link').filter({ hasText: 'Schedule the notice again' }).and(ben.locator(`[href="/${code}/notice"]`))).toBeVisible()
  await ben.goto(`/${code}`)
  await expect(steps(ben).first()).toHaveText('Schedule the notice again')

  await scheduleNotice(ben, code)
  await expect(goesOut(ben)).toBeVisible()
  const [, { text }] = await delivered(name)
  expect(text).toContain('If you got a letter about this meeting before, use this notice instead.')
  expect(text).toContain('What is different: there is a new link for the call.')
  expect(text).toContain(`${CALL}-2`)

  // On the page of an item it is said as well, and the same happens.
  await ben.goto(item)
  await expect(ben.getByText('If you change this, that takes the notice back', { exact: false })).toBeVisible()
  await button(ben, 'Set it aside').click()
  await button(ben, 'Set Aside').click()
  await title(ben, 'Send the notice')
  // What came since is nothing it says, and can be seen to all the while.
  await scheduleNotice(ben, code)
  await add(ben, code, 'A bench', 'the organization buy a bench.')
  await expect(ben.getByText('that takes the notice back', { exact: false })).toHaveCount(0)
})

test('the agenda can’t be changed by a slip of the hand while it waits', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const code = await schedule(ben, { name: `Kept in order ${RUN}`, body: 'board', days: 45 })
  await add(ben, code, 'The edging', 'the organization buy edging.')
  await scheduleNotice(ben, code)
  await ben.goto(`/${code}/agenda`)
  await expect(ben.getByRole('link', { name: 'The edging' })).toBeVisible()
  await expect(button(ben, 'Add a section')).toHaveCount(0)
  await button(ben, 'Take It Back').click()
  await expect(sure(ben).getByText('Take the notice back?')).toBeVisible()
  await button(sure(ben), 'Take It Back').click()
  await expect(ben.getByText('The notice was taken back.')).toBeVisible()
  await expect(button(ben, 'Add a section')).toBeVisible()
  await expect(ben.getByRole('link', { name: 'Schedule It Again' })).toBeVisible()
})

test('it can go at another time, or now', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const name = `Another time ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.' })
  await scheduleNotice(ben, code)
  await button(ben, 'Change when it goes').click()
  // What is wrong with the time can be put right with the day. Midnight is over whenever this is run.
  await ben.getByLabel('Day', { exact: true }).fill(inDays(0))
  await ben.getByLabel('Time', { exact: true }).fill('00:00')
  await button(ben, 'Change When').click()
  await expect(ben.getByText('That is over already.')).toBeVisible()
  await ben.getByLabel('Day', { exact: true }).fill(inDays(4))
  await button(ben, 'Change When').click()
  await expect(goesOut(ben, 4, '12:00')).toBeVisible()
  await ben.getByLabel('Day', { exact: true }).fill(inDays(5))
  await ben.getByLabel('Time', { exact: true }).fill('10:30')
  await button(ben, 'Change When').click()
  await expect(goesOut(ben, 5, '10:30')).toBeVisible()
  await expect(ben.getByText('4 letters to print and mail.', { exact: false })).toBeVisible()
  // The documents ask for ten days: the page says so of the day it goes on, and not of today.
  await ben.getByLabel('Day', { exact: true }).fill(inDays(35))
  await button(ben, 'Change When').click()
  await expect(ben.getByText('That is too late for your documents.', { exact: false })).toContainText(inWords(30))

  await button(ben, 'Send it now').click()
  await button(ben, 'Send It Now').click()
  await button(sure(ben), 'Send It Now').click()
  await expect(ben.getByText('It has gone.')).toBeVisible()
  // Its letters are still to be mailed.
  await expect(ben.getByText('Not every letter is mailed.')).toBeVisible()
  expect(await delivered(name)).toHaveLength(1)
})

const cancel = async (page: Page, code: string, says: string) => {
  await page.goto(`/${code}/change`)
  await button(page, 'Cancel the meeting').click()
  await button(page, 'Cancel the Meeting').click()
  await expect(sure(page)).toContainText(says)
  await button(sure(page), 'Cancel the Meeting').click()
  await expect(page.getByText('This meeting is cancelled.')).toBeVisible()
}

test('called off while it waits, only whoever could know of it is told', async ({ browser }) => {
  test.slow()
  const ana = await as(browser, 'ana')
  const [quiet, told] = [`Nobody knew ${RUN}`, `Somebody knew ${RUN}`]
  const one = await schedule(ana, { name: quiet, purpose: 'The paths.' })
  await scheduleNotice(ana, one)
  await cancel(ana, one, 'Nobody was told of the meeting yet, so nobody is told of this.')
  const other = await schedule(ana, { name: told, purpose: 'The paths.' })
  await scheduleNotice(ana, other)
  await atDelivery('mailed', told)
  await cancel(ana, other, 'Everybody gets an email that says so')
  await expect.poll(async () => (await delivered(told)).map(({ subject }) => String(subject).startsWith('Cancelled: ')), { timeout: 20_000 }).toEqual([false, true])
  expect(await delivered(quiet)).toHaveLength(1)
})

test('called off while the delivery service is away, the page says so, and it is gone on with though nobody comes by', async ({ browser }) => {
  test.slow()
  const ana = await as(browser, 'ana')
  const gate = `The gate is hard to stop ${RUN}`
  const waits = await schedule(ana, { name: gate, purpose: 'The gate.' })
  await scheduleNotice(ana, waits)
  await cancel(ana, waits, 'Nobody was told of the meeting yet')
  await expect(ana.getByText('The notice could still go out.')).toBeVisible()
  await fits(ana)

  // Another one, that everybody was told of.
  const name = `Flooded ${RUN}`
  const told = await schedule(ana, { name, purpose: 'The gate.' })
  await ana.goto(`/${told}/notice`)
  await sendNow(ana)
  await button(sure(ana), 'Send the Notice').click()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(1)
  await ana.goto(`/${told}/change`)
  await ana.getByLabel('A name of its own').fill(`Flooded, and out of reach ${RUN}`)
  await button(ana, 'Save').click()
  await expect(ana).not.toHaveURL(/\/change$/)
  await cancel(ana, told, 'Everybody gets an email that says so')
  await expect(async () => {
    await ana.reload()
    await expect(ana.getByText('Word that it is cancelled is waiting to be sent.')).toBeVisible({ timeout: 2000 })
  }).toPass()
  await ana.getByRole('link', { name: 'See What Was Sent' }).click()
  await expect(ana.getByText('Try Again does no harm: nobody gets it twice.', { exact: false })).toBeVisible()
  await button(ana, 'Try Again').click()
  await expect(ana.getByText('Word that it is cancelled is waiting to be sent.')).toBeVisible()
  await fits(ana)

  // Half a minute after the first tries it had that one not go, by itself.
  await ana.goto('about:blank')
  await expect.poll(async () => Number(await (await fetch(`${MOCK_ID}/test/taken-back?${new URLSearchParams({ about: gate })}`)).text()), { timeout: 60_000 }).toBeGreaterThan(0)
  await ana.goto(`/${waits}`)
  await expect(ana.getByText('This meeting is cancelled.')).toBeVisible()
  await expect(ana.getByText('The notice could still go out.')).toHaveCount(0)
})

test('somebody who joins meanwhile gets it with everybody else, or once it is sent to them', async ({ browser }) => {
  test.slow()
  const dan = await as(browser, 'dan')
  const name = `Joined since ${RUN}`
  const code = await schedule(dan, { name, body: 'committee:tool' })
  await add(dan, code, 'A saw', 'the committee buy a saw.')
  await scheduleNotice(dan, code)
  /** Whoever comes by has the list looked up again, once they have their page. */
  const comesBy = async (sub: string) => {
    await joins(sub, 'committee:tool', code)
    await dan.goto(`/${code}`)
  }
  await comesBy('gia')
  await expect.poll(async () => (await delivered(name)).map(({ recipients }) => recipients.map(({ account }: { account: string }) => account)), { timeout: 20_000 }).toEqual([expect.arrayContaining(['dan', 'eva']), ['gia']])
  await dan.goto(`/${code}/notice`)
  const since = sectionOf(dan, 'Joined since')
  await expect(since).toContainText('Gia')
  await expect(since).toContainText('Gets it when everybody does')
  await expect(goesOut(dan)).toBeVisible()
  await button(dan, 'Send it now').click()
  await button(dan, 'Send It Now').click()
  await button(sure(dan), 'Send It Now').click()
  await expect(dan.getByText('It has gone.')).toBeVisible()
  await expect(since).toContainText('Sent on')

  await comesBy('hal')
  await expect(async () => {
    await dan.goto(`/${code}/notice`)
    await expect(since.getByText('Somebody is not on the notice.')).toBeVisible({ timeout: 1000 })
  }).toPass()
  await expect(since).toContainText('Hal joined after it went.')
  await fits(dan)
  const hal = await as(browser, 'hal')
  await hal.goto(`/${code}`)
  await expect(hal.getByText('You joined after the notice for this meeting went out.', { exact: false })).toBeVisible()
  await button(dan, 'Send It to Them').click()
  await expect(dan.getByText('Somebody is not on the notice.')).toHaveCount(0)
  await expect.poll(async () => (await delivered(name)).map(({ recipients }) => recipients.length), { timeout: 20_000 }).toEqual([2, 1, 1])
  await hal.reload()
  await expect(hal.getByText('You joined after the notice for this meeting went out.', { exact: false })).toHaveCount(0)
})

test('two people at once schedule one notice; and somebody at the delivery service can stop it', async ({ browser }) => {
  test.slow()
  const [ana, ben] = await Promise.all([as(browser, 'ana'), as(browser, 'ben')])
  const name = `Pressed by two ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.' })
  await Promise.all([ana.goto(`/${code}/notice`), ben.goto(`/${code}/notice`)])
  await Promise.all([ana, ben].map((page) => button(page, 'Schedule the Notice').click()))
  for (const page of [ana, ben]) await title(page, 'The notice')
  // Whoever came second may have looked while it was handed in.
  for (const page of [ana, ben]) {
    await expect(async () => {
      await page.reload()
      await expect(goesOut(page)).toBeVisible({ timeout: 2000 })
    }).toPass()
  }
  expect(await delivered(name)).toHaveLength(1)

  await atDelivery('stopped', name)
  await ben.reload()
  await title(ben, 'Send the notice')
  await expect(ben.getByText('The notice was taken back.')).toBeVisible()
  // She has the page as it was, and is told that it is not.
  await button(ana, 'Take it back').click()
  await button(ana, 'Take It Back').click()
  await button(sure(ana), 'Take It Back').click()
  await title(ana, 'Send the notice')
})

test('where the delivery service is away it is not scheduled, and the page says so', async ({ browser }) => {
  const ben = await as(browser, 'ben')
  const code = await schedule(ben, { name: `The shed is out of reach ${RUN}`, purpose: 'The paths.' })
  await ben.goto(`/${code}/notice`)
  await button(ben, 'Schedule the Notice').click()
  await expect(ben.getByText('could not be reached, so it is not scheduled.', { exact: false })).toBeVisible({ timeout: 20_000 })
  await title(ben, 'Send the notice')
  await ben.goto(`/${code}`)
  await expect(ben.getByText('Not sent yet')).toBeVisible()
})

test('on the last day there is, it goes now', async ({ browser }) => {
  const ben = await as(browser, 'ben')
  const name = `The last day ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.', days: 10 })
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByRole('radio', { name: 'Now' })).toBeChecked()
  await expect(ben.getByText('since today is the last day that your documents give you', { exact: false })).toBeVisible()
  await ben.getByText('On a day', { exact: true }).click()
  await ben.getByLabel('Day', { exact: true }).fill(inDays(1))
  await button(ben, 'Schedule the Notice').click()
  await expect(ben.getByText('That is too late for your documents.', { exact: false })).toBeVisible()
  expect(await delivered(name)).toEqual([])
  await sendNow(ben)
  await button(sure(ben), 'Send the Notice').click()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(1)

  // After it any day is as late, and the page says that it is.
  const late = await schedule(ben, { name: `Late ${RUN}`, purpose: 'The paths.', days: 6 })
  await ben.goto(`/${late}/notice`)
  await expect(ben.getByText('This is late.')).toBeVisible()
  await expect(ben.getByRole('radio', { name: 'Now' })).toBeChecked()
  await ben.getByText('On a day', { exact: true }).click()
  await button(ben, 'Schedule the Notice').click()
  await expect(goesOut(ben, 1)).toBeVisible()
})

test('once it has become late with the page open, whoever sends it is told so before it goes', async ({ browser }) => {
  test.slow()
  const ana = await as(browser, 'ana')
  for (const javaScriptEnabled of [true, false]) {
    const ben = await as(browser, 'ben', { javaScriptEnabled })
    const name = `Late since ${javaScriptEnabled ? 'then' : 'then, without a script'} ${RUN}`
    const code = await schedule(ana, { name, purpose: 'The paths.', days: 14 })
    await ben.goto(`/${code}/notice`)
    await expect(ben.getByRole('radio', { name: 'On a day' })).toBeChecked()
    // It is as it is at midnight: somebody moves the meeting, and the last day for the notice with it.
    await ana.goto(`/${code}/change`)
    await ana.getByLabel('Day', { exact: true }).fill(inDays(8))
    await button(ana, 'Save').click()
    await expect(ana).not.toHaveURL(/\/change$/)
    await button(ben, 'Schedule the Notice').click()
    await expect(ben.getByText('It has become late since you opened this page', { exact: false })).toBeVisible()
    await expect(ben.getByText('This is late.')).toBeVisible()
    // It is still set as they had it, and nothing says otherwise.
    await expect(ben.getByRole('radio', { name: 'On a day' })).toBeChecked()
    await expect(ben.getByText('“Now” is chosen', { exact: false })).toBeHidden()
    await fits(ben)
    expect(await delivered(name)).toEqual([])
    // And it goes on the day that the page has there now, whichever that is.
    const day = await ben.getByLabel('Day', { exact: true }).inputValue()
    await button(ben, 'Schedule the Notice').click()
    await expect(goesOutOn(ben, day)).toBeVisible()
  }
})

test('all of it without JavaScript, on a phone', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  const name = `Without a script ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.' })
  await ben.goto(`/${code}/notice`)
  await ben.getByText('Now', { exact: true }).click()
  await expect(ben.getByLabel('Day', { exact: true })).toBeHidden()
  await ben.getByText('On a day', { exact: true }).click()
  await ben.getByLabel('Day', { exact: true }).fill(inDays(-1))
  await button(ben, 'Schedule the Notice').click()
  await expect(ben.getByText('That is over already.')).toBeVisible()
  await expect(ben.getByLabel('Day', { exact: true })).toHaveValue(inDays(-1))
  await ben.getByLabel('Day', { exact: true }).fill(inDays(4))
  await button(ben, 'Schedule the Notice').click()
  await expect(goesOut(ben, 4)).toBeVisible()
  await fits(ben)

  await ben.getByLabel('Day', { exact: true }).fill(inDays(6))
  await button(ben, 'Change When').click()
  await expect(goesOut(ben, 6)).toBeVisible()
  await button(ben, 'Take It Back').click()
  await expect(ben.getByText('The notice was taken back.')).toBeVisible()
  await fits(ben)
  // It is set to the day it had.
  await button(ben, 'Schedule the Notice').click()
  await expect(goesOut(ben, 6)).toBeVisible()
  await button(ben, 'Send It Now').click()
  await expect(ben.getByText('It has gone.')).toBeVisible()
})

test('its pages fit a phone and a tablet, light and dark', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const name = `Fits ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The paths.' })
  await add(ben, code, 'The edging', 'the organization buy edging.')
  const item = new URL(ben.url()).pathname
  await scheduleNotice(ben, code)
  await atDelivery('mailed', name)
  const everywhere = async () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await ben.emulateMedia({ colorScheme })
      for (const width of [320, 768]) {
        await ben.setViewportSize({ width, height: 700 })
        for (const path of ['/', `/${code}`, `/${code}/notice`, `/${code}/change`, `/${code}/agenda`, item]) {
          await ben.goto(path)
          await expect(ben.getByRole('heading', { level: 1 })).toBeVisible()
          await fits(ben, `${path} at ${width}`)
        }
      }
    }
  }
  await everywhere()
  await ben.goto(`/${code}/notice`)
  await button(ben, 'Take it back').click()
  await button(ben, 'Take It Back').click()
  await button(sure(ben), 'Take It Back').click()
  await title(ben, 'Send the notice')
  await everywhere()
})

// Here and not with the other decisions: the tests of this file run one after the other, and one before it counts who is on the committee.
test('a committee takes somebody in at its own meeting who was not on it, and Members is told who', async ({ browser }) => {
  test.setTimeout(150_000)
  const dan = await as(browser, 'dan')
  const name = `Tools ${RUN}`
  const code = await about(dan, { name, body: 'committee:tool' })
  await goTo(dan, `/${code}/add`)
  await dan.getByRole('link', { name: 'Add somebody to a committee' }).click()
  await dan.getByLabel('Who', { exact: true }).fill('Finn L.')
  await dan.getByLabel('Who', { exact: true }).press('Tab')
  await expect(dan.getByText('Dan W. moves that Finn L. join the Tool Committee.')).toBeVisible()
  await fits(dan)
  await button(dan, 'Add to the Agenda').click()
  await title(dan, 'Finn L. joins the committee')
  await begin(dan, code, {}, 'Finn L. joins')
  await adopt(dan)
  await end(dan)
  await press(dan, 'Tell the Other Apps')
  const toMembers = async () => ((await (await fetch(`${MOCK_ID}/test/kept`)).json()) as Kept[]).flatMap(({ path, body }) => (path === 'committeeresults' && body?.spec.meeting.name.includes(name) ? [body.spec] : []))
  await expect.poll(async () => (await toMembers()).map(({ committee, joined, left }) => [committee.name, joined, left]), { timeout: 20_000 }).toEqual([['Tool Committee', ['finn'], []]])
  // From then on they are asked to its meetings.
  const finn = await as(browser, 'finn', PHONE)
  const next = await schedule(dan, { name: `Tools again ${RUN}`, body: 'committee:tool', days: 20 })
  await goTo(finn, `/${next}`)
  await expect(button(finn, 'I’m Coming')).toBeVisible()
})
