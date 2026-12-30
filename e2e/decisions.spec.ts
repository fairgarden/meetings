import { expect, test, type Browser, type Page } from '@playwright/test'
import { about, adopt, begin, BENCHES, choose, choosePlain, end, goTo, noErrors, onTo, openScreen, press } from './held'
import type { Kept } from './neighbors'
import { MOCK_ID } from './sign-in'
import { add, as, button, fits, PHONE, RUN, schedule, title } from './steps'

/** What a meeting adopted, from before the vote until nothing is left to do about it. */

test.describe.configure({ mode: 'parallel' })

noErrors()

/** One that is over, of which everything was adopted. */
const over = async (keep: Page, name: string, items: [what: string, motion: string][]) => {
  const code = await begin(keep, await about(keep, { name, items }), {}, items[0][0])
  for (const [what] of items) {
    await onTo(keep, what)
    await adopt(keep)
  }
  await end(keep)
  return code
}
/** Its own page, from the list of them all. */
const open = async (page: Page, what: string) => {
  await goTo(page, '/decisions')
  await page.getByRole('link', { name: what, exact: true }).first().click()
  await title(page, what)
}
/** What procedure was told of a motion, by its name. */
const told = async (what: string) => ((await (await fetch(`${MOCK_ID}/test/kept`)).json()) as Kept[]).flatMap(({ path, method, body }) => (method === 'POST' && path === 'decisions' && body?.spec.vote && body.spec.motion.title === what ? [body.spec] : []))
const LABEL = 'How much are the dues for a year?'
/** The dues become that much, on the pages where that is chosen, from the first of them. */
const chooseDues = async (page: Page, amount: string) => {
  await page.getByRole('link', { name: 'Change One of Our Settings' }).click()
  await page.getByRole('link', { name: LABEL }).click()
  await page.getByRole('textbox', { name: LABEL }).fill(amount)
}

test('is said before the vote, shown to everybody, and goes to the documents by itself', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ben, finn] = [await as(browser, 'ben'), await as(browser, 'finn', PHONE)]
  const what = `Dues ${RUN}`
  const code = await schedule(ben, { name: `Before the vote ${RUN}`, minutes: 20 })
  await add(ben, code, what, 'the dues be $30 a year.')
  await ben.getByRole('link', { name: 'Say What It Changes' }).click()
  await title(ben, 'What does it change?')
  await chooseDues(ben, '30')
  // Nobody has the day chosen for them, so that one in the motion isn't passed over.
  await press(ben, 'Choose This')
  await expect(ben.getByText('Say when it begins.')).toBeVisible()
  await choose(ben, 'As soon as it is adopted')
  await press(ben, 'Choose This')
  await title(ben, what)
  await expect(ben.getByText('From $25 to $30')).toBeVisible()

  await goTo(finn, `/${code}`)
  await expect(finn.getByText(`This would change “Dues: ${LABEL}” from $25 to $30.`)).toBeVisible()
  await fits(finn)

  await begin(ben, code, {}, what)
  await press(ben, 'It Was Moved')
  const room = await openScreen(ben)
  await expect(room.getByText('$25')).toBeVisible()
  await expect(room.getByText('$30').last()).toBeVisible()
  await press(ben, 'Somebody Seconds It')
  await press(ben, 'Put It to a Vote')
  await press(ben, 'Adopted')
  await end(ben)
  await expect.poll(async () => (await told(what)).map(({ applies, effectiveOn }) => [applies, effectiveOn]), { timeout: 30_000 }).toEqual([[{ kind: 'setting', setting: 'dues/amount', value: 30 }, undefined]])

  // It isn't done for that: an officer puts it into force.
  await open(finn, what)
  await expect(finn.getByText('Waiting for an officer to put it into force')).toBeVisible()
  await expect(button(finn, 'This Is What Was Decided')).toHaveCount(0)
  await fits(finn)
  const [{ uid }] = await told(what)
  await fetch(`${MOCK_ID}/test/in-force?uid=${uid}`, { method: 'POST' })
  await finn.reload()
  await expect(finn.getByText('In force', { exact: true }).first()).toBeVisible()
  // What a later one changes a part of is in force all the same, on its page and in the list.
  await fetch(`${MOCK_ID}/test/changed-in-part?${new URLSearchParams({ uid, since: '2027-09-01T16:04:00.000Z', title: 'Quiet for 8 again' })}`, { method: 'POST' })
  await finn.reload()
  const inPart = finn.getByText('In force, and changed in part on September 1, 2027 by “Quiet for 8 again”', { exact: true })
  await expect(inPart.first()).toBeVisible()
  const page = finn.url()
  await goTo(finn, '/decisions')
  await expect(finn.getByRole('listitem').filter({ has: finn.getByRole('link', { name: what, exact: true }) }).filter({ has: inPart })).toBeVisible()
  await goTo(finn, page)
  // Everybody can read what the apps go by for it.
  await finn.getByRole('link', { name: 'Read How It Was Written Down' }).click()
  await title(finn, what)
  await expect(finn.getByText('What the apps go by').first()).toBeVisible()
  await expect(finn.getByText('The dues are $30 a year.').first()).toBeVisible()
  await fits(finn)
})

