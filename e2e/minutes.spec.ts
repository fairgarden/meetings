import { expect, test, type Page } from '@playwright/test'
import { about, adopt, begin, begun, BENCHES, end, goTo, noErrors, onTo, press, SEEDS, typeOn } from './held'
import { as, button, delivered, fits, PHONE, RUN, title } from './steps'

/**
 * The minutes, from the end of a meeting until the next one has approved them.
 *
 * One test after the other: a meeting takes the minutes of those before it, and
 * once it is open nothing changes in them any more.
 */

noErrors()

/** One that is over, with one motion adopted at it. It was to begin later than any that is held meanwhile in the other files, and nobody can hold one that is more than an hour away. */
const over = async (keep: Page, name: string) => {
  const code = await begun(keep, { name, minutes: 55, items: [BENCHES, SEEDS] })
  await adopt(keep)
  await end(keep)
  return code
}
const summaryOf = (page: Page, what: string) => page.getByLabel(`Summary: ${what}`)
const isSaved = (page: Page) => expect(page.getByText('Saving', { exact: true })).toHaveCount(0)
/** The two of them say that it is right, each on their own page. */
const bothSay = async (ben: Page, ana: Page, code: string) => {
  for (const page of [ben, ana]) {
    await goTo(page, `/${code}/minutes/edit`)
    await press(page, 'This Is Right')
    await expect(button(page, 'This Is Right')).toHaveCount(0)
  }
}
const send = async (page: Page) => {
  await button(page, 'Send the Draft').first().click()
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: 'Send the Draft' }).click()
  await expect(page).toHaveURL(/\/minutes$/)
}
/** What a PDF that the page leads to says of itself. */
const pdfAt = async (page: Page, name: string) => {
  const at = await page.getByRole('link', { name, exact: true }).getAttribute('href')
  const answer = await page.request.get(at!)
  const file = (await answer.body()).toString('latin1')
  return { status: answer.status(), type: answer.headers()['content-type'], called: decodeURIComponent(answer.headers()['content-disposition'] ?? ''), isTagged: file.includes('/StructTreeRoot') && /\/Marked\s+true/.test(file), language: /\/Lang\s*\(([^)]*)\)/.exec(file)?.[1], pages: file.match(/\/Type\s*\/Page\b/g)?.length ?? 0 }
}

