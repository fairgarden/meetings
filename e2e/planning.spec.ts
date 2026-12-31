import { expect, test, type Page } from '@playwright/test'
import { add, as, attach, button, CALL, delivered, fits, pdf, PHONE, RUN, schedule, sendNow, title } from './steps'

/**
 * A meeting from when it is scheduled until everybody is told of it, or that it
 * is off. Each test has a meeting of its own, by a name no other has.
 */

test.describe.configure({ mode: 'parallel' })

/** What is on the page for the order, from the first to the last: each has a button by its name. */
const order = (page: Page) =>
  page
    .getByRole('button', { name: /^Move .* up$/ })
    .evaluateAll((buttons) => buttons.map((one) => (one.getAttribute('aria-label') ?? one.textContent!).replace(/^Move | up$/g, '')))

test('a meeting is scheduled for the day in the documents, and is on everybody’s front page', async ({ browser }) => {
  const page = await as(browser, 'ben')
  await page.getByRole('link', { name: 'Schedule a Meeting' }).click()
  await title(page, 'Whose meeting is it?')
  await page.getByRole('link', { name: 'Members' }).click()
  await expect(page.getByText('The second Tuesday, as in your documents.', { exact: false })).toBeVisible()
  // How many are free is a number for each hour, and nobody's name.
  await button(page, 'See when people are free').click()
  await expect(page.getByRole('rowheader')).toHaveText(['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM', '6 PM', '7 PM', '8 PM'])
  await expect(page.getByText('5 of 7 have said when they are free.', { exact: false })).toBeVisible()
  const name = `Second Tuesday ${RUN}`
  await page.getByLabel('A name of its own').fill(name)
  await button(page, 'Schedule the Meeting').click()
  await title(page, name)
  await expect(page.getByText(/^Tuesday, .*, 7:00.*9:00.*PM ET$/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Put the agenda in order' })).toBeVisible()

  const finn = await as(browser, 'finn')
  await expect(finn.getByText(name)).toBeVisible()
  // What there is to do is for whoever keeps the meeting.
  await expect(finn.getByText('Waiting for you')).toHaveCount(0)
})

test('a form that is not whole says what is missing at the box, and keeps what was typed', async ({ browser }) => {
  const page = await as(browser, 'ben')
  await page.goto('/new/board')
  await page.getByText('Special', { exact: true }).click()
  await page.getByLabel('Link to the call').fill('ask Ben for it')
  await button(page, 'Schedule the Meeting').click()
  const missing = ['Say what it is called for. A special meeting has to say so.', 'Pick a day.', 'That is no link a browser can open.']
  for (const says of missing) await expect(page.getByText(says, { exact: false })).toBeVisible()
  await expect(page.getByLabel('Link to the call')).toHaveValue('ask Ben for it')
  await expect(page.getByLabel('Link to the call')).toHaveAttribute('aria-invalid', 'true')
  await expect(page).toHaveURL('/new/board')
})

test('a member adds a motion from a phone, with a file, and takes it back', async ({ browser }) => {
  const [ben, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'finn', PHONE)])
  const code = await schedule(ben, { name: `Hoses ${RUN}`, purpose: 'The water.' })
  await finn.goto(`/${code}`)
  await finn.getByRole('link', { name: 'Add to the Agenda' }).click()
  await title(finn, 'Add to the agenda')
  await finn.getByRole('link', { name: 'Something else' }).click()
  await title(finn, 'Add a motion')
  // What only whoever keeps the meeting says of it is not asked.
  await expect(finn.getByText('What will this change?')).toHaveCount(0)
  await finn.getByLabel('What is it about?').fill('Two new hoses')
  await button(finn, 'Add to the Agenda').click()
  await expect(finn.getByText('If there is nothing to decide, give a report instead.', { exact: false })).toBeVisible()
  // Whoever says it as it is said aloud is understood, and sees how it will read.
  await finn.getByLabel('The motion').fill('I move that the organization buy two hoses, for up to $90')
  await expect(finn.getByText('Finn L. moves that the organization buy two hoses, for up to $90.')).toBeVisible()
  await finn.getByLabel('Why?').fill('Both leak.')
  await finn.locator('input[type=file]').setInputFiles(pdf('Two hoses'))
  await fits(finn)
  await button(finn, 'Add to the Agenda').click()
  await title(finn, 'Two new hoses')
  await fits(finn)
  const file = finn.getByRole('link', { name: 'Two hoses.pdf' }).first()
  await expect(file).toBeVisible()
  const answer = await finn.request.get((await file.getAttribute('href'))!)
  expect([answer.status(), answer.headers()['content-type'], (await answer.body()).toString().slice(0, 5)]).toEqual([200, 'application/pdf', '%PDF-'])

  await ben.goto(`/${code}`)
  await expect(ben.getByRole('link', { name: 'Two new hoses' })).toBeVisible()
  await expect(ben.getByText('Finn L. moves that the organization buy two hoses, for up to $90.')).toBeVisible()

  await button(finn, 'Take it back').click()
  await button(finn, 'Take It Back').click()
  await button(finn.getByRole('alertdialog'), 'Take It Back').click()
  await expect(finn.getByText('This was taken back.')).toBeVisible()
  await ben.reload()
  await expect(ben.getByText('Nothing is on the agenda yet')).toBeVisible()
})

