import { expect, test, type Locator, type Page } from '@playwright/test'
import { add, as, atDelivery, button, delivered, fits, isSaved, isTaken, PHONE, RUN, schedule, scheduleNotice, sectionOf, sendNow, title } from './steps'

/**
 * Where meetings are held: the list of places, and booking one. They come one
 * after the other, as all of them have the one list, and which place is asked
 * next is by its order.
 */

test.describe.configure({ mode: 'serial' })

const [LIBRARY, HALL, SHED] = ['The library', 'The church hall', 'The tool shed'].map((name) => `${name} ${RUN}`)
/** What only whoever books it may see. */
const ONLY_FOR_BOOKERS = ['Rosa Lind', '212-555-0100', 'rooms@library.example', 'They lock up at half past nine.']

const pressed = async (page: Page | Locator, name: string) => {
  await button(page, name).click()
  await expect(button(page, name)).toHaveCount(0)
}
/** The place that is asked first: those after it are folded away, with the same questions. */
const first = (page: Page) => page.locator('section', { has: page.getByRole('heading', { name: /^1\. / }) })
/** The places as they are in the list, by the buttons that move them, and the one that moves one up. */
const orderOn = (page: Page) => () => page.getByRole('button', { name: /^Move .* up$/ }).evaluateAll((buttons) => buttons.map((one) => (one.getAttribute('aria-label') ?? one.textContent!).replace(/^Move | up$/g, '')))
const upOn = (page: Page) => (name: string) => page.getByRole('button', { name: `Move ${name} up` })
/** The step of a meeting that is about its place, in what there is to do before it. */
const step = (page: Page) => page.getByRole('link', { name: 'Book the place', exact: true })

test('the vice president keeps a list of places, which nobody else sees', async ({ browser }) => {
  const vera = await as(browser, 'vera')
  await vera.getByRole('link', { name: 'Places' }).click()
  await title(vera, 'Places')
  await expect(vera.getByText('No place is on the list yet')).toBeVisible()

  await vera.getByRole('link', { name: 'Add a Place' }).click()
  await vera.getByLabel('How many people does it hold?').fill('many')
  await vera.getByLabel('Email').fill('rooms at library')
  await button(vera, 'Add the Place').click()
  for (const says of ['Say what it is called.', 'A whole number of people, such as 40.', 'That is no email address. Look at it again.']) await expect(vera.getByText(says)).toBeVisible()
  await vera.getByLabel('What is it called?').fill(LIBRARY)
  await vera.getByLabel('Its address').fill('5 Elm Street')
  await vera.getByLabel('How do people find the door?').fill('The side door on Elm Street.')
  await vera.getByRole('group', { name: 'Can somebody in a wheelchair get in?' }).or(vera.getByRole('radiogroup', { name: 'Can somebody in a wheelchair get in?' })).getByRole('radio', { name: 'Yes' }).check()
  await vera.getByLabel('How many people does it hold?').fill('40')
  await vera.getByLabel('Whom to ask').fill('Rosa Lind')
  await vera.getByLabel('Phone').fill('212-555-0100')
  await vera.getByLabel('Email').fill('rooms@library.example')
  await vera.getByLabel('A note for whoever books it').fill('They lock up at half past nine.')
  await button(vera, 'Add the Place').click()
  await title(vera, 'Places')
  // What nobody has asked is no no.
  await expect(vera.getByText('Holds 40 · Wheelchair accessible · Restroom: not known yet')).toBeVisible()
  await expect(vera.getByText('Ask for Rosa Lind · 212-555-0100')).toBeVisible()

  // Only the name has to be there.
  await vera.goto('/places/new')
  await vera.getByLabel('What is it called?').fill(HALL)
  await button(vera, 'Add the Place').click()
  await title(vera, 'Places')
  await vera.goto('/places/new')
  await vera.getByLabel('What is it called?').fill(SHED)
  await vera.getByText("We don’t have to book it", { exact: true }).click()
  await vera.getByRole('radiogroup', { name: 'Is there a restroom that we can use?' }).getByRole('radio', { name: 'No', exact: true }).check()
  await vera.getByLabel('About the restroom').fill('At the café next door, until 8 PM')
  await button(vera, 'Add the Place').click()
  await expect(vera.getByText('Needs no booking · Wheelchair access: not known yet · No restroom')).toBeVisible()

  const [order, up] = [orderOn(vera), upOn(vera)]
  await expect.poll(order).toEqual([LIBRARY, HALL, SHED])
  await isTaken(up(SHED))
  await isSaved(vera, async () => {
    await up(SHED).focus()
    await vera.keyboard.press('Enter')
    await expect.poll(order).toEqual([LIBRARY, SHED, HALL])
  })
  await isSaved(vera, async () => {
    await up(HALL).click()
    await expect.poll(order).toEqual([LIBRARY, HALL, SHED])
  })
  await vera.reload()
  await expect.poll(order).toEqual([LIBRARY, HALL, SHED])

  const finn = await as(browser, 'finn')
  await expect(finn.getByRole('link', { name: 'Places' })).toHaveCount(0)
  for (const path of ['/places', '/places/new', new URL((await vera.getByRole('link', { name: LIBRARY }).getAttribute('href'))!, vera.url()).pathname]) expect((await finn.goto(path))!.status(), path).toBe(404)
})

