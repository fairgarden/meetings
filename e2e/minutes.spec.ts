import { expect, test, type Locator, type Page } from '@playwright/test'
import { about, adopt, begin, begun, BENCHES, end, goTo, noErrors, onTo, onward, press, SEEDS, tick, typeOn } from './held'
import { as, button, crowded, delivered, fits, isCalled, PHONE, RUN, title, withLetters } from './steps'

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
  await expect(ben.getByText('Write why you change it.')).toBeVisible()
  await ben.getByLabel('Why you change it').fill('More of us were against it.')
  await press(ben, 'Save the Correction')
  await title(ben, 'Write the minutes')
  await expect(ben.getByText('Lost.', { exact: true }).first()).toBeVisible()
  await goTo(ben, `/${code}`)
  await expect(ben.getByText('More of us were against it.')).toBeAttached()
})

test('say what other numbers of votes come to, before that is saved', async ({ browser }) => {
  test.setTimeout(120_000)
  const ben = await as(browser, 'ben')
  const code = await begun(ben, { name: `Counted wrong ${RUN}`, minutes: 55, items: [BENCHES] })
  await press(ben, 'It Was Moved')
  await press(ben, 'Somebody Seconds It')
  await ben.getByRole('radio', { name: 'Counted' }).check({ force: true })
  await press(ben, 'Put It to a Vote')
  await ben.getByLabel('For', { exact: true }).fill('4')
  await ben.getByLabel('Against', { exact: true }).fill('1')
  await press(ben, 'Adopted')
  await end(ben)
  const correct = async (page: Page) => {
    await goTo(page, `/${code}/minutes/edit`)
    await page.getByText('Which motions are in it').first().click()
    await page.getByRole('link', { name: 'Correct What Happened' }).filter({ visible: true }).nth(1).click()
    await title(page, 'Correct what happened')
  }
  await correct(ben)
  const its = ben.url()
  // What came of it isn't for anybody to pick: it follows from the numbers.
  await expect(ben.getByText('What came of it follows from these numbers and our documents.', { exact: false })).toBeVisible()
  await expect(ben.getByRole('radio', { name: 'Lost' })).toHaveCount(0)
  // As many as before it comes to: nothing is asked.
  await ben.getByLabel('For', { exact: true }).fill('3')
  await ben.getByLabel('Why you change it').fill('One hand was counted twice.')
  await press(ben, 'Save the Correction')
  await title(ben, 'Write the minutes')
  // The other way around, also without a script.
  const plain = await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  await plain.goto(its)
  for (const page of [plain, ben]) {
    if (page === ben) await correct(ben)
    await page.getByLabel('For', { exact: true }).fill('1')
    await page.getByLabel('Against', { exact: true }).fill('4')
    await page.getByLabel('Why you change it').fill('The two numbers changed places.')
    await button(page, 'Save the Correction').click()
    await expect(page.getByText('It was lost, and not adopted.').filter({ visible: true }).first()).toBeVisible()
    // Whoever listens to the page is at the box, and hears with it what they would have saved. Without a script the page begins at its top: so that nobody goes away thinking it was saved, it is opened at the box.
    await expect(page.getByRole('checkbox', { name: 'I have read that, and want it saved like this' })).toBeInViewport()
    await expect(page.getByRole('checkbox', { name: 'I have read that, and want it saved like this' })).toHaveAccessibleDescription(/It was lost, and not adopted\./)
    await fits(page)
  }
  await tick(ben.getByRole('checkbox', { name: 'I have read that, and want it saved like this' }))
  await press(ben, 'Save the Correction')
  await title(ben, 'Write the minutes')
  await expect(ben.getByText('Lost. 1 for, 4 against.', { exact: true }).first()).toBeVisible()
})

/** As long as a name on a list can well be. */
const LONG_NAME = 'Bartholomew Montgomery-Featherstone IV B.'
/** Where each of these boxes is, and the name before it. */
const linesOf = (boxes: Locator) =>
  boxes.evaluateAll((all) =>
    all.map((one) => {
      const at = (it: Element) => (({ top, bottom, left, right }) => ({ top, bottom, left, right }))(it.getBoundingClientRect())
      return { name: at(document.getElementById(one.getAttribute('aria-labelledby')!.split(' ')[0])!), box: at(one) }
    })
  )