test('is read as a whole before anybody votes on it, on a phone without JavaScript', async ({ browser }) => {
  test.setTimeout(120_000)
  const code = await about(await as(browser, 'ben'), { name: `All of it ${RUN}`, changes: ['Caring for a plot'] })
  const finn = await as(browser, 'finn', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  await goTo(finn, `/${code}`)
  await finn.getByRole('link', { name: 'Caring for a plot', exact: true }).first().click()
  await finn.getByRole('link', { name: 'Read All of It' }).click()
  await expect(finn.getByText(/the committee wrote to its member at least\s*Inserted: 4\s*weeks ago/).first()).toBeVisible()
  // Nothing of it is so yet.
  await expect(finn.getByText('If it is adopted', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  await expect(finn.getByText('Before', { exact: true })).toHaveCount(0)
  await expect(finn.getByText('It is May 30, the plot is not planted, and the committee wrote 15 days ago.')).toBeVisible()
  // What can be folded is open where nothing can open it.
  await expect(finn.getByText('input.plot.days_since_letter >= 28').first()).toBeVisible()
  await fits(finn)
})

/** The two of them, each in a browser of their own: one with no script at all. */
const agreeing = async (browser: Browser, name: string, motion: string) => {
  const keep = await as(browser, 'ben')
  const what = `${name} ${RUN}`
  const code = await over(keep, `Agreeing ${name} ${RUN}`, [[what, motion]])
  return { code, what, ana: await as(browser, 'ana', PHONE), plain: await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } }) }
}
const pressed = async (page: Page, name: string) => {
  await Promise.all([page.waitForEvent('load'), button(page, name).first().click()])
}

test('is chosen afterwards without JavaScript, and goes once the chair has agreed on a phone', async ({ browser }) => {
  test.setTimeout(150_000)
  const { code, what, ana, plain } = await agreeing(browser, 'Raise the dues', 'the dues be $40 a year from March 1.')
  await goTo(plain, `/${code}`)
  await expect(plain.getByText('One decision is not carried out yet.')).toBeVisible()
  await open(plain, what)
  await expect(plain.getByText('Nothing does yet.')).toBeVisible()
  await plain.getByRole('link', { name: 'Say How It Is Carried Out' }).click()
  await chooseDues(plain, '40')
  // What was typed is there again beside what is missing.
  await pressed(plain, 'Choose This')
  await expect(plain.getByText('Say when it begins.')).toBeVisible()
  await expect(plain.getByRole('textbox', { name: LABEL })).toHaveValue('40.00')
  await fits(plain)
  await choosePlain(plain, 'On a day')
  const day = `${new Date().getFullYear() + 1}-03-01`
  await plain.getByLabel('Which day').fill(day)
  await pressed(plain, 'Choose This')
  await title(plain, what)
  await expect(plain.getByText('Is this what was decided, no more and no less?')).toBeVisible()
  await pressed(plain, 'This Is What Was Decided')
  await expect(button(plain, 'This Is What Was Decided')).toHaveCount(0)
  expect(await told(what)).toEqual([])
  await fits(plain)

  // The other of the two finds it on the first page.
  await goTo(ana, '/')
  await ana.locator(`a[href$="/${code}/decisions"]`).click()
  await ana.getByRole('link', { name: what, exact: true }).click()
  await title(ana, what)
  await expect(ana.getByText(/^Ben O\. said so on /)).toBeVisible()
  await fits(ana)
  await press(ana, 'This Is What Was Decided')
  await expect.poll(async () => (await told(what)).map(({ applies, effectiveOn }) => [applies.value, effectiveOn]), { timeout: 30_000 }).toEqual([[40, day]])
  await ana.reload()
  await expect(ana.getByText(/^It takes effect on March 1, /)).toBeVisible()
  await goTo(ana, `/${code}`)
  // An officer has yet to press it, in Procedure: that is said, with the way there.
  await expect(ana.getByText('One change to your documents was adopted, and isn’t in force yet. An officer puts it into force in Procedure.')).toBeVisible()
  await expect(ana.getByRole('link', { name: `“${what}” in Procedure` })).toHaveAttribute('href', /^https?:/)
  await expect(ana.getByText('Nothing it decided is left open.')).toHaveCount(0)
})