test('of two moves one right after the other neither is lost, whichever way somebody leaves', async ({ browser }) => {
  const vera = await as(browser, 'vera')
  await vera.goto('/places')
  const [order, up] = [orderOn(vera), upOn(vera)]
  await expect.poll(order).toEqual([LIBRARY, HALL, SHED])
  /** The first is on its way for as long as somebody wants, and the second has yet to be sent. */
  const bothAtOnce = async (one: string, other: string) => {
    let letGo: () => void = () => undefined
    const isHeld = new Promise<void>((resolve) => (letGo = resolve))
    let answered = 0
    vera.on('requestfinished', (request) => void (answered += request.method() === 'POST' ? 1 : 0))
    await vera.route('**/*', async (route) => {
      if (route.request().method() === 'POST') await isHeld
      await route.continue()
    })
    await isTaken(up(one))
    await up(one).click()
    await up(other).click()
    return async () => {
      letGo()
      await expect.poll(() => answered).toBe(2)
      await vera.unroute('**/*')
      vera.removeAllListeners('requestfinished')
    }
  }
  const areSaved = await bothAtOnce(SHED, SHED)
  await expect.poll(order).toEqual([SHED, LIBRARY, HALL])
  // Whoever goes somewhere else is asked first, and stays.
  const asks = vera.waitForEvent('dialog')
  const leaves = vera.evaluate(() => void setTimeout(() => location.reload()))
  const asked = await asks
  expect(asked.type()).toBe('beforeunload')
  await asked.dismiss()
  await leaves
  await areSaved()
  // By now nobody is asked anything.
  let isAsked = false
  vera.on('dialog', (dialog) => {
    isAsked = true
    void dialog.accept()
  })
  await expect(async () => {
    isAsked = false
    await vera.reload()
    expect(isAsked).toBe(false)
  }).toPass()
  await expect.poll(order).toEqual([SHED, LIBRARY, HALL])

  // On another page of the site the second is sent as well.
  const areSent = await bothAtOnce(LIBRARY, HALL)
  await vera.getByRole('link', { name: 'Add a Place' }).click()
  await title(vera, 'Add a place')
  await areSent()
  await vera.goto('/places')
  await expect.poll(order).toEqual([LIBRARY, HALL, SHED])
})

