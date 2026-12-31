import { expect, test, type Page } from '@playwright/test'
import { about, begin, begun, BENCHES, callRoll, end, goTo, heading, noErrors, onTo, press, SEEDS, typeOn } from './held'
import { everyWordIsWhole } from './room'
import { MOCK_ID } from './sign-in'
import { as, button, fits, isTaken, PHONE, RUN, schedule, sectionOf, sendNow, title, withLetters } from './steps'

/** What a whole evening asks of the pages, besides going through: that whoever keeps it, whoever follows it, and whoever looks at the wall find what they need as they need it. */

// Several people go through a whole meeting in each.
test.describe.configure({ mode: 'parallel', timeout: 120_000 })

noErrors()

test('has every word on the screen in one piece, from the welcome to the end', async ({ browser }) => {
  test.setTimeout(300_000)
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Every word ${RUN}`, items: [BENCHES], elections: ['secretary'] })
  const room = await as(browser, 'ana')
  await goTo(room, `/${code}/screen`)
  const look = async (what: string) => {
    await goTo(room, `/${code}/screen`)
    await everyWordIsWhole(room, what)
  }
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await look('the welcome')
  await expect(room.getByText('Follow along on your own phone or computer:')).toBeVisible()
  await expect(room.getByText(`/${code}`, { exact: false }).first()).toBeVisible()
  await expect(room.locator('main svg[data-qr]')).toBeVisible()
  await press(keep, 'Next')
  await look('the call to order')
  await press(keep, 'Next')
  await look('the agenda')
  await press(keep, 'Next')
  await look('the roll, before there are enough')
  await callRoll(keep, { 'Vera K.': 'Excused', 'Cleo M.': 'Online' })
  await look('the roll')
  await onTo(keep, 'Benches')
  await press(keep, 'It Was Moved')
  await look('a motion that needs a second')
  await press(keep, 'Somebody Seconds It')
  await look('a motion')
  await keep.getByRole('radio', { name: 'By name' }).click()
  await press(keep, 'Put It to a Vote')
  await look('a vote by name')
  for (const answer of ['Yes', 'No', 'Abstain', 'Yes']) await press(keep, answer)
  await look('a vote by name, half through')
  await press(keep, 'Back to the Discussion')
  await keep.getByRole('radio', { name: 'Raised hands' }).click()
  await press(keep, 'Put It to a Vote')
  await look('a vote')
  await press(keep, 'Adopted')
  await onTo(keep, 'Secretary')
  await press(keep, 'Ask for Nominations')
  await look('nominations')
  for (const name of ['Dan W.', 'Eva S.']) {
    await keep.getByLabel('Who is nominated').fill(name)
    await keep.getByLabel('Who is nominated').press('Tab')
    await press(keep, 'Write It Down')
  }
  await press(keep, 'Nominations Are Closed')
  await look('who stands')
  await keep.getByRole('link', { name: 'Vote on It' }).click()
  await keep.getByRole('radiogroup').getByText('Each on their own phone or computer', { exact: true }).click()
  await press(keep, 'Open the Ballot')
  await look('a ballot')
  await press(keep, 'Close the Ballot')
  await look('a ballot that is closed')
  await button(keep, 'Something Went Wrong with It').click()
  await keep.getByLabel('What went wrong?').fill('Nobody could vote.')
  await press(keep, 'Hold It Again')
  await keep.getByRole('link', { name: 'A Motion Was Made' }).click()
  await keep.getByRole('link', { name: 'Take a break', exact: true }).click()
  await press(keep, 'Put It on the Screen')
  await look('a motion to take a break')
  await press(keep, 'They Withdraw It')
  await end(keep)
  await look('the end')
})

test('has a vote by name with each answer beside its name, and says what comes next once everybody has', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `By name ${RUN}`, items: [BENCHES] }, { 'Cleo M.': 'Absent', 'Vera K.': 'Excused' })
  const room = await as(browser, 'ana')
  await press(keep, 'It Was Moved')
  await press(keep, 'Somebody Seconds It')
  await keep.getByRole('radio', { name: 'By name' }).click()
  await press(keep, 'Put It to a Vote')
  await goTo(room, `/${code}/screen`)
  const line = (name: string) => room.getByRole('listitem').filter({ hasText: name })
  for (let nth = 0; nth < 4; nth += 1) await press(keep, nth === 1 ? 'No' : 'Yes')
  await expect(room.getByRole('listitem').filter({ hasText: 'No' })).toHaveCount(1)
  await expect(line('Dan W.').getByText(/^(?:Yes|No)$/)).toBeVisible()
  const [name, answer] = [await line('Dan W.').getByText('Dan W.').boundingBox(), await line('Dan W.').getByText(/^(?:Yes|No)$/).boundingBox()]
  // Beside it, and as large.
  expect(Math.abs(name!.y + name!.height / 2 - (answer!.y + answer!.height / 2))).toBeLessThan(name!.height)
  await expect(room.getByText('Say “yes”, “no”, or “abstain” when your name is called.', { exact: true })).toBeVisible()
  await press(keep, 'Yes')
  await expect(room.getByText('Say “yes”, “no”, or “abstain” when your name is called.', { exact: true })).toHaveCount(0)
})

test('keeps what is typed in the notes while people move, second, and vote', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Notes ${RUN}`, items: [BENCHES, SEEDS] })
  const ana = await as(browser, 'ana')
  await goTo(ana, `/${code}/keep`)
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  const notes = keep.getByLabel('Notes for the minutes')
  await notes.focus()
  await typeOn(notes, 'Eva has two offers. ')
  // Something happens on every other page meanwhile.
  await press(dan, 'Raise Your Hand')
  await expect(keep.getByText('Dan W. wants to speak')).toBeVisible()
  await expect(notes).toBeFocused()
  await keep.keyboard.type('One is of steel. ')
  await press(ana, 'It Was Moved')
  await expect(heading(keep)).toContainText('moved that the organization buy two benches')
  await expect(notes).toBeFocused()
  await keep.keyboard.type('The other is of wood. ')
  await press(ana, 'Somebody Seconds It')
  await expect(button(keep, 'Put It to a Vote')).toBeVisible()
  await expect(notes).toHaveValue('Eva has two offers. One is of steel. The other is of wood. ')
  await expect(keep.getByText('Saved', { exact: true })).toBeVisible()
  await press(keep, 'Put It to a Vote')
  await press(keep, 'Adopted')
  await expect(notes).toHaveValue(/The other is of wood\./)
  await onTo(keep, 'Seed swap')
  await expect(notes).toHaveValue('')
  await press(keep, 'Back')
  await expect(notes).toHaveValue(/One is of steel\./)
})