test('have the answers of a roll call put right one by one, of sixty people on a phone, with and without a script', async ({ browser }) => {
  test.setTimeout(180_000)
  const ben = await as(browser, 'ben')
  const code = await begun(ben, { name: `By name, put right ${RUN}`, minutes: 55, items: [BENCHES] }, { 'Vera K.': 'Excused' })
  await press(ben, 'It Was Moved')
  await press(ben, 'Somebody Seconds It')
  await ben.getByRole('radio', { name: 'By name' }).click()
  await press(ben, 'Put It to a Vote')
  while (await button(ben, 'Yes').isVisible()) await press(ben, 'Yes')
  await press(ben, 'Adopted')
  await end(ben)
  await crowded(code, 54)
  await isCalled(code, 'Neighbor 2 C.', LONG_NAME)
  await goTo(ben, `/${code}/minutes/edit`)
  await ben.getByText('Which motions are in it').first().click()
  const its = await ben.getByRole('link', { name: 'Correct What Happened' }).filter({ visible: true }).nth(1).getAttribute('href')
  const [plain, phone] = [await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } }), await as(browser, 'ben', { ...PHONE, viewport: { width: 320, height: 640 } })]
  for (const page of [plain, phone]) {
    await page.goto(its!)
    await title(page, 'Correct what happened')
    await fits(page)
    const boxes = page.getByRole('combobox', { name: /^(?:Neighbor \d+ [A-Z]\.|Bartholomew .*|(?:Ana R|Ben O|Cleo M|Dan W|Eva S|Finn L)\.)$/ })
    // Each has its name from the label beside it once the page's scripts have it.
    await expect.poll(() => boxes.count()).toBeGreaterThanOrEqual(58)
    // Each has its own name before it on its line, also a long one; it is large enough for a thumb, and none is over another.
    const lines = await linesOf(boxes)
    for (const [nth, { name, box }] of lines.entries()) {
      expect(box.bottom - box.top).toBeGreaterThanOrEqual(44)
      expect([name.left >= 0, name.right <= box.left, box.right <= 320]).toEqual([true, true, true])
      expect(Math.abs(name.top + name.bottom - box.top - box.bottom), 'name and box have one middle').toBeLessThanOrEqual(4)
      if (nth > 0) expect(box.top).toBeGreaterThanOrEqual(lines[nth - 1].box.bottom)
    }
    // So all of them are half as long as with each box under its name.
    expect(lines[9].box.top - lines[4].box.top).toBeLessThanOrEqual(5 * 56)
    // What came of it isn't for anybody to pick.
    await expect(page.getByText('What came of it follows from these answers and our documents.', { exact: false })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Lost' })).toHaveCount(0)
    for (const name of ['Neighbor 1 B.', 'Neighbor 3 D.', 'Neighbor 5 F.', 'Neighbor 7 H.']) {
      const box = page.getByRole('combobox', { name, exact: true })
      if (page === plain) await box.selectOption('No')
      else {
        await box.click()
        await page.getByRole('option', { name: 'No', exact: true }).click()
        await expect(box).toHaveText('No')
        await expect(page.getByRole('listbox')).toHaveCount(0)
      }
    }
    // What has a box is before what has none, and that is folded away where a script can open it.
    const other = page.getByLabel('What else is wrong')
    await expect(other).toBeVisible({ visible: page === plain })
    // Everything that is missing is asked at once, and they are where it is.
    await button(page, 'Save the Correction').click()
    const read = page.getByRole('checkbox', { name: 'I have read that, and want it saved like this' })
    await expect(read).toBeInViewport()
    await expect(read).toBeFocused()
    await expect(read).toHaveAccessibleDescription(/^(?:Error: )?Neighbor 1 B\.: no, not yes\. .*Neighbor 7 H\.: no, not yes\. By these answers there were 29 for and 31 against\. It was lost, and not adopted\.$/)
    await expect(page.getByText('Write why you change it.')).toBeVisible()
    await page.getByLabel('Why you change it').fill('Four of us were heard wrong.')
    // What they picked is still there.
    const box = page.getByRole('combobox', { name: 'Neighbor 7 H.', exact: true })
    if (page === plain) await expect(box).toHaveValue('no')
    else await expect(box).toHaveText('No')
    await fits(page)
  }
  // With letters twice as large the box may be under its name, and nothing is cut off.
  const large = await withLetters(await as(browser, 'ben', { viewport: { width: 320, height: 640 } }), 32)
  await large.goto(its!)
  await title(large, 'Correct what happened')
  await fits(large)
  for (const { name, box } of await linesOf(large.getByRole('combobox', { name: /^(?:Neighbor \d+ [A-Z]\.|Bartholomew .*)$/ }))) {
    expect([name.left >= 0, name.right <= 320, box.left >= 0, box.right <= 320]).toEqual([true, true, true, true])
    expect(box.top >= name.bottom || box.left >= name.right).toBe(true)
  }

  await tick(phone.getByRole('checkbox', { name: 'I have read that, and want it saved like this' }))
  await press(phone, 'Save the Correction')
  await title(phone, 'Write the minutes')
  await expect(phone.getByText(/^Lost\. 29 for, 31 against\. Yes: .* No: Bartholomew [^,]*, Neighbor 1 B\., /).first()).toBeVisible()
  await fits(phone)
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
  await keep.getByLabel('Why you change it').fill('I think it was Cleo.')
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

test('say what the corrections of two people come to together, which the meeting reads once as it approves them', async ({ browser }) => {
  test.setTimeout(240_000)
  const keep = await as(browser, 'ben')
  // Later than any other of the board's, so that the next one has its minutes, whatever is held meanwhile in the other files.
  const code = await about(keep, { name: `By name, by two ${RUN}`, items: [BENCHES], body: 'board', minutes: 56 })
  await begin(keep, code, {}, 'Benches')
  // Of so few nobody has to second it.
  await press(keep, 'It Was Moved')
  await keep.getByRole('radio', { name: 'By name' }).click()
  await press(keep, 'Put It to a Vote')
  while (await button(keep, 'Yes').isVisible()) await press(keep, 'Yes')
  await press(keep, 'Adopted')
  await end(keep)
  await bothSay(keep, await as(browser, 'ana'), code)
  await send(keep)
  const next = await about(keep, { name: `After the two ${RUN}`, body: 'board', minutes: 58 })

  // Each knows what they answered themselves, and reads what comes of that alone.
  const read = { name: 'I have read that, and want it saved like this' }
  for (const [page, who] of [
    [await as(browser, 'ana', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } }), 'Ana R.'],
    [await as(browser, 'cleo', PHONE), 'Cleo M.'],
  ] as const) {
    await goTo(page, `/${code}/minutes`)
    await page.getByRole('link', { name: 'Suggest a Correction' }).click()
    await page.getByRole('link', { name: 'Benches', exact: true }).click()
    await page.getByRole('link', { name: 'It Isn’t What We Decided' }).click()
    const box = page.getByRole('combobox', { name: who, exact: true })
    if (who === 'Ana R.') await box.selectOption('No')
    else {
      await box.click()
      await page.getByRole('option', { name: 'No', exact: true }).click()
    }
    await page.getByLabel(/^Why/).fill('I said no.')
    await button(page, 'Suggest This').click()
    await expect(page.getByRole('checkbox', read)).toHaveAccessibleDescription(new RegExp(`${who.replace('.', '\\.')}: no, not yes\\. By these answers there were 3 for and 1 against\\.$`))
    await tick(page.getByRole('checkbox', read))
    await button(page, 'Suggest This').click()
    await expect(page).toHaveURL(/\/minutes#suggested$/)
    await expect(page.getByText('What comes of it: By these answers there were 3 for and 1 against.').filter({ visible: true }).first()).toBeVisible()
    await fits(page)
  }

  await begin(keep, next)
  await onTo(keep, 'Minutes')
  // Those of any other meeting of the board that is over by now are before them.
  for (let steps = 0; steps < 12 && !(await button(keep, 'No Objection').first().isVisible()); steps += 1) await onward(keep)
  await press(keep, 'No Objection')
  await press(keep, 'No Objection')
  await expect(button(keep, 'No Objection')).toHaveCount(0)
  // Together they are something that neither has read. Nothing is approved before somebody has, with a script or without.
  const plain = await as(browser, 'ben', { javaScriptEnabled: false, viewport: { width: 320, height: 640 } })
  await plain.goto(`/${next}/keep`)
  const aloud = { name: 'I have read that aloud. It is what comes of all the corrections together.' }
  for (const page of [plain, keep]) {
    await expect(page.getByRole('checkbox', aloud)).toHaveCount(0)
    await button(page, 'Approved as Corrected').click()
    await expect(page.getByRole('checkbox', aloud)).toBeInViewport()
    await expect(page.getByRole('checkbox', aloud)).toHaveAccessibleDescription(/By these answers there were 2 for and 2 against\. It was lost, and not adopted\.$/)
    await fits(page)
  }
  await tick(keep.getByRole('checkbox', aloud))
  await press(keep, 'Approved as Corrected')
  await expect(keep.getByText('They are approved.')).toBeVisible()
  await goTo(keep, `/${code}/minutes`)
  await expect(keep.getByText(/^Lost\. 2 for, 2 against\. Yes: .* No: Ana R\. and Cleo M\./).first()).toBeVisible()
  // What came of both is beside the last of them.
  await expect(keep.getByText(/^Corrected when these minutes were approved: .*It was lost, and not adopted\.$/)).toHaveCount(1)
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