test('a meeting is at a place on the list, at another, somewhere nobody knows yet, or only on a call', async ({ browser }) => {
  test.slow()
  const [ben, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'finn')])
  const seenBy = async (page: Page, code: string) => {
    await page.goto(`/${code}`)
    return page.getByRole('main')
  }
  const listed = await schedule(ben, { name: `Listed ${RUN}`, purpose: 'The paths.', where: LIBRARY })
  const main = await seenBy(finn, listed)
  await expect(main.getByText(`${LIBRARY}, 5 Elm Street`)).toBeVisible()
  await expect(main.getByText('Not booked yet')).toBeVisible()
  const place = sectionOf(finn, 'The place')
  await expect(place.getByText('The side door on Elm Street.')).toBeVisible()
  await expect(place.getByText("We don’t know yet")).toBeVisible()
  // What is only for whoever books is nowhere that anybody else looks.
  const nowhere = async (words: string) => {
    for (const says of ONLY_FOR_BOOKERS) expect(words).not.toContain(says)
  }
  await nowhere(await finn.content())
  await finn.goto(`/${listed}/print`)
  await expect(finn.getByText('not booked yet', { exact: false })).toBeVisible()
  await nowhere(await finn.content())
  const entry = await (await finn.request.get(`/calendar/${listed}.ics`)).text()
  expect(entry.replaceAll(/\r\n /g, '')).toContain('(not booked yet)')
  await nowhere(entry.replaceAll(/\r\n /g, ''))
  expect((await finn.goto(`/${listed}/place`))!.status()).toBe(404)

  const ours = await schedule(ben, { name: `Ours ${RUN}`, purpose: 'The paths.', where: SHED })
  await seenBy(finn, ours)
  await expect(sectionOf(finn, 'The place').getByRole('definition')).toHaveText(["We don’t know yet", 'None'])
  await expect(finn.getByText('About the restroom: At the café next door, until 8 PM')).toBeVisible()
  await expect(finn.getByText('Not booked yet')).toHaveCount(0)

  // Somewhere else, which has its boxes once it is picked, and is kept.
  await ben.goto('/new/board')
  // What a place lacks is said where it is chosen, and so is what nobody has asked.
  const said = (name: string) => ben.getByRole('radio', { name: new RegExp(`^${name}`) })
  await expect(said(LIBRARY)).toHaveAccessibleDescription('Restroom: not known yet')
  await expect(said(HALL)).toHaveAccessibleDescription('Wheelchair access: not known yet · Restroom: not known yet')
  await expect(said(SHED)).toHaveAccessibleDescription('Wheelchair access: not known yet · No restroom · Needs no booking')
  await expect(ben.getByLabel('What is it called?')).toBeHidden()
  await ben.getByRole('radio', { name: 'Somewhere else' }).check()
  await ben.getByLabel('What is it called?').fill(`Rosa’s porch ${RUN}`)
  await ben.getByText("We don’t have to book it", { exact: true }).click()
  await ben.getByText('Keep it on the list of places', { exact: true }).click()
  const another = ben.getByText('Another day', { exact: true })
  if (await another.isVisible()) await another.click()
  await ben.getByLabel('Day', { exact: true }).fill('2099-05-05')
  await ben.getByLabel('Starts at').fill('18:30')
  await ben.getByLabel('A name of its own').fill(`Porch ${RUN}`)
  await button(ben, 'Schedule the Meeting').click()
  await title(ben, `Porch ${RUN}`)
  await expect(ben.getByRole('main').getByText(`Rosa’s porch ${RUN}`)).toBeVisible()
  await expect(step(ben)).toHaveCount(0)
  await ben.goto('/places')
  await expect(ben.getByRole('link', { name: `Rosa’s porch ${RUN}` })).toBeVisible()

  // Nobody knows yet: whoever books it finds one.
  const sought = await schedule(ben, { name: `Sought ${RUN}`, purpose: 'The paths.', where: 'Somewhere else' })
  await expect(sectionOf(ben, 'The place').getByText('Nobody knows yet where it is.', { exact: false })).toBeVisible()
  await ben.goto(`/${sought}/notice`)
  await expect(ben.getByText('Nobody knows yet where the meeting is.', { exact: false })).toBeVisible()

  const call = await schedule(ben, { name: `Call ${RUN}`, purpose: 'The paths.' })
  await expect(step(ben)).toHaveCount(0)
  await ben.goto(`/${call}/notice`)
  await expect(button(ben, 'Schedule the Notice')).toBeVisible()

  // Off the list again, so that it is not in the way of what comes after.
  await ben.goto('/places')
  await ben.getByRole('link', { name: `Rosa’s porch ${RUN}` }).click()
  await button(ben, 'Take it off the list').click()
  await button(ben, 'Take It Off').click()
  await button(ben.getByRole('alertdialog'), 'Take It Off').click()
  await title(ben, 'Places')
  await expect(ben.getByRole('link', { name: `Rosa’s porch ${RUN}` })).toHaveCount(0)
})