/** Where the page of the notice asks once more, that is what they want: it is gone from there then. */
const isSure = (page: Page) =>
  expect(async () => {
    const sure = button(page.getByRole('alertdialog'), 'Send the Notice')
    if (await sure.isVisible()) await sure.click()
    await expect(button(page, 'Send the Notice').or(page.locator('form[aria-busy="true"]'))).toHaveCount(0, { timeout: 1_000 })
  }).toPass()

/** Say whose a motion is, as the secretary writes it down. */
const whoMovedIt = async (page: Page, name: string) => {
  await page.getByLabel('Who moved it?').fill(name)
  await page.getByLabel('Who moved it?').press('Tab')
}

/** Whatever has the focus, where the foot of the page is over it once the page has scrolled to it. Of a box for several lines `line` is about the one that somebody is at: Safari has no more than that in sight, however much room there is. */
const isCovered = (page: Page, { line = page.context().browser()?.browserType().name() === 'webkit' }: { line?: boolean } = {}): Promise<string | null> =>
  page.evaluate(async (isByLine) => {
    const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    for (let [was, times] = [NaN, 0]; (was !== scrollY || times < 2) && times < 60; times += 1) [was] = [scrollY, await drawn()]
    const [on, foot] = [document.activeElement, [...document.querySelectorAll<HTMLElement>('main *, body > * *')].find((one) => ['sticky', 'fixed'].includes(getComputedStyle(one).position) && one.offsetWidth > 100 && getComputedStyle(one).insetBlockEnd !== 'auto' && one.offsetHeight > 0 && one.querySelector('button'))]
    if (!on || !foot || on === document.body || foot.contains(on)) return null
    const [its, bar] = [on.getBoundingClientRect(), foot.getBoundingClientRect()]
    const lineOf = (box: HTMLTextAreaElement) => {
      const { lineHeight, paddingBlockStart } = getComputedStyle(box)
      return its.top + parseFloat(paddingBlockStart) - box.scrollTop + box.value.slice(0, box.selectionStart).split('\n').length * parseFloat(lineHeight)
    }
    const end = isByLine && on instanceof HTMLTextAreaElement ? lineOf(on) : its.bottom
    return its.height > 0 && its.right > bar.left && its.left < bar.right && end > bar.top + 1 && its.top < bar.bottom ? `${on.tagName} ${on.textContent?.trim().slice(0, 40) || on.getAttribute('name')}` : null
  }, line)