test('go from the end of a meeting to everybody, by the chair at a laptop and the secretary on a phone', async ({ browser }) => {
  test.setTimeout(150_000)
  const name = `Minutes ${RUN}`
  const keep = await as(browser, 'ben')
  const code = await over(keep, name)
  const [ben, ana, finn] = [await as(browser, 'ben', { ...PHONE, viewport: { width: 390, height: 844 } }), await as(browser, 'ana'), await as(browser, 'finn', PHONE)]

  // Nobody else has anything to read yet.
  await goTo(finn, `/${code}/minutes`)
  await expect(finn.getByText('The minutes are being written')).toBeVisible()
  await expect(finn.getByText('two benches')).toHaveCount(0)
  await goTo(ben, '/')
  await ben.locator(`a[href$="/${code}/minutes/edit"]`).click()
  await title(ben, 'Write the minutes')
  await expect(ben.getByText(/moved that the organization buy two benches, for up to \$120\./).first()).toBeVisible()

  // With its keyboard open there is room for what is typed, and a name in it is said.
  const box = summaryOf(ben, 'Benches')
  await box.focus()
  await ben.setViewportSize({ width: 390, height: 420 })
  await box.scrollIntoViewIfNeeded()
  await typeOn(box, 'They stand by the pond, and Dan paints them.')
  await expect(ben.getByText('This names somebody (Dan).')).toBeVisible()
  await fits(ben)
  await ben.setViewportSize({ width: 390, height: 844 })
  await button(ben, 'Write “a member”').click()
  await expect(box).toHaveValue('They stand by the pond, and a member paints them.')
  await expect(ben.getByText('This names somebody')).toHaveCount(0)
  await isSaved(ben)

  await goTo(ana, `/${code}/minutes/edit`)
  await expect(summaryOf(ana, 'Benches')).toHaveValue('They stand by the pond, and a member paints them.')
  await expect(ana.getByText('It can be sent once two people have said that it is right.')).toBeVisible()
  await press(ana, 'This Is Right')
  await expect(ana.getByText('Waiting for Ben O., or an officer who was there.')).toBeVisible()
  await goTo(ben, '/')
  await expect(ben.getByText('Say that the minutes are right')).toBeVisible()

  // A word more, and what she said is not of these any more.
  await goTo(ben, `/${code}/minutes/edit`)
  await typeOn(summaryOf(ben, 'Benches'), ' From May on.')
  await isSaved(ben)
  await expect(ben.getByText('Waiting for Ana R., or an officer who was there.')).toBeVisible()
  await bothSay(ben, ana, code)
  await send(ana)
  await expect(ana.getByText('Draft', { exact: true }).first()).toBeVisible()

  await goTo(finn, `/${code}/minutes`)
  await expect(finn.getByText(/moved that the organization buy two benches, for up to \$120\./).first()).toBeVisible()
  await expect(finn.getByText('They stand by the pond, and a member paints them. From May on.')).toBeVisible()
  await expect(finn.getByRole('link', { name: /Writing$/ })).toHaveCount(0)
  await fits(finn)
  const pdf = await pdfAt(finn, 'Download the PDF')
  expect(pdf).toMatchObject({ status: 200, type: 'application/pdf', called: expect.stringMatching(/\d{4}-\d\d-\d\d Minutes .*, minutes \(draft\)\.pdf/), isTagged: true, language: 'en' })
  expect(pdf.pages).toBeGreaterThan(0)
  await expect.poll(async () => (await delivered(name)).filter(({ from }) => from?.mailbox === 'minutes').length, { timeout: 60_000 }).toBe(1)
})

/** What is there with no script at all: a form and a page for everything. */
test('are written, said to be right, and sent without JavaScript', async ({ browser }) => {
  test.setTimeout(150_000)
  const code = await over(await as(browser, 'ben'), `Plain minutes ${RUN}`)
  const plain = { javaScriptEnabled: false, viewport: { width: 320, height: 640 } }
  const [ben, ana] = [await as(browser, 'ben', plain), await as(browser, 'ana', plain)]
  const pressed = async (page: Page, name: string) => {
    await Promise.all([page.waitForEvent('load'), button(page, name).first().click()])
  }
  await goTo(ben, `/${code}/minutes/edit`)
  // Each has a button of its own, beside its box.
  const save = async (words: string) => {
    const box = summaryOf(ben, 'Benches')
    await box.fill(words)
    await Promise.all([ben.waitForEvent('load'), button(ben.locator('form', { has: box }), 'Save the Summary').click()])
  }
  await save('Finn brings them.')
  // It is said once more where they are said to be right.
  await expect(ben.getByText('There are names in it')).toBeVisible()
  await expect(ben.getByText('This names somebody (Finn).')).toBeVisible()
  await save('A member brings them.')
  await expect(ben.getByText('There are names in it')).toHaveCount(0)
  await fits(ben)
  await pressed(ben, 'This Is Right')
  await goTo(ana, `/${code}/minutes/edit`)
  await pressed(ana, 'This Is Right')
  await pressed(ana, 'Send the Draft')
  await expect(ana).toHaveURL(/\/minutes$/)
  await expect(ana.getByText('A member brings them.')).toBeVisible()
})

test('keep what is typed while the network is gone', async ({ browser }) => {
  test.setTimeout(120_000)
  const ben = await as(browser, 'ben')
  const code = await over(ben, `Minutes offline ${RUN}`)
  await goTo(ben, `/${code}/minutes/edit`)
  const box = summaryOf(ben, 'Benches')
  await box.fill('They stand by the pond.')
  await isSaved(ben)
  await ben.context().setOffline(true)
  await typeOn(box, ' From May on.')
  await expect(ben.getByText('There is no connection. It is kept on this device, and saved once there is.')).toBeVisible({ timeout: 30_000 })
  await ben.context().setOffline(false)
  await expect(ben.getByText('There is no connection. It is kept on this device, and saved once there is.')).toHaveCount(0, { timeout: 40_000 })
  // It can still be getting what it saved, and Firefox then begins once more.
  await expect(() => ben.reload()).toPass()
  await expect(box).toHaveValue('They stand by the pond. From May on.')
})