test('the notice waits until a place has said yes, whom the vice president asks from a phone', async ({ browser }) => {
  test.slow()
  const [ben, vera] = await Promise.all([as(browser, 'ben'), as(browser, 'vera', PHONE)])
  const name = `Asked ${RUN}`
  const code = await schedule(ben, { name, purpose: 'The empty lot.', where: LIBRARY })
  // It is the first thing there is to do, and the notice says whose job it is.
  await expect(ben.getByRole('region', { name: 'Before the meeting' }).or(sectionOf(ben, 'Before the meeting')).getByRole('link').first()).toHaveText('Book the place')
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText('It is up to Vera K. (Vice President) to book the place.', { exact: false }).first()).toBeVisible()
  await expect(ben.getByText(`${LIBRARY} isn’t booked yet, so nobody can be told that the meeting is there.`, { exact: false })).toContainText('Nobody has been asked yet.')
  await expect(button(ben, 'Schedule the Notice')).toHaveCount(0)

  // It waits for her on the front page.
  const waits = vera.getByRole('main').getByRole('link').and(vera.locator(`a[href$="/${code}/place"]`))
  await vera.reload()
  await waits.click()
  await title(vera, 'Book the place')
  await expect(vera.getByText('About 9 people')).toBeVisible()
  // All who are invited: it is said once.
  await expect(vera.getByText('9 people are invited', { exact: false })).toHaveCount(0)
  await expect(vera.getByRole('definition').filter({ hasText: 'Not known yet' }).first()).toBeVisible()
  await expect(vera.getByRole('link', { name: 'Call 212-555-0100' })).toHaveAttribute('href', 'tel:2125550100')
  const letter = new URL((await vera.getByRole('link', { name: 'Write an Email' }).getAttribute('href'))!)
  expect([letter.protocol, letter.pathname]).toEqual(['mailto:', 'rooms@library.example'])
  const words = decodeURIComponent(letter.search)
  expect(words).toMatch(/Hello Rosa Lind,[^]*Would the room be free on \w+day, .*, from 6:30\sPM to 8:30\sPM, for about 9 people\? And is there a restroom that we could use\?/)
  expect(words).not.toContain('wheelchair')
  await fits(vera)

  // What was learned on the phone is kept, whatever they said.
  await first(vera).getByText("Yes, and it’s wheelchair accessible", { exact: true }).click()
  await first(vera).getByLabel('About the restroom').fill('Ask for the key at the desk')
  await pressed(vera, 'I Asked')
  await expect(vera.getByText('Waiting for an answer')).toBeVisible()
  await expect(vera.getByText('Vera K. asked them on', { exact: false })).toBeVisible()
  await expect(first(vera).getByText('Is there a restroom that we can use?')).toHaveCount(0)
  await fits(vera)
  await ben.reload()
  await expect(ben.getByText(`${LIBRARY} was asked on`, { exact: false })).toBeVisible()
  await ben.goto(`/${code}`)
  await expect(sectionOf(ben, 'The place').getByRole('definition').filter({ hasText: 'Yes, wheelchair accessible' })).toHaveCount(1)
  await expect(ben.getByText('About the restroom: Ask for the key at the desk')).toBeVisible()

  // No, and the next one is on top; and nobody is written down to ask there.
  await button(vera, 'They Said No').click()
  await expect(vera.getByRole('heading', { name: `1. ${HALL}` })).toBeVisible()
  await expect(sectionOf(vera, 'They said no').getByText(LIBRARY)).toBeVisible()
  await expect(vera.getByText('Nobody is written down to ask here.')).toBeVisible()
  // The secretary has rung them up as well, and writes it down.
  await ben.goto(`/${code}/place`)
  await button(ben, 'They Said Yes').first().click()
  await expect(ben.getByText(`${HALL} is booked.`)).toBeVisible()
  await expect(ben.getByText('The notice can go out.')).toBeVisible()
  // She had the page open all the while, and can't book another over it.
  await button(sectionOf(vera, 'They said no'), 'They Said Yes After All').click()
  await expect(vera.getByText('Somebody has booked a place meanwhile.', { exact: false })).toBeVisible()
  await vera.reload()
  await vera.getByLabel('Who said yes?').fill('Pastor Lee')
  await vera.getByLabel('Anything else to know?').fill('The code of the side door is 4410#.')
  await button(vera, 'Save').click()
  await expect(vera.getByText('Written down.')).toBeVisible()
  await fits(vera)

  await ben.goto(`/${code}/notice`)
  await sendNow(ben)
  // It falls through while the question is still on the screen: the server knows better than the page.
  await button(vera, "It can’t be there after all").click()
  await button(vera, 'It Fell Through').click()
  await button(vera.getByRole('alertdialog'), 'It Fell Through').click()
  await title(vera, 'Book the place')
  await button(ben.getByRole('alertdialog'), 'Send the Notice').click()
  await expect(ben.getByText("It can’t go yet.")).toBeVisible()
  expect(await delivered(name)).toEqual([])

  // The library thinks better of it.
  await button(vera, 'They Said Yes After All').first().click()
  await title(vera, 'The place')
  await ben.goto(`/${code}/notice`)
  await sendNow(ben)
  await button(ben.getByRole('alertdialog'), 'Send the Notice').click()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(1)
  const [{ text, html }] = await delivered(name)
  for (const says of [`${LIBRARY}, 5 Elm Street`, 'The side door on Elm Street.', 'Ask for the key at the desk']) expect(text).toContain(says)
  for (const says of [...ONLY_FOR_BOOKERS, 'Pastor Lee', '4410#']) for (const sent of [text, html]) expect(sent).not.toContain(says)

  // After the notice, the correction waits for a place as well.
  await vera.reload()
  await button(vera, "It can’t be there after all").click()
  await expect(vera.getByText('Everybody was told that the meeting is at this place.', { exact: false })).toBeVisible()
  await button(vera, 'It Fell Through').click()
  await button(vera.getByRole('alertdialog'), 'It Fell Through').click()
  await title(vera, 'Book the place')
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText('What is different from the notice:')).toBeVisible()
  await expect(button(ben, 'Send the Correction')).toHaveCount(0)
  // The only one left. It needs nobody's yes, and still somebody has to pick it.
  await expect(vera.getByRole('heading', { name: `1. ${SHED}` })).toBeVisible()
  await button(vera, 'Meet There').click()
  await title(vera, 'The place')
  await expect(vera.getByText(`${SHED} doesn’t have to be booked.`)).toBeVisible()
  await ben.reload()
  await button(ben, 'Send the Correction').click()
  await button(ben.getByRole('alertdialog'), 'Send the Correction').click()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(2)
  expect((await delivered(name))[1].text).toContain(`it is now at ${SHED}, not ${LIBRARY}, 5 Elm Street.`)
})