for (const { what, viewport, letters } of [
  { what: 'a small phone', viewport: { width: 320, height: 640 } },
  { what: 'a laptop', viewport: { width: 1280, height: 800 } },
  { what: 'a laptop with text twice as large', viewport: { width: 1280, height: 800 }, letters: 32 },
  { what: 'a phone with its keyboard open', viewport: { width: 390, height: 420 } },
]) {
  test(`never has what somebody is at behind the buttons at its foot, on ${what}`, async ({ browser }) => {
    const keep = await as(browser, 'ben', { viewport })
    if (letters) await withLetters(keep, letters)
    const code = await begun(keep, { name: `Foot ${letters ?? ''} ${viewport.width} ${RUN}`, items: [BENCHES] })
    await press(keep, 'It Was Moved')
    await press(keep, 'Somebody Seconds It')
    for (const path of ['keep', 'live']) {
      await goTo(keep, `/${code}/${path}`)
      await isTaken(keep.locator('main').getByRole('button').first())
      const covered: string[] = []
      for (const [key, times] of [['Tab', 45], ['Shift+Tab', 45]] as const) {
        for (let nth = 0; nth < times; nth += 1) {
          await keep.keyboard.press(key)
          const it = await isCovered(keep)
          if (it) covered.push(`${path}, ${key} ${nth}: ${it}`)
        }
      }
      expect(covered).toEqual([])
    }
    // Nor the line they type on, however many there are by then.
    await goTo(keep, `/${code}/keep`)
    await keep.getByLabel('Notes for the minutes').focus()
    for (let lines = 1; lines <= 12; lines += 1) {
      await keep.keyboard.type(`${lines} of them.`)
      expect(await isCovered(keep, { line: true }), `line ${lines}`).toBeNull()
      await keep.keyboard.press('Enter')
    }
  })
}

test('has a motion that was made at every step after the call to order', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `At every step ${RUN}`, items: [BENCHES] })
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await expect(keep.getByRole('link', { name: 'A Motion Was Made' })).toHaveCount(0)
  for (let steps = 0; steps < 20; steps += 1) {
    await press(keep, 'Next')
    await callRoll(keep)
    await expect(keep.getByRole('link', { name: 'A Motion Was Made' }), await heading(keep).innerText()).toBeVisible()
    if (await button(keep, 'End the Meeting').isVisible()) break
  }
  await expect(button(keep, 'End the Meeting')).toBeVisible()
  // At the very last one somebody thinks of something, and it is voted on there.
  await keep.getByRole('link', { name: 'A Motion Was Made' }).click()
  await keep.getByRole('link', { name: 'Something else', exact: true }).click()
  await keep.getByLabel('What should be done?').fill('I move to thank Eva for the soup.')
  await whoMovedIt(keep, 'Dan W.')
  await expect(keep.getByText('Dan W. moved to thank Eva for the soup.')).toBeVisible()
  await press(keep, 'Put It on the Screen')
  await expect(heading(keep)).toContainText('Dan W. moved to thank Eva for the soup.')
  await press(keep, 'Somebody Seconds It')
  await press(keep, 'Put It to a Vote')
  await press(keep, 'Adopted')
})