test('have what was written down wrong put right, with why', async ({ browser }) => {
  test.setTimeout(120_000)
  const ben = await as(browser, 'ben')
  const code = await over(ben, `Put right ${RUN}`)
  await goTo(ben, `/${code}/minutes/edit`)
  await ben.getByText('Which motions are in it').first().click()
  await ben.getByRole('link', { name: 'Correct What Happened' }).filter({ visible: true }).nth(1).click()
  await title(ben, 'Correct what happened')
  await ben.getByRole('radio', { name: 'Lost' }).click()
  await press(ben, 'Save the Correction')
  await expect(ben.getByText('Write what was wrong.')).toBeVisible()
  await ben.getByLabel('What was wrong').fill('More of us were against it.')
  await press(ben, 'Save the Correction')
  await title(ben, 'Write the minutes')
  await expect(ben.getByText('Lost.', { exact: true }).first()).toBeVisible()
  await goTo(ben, `/${code}`)
  await expect(ben.getByText('More of us were against it.')).toBeAttached()
})

test('are approved at the next meeting with what somebody suggested before it, and nothing in them changes after that', async ({ browser }) => {
  test.setTimeout(240_000)
  // The board's, so that no other meeting comes in between.
  const [keep, dan] = [await as(browser, 'ben'), await as(browser, 'dan')]
  const name = `Board minutes ${RUN}`
  const code = await about(keep, { name, items: [BENCHES], body: 'board' })
  await begin(keep, code, {}, 'Benches')
  await adopt(keep)
  await end(keep)
  await bothSay(keep, await as(browser, 'ana'), code)
  await send(keep)
  // Everybody has the draft as the secretary puts something right in the record: that is for the next meeting to say.
  await goTo(keep, `/${code}/minutes/edit`)
  await keep.getByText('Which motions are in it').first().click()
  await keep.getByRole('link', { name: 'Correct What Happened' }).filter({ visible: true }).nth(1).click()
  await title(keep, 'Correct what happened')
  await keep.getByLabel('Who moved it').fill('Cleo M.')
  await keep.getByLabel('Who moved it').press('Tab')
  await keep.getByLabel('What was wrong').fill('I think it was Cleo.')
  await press(keep, 'Save the Correction')
  await title(keep, 'Write the minutes')
  await expect(keep.getByText(/Cleo M\. moved that the organization buy two benches/).first()).toBeVisible()
  const next = await about(keep, { name: `Tools after that ${RUN}`, body: 'board', minutes: 40 })

  // The treasurer was there, and says it with no script at all.
  const cleo = await as(browser, 'cleo', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  await goTo(cleo, `/${code}/minutes`)
  await cleo.getByRole('link', { name: 'Suggest a Correction' }).click()
  await cleo.getByRole('link', { name: 'Benches', exact: true }).click()
  await expect(cleo.getByRole('heading', { name: 'What is not right about it?' })).toBeVisible()
  // What somebody would rather have is a motion, for the next agenda.
  await expect(cleo.getByRole('link', { name: 'We Decided It, but I Would Like It to Be Different' })).toHaveAttribute('href', new RegExp(`/${next}/add/motion$`))
  await cleo.getByRole('link', { name: 'It Isn’t What We Decided' }).click()
  await fits(cleo)
  await cleo.getByLabel('What was moved').fill('the organization buy two benches, for up to $150.')
  await cleo.getByLabel(/^Why/).fill('I wrote the amount down as we voted')
  await Promise.all([cleo.waitForEvent('load'), button(cleo, 'Suggest This').click()])
  await expect(cleo).toHaveURL(/\/minutes#suggested$/)
  await expect(cleo.getByText(/^From Cleo M\., /)).toBeVisible()
  await expect(cleo.getByText('Why: I wrote the amount down as we voted.')).toBeVisible()
  await fits(cleo)
  // Everybody who comes to that meeting has it on the agenda.
  const ana = await as(browser, 'ana', PHONE)
  await goTo(ana, `/${next}`)
  await expect(ana.getByText(/Cleo M\. suggests a correction: .*\$150/)).toBeVisible()
  await fits(ana)

  await begin(keep, next)
  await onTo(keep, 'Minutes')
  // A meeting of the board that nobody ended has no minutes to approve, and is gone past.
  while (await keep.getByText(/^That meeting isn’t over/).isVisible()) {
    await expect(button(keep, 'Approved as They Are')).toHaveCount(0)
    await press(keep, 'Next')
  }
  await expect(keep.getByText(/up to \$150/).filter({ visible: true }).first()).toBeVisible()
  await expect(button(keep, 'Approved as Corrected')).toHaveCount(0)
  await expect(keep.getByText(/^The record has it since the draft was sent/)).toBeVisible()
  await press(keep, 'Rejected')
  // The other is what was put right since the draft: it is turned down as well, so the record has it as everybody had read it.
  await press(keep, 'Rejected')
  await expect(button(keep, 'Rejected')).toHaveCount(0)
  await goTo(cleo, `/${code}/minutes`)
  await expect(cleo.getByRole('link', { name: 'Suggest a Correction' })).toHaveCount(0)
  await keep.getByRole('link', { name: 'Something Is Not Right' }).click()
  await keep.getByRole('link', { name: 'Benches' }).click()
  await title(keep, 'Benches')
  await keep.getByLabel('What was moved').fill('the organization buy one bench, for up to $60.')
  await press(keep, 'Write It Down')
  await expect(keep.getByText('Settle each correction first.')).toBeVisible()
  await press(keep, 'No Objection')
  await press(keep, 'Approved as Corrected')
  await expect(keep.getByText('They are approved.')).toBeVisible()

  await goTo(keep, `/${code}/minutes`)
  await expect(keep.getByText('Approved', { exact: true }).first()).toBeVisible()
  await expect(keep.getByText(/moved that the organization buy one bench, for up to \$60\./).first()).toBeVisible()
  await expect(keep.getByText(/Cleo M\. moved/)).toHaveCount(0)
  await expect(keep.getByText(/^Corrected when these minutes were approved: /).first()).toContainText('one bench')
  await expect(keep.getByRole('link', { name: 'Go On Writing' })).toHaveCount(0)
  const pdf = await pdfAt(keep, 'Download the PDF')
  expect(pdf.called).toMatch(/minutes\.pdf/)
  expect(pdf.called).not.toContain('draft')
  // The one that was sent stays beside it.
  await button(keep, 'Versions').click()
  expect((await pdfAt(keep, 'Draft')).called).toContain('(draft)')
  await keep.goto(`/${code}/minutes/edit`)
  await expect(keep).toHaveURL(/\/minutes$/)
  // It is the board's, and nobody else has it.
  await dan.goto(`/${code}/minutes`)
  await expect(dan.getByText('two benches')).toHaveCount(0)
})

test('of meetings that are over can be looked through for a decision', async ({ browser }) => {
  test.setTimeout(120_000)
  const ben = await as(browser, 'ben')
  const word = `kiln${RUN}`
  const code = await begun(ben, { name: `Looked for ${RUN}`, items: [[`A ${word}`, `the organization have a ${word} by the shed.`]] })
  await adopt(ben)
  await end(ben)
  const finn = await as(browser, 'finn', PHONE)
  await goTo(finn, '/past')
  await finn.getByLabel('Find a decision').fill(word.toUpperCase())
  await button(finn, 'Find').click()
  await expect(finn.getByText(`One meeting has “${word.toUpperCase()}” in it.`)).toBeVisible()
  await expect(finn.getByRole('link', { name: `Looked for ${RUN}` })).toHaveAttribute('href', new RegExp(code))
  await fits(finn)
  await finn.getByLabel('Find a decision').fill('nothing at all')
  await button(finn, 'Find').click()
  await expect(finn.getByText('Nothing has “nothing at all” in it.')).toBeVisible()
})