test('one that is moved is asked for again, and one that is cancelled is told to the place', async ({ browser }) => {
  test.slow()
  const [ben, vera] = await Promise.all([as(browser, 'ben'), as(browser, 'vera')])
  const code = await schedule(ben, { name: `Moved ${RUN}`, purpose: 'The fence.', where: LIBRARY })
  await vera.goto(`/${code}/place`)
  await button(vera, 'They Said Yes').first().click()
  await title(vera, 'The place')

  await ben.goto(`/${code}/change`)
  await expect(ben.getByText('It is booked for this day and time.', { exact: false })).toBeVisible()
  await ben.getByLabel('Starts at').fill('19:00')
  await button(ben, 'Save').click()
  await expect(ben.getByRole('main').getByText('Not booked yet')).toBeVisible()
  await vera.reload()
  await title(vera, 'Book the place')
  await expect(vera.getByText(/^You had it for \w+day, .* 6:30\sPM\. Tell them that this has changed\.$/)).toBeVisible()
  await button(vera, 'They Said Yes').first().click()
  await title(vera, 'The place')

  await ben.goto(`/${code}/change`)
  await button(ben, 'Cancel the meeting').click()
  await button(ben, 'Cancel the Meeting').click()
  await button(ben.getByRole('alertdialog'), 'Cancel the Meeting').click()
  await expect(ben.getByText('This meeting is cancelled.')).toBeVisible()
  await vera.goto('/')
  await vera.locator(`main a[href$="/${code}/place"]`).click()
  await expect(vera.getByText('They may keep a room free for it.', { exact: false })).toBeVisible()
  expect(decodeURIComponent((await vera.getByRole('link', { name: 'Write an Email' }).getAttribute('href'))!)).toContain("We don’t need it any more.")
  await button(vera, 'I Told Them').click()
  await expect(vera.getByText('No place has it down any more.')).toBeVisible()
  await vera.goto('/')
  await expect(vera.locator(`main a[href$="/${code}/place"]`)).toHaveCount(0)
})

test('a place that is kept for the regular meetings has the next one as it is scheduled', async ({ browser }) => {
  test.slow()
  const ben = await as(browser, 'ben')
  const next = async (name: string) => {
    await ben.goto('/new/membership')
    // The day the documents have is the first there is to pick.
    await expect(ben.getByRole('radio', { name: /^Tuesday, .* at 7:00\sPM$/ }).first()).toBeChecked()
    await ben.getByRole('radio', { name: LIBRARY }).check()
    await ben.getByLabel('A name of its own').fill(name)
    await button(ben, 'Schedule the Meeting').click()
    await title(ben, name)
    return new URL(ben.url()).pathname.slice(1)
  }
  const code = await next(`Regular ${RUN}`)
  await ben.goto(`/${code}/place`)
  await button(ben, 'They Said Yes').first().click()
  await ben.getByLabel('They keep it for our regular meetings until').fill('2020-01-01')
  await button(ben, 'Save').click()
  await expect(ben.getByText('Pick a later day.')).toBeVisible()
  await ben.getByLabel('They keep it for our regular meetings until').fill('2098-12-31')
  await button(ben, 'Save').click()
  await expect(ben.getByText('Written down.')).toBeVisible()

  await next(`Next ${RUN}`)
  await expect(ben.getByRole('main').getByText(`${LIBRARY}, 5 Elm Street`)).toBeVisible()
  await expect(ben.getByText('Not booked yet')).toHaveCount(0)
  await expect(ben.getByText(`${LIBRARY} has said yes.`)).toBeVisible()

  await ben.goto('/places')
  await ben.getByRole('link', { name: LIBRARY }).click()
  await expect(sectionOf(ben, 'Kept for regular meetings').getByText('until December 31, 2098', { exact: false })).toBeVisible()
  await button(ben, "They Don’t Keep It Any More").click()
  await expect(ben.getByRole('heading', { name: 'Kept for regular meetings' })).toHaveCount(0)
})