test('has an amendment in words to say aloud, on the phone of whoever writes it and as it changes the motion for whoever keeps the meeting', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Amended ${RUN}`, items: [BENCHES] })
  await press(keep, 'It Was Moved')
  await press(keep, 'Somebody Seconds It')
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  await dan.getByRole('link', { name: 'Write a Motion' }).click()
  await dan.getByRole('link', { name: 'Change the words', exact: true }).click()
  const words = dan.getByLabel('How the whole of it would read')
  await words.fill((await words.inputValue()).replace('two benches', 'three benches'))
  await fits(dan)
  await press(dan, 'Send It to the Secretary')
  await expect(dan.getByText('I move to change “two benches” to “three benches”.')).toBeVisible()
  await expect(dan.locator('main')).not.toContainText('Dan W. move')
  await press(keep, 'Put It on the Floor')
  // As it is on the screen: what goes, and what comes in its place.
  await expect(keep.locator('main del').filter({ hasText: 'two' }).filter({ visible: true }).first()).toBeVisible()
  await expect(keep.locator('main ins').filter({ hasText: 'three' }).filter({ visible: true }).first()).toBeVisible()
})

test('has the words of a short change to the documents before whoever keeps the meeting, and the way to edit them', async ({ browser }) => {
  const [before, after] = ['Every member waters their plot in the evening.', 'Every member waters their plot in the morning.']
  expect((await fetch(`${MOCK_ID}/test/draft?${new URLSearchParams({ name: 'watering-early' })}`, { method: 'POST', body: JSON.stringify({ title: 'Watering early', texts: [{ title: 'Section 4.4: Watering early', before, after }] }) })).status).toBe(200)
  const keep = await as(browser, 'ben')
  await begun(keep, { name: `Its words ${RUN}`, items: [BENCHES], changes: ['Watering early'] })
  await onTo(keep, 'Watering early')
  const main = keep.locator('main')
  await expect(main.locator('del').filter({ hasText: 'evening' }).filter({ visible: true }).first()).toBeVisible()
  await expect(main.locator('ins').filter({ hasText: 'morning' }).filter({ visible: true }).first()).toBeVisible()
  await press(keep, 'It Was Moved')
  await expect(main.locator('ins').filter({ hasText: 'morning' }).filter({ visible: true }).first()).toBeVisible()
  await expect(keep.getByRole('link', { name: 'Edit It in Procedure' })).toHaveAttribute('href', /procedure/)
})

test('has one button to where it is held, on the first page and its own, for whoever keeps it and for everybody else', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const name = `Tonight ${RUN}`
  const code = await about(keep, { name })
  const eva = await as(browser, 'eva', PHONE)
  /** The largest of the buttons, by how it looks: there is one on a page. */
  const yellow = (page: Page) => page.evaluate(() => {
    const at = [...document.querySelectorAll('main a, main button')].filter((one) => (one as HTMLElement).offsetHeight > 0).map((one) => ({ is: one.textContent?.trim(), ground: getComputedStyle(one).backgroundColor }))
    const grounds = at.map(({ ground }) => ground).filter((one) => one !== 'rgba(0, 0, 0, 0)')
    return at.filter(({ is, ground }) => (is === 'Hold the Meeting' || is === 'Go to the Meeting') && grounds.includes(ground)).map(({ is }) => is)
  })
  await goTo(keep, `/${code}`)
  await expect(keep.getByRole('link', { name: 'Hold the Meeting' })).toHaveAttribute('href', new RegExp(`/${code}/keep$`))
  await expect(keep.getByRole('link', { name: 'Go to the Meeting' })).toHaveAttribute('href', new RegExp(`/${code}/live$`))
  await goTo(eva, `/${code}`)
  await expect(eva.getByRole('link', { name: 'Hold the Meeting' })).toHaveCount(0)
  await expect(eva.getByRole('link', { name: 'Go to the Meeting' })).toHaveAttribute('href', new RegExp(`/${code}/live$`))
  expect(await yellow(keep)).toContain('Hold the Meeting')
  expect(await yellow(eva)).toEqual(['Go to the Meeting'])
})

test('that begins while somebody writes a motion on the page of the agenda has them go on at the meeting, with what they wrote', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Left open ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/add/motion`)
  await dan.getByLabel('What is it about?').fill('A bell')
  await dan.getByLabel('The motion').fill('the organization buy a bell for the gate.')
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  await press(keep, 'Next')
  await button(dan, 'Add to the Agenda').click()
  await expect(dan.getByText('The meeting has begun', { exact: false }).first()).toBeVisible()
  await expect(dan.getByLabel('The motion')).toHaveValue('the organization buy a bell for the gate.')
  await fits(dan)
  // Beside this page, not in its place: what they wrote is on it.
  const [there] = await Promise.all([dan.waitForEvent('popup'), dan.getByRole('link', { name: 'Make your motion at the meeting' }).click()])
  await expect(there).toHaveURL(new RegExp(`/${code}/live/motion$`))
  // Opened only now, the same page leads there too.
  await dan.goto(`/${code}/add/motion`)
  await expect(dan.getByRole('link', { name: 'Go to the Meeting' })).toBeVisible()
})