test('the agenda is put in order with the keyboard', async ({ browser }) => {
  const page = await as(browser, 'ben')
  const code = await schedule(page, { name: `Order ${RUN}`, purpose: 'The tools.' })
  for (const what of ['Locks', 'Benches', 'A gate']) await add(page, code, what, `the organization see to it: ${what}.`)
  await page.goto(`/${code}/agenda`)
  await page.getByLabel('What is it called?').fill('New business')
  await button(page, 'Add the Section').click()
  await expect.poll(() => order(page)).toEqual(['Locks', 'Benches', 'A gate', 'New business'])

  const up = (name: string) => page.getByRole('button', { name: `Move ${name} up` })
  let saved = 0
  page.on('response', (response) => {
    if (response.request().method() === 'POST') saved += 1
  })
  await up('A gate').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => order(page)).toEqual(['Locks', 'A gate', 'Benches', 'New business'])
  // It is still the one that is pressed next.
  await expect(up('A gate')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect.poll(() => order(page)).toEqual(['A gate', 'Locks', 'Benches', 'New business'])
  await up('New business').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => order(page)).toEqual(['A gate', 'Locks', 'New business', 'Benches'])
  // Each is sent once the one before it was taken.
  await expect.poll(() => saved, { timeout: 20_000 }).toBe(3)
  await page.reload()
  await expect.poll(() => order(page)).toEqual(['A gate', 'Locks', 'New business', 'Benches'])

  await page.goto(`/${code}`)
  await expect(page.getByRole('region', { name: 'New business' }).getByRole('link')).toHaveText('Benches')
})