test('a place is put on the list, asked, and booked without JavaScript', async ({ browser }) => {
  test.slow()
  const vera = await as(browser, 'vera', { javaScriptEnabled: false, viewport: { width: 390, height: 740 } })
  const ben = await as(browser, 'ben', { javaScriptEnabled: false })
  await vera.goto('/places/new')
  await vera.getByLabel('What is it called?').fill(`The school ${RUN}`)
  await button(vera, 'Add the Place').click()
  await vera.getByRole('link', { name: `The school ${RUN}` }).click()
  await expect(vera.getByText('Number 4 of 4.')).toBeVisible()
  await button(vera, 'Move Up').click()
  await expect(vera.getByText('Number 3 of 4.')).toBeVisible()
  await fits(vera)

  const code = await schedule(ben, { name: `By hand ${RUN}`, purpose: 'The beds.', where: `The school ${RUN}` })
  await vera.goto(`/${code}/place`)
  await expect(vera.getByRole('heading', { name: `1. The school ${RUN}` })).toBeVisible()
  await button(vera, 'I Asked').first().click()
  await expect(vera.getByText('Waiting for an answer')).toBeVisible()
  await button(vera, 'They Said No').first().click()
  await expect(sectionOf(vera, 'They said no').getByText(`The school ${RUN}`)).toBeVisible()
  // Without a script everything that is folded is there to be opened, or is open.
  await button(sectionOf(vera, 'They said no'), 'They Said Yes After All').click()
  await expect(vera.getByText(`The school ${RUN} is booked.`)).toBeVisible()
  await vera.getByLabel('Who said yes?').fill('The caretaker')
  await button(vera, 'Save').click()
  await expect(vera.getByLabel('Who said yes?')).toHaveValue('The caretaker')
  await fits(vera)
  await ben.goto(`/${code}/notice`)
  await expect(button(ben, 'Schedule the Notice')).toBeVisible()
})

test('the pages of a place fit a phone and a tablet, light and dark', async ({ browser }) => {
  test.slow()
  const vera = await as(browser, 'vera')
  const ben = await as(browser, 'ben')
  const code = await schedule(ben, { name: `Everywhere ${RUN}`, purpose: 'The beds along the fence.', where: LIBRARY })
  await vera.goto('/places')
  const one = new URL((await vera.getByRole('link', { name: LIBRARY }).getAttribute('href'))!, vera.url()).pathname
  const everywhere = async (page: Page, paths: readonly string[]) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      for (const width of [320, 768]) {
        await page.setViewportSize({ width, height: 700 })
        for (const path of paths) {
          await page.goto(path)
          await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
          await fits(page, `${path} at ${width}`)
        }
      }
    }
  }
  await everywhere(vera, ['/places', '/places/new', one, `/${code}/place`])
  await button(vera, 'They Said Yes').first().click()
  await title(vera, 'The place')
  await everywhere(vera, [`/${code}/place`, `/${code}`])
  await everywhere(ben, ['/new/membership', `/${code}/change`])
})

const [KEYED, YEARLY] = ['The potting shed', 'The town hall'].map((name) => `${name} ${RUN}`)
/** The fold under the places, on whichever page. */
const cannotUse = (page: Page) => page.getByRole('button', { name: /^(?:One place|\d+ places) can’t be used for this meeting$/ })
/** Why one of them can't: what is in that fold. */
const whyNot = (page: Page, place: string) => page.getByText(new RegExp(`^${place}: `))