test('is something that Members does, and is done', async ({ browser }) => {
  test.setTimeout(150_000)
  const { what, ana, plain } = await agreeing(browser, 'A suspension', 'Finn’s membership be suspended.')
  const ben = await as(browser, 'ben')
  await open(ben, what)
  await ben.getByRole('link', { name: 'Say How It Is Carried Out' }).click()
  await ben.getByRole('link', { name: 'Have a Service Do It' }).click()
  await ben.getByRole('link', { name: 'Suspend a membership' }).click()
  await ben.getByLabel('Who', { exact: true }).fill('Finn L.')
  await ben.getByLabel('Who', { exact: true }).press('Tab')
  await ben.getByRole('textbox', { name: 'Why' }).fill('As the members decided.')
  await choose(ben, 'As soon as it is adopted')
  await press(ben, 'Choose This')
  await title(ben, what)
  await press(ben, 'This Is What Was Decided')
  await open(ana, what)
  await press(ana, 'This Is What Was Decided')
  await expect
    .poll(async () => {
      await open(plain, what)
      return plain.getByText('Done', { exact: true }).count()
    }, { timeout: 30_000 })
    .toBeGreaterThan(0)
})

test('is done by hand by whoever has it, and is found in the archive', async ({ browser }) => {
  test.setTimeout(150_000)
  const [ben, cleo] = [await as(browser, 'ben'), await as(browser, 'cleo', PHONE)]
  const word = `kettle${RUN}`
  const code = await schedule(ben, { name: `By hand ${RUN}`, minutes: 20 })
  await goTo(ben, `/${code}/add`)
  await ben.getByRole('link', { name: 'Buy something' }).click()
  await ben.getByRole('textbox', { name: 'How much', exact: true }).fill('40')
  await ben.getByRole('textbox', { name: 'What', exact: true }).fill(`a ${word}`)
  const what = `Buy a ${word}`
  await ben.getByLabel('What is it about?').fill(what)
  await button(ben, 'Add to the Agenda').click()
  await title(ben, what)
  await begin(ben, code, {}, what)
  await adopt(ben)
  await end(ben)

  // The treasurer has it to begin with, and nobody else can say that it is done.
  const finn = await as(browser, 'finn')
  await open(finn, what)
  await expect(finn.getByText('Recorded. The Treasurer does it by hand.')).toBeVisible()
  await expect(button(finn, 'It’s Done')).toHaveCount(0)
  await goTo(cleo, '/')
  await cleo.getByRole('link', { name: `Say when this is done: ${what}` }).click()
  await title(cleo, what)
  await fits(cleo)
  await press(cleo, 'It’s Done')
  await expect(button(cleo, 'Take That Back')).toBeVisible()

  await goTo(finn, '/decisions')
  await expect(finn.getByRole('link', { name: what })).toHaveCount(0)
  await finn.getByLabel('Find a decision').fill(word.toUpperCase())
  await button(finn, 'Find').click()
  await expect(finn.getByText('One decision was found.')).toBeVisible()
  await expect(finn.getByRole('link', { name: what })).toBeVisible()

  await press(cleo, 'Take That Back')
  await goTo(finn, '/decisions')
  await expect(finn.getByRole('link', { name: what })).toBeVisible()
})

test('is left over for the next meeting of the same people where nobody says how it is done', async ({ browser }) => {
  test.setTimeout(150_000)
  // The executive committee's, so that no other test has one in between.
  const ben = await as(browser, 'ben')
  const what = `Benches ${RUN}`
  const code = await begin(ben, await about(ben, { name: `Left over ${RUN}`, items: [[what, BENCHES[1]]], body: 'executive' }), {}, what)
  await adopt(ben)
  await end(ben)
  const next = await schedule(ben, { name: `After that ${RUN}`, body: 'executive', days: 20 })
  await goTo(ben, `/${next}`)
  await expect(ben.getByText(/^From \w+ \d+: one decision is not carried out yet\.$/)).toBeVisible()
  // Kept in its own words, there is nothing left to say of it.
  await open(ben, what)
  await ben.getByRole('link', { name: 'Say How It Is Carried Out' }).click()
  await ben.getByRole('link', { name: 'Keep It as It Was Adopted' }).click()
  await press(ben, 'Choose This')
  await title(ben, what)
  await expect(ben.getByText('Kept as it was adopted').first()).toBeVisible()
  await goTo(ben, `/${next}`)
  await expect(ben.getByText('not carried out yet')).toHaveCount(0)
  await goTo(ben, `/${code}/decisions`)
  await expect(ben.getByText('Still open')).toHaveCount(0)
})