test('what is attached to an item is on the agenda, each to be opened by itself', async ({ browser }) => {
  test.slow()
  const page = await as(browser, 'ben')
  const code = await schedule(page, { name: `The budget ${RUN}`, purpose: 'The budget.' })
  await add(page, code, 'The budget of the year', 'the organization adopt the budget.')
  await attach(page, 'Budget', 'Quotes', 'Last year')
  await expect(page.getByText('This PDF is protected.', { exact: false })).toHaveCount(0)
  const ending = 'xref\n0 0\ntrailer\n<</Encrypt 5 0 R>>\nstartxref\n9\n%%EOF\n'
  await page.locator('input[type=file]').setInputFiles({ ...pdf('Plots'), buffer: Buffer.from(`%PDF-1.4\n${ending}`) })
  await expect(page.getByRole('link', { name: 'Plots.pdf' })).toBeVisible()
  // It may ask for a password, which only whoever added it can do something about.
  await expect(page.getByRole('note').filter({ hasText: 'Plots.pdf' })).toContainText('Save it again without one.')
  // Somebody else's program is no reason not to say what to do instead, at the file.
  await page.locator('input[type=file]').setInputFiles({ name: 'Budget.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK') })
  await expect(page.getByText('In Excel: File, Save As, PDF.', { exact: false })).toBeVisible()

  await page.goto(`/${code}/add/report`)
  await page.getByLabel('Whose report is it?').fill('Tool Committee')
  await button(page, 'Add the Report').click()
  await title(page, 'Report of the Tool Committee')
  await expect(page.getByText('Nothing is written yet.')).toBeVisible()

  await page.goto(`/${code}`)
  const line = page.getByText('Attached:', { exact: false }).locator('..')
  await expect(line).toHaveText('Attached: Budget.pdf, Quotes.pdf, Last year.pdf, and 1 more')
  // With the keyboard each is a stop of its own, after the item's.
  await page.getByRole('link', { name: 'The budget of the year' }).focus()
  const stops: (string | null)[] = []
  for (let nth = 0; nth < 4; nth += 1) {
    await page.keyboard.press('Tab')
    stops.push(await page.evaluate(() => document.activeElement!.textContent))
  }
  expect(stops).toEqual(['Budget.pdf', 'Quotes.pdf', 'Last year.pdf', 'and 1\u00a0more'])
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/${code}/items/[^/]+#files$`))
  await expect(page.getByRole('link', { name: 'Plots.pdf' })).toBeInViewport()

  // On paper there is nothing to press, and every one is named.
  await page.goto(`/${code}/print`)
  await expect(line).toHaveText('Attached: Budget.pdf, Quotes.pdf, Last year.pdf, Plots.pdf')
  // Nothing is over what there isn't: this item has only its files.
  await expect(page.getByRole('heading', { name: 'Additional information' })).toHaveCount(0)
  await page.goto(`/${code}/add/motion`)
  await page.getByLabel('What is it about?').fill('A second key')
  await page.getByLabel('The motion').fill('the organization have a second key made.')
  await page.getByLabel('Why?').fill('Only one of us can open the shed.')
  await button(page, 'Add to the Agenda').click()
  await title(page, 'A second key')
  await page.goto(`/${code}/print`)
  const more = page.locator('section', { has: page.getByRole('heading', { name: 'Additional information', level: 2 }) })
  await expect(more.getByRole('heading', { level: 3 })).toHaveText('3. A second key')
  await expect(more.getByText('Only one of us can open the shed.')).toBeVisible()

  // Where there is only room for it, it is counted.
  await page.goto(`/${code}/agenda`)
  await expect(page.getByText('4 documents')).toBeVisible()
  await page.goto(`/${code}/add`)
  await expect(page.getByText('4 documents')).toBeVisible()

  // That a report is still to be written is for whoever gives it, and whoever keeps the meeting.
  const [ana, finn] = await Promise.all([as(browser, 'ana'), as(browser, 'finn')])
  for (const [who, isTold] of [[ana, 1], [page, 1], [finn, 0]] as const) {
    await who.goto(`/${code}`)
    await expect(who.getByRole('link', { name: 'Report of the Tool Committee' })).toBeVisible()
    await expect(who.getByText('Nothing is written yet.')).toHaveCount(isTold)
  }
  await finn.getByRole('link', { name: 'The budget of the year' }).click()
  await expect(finn.getByRole('link', { name: 'Plots.pdf' })).toBeVisible()
  await expect(finn.getByText('This PDF is protected.', { exact: false })).toHaveCount(0)
  await finn.goBack()
  await finn.getByRole('link', { name: 'Report of the Tool Committee' }).click()
  await title(finn, 'Report of the Tool Committee')
  await expect(finn.getByText('Nothing is written yet.')).toHaveCount(0)
})