test('a place says which meetings it is for and who can open it, and is offered only where it can be', async ({ browser }) => {
  test.slow()
  const [ben, vera, dan, finn] = await Promise.all(['ben', 'vera', 'dan', 'finn'].map((who) => as(browser, who)))
  await vera.goto('/places/new')
  await vera.getByLabel('What is it called?').fill(KEYED)
  // Neither has boxes until there is something to say in them.
  await expect(vera.getByRole('checkbox', { name: 'General meetings' })).toBeHidden()
  await expect(vera.getByLabel('Somebody who can open it')).toBeHidden()
  await vera.getByText('Only some meetings', { exact: true }).click()
  await vera.getByText('Only these people', { exact: true }).click()
  await button(vera, 'Add the Place').click()
  await expect(vera.getByText('Tick the meetings that it is for.')).toBeVisible()
  await expect(vera.getByText('Give the name of somebody who can open it.')).toBeVisible()
  await vera.getByRole('checkbox', { name: 'General meetings' }).check()
  await vera.getByRole('checkbox', { name: 'Special meetings' }).check()
  await vera.getByLabel('Somebody who can open it').fill('Nobody Atall')
  // While the list is open, the rest of the page isn't there for a screen reader, nor for this.
  await vera.getByLabel('Somebody who can open it').press('Tab')
  await button(vera, 'Add the Place').click()
  await expect(vera.getByText('No member has that name, or more than one has.')).toBeVisible()
  await expect(vera.getByText('Tick the meetings that it is for.')).toBeHidden()
  await vera.getByLabel('Somebody who can open it').fill('Dan')
  await vera.getByRole('option', { name: 'Dan W.' }).click()
  await button(vera, 'Add the Place').click()
  await title(vera, 'Places')
  await expect(vera.getByText('Only for general meetings and special meetings · Only Dan W. can open it')).toBeVisible()
  await vera.goto('/places/new')
  await vera.getByLabel('What is it called?').fill(YEARLY)
  await vera.getByText('Only some meetings', { exact: true }).click()
  await vera.getByRole('checkbox', { name: 'The annual meeting' }).check()
  await button(vera, 'Add the Place').click()
  await expect(vera.getByText('Only for the annual meeting', { exact: true })).toBeVisible()

  // The board, on which Dan isn't: neither is there to pick, and why is folded under the others.
  await ben.goto('/new/board')
  await expect(ben.getByRole('radio', { name: LIBRARY })).toBeVisible()
  for (const name of [KEYED, YEARLY]) await expect(ben.getByRole('radio', { name })).toHaveCount(0)
  await cannotUse(ben).click()
  await expect(whyNot(ben, KEYED)).toHaveText(`${KEYED}: only Dan W. can open it, and Dan W. isn’t invited.`)
  await expect(whyNot(ben, YEARLY)).toHaveText(`${YEARLY}: only for the annual meeting.`)

  // The members: it goes by the kind that is picked, and nothing moves for that.
  await ben.goto('/new/membership')
  await expect(cannotUse(ben)).toHaveCount(0)
  const place = (name: string) => ben.getByRole('radio', { name })
  await expect(place(KEYED)).toBeEnabled()
  await expect(place(YEARLY)).toBeDisabled()
  await expect(place(YEARLY)).toHaveAccessibleDescription(/Only for the annual meeting/)
  await place(KEYED).check()
  const where = () => ben.getByText('Where is it?', { exact: true }).or(ben.getByText('Link to the call')).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().y + window.scrollY))
  const before = await where()
  await ben.getByRole('radio', { name: 'Annual' }).check()
  await expect(place(YEARLY)).toBeEnabled()
  await expect(place(KEYED)).toBeDisabled()
  await expect(place(LIBRARY)).toBeChecked()
  expect(await where()).toEqual(before)
  // What was picked is again, once it can be.
  await ben.getByRole('radio', { name: 'Regular' }).check()
  await expect(place(KEYED)).toBeChecked()
  expect(await where()).toEqual(before)

  const name = `Keyed ${RUN}`
  const code = await schedule(ben, { name, where: KEYED })
  await expect(ben.getByRole('main').getByText(KEYED).first()).toBeVisible()
  await add(ben, code, 'New shelves', 'the organization put up shelves.')
  // Whoever has the key is told so on the page of it, and nobody else is told who that is.
  await dan.goto(`/${code}`)
  await expect(dan.getByText(`You are the only one who can open the potting shed ${RUN}. If you can’t come, say so as early as you can.`)).toBeVisible()
  for (const path of [`/${code}`, `/${code}/print`, `/calendar/${code}.ics`]) {
    const said = path.endsWith('.ics') ? await (await finn.request.get(path)).text() : (await finn.goto(path), await finn.content())
    expect(said, path).not.toMatch(/can open|only one who|openers|usedFor/)
  }

  // It is booked, and the notice waits for its time. Then they can't come.
  await vera.goto(`/${code}/place`)
  await expect(first(vera).getByRole('definition').filter({ hasText: 'Dan W.' })).toBeVisible()
  await expect(cannotUse(vera)).toBeVisible()
  await button(vera, 'They Said Yes').first().click()
  await title(vera, 'The place')
  await scheduleNotice(ben, code)
  await atDelivery('mailed', name)
  await dan.reload()
  await button(dan, "I Can’t Come").click()
  await expect(dan.getByText("You said that you can’t come.", { exact: false })).toBeVisible()
  await expect(dan.getByText('You are the only one', { exact: false })).toHaveCount(0)
  await dan.goto('/')
  await expect(dan.getByText('Nobody who can open', { exact: false })).toHaveCount(0)

  // Whoever sends the notice, and whoever books, have it first of all.
  for (const page of [ben, vera]) {
    await page.goto('/')
    const rows = sectionOf(page, 'Waiting for you').getByRole('link').and(page.locator(`a[href*="/${code}/"]`))
    await expect(rows).toHaveText([`Nobody who can open the potting shed ${RUN} is coming`])
    await rows.click()
    await title(page, 'The place')
    await expect(page.getByText(/^Nobody who can open the potting shed \w+ is coming on \w+ \d+\.$/)).toBeVisible()
    await expect(page.getByText("The notice was taken back, and has to go by", { exact: false })).toContainText("don’t mail any more until this is settled")
    await fits(page)
  }
  await expect(vera.getByText(`${KEYED} is booked.`)).toBeVisible()
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText("One letter of it was mailed by then. Don’t mail any more until this is settled.")).toBeVisible()
  await expect(ben.getByText(`Nobody who can open the potting shed ${RUN} is coming, so everybody would stand before a locked door.`, { exact: false })).toBeVisible()
  await expect(button(ben, 'Schedule the Notice')).toHaveCount(0)
  await ben.goto(`/${code}/change`)
  await expect(ben.getByText('It can be scheduled again once that is settled.', { exact: false })).toBeVisible()
  await expect(ben.getByRole('radio', { name: KEYED })).toHaveAccessibleDescription(/Nobody who can open it is coming/)

  // Finn has the key by now.
  await vera.getByRole('link', { name: 'Say Who Else Can Open It' }).click()
  await title(vera, KEYED)
  await expect(vera.getByRole('checkbox', { name: 'Dan W.' })).toBeChecked()
  await vera.getByLabel('Somebody else who can').fill('Finn L.')
  await vera.getByLabel('Somebody else who can').press('Tab')
  await button(vera, 'Save').click()
  await expect(vera.getByRole('checkbox', { name: 'Finn L.' })).toBeChecked()
  await finn.goto(`/${code}`)
  await expect(finn.getByText(`You can open the potting shed ${RUN}.`)).toBeVisible()
  await ben.goto('/new/board')
  await cannotUse(ben).click()
  await expect(whyNot(ben, KEYED)).toHaveText(`${KEYED}: only Dan W. and Finn L. can open it. Dan W. and Finn L. aren’t invited.`)
  // The notice is to be scheduled again, for when it was to go; and no letter was wrong.
  await ben.goto(`/${code}`)
  await expect(sectionOf(ben, 'Before the meeting').getByRole('link').first()).toHaveText('Schedule the notice again')
  await ben.goto(`/${code}/notice`)
  await expect(ben.getByText('What it says is still right, so whoever has it needs no other.', { exact: false })).toBeVisible()
  await expect(ben.getByText('It is set to when the notice was to go before.')).toBeVisible()
  await button(ben, 'Schedule the Notice').click()
  await title(ben, 'The notice')
  const both = await delivered(name)
  expect(both).toHaveLength(2)
  expect(both[1].sendAt).toBe(both[0].sendAt)
  expect(both[1].text).not.toMatch(/different|instead of/i)
  for (const { text, html } of both) for (const said of [text, html]) expect(said).not.toMatch(/can open|Finn L\. can|Dan W\. can/)
})