test('has what somebody types put into the sentence, whichever way they begin it', async ({ browser }) => {
  const dan = await as(browser, 'dan', PHONE)
  const keep = await as(browser, 'ben')
  const code = await schedule(keep, { name: `Typed ${RUN}` })
  await goTo(dan, `/${code}/add/motion`)
  await expect(dan.getByText('I move that', { exact: false }).first()).toBeVisible()
  const [motion, reads] = [dan.getByLabel('The motion'), dan.locator('main')]
  await motion.fill('I’d like to move that the organization buy a bell.')
  await expect(reads).toContainText('Dan W. moves that the organization buy a bell.')
  await motion.fill('Dan W. moves to thank Eva for the benches')
  await expect(reads).toContainText('Dan W. moves to thank Eva for the benches.')
  await fits(dan)
  await dan.getByLabel('What is it about?').fill('Thank you')
  await button(dan, 'Add to the Agenda').click()
  await title(dan, 'Thank you')
  await expect(dan.getByText('Dan W. moves to thank Eva for the benches.').first()).toBeVisible()
  await goTo(dan, `/${code}`)
  await expect(dan.locator('main')).not.toContainText('moves that Dan W.')
})

test('has voting from home where whoever can’t come looks for it, and nowhere before the notice', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const name = `From home ${RUN}`
  const code = await schedule(keep, { name, days: 20 })
  await goTo(keep, `/${code}/add/election/secretary`)
  await button(keep, 'Add to the Agenda').click()
  await expect(keep).toHaveURL(/\/items\//)
  const eva = await as(browser, 'eva', PHONE)
  await goTo(eva, `/${code}`)
  await expect(eva.getByRole('link', { name: /^Vote from Home/ })).toHaveCount(0)
  await keep.goto(`/${code}/notice`)
  await sendNow(keep)
  await isSure(keep)
  await expect(keep.getByRole('heading', { level: 1, name: 'The notice' })).toBeVisible()
  const [says, vote] = [eva.getByText('If you can’t come, you can vote from home', { exact: false }), 'Vote from Home: Election of the Secretary']
  // Once everybody has the notice, which is printed before it goes.
  await expect(async () => {
    await goTo(eva, `/${code}`)
    await expect(says).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 40_000 })
  await fits(eva)
  await eva.getByRole('link', { name: vote }).click()
  await expect(eva).toHaveURL(/\/ballot$/)
  const vera = await as(browser, 'vera')
  await goTo(vera, `/${code}`)
  await expect(vera.getByRole('link', { name: vote })).toBeVisible()
})

test('has a notice that the delivery service has not taken as waiting, wherever somebody looks', async ({ browser }) => {
  test.setTimeout(120_000)
  const keep = await as(browser, 'ben')
  const name = `Nobody has it out of reach ${RUN}`
  const code = await schedule(keep, { name, days: 20 })
  await keep.goto(`/${code}/notice`)
  await sendNow(keep)
  await isSure(keep)
  await expect(async () => {
    await goTo(keep, `/${code}/notice`)
    await expect(button(keep, 'Try Again')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 100_000 })
  await press(keep, 'Try Again')
  await expect(keep.getByText('The notice is waiting to be sent').first()).toBeVisible()
  await goTo(keep, `/${code}`)
  await expect(keep.getByText('Waiting to be sent').first()).toBeVisible()
  await expect(keep.getByText('Notice sent', { exact: false })).toHaveCount(0)
  await goTo(keep, '/')
  await expect(sectionOf(keep, 'Waiting for you')).toContainText(name)
})

test('is over with a way to its minutes, for whoever may read them', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begin(keep, await about(keep, { name: `Over ${RUN}`, items: [BENCHES] }))
  await end(keep)
  await keep.getByRole('link', { name: 'Go to the Minutes' }).click()
  await expect(keep).toHaveURL(new RegExp(`/${code}/minutes`))
  const eva = await as(browser, 'eva', PHONE)
  await goTo(eva, `/${code}/live`)
  await expect(heading(eva)).toHaveText('The meeting is over')
})