test('everything can be done without JavaScript', async ({ browser }) => {
  test.slow()
  const page = await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 390, height: 740 } })
  const name = `Typed in by hand ${RUN}`
  const code = await schedule(page, { name, purpose: 'The compost.' })
  await add(page, code, 'A new bin', 'the organization buy a bin.')
  await add(page, code, 'Turning it', 'the organization have it turned on Saturdays.')
  await fits(page)
  await expect(page.getByText('Number 2 of 2')).toBeVisible()
  await button(page, 'Move Up').click()
  await expect(page.getByText('Number 1 of 2')).toBeVisible()

  await page.locator('input[type=file]').setInputFiles(pdf('Rota'))
  await button(page, 'Add the File').click()
  await expect(page.getByRole('link', { name: 'Rota.pdf' }).first()).toBeVisible()
  // One that only some can open, or that is not what its name says, is refused, in words on the same page.
  await page.locator('input[type=file]').setInputFiles({ name: 'Rota.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK') })
  await button(page, 'Add the File').click()
  await expect(page.getByText('Not everybody can open a Word file.', { exact: false })).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'Rota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('Saturday: Eva\n') })
  await button(page, 'Add the File').click()
  await expect(page.getByText('Use a PDF or an image (JPEG, PNG, WebP, or GIF).')).toBeVisible()

  await page.goto(`/${code}`)
  await button(page, "I Can’t Come").click()
  await expect(page.getByText("You said that you can’t come.", { exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: /^(Turning it|A new bin)$/ })).toHaveText(['Turning it', 'A new bin'])

  await page.goto(`/${code}/notice`)
  await sendNow(page)
  await expect(page.getByText(/^(The notice is on its way\.|It has gone\.)$/).first()).toBeVisible()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(1)
})

test('the notice goes to everybody once, with the agenda, and a correction after it', async ({ browser }) => {
  test.slow()
  const page = await as(browser, 'ben')
  const name = `The empty lot ${RUN}`
  const code = await schedule(page, { name, purpose: 'To decide on the lot next door.' })
  await add(page, code, 'The offer', 'the organization take the lot.')
  await page.goto(`/${code}`)
  await page.getByRole('link', { name: 'Send the notice' }).click()
  await title(page, 'Send the notice')
  // As it will be: what is shown is what is sent.
  await expect(page.locator('iframe').contentFrame().getByText('The offer')).toBeVisible()
  await sendNow(page)
  const sure = page.getByRole('alertdialog')
  await expect(sure.getByText('Send the notice to 7 people?')).toBeVisible()
  await button(sure, 'Not Yet').click()
  await expect(sure).toHaveCount(0)
  expect(await delivered(name)).toEqual([])
  await sendNow(page)
  await button(sure, 'Send the Notice').click()
  await title(page, 'The notice')
  await expect.poll(async () => (await delivered(name)).length, { timeout: 40_000 }).toBe(1)
  const [{ subject, text, html, recipients, files, category }] = await delivered(name)
  expect([subject, category]).toEqual([expect.stringContaining(name), 'Required'])
  expect((recipients as { account: string }[]).map(({ account }) => account).sort()).toEqual(['ana', 'ben', 'cleo', 'dan', 'eva', 'finn', 'vera'])
  for (const says of ['To decide on the lot next door.', CALL, 'Ben O. moves that the organization take the lot.', `http://localhost:3160/${code}`]) expect(text).toContain(says)
  expect(html).toContain('The offer')
  expect(files).toHaveLength(1)

  // It closes the agenda, and what comes after waits for the meeting.
  const finn = await as(browser, 'finn')
  await add(finn, code, 'A sign for the lot', 'the organization put up a sign.')
  await expect(finn.getByText('This came after the agenda closed.')).toBeVisible()

  await page.goto(`/${code}/change`)
  await page.getByLabel('Starts at').fill('19:00')
  await button(page, 'Save').click()
  // The documents have a day by which everybody is told of it, so that is asked about once.
  await page.getByRole('checkbox', { name: 'Change it, and send the correction by then' }).check()
  await button(page, 'Save').click()
  await title(page, 'The notice')
  await expect(page.getByText('What is different from the notice:')).toBeVisible()
  await button(page, 'Send the Correction').click()
  await button(sure, 'Send the Correction').click()
  await expect.poll(async () => (await delivered(name)).length, { timeout: 15_000 }).toBe(2)
  const [, correction] = await delivered(name)
  expect(correction.subject).toMatch(/^Changed: /)
  expect(correction.text).toMatch(/it now begins at 7:00.PM, not 6:30.PM/)
  expect(correction.text).toMatch(/7:00.*9:00/)
})