test('without JavaScript the server says that a meeting can’t be at a place, and keeps what was filled in', async ({ browser }) => {
  test.slow()
  const [ben, vera, dan] = await Promise.all(['ben', 'vera', 'dan'].map((who) => as(browser, who, { javaScriptEnabled: false, viewport: { width: 390, height: 740 } })))
  await ben.goto('/new/membership')
  await ben.getByText('Annual', { exact: true }).click()
  await ben.getByText('Another day', { exact: true }).click()
  await ben.getByLabel('Day', { exact: true }).fill('2099-06-02')
  await ben.getByLabel('Starts at').fill('18:30')
  await ben.getByText(KEYED).first().click()
  await ben.getByLabel('A name of its own').fill(`By hand, yearly ${RUN}`)
  await button(ben, 'Schedule the Meeting').click()
  await expect(ben.getByText('That place is only for other meetings. Pick another one.')).toBeVisible()
  await expect(ben.getByLabel('A name of its own')).toHaveValue(`By hand, yearly ${RUN}`)
  // Without a script a radio button is the browser's own, which has no role here.
  await expect(ben.locator('input[name="kind"][value="annual"]')).toBeChecked()
  await expect(ben.locator('label', { hasText: KEYED }).locator('input[name="where"]')).toBeChecked()
  await fits(ben)
  await ben.getByText(YEARLY).first().click()
  await button(ben, 'Schedule the Meeting').click()
  await title(ben, `By hand, yearly ${RUN}`)

  // Who can open one, by a name that is typed whole.
  await vera.goto('/places')
  await vera.getByRole('link', { name: YEARLY }).click()
  await vera.getByText('Only these people', { exact: true }).click()
  await vera.getByLabel('Somebody who can open it').fill('dan w.')
  await button(vera, 'Save').click()
  await expect(vera.locator('label', { hasText: 'Dan W.' }).locator('input[type=checkbox]')).toBeChecked()
  await fits(vera)
  await dan.goto(new URL(ben.url()).pathname)
  await expect(dan.getByText('You are the only one who can open', { exact: false })).toBeVisible()
  await Promise.all([dan.waitForEvent('load'), button(dan, "I Can’t Come").click()])
  // It was only proposed, so another is by now, and nobody is told.
  await ben.reload()
  await expect(ben.getByRole('main').getByText(YEARLY)).toHaveCount(0)

  // Both are off the list again.
  for (const name of [KEYED, YEARLY]) {
    await vera.goto('/places')
    await vera.getByRole('link', { name }).click()
    await button(vera, 'Take It Off').click()
    await title(vera, 'Places')
  }
})