test('a meeting is called off with a reason, and its agenda is on the next one', async ({ browser }) => {
  const page = await as(browser, 'ana')
  // The next one is there already: what is called off would go to a sooner one of another test otherwise.
  const later = await schedule(page, { name: `Later ${RUN}`, body: 'executive', days: 37 })
  const code = await schedule(page, { name: `Early ${RUN}`, body: 'executive', days: 30 })
  await add(page, code, 'The key box', 'the organization have a key box.')
  await page.goto(`/${code}/change`)
  await button(page, 'Cancel the meeting').click()
  await page.getByLabel('Why').fill('The hall is closed that week.')
  await button(page, 'Cancel the Meeting').click()
  const sure = page.getByRole('alertdialog')
  await button(sure, 'Keep It').click()
  await expect(sure).toHaveCount(0)
  await button(page, 'Cancel the Meeting').click()
  await button(sure, 'Cancel the Meeting').click()
  await expect(page).toHaveURL(`/${code}`)
  await expect(page.getByText('This meeting is cancelled.')).toBeVisible()
  await expect(page.getByText('The hall is closed that week.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add to the Agenda' })).toHaveCount(0)

  await page.goto(`/${later}`)
  await expect(page.getByRole('link', { name: 'The key box' })).toBeVisible()
})

test('what is not somebody’s to do is not there for them', async ({ browser }) => {
  test.slow()
  const [ben, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'finn')])
  const code = await schedule(ben, { name: `Board ${RUN}`, body: 'board', days: 50 })
  const open = await schedule(ben, { name: `Open ${RUN}`, purpose: 'The paths.' })
  // Of the board's, there is nothing; of the members', only what is for whoever keeps it is missing.
  for (const path of [`/${code}`, `/${code}/add`, `/${code}/print`, `/${open}/agenda`, `/${open}/notice`, `/${open}/change`, `/${open}/add/election`]) expect((await finn.goto(path))!.status(), path).toBe(404)
  expect((await finn.request.get(`/calendar/${code}.ics`)).status()).toBe(404)
  expect((await finn.request.get(`/calendar/${open}.ics`)).status()).toBe(200)
  await finn.goto('/new')
  await expect(finn.getByText("You don’t keep the meetings of any body")).toBeVisible()
  // Another site's page can't put a file beside something in their name.
  const multipart = { file: { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') } }
  expect((await finn.request.post(`/files?code=${open}&item=00000000-0000-4000-8000-000000000000`, { headers: { origin: 'https://elsewhere.example.com' }, multipart })).status()).toBe(403)
})

test('the pages of a meeting fit a phone and a tablet, light and dark', async ({ browser }) => {
  test.slow()
  const page = await as(browser, 'ben')
  const code = await schedule(page, { name: `Everywhere ${RUN}`, purpose: 'To see to the paths, the beds along the fence, and the wheelbarrows.' })
  await add(page, code, 'The wheelbarrows by the north gate', 'the organization mend all three wheelbarrows before the seed swap.')
  const item = new URL(page.url()).pathname
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 700 })
      for (const path of ['/', '/new', '/new/membership', `/${code}`, `/${code}/add`, `/${code}/add/report`, `/${code}/add/amendment`, `/${code}/add/election`, item, `/${code}/agenda`, `/${code}/notice`, `/${code}/change`, `/${code}/print`, '/reminders']) {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await fits(page, `${path} at ${width}`)
      }
    }
  }
})
