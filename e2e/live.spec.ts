import { expect, test, type Page } from '@playwright/test'
import { changesAt, SHORT_CHANGES } from './changes'
import { about, begin, begun, BENCHES, callRoll, end, goTo, heading, noErrors, onTo, openScreen, press, SEEDS, tick, typeOn } from './held'
import { MOCK_ID } from './sign-in'
import { as, button, fits, inDays, isTaken, PHONE, RUN, sectionOf, title, withLetters } from './steps'
import { MOST_OF_ALL, RULE } from './votes'

/** A meeting while it is held: by whoever keeps it, on everybody's phone, and on the screen in the room. */

test.describe.configure({ mode: 'parallel' })

noErrors()

for (const how of ['the page that opened it', 'the API alone'] as const) {
  test(`is held from the welcome to its end, on a screen that hears from ${how}`, async ({ browser }) => {
    test.setTimeout(120_000)
    const keep = await as(browser, 'ben')
    const code = await about(keep, { name: `Whole by ${how} ${RUN}`, items: [BENCHES, SEEDS] })
    await keep.goto(`/${code}`)
    await keep.getByRole('link', { name: 'Hold the Meeting' }).click()
    await title(keep, `Whole by ${how} ${RUN}`)

    const isByWindow = how === 'the page that opened it'
    let room: Page
    const asked: string[] = []
    if (isByWindow) {
      const opens = keep.waitForEvent('popup')
      await keep.getByRole('link', { name: 'Open the Screen' }).click()
      room = await opens
    } else {
      room = await as(browser, 'ana')
      await room.goto(`/${code}/screen`)
    }
    await expect(heading(room)).toContainText('Welcome')
    const dan = await as(browser, 'dan', PHONE)
    await goTo(dan, `/${code}/live`)

    await press(keep, 'Open the Meeting')
    await press(dan, 'I’m Here')
    await expect(dan.getByText('You said that you are here.')).toBeVisible()
    // From here on whatever is new comes from the page that opened it.
    if (isByWindow) room.on('request', (request) => request.url().endsWith('/screen') && asked.push(request.url()))
    await press(keep, 'Next')
    await expect(heading(room)).toHaveText('Call to order')
    await expect(heading(dan)).toHaveText('Call to order')
    await press(keep, 'Next')
    await expect(room.getByText('Benches')).toBeVisible()

    // Something is added, and moved up one.
    await button(keep, 'Add to It').click()
    await keep.getByLabel('What is it about?').fill('A bell for the gate')
    await press(keep, 'Add It to the Agenda')
    await expect(room.getByText('A bell for the gate')).toBeVisible()
    await press(keep, 'It Is Approved')
    await expect(room.getByText('The agenda is approved.')).toBeVisible()

    await press(keep, 'Next')
    await callRoll(keep)
    await expect(room.getByText('There are enough of us to decide.')).toBeVisible()
    await expect(dan.getByText('You are marked as here.')).toBeVisible()

    await onTo(keep, 'Benches')
    await press(keep, 'It Was Moved')
    await expect(heading(room)).toContainText('moved that the organization buy two benches')
    await expect(room.getByText('Does anybody second it?')).toBeVisible()
    await press(keep, 'Somebody Seconds It')
    await press(keep, 'Put It to a Vote')
    await expect(room.getByText('We are voting', { exact: true })).toBeVisible()
    await press(keep, 'Adopted')
    await expect(room.getByText('Adopted', { exact: true })).toBeVisible()
    await expect(dan.getByText('Adopted', { exact: true }).first()).toBeVisible()

    await onTo(keep, 'Seed swap')
    await press(keep, 'It Was Moved')
    await press(keep, 'Nobody Does')
    await onTo(keep, 'A bell for the gate')
    // They go past it with nothing decided: it goes on the next agenda, or not.
    while (!(await button(keep, 'End the Meeting').isVisible())) await press(keep, 'Next')
    await expect(keep.getByRole('link', { name: 'A bell for the gate Passed over' })).toBeVisible()
    await button(keep, 'Let It Go: A bell for the gate').click()
    await expect(button(keep, 'Put It on the Next Agenda: A bell for the gate')).toBeVisible()
    await press(keep, 'End the Meeting')
    await expect(heading(room)).toHaveText('The meeting is over')
    await expect(heading(dan)).toHaveText('The meeting is over')
    await expect(heading(keep)).toHaveText('The meeting is over.')
    if (isByWindow) expect(asked).toEqual([])

    await dan.goto(`/${code}`)
    await expect(dan.getByRole('listitem').filter({ hasText: 'Benches' }).getByText('Adopted')).toBeVisible()
    await expect(dan.getByRole('listitem').filter({ hasText: 'A bell for the gate' }).getByText('Let go')).toBeVisible()
  })
}

/** Whether a page asks the API what is on the screen, within a few seconds. */
const asks = async (page: Page, forMs = 6_000): Promise<boolean> => page.waitForRequest((request) => request.url().includes('/api/v1alpha1/meetings/'), { timeout: forMs }).then(() => true, () => false)

test.describe('the window of the screen', () => {
  test('is found again by a second press, hears from the page after it was loaded again, and goes on without it', async ({ browser }) => {
    test.setTimeout(90_000)
    const keep = await as(browser, 'ben')
    await begun(keep, { name: `Window ${RUN}`, items: [BENCHES, SEEDS] })
    const room = await openScreen(keep)
    const opened: Page[] = []
    keep.context().on('page', (page) => opened.push(page))
    await keep.getByRole('link', { name: 'Open the Screen' }).click()
    await expect(heading(room)).toHaveText('Benches')
    expect(opened).toEqual([])

    await room.reload()
    await expect(heading(room)).toHaveText('Benches')
    // It is told again within the two seconds between one hello and the next.
    await room.waitForTimeout(2_500)
    expect(await asks(room, 4_000)).toBe(false)
    await press(keep, 'It Was Moved')
    await expect(heading(room)).toContainText('moved that the organization buy two benches')

    // The page it came from goes on to another, and later comes back.
    const code = new URL(keep.url()).pathname.split('/')[1]
    await keep.goto('/past')
    expect(await asks(room, 9_000)).toBe(true)
    const other = await keep.context().newPage()
    await goTo(other, `/${code}/keep`)
    await press(other, 'Somebody Seconds It')
    await expect(room.getByText('Seconded')).toBeVisible()
    await goTo(keep, `/${code}/keep`)
    await room.waitForTimeout(5_000)
    expect(await asks(room, 4_000)).toBe(false)

    // Closed for good, the screen has the meeting from the API.
    await keep.close()
    await press(other, 'Put It to a Vote')
    await expect(room.getByText('We are voting', { exact: true })).toBeVisible({ timeout: 12_000 })
  })

  test('takes nothing from a page of another site, and tells it nothing', async ({ browser }) => {
    const keep = await as(browser, 'ben')
    const code = await begun(keep, { name: `Other site ${RUN}`, items: [BENCHES] })
    const other = await keep.context().newPage()
    await other.goto(`${MOCK_ID}/health`)
    // It opens both, and says to each what each would say to the other.
    const openTheir = async (path: string) => {
      const opens = other.waitForEvent('popup')
      await other.evaluate((url) => {
        const all = window as unknown as { theirs: Window[]; heard: unknown[] }
        all.heard ??= []
        all.theirs ??= []
        if (all.theirs.length === 0) addEventListener('message', ({ data }) => all.heard.push(data))
        all.theirs.push(open(url, `w${all.theirs.length}`)!)
      }, `http://localhost:3160/${code}/${path}`)
      const page = await opens
      await expect(heading(page)).toContainText('Benches')
      return page
    }
    const room = await openTheir('screen')
    const kept = await openTheir('keep')
    expect(await room.evaluate(() => window.opener !== null)).toBe(true)
    for (let tries = 0; tries < 4; tries += 1) {
      await other.evaluate((meeting) => {
        const all = window as unknown as { theirs: Window[]; heard: unknown[] }
        const screen = { meeting, revision: 1e9, step: 'closed', state: 'adjourned' }
        for (const theirs of all.theirs) {
          for (const channelId of [meeting, 'default', undefined]) {
            const { port1, port2 } = new MessageChannel()
            port1.onmessage = ({ data }) => all.heard.push(data)
            theirs.postMessage({ type: 'bidc-connect', channelId, timestamp: 0 }, '*', [port2])
            port1.postMessage(`1@${JSON.stringify({ screen, ahead: 0 })}`)
          }
          theirs.postMessage({ type: 'meetings-screen', meeting, loaded: String(Math.random()) }, '*')
        }
      }, code)
      await other.waitForTimeout(700)
    }
    await expect(heading(room)).toHaveText('Benches')
    await expect(heading(kept)).toHaveText('Benches')
    expect(await other.evaluate(() => (window as unknown as { heard: unknown[] }).heard)).toEqual([])
    // It has the meeting from the API all the while.
    expect(await asks(room)).toBe(true)
  })
})

test('is for whoever keeps it alone to go through, and for whoever is not invited not even to see', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Whose ${RUN}`, body: 'board' })
  // An email that says the notice is due may be read only now.
  await goTo(keep, `/${code}/notice`)
  await expect(keep.getByText('Nobody was sent a notice of this meeting.')).toBeVisible()
  const dan = await as(browser, 'dan')
  for (const page of ['keep', 'live', 'screen']) {
    await dan.goto(`/${code}/${page}`)
    await expect(heading(dan), page).toHaveText('There is no such meeting')
  }
  await dan.goto(`/${code}/notice`)
  await expect(heading(dan)).toHaveText('There is nothing at this address')
  expect((await dan.request.get(`/api/v1alpha1/meetings/${code}/screen`)).status()).toBe(404)
  // Somebody on the board follows it, and is told what they can't do here.
  const cleo = await as(browser, 'cleo')
  await goTo(cleo, `/${code}/live`)
  await expect(cleo.getByRole('link', { name: 'Hold the Meeting' })).toHaveCount(0)
  await cleo.goto(`/${code}/keep`)
  await expect(cleo.getByRole('button', { name: 'Next' })).toHaveCount(0)
  await expect(cleo).toHaveURL(new RegExp(`/${code}/live$`))
})

test('has what a member writes go to the secretary, and on the floor from there', async ({ browser }) => {
  test.setTimeout(90_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Written ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  await press(dan, 'Raise Your Hand')
  await expect(keep.getByText('Dan W. wants to speak')).toBeVisible()
  await press(keep, 'Done')
  await expect(button(dan, 'Raise Your Hand')).toBeVisible()

  await dan.getByRole('link', { name: 'Write a Motion' }).click()
  await dan.getByRole('link', { name: 'Buy something', exact: true }).click()
  await dan.getByLabel('How much').fill('45')
  await dan.getByRole('textbox', { name: 'What', exact: true }).fill('a bell for the gate')
  await fits(dan)
  await press(dan, 'Send It to the Secretary')
  await expect(dan.getByText('I move that the organization allocate $45 to the purchase of a bell for the gate.')).toBeVisible()
  // The room knows that somebody has one, and not a word of it.
  const said = await (await dan.request.get(`/api/v1alpha1/meetings/${code}/screen`)).text()
  expect([said.includes('Dan W.'), said.includes('a bell for the gate')]).toEqual([true, false])

  const queued = keep.getByText('Dan W. has a motion')
  await expect(queued).toBeVisible()
  await press(keep, 'Put It on the Floor')
  await expect(heading(keep)).toHaveText('Dan W. moved that the organization allocate $45 to the purchase of a bell for the gate.')
  await expect(heading(dan)).toHaveText('Dan W. moved that the organization allocate $45 to the purchase of a bell for the gate.')
  await press(keep, 'Somebody Seconds It')
  await press(keep, 'Put It to a Vote')
  await press(keep, 'Not Adopted')
  await expect(dan.getByText('Not adopted').first()).toBeVisible()
  // Pressed by mistake: it is as it was, for everybody.
  await button(keep, 'Undo: the result').click()
  await expect(button(keep, 'Not Adopted')).toBeVisible()
  await expect(dan.getByText('We are voting', { exact: true })).toBeVisible()

  // Another one while we vote on that: it waits, and they are told what the chair says to it.
  await goTo(dan, `/${code}/live/motion/main`)
  await dan.getByLabel('What should be done?').fill('the organization thank Eva for the benches.')
  await press(dan, 'Send It to the Secretary')
  await expect(dan.getByText('The secretary has it.')).toBeVisible()
  // Whoever keeps the meeting is looking at the vote, and hears of it there.
  await keep.getByRole('link', { name: 'Motions: 1' }).click()
  await expect(button(keep, 'Out of Order')).toBeInViewport()
  await press(keep, 'Out of Order')
  await expect(dan.getByText('It was out of order:')).toBeVisible()
  await expect(dan.getByText('The secretary has it.')).toHaveCount(0)
})

test('says before anybody votes that a change to the bylaws had to be sent, and takes it to the next meeting', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Bylaws ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  await keep.getByRole('link', { name: 'A Motion Was Made' }).click()
  await keep.getByRole('link', { name: 'Something else', exact: true }).click()
  await keep.getByLabel('What should be done?').fill('the bylaws let somebody vote after one month.')
  await press(keep, 'Put It on the Screen')
  await press(keep, 'It Would Change Our Bylaws')
  for (const page of [keep, dan]) await expect(page.getByText('This can’t be voted on today.').filter({ visible: true }).first()).toBeVisible()
  await expect(button(keep, 'Put It to a Vote')).toHaveCount(0)
  // It was written down wrong: what is typed goes on from there, and reads as a sentence below.
  await button(keep, 'Fix What Was Written Down').click()
  const words = keep.getByLabel('Its words')
  await expect(words).toHaveValue('the bylaws let somebody vote after one month.')
  await words.fill('the bylaws let somebody vote after two months')
  await expect(keep.getByText('moved that the bylaws let somebody vote after two months.', { exact: false })).toBeVisible()
  // The chair can say otherwise, and has to say why.
  await button(keep, 'The Chair Rules Otherwise').click()
  await press(keep, 'Let It Be Voted On')
  await expect(keep.getByText('Write why the chair lets it be voted on.')).toBeVisible()
  await press(keep, 'Bring It to the Next Meeting')
  await expect(dan.getByText('Put off to the next meeting').first()).toBeVisible()
  await expect(heading(keep)).toHaveText('the bylaws let somebody vote after one month', { ignoreCase: true })
})

/** Have a change to the documents moved, let be voted on, and seconded: no notice went out from here. */
const putChange = async (keep: Page, what: string) => {
  await onTo(keep, what)
  await press(keep, 'It Was Moved')
  await button(keep, 'The Chair Rules Otherwise').click()
  await keep.getByLabel('Why can it be voted on today?').fill('Everybody had it in March.')
  await press(keep, 'Let It Be Voted On')
  await press(keep, 'Somebody Seconds It')
  await expect(button(keep, 'Put It to a Vote')).toBeVisible()
}

test('holds a change to the bylaws to what our documents ask, so that two to one is not enough, and says why', async ({ browser }) => {
  test.setTimeout(120_000)
  const what = `How a plot is given ${RUN}`
  const texts = [{ title: 'Section 4.1: Plots', before: 'A plot is given in the order of the list.', after: 'A plot is given in the order of the list, and to a neighbor first.' }]
  const asked = { bylaws: true, wordForWord: true, heldTo: ['bylaws'], noticedOn: inDays(-30), voteFrom: inDays(-16) }
  expect((await fetch(`${MOCK_ID}/test/draft?name=three-quarters-${RUN}`, { method: 'POST', body: JSON.stringify({ title: what, texts, ...asked }) })).status).toBe(200)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Three-quarters ${RUN}`, items: [BENCHES], changes: [what] })
  const [room, dan] = [await as(browser, 'ana'), await as(browser, 'dan', PHONE)]
  await goTo(room, `/${code}/screen`)
  await goTo(dan, `/${code}/live`)

  // It is said before anybody votes, to whoever keeps the meeting, to the room, and on every phone.
  await putChange(keep, what)
  for (const page of [keep, room, dan]) await expect(page.getByText(RULE, { exact: false }).filter({ visible: true }).first()).toBeVisible()
  await keep.getByRole('radio', { name: 'Counted' }).check({ force: true })
  await press(keep, 'Put It to a Vote')
  await keep.getByLabel('For', { exact: true }).fill('2')
  await keep.getByLabel('Against', { exact: true }).fill('1')
  await expect(keep.getByText('2 for and 1 against: it is not adopted.')).toBeVisible()
  await expect(keep.getByText(`By our documents. ${RULE}`)).toBeVisible()
  await expect(button(keep, 'Adopted')).toBeDisabled()
  await press(keep, 'Not Adopted')
  await expect(room.getByText('Not adopted', { exact: true })).toBeVisible()
  await expect(dan.getByText('Not adopted', { exact: true }).first()).toBeVisible()
  for (const page of [keep, room, dan]) await expect(page.getByText(/By Robert’s Rules/)).toHaveCount(0)

  // Three to one is just enough.
  await button(keep, 'Undo: the result').click()
  await keep.getByLabel('For', { exact: true }).fill('3')
  await keep.getByLabel('Against', { exact: true }).fill('1')
  await expect(keep.getByText('3 for and 1 against: it is adopted.')).toBeVisible()
  await press(keep, 'Adopted')
  await expect(room.getByText('Adopted', { exact: true })).toBeVisible()
  // And it isn't in force by that.
  await expect(keep.getByText('The change is not in force yet. An officer puts it into force in Procedure.')).toBeVisible({ timeout: 20_000 })
  await expect(keep.getByRole('link', { name: 'Open in Procedure' })).toHaveAttribute('href', new RegExp(`/drafts/three-quarters-${RUN}$`))
})

test('says of a change to the bylaws that not everybody has been told of it yet, and of one that they have been, how many it didn’t get to', async ({ browser }) => {
  test.setTimeout(120_000)
  const [telling, told] = [`Who has a key ${RUN}`, `Who opens the gate ${RUN}`]
  const drafts = [
    [`key-${RUN}`, telling, { wordForWord: true }],
    [`gate-${RUN}`, told, { wordForWord: true, noticedOn: inDays(-30), voteFrom: inDays(-16), unreached: 2 }],
  ] as const
  for (const [name, title, asked] of drafts) {
    const texts = [{ title: 'Section 4.2: Keys', before: 'Every officer has a key.', after: 'Every member has a key.' }]
    expect((await fetch(`${MOCK_ID}/test/draft?name=${name}`, { method: 'POST', body: JSON.stringify({ title, texts, bylaws: true, heldTo: ['bylaws'], ...asked }) })).status).toBe(200)
  }
  const [yet, unreached] = ['Not everybody has been told of it yet, and a vote on it may not count until they have.', 'The notice of it didn’t get to 2 members. That alone doesn’t keep a vote on it from counting.']
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Keys ${RUN}`, changes: [told, telling] })
  const [room, dan] = [await as(browser, 'ana'), await as(browser, 'dan', PHONE)]
  // Everybody reads that a vote on it may not count, and the way to where that is seen to. How many it didn't get to is for whoever keeps the meeting.
  for (const page of [keep, dan]) {
    await goTo(page, `/${code}`)
    await expect(page.getByText(yet)).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Open in Procedure' })).toHaveAttribute('href', new RegExp(`/drafts/key-${RUN}$`))
    await expect(page.getByText(unreached)).toHaveCount(page === keep ? 1 : 0)
    await fits(page)
    await page.getByRole('link', { name: told }).click()
    await expect(heading(page)).toHaveText(told)
    await expect(page.getByText(unreached)).toHaveCount(page === keep ? 1 : 0)
  }
  await begin(keep, code)
  await goTo(room, `/${code}/screen`)
  await goTo(dan, `/${code}/live`)
  await onTo(keep, told)
  await putChange(keep, told)
  await expect(keep.getByText(unreached).filter({ visible: true })).toHaveCount(1)
  for (const page of [room, dan]) {
    await expect(page.getByText(told).filter({ visible: true }).first()).toBeVisible()
    await expect(page.getByText('didn’t get to', { exact: false })).toHaveCount(0)
  }
  await keep.getByRole('radio', { name: 'Counted' }).check({ force: true })
  await press(keep, 'Put It to a Vote')
  await keep.getByLabel('For', { exact: true }).fill('4')
  await keep.getByLabel('Against', { exact: true }).fill('0')
  await press(keep, 'Adopted')
  await onTo(keep, telling)
  await putChange(keep, telling)
  await expect(keep.getByText('Not everybody has been told of it yet.')).toBeVisible()
})

test('counts whoever is suspended where our documents go by all the members, once somebody says how many they are', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  // Later than any other of the members', whatever is held meanwhile in the other files: one that is open would have these minutes to approve.
  const code = await begun(keep, { name: `All of us ${RUN}`, items: [['The treasurer', 'Cleo be removed as treasurer.']], minutes: 57 })
  await press(keep, 'It Was Moved')
  await press(keep, 'Somebody Seconds It')
  // Of a motion that is about nobody's office nothing is said of it.
  const box = keep.getByLabel('How many members are suspended?')
  await expect(button(keep, 'Put It to a Vote')).toBeVisible()
  await expect(box).toHaveCount(0)
  await keep.getByRole('link', { name: 'What Does It Change?' }).click()
  await keep.getByRole('link', { name: 'Change Who Does What' }).click()
  await keep.getByRole('link', { name: 'Somebody Is Removed From a Position' }).click()
  await keep.getByRole('radio', { name: 'Treasurer' }).click()
  await keep.getByLabel('Who is it about?').fill('Cleo M.')
  await keep.keyboard.press('Escape')
  await press(keep, 'Choose This')
  await expect(keep.getByText('isn’t among the 9 this page counts. Write down how many are suspended, or 0.', { exact: false })).toBeVisible()
  await expect(keep.getByText('More than half of all 9 members have to vote for it: 5 or more.', { exact: false })).toBeVisible()
  await fits(keep)

  // Five of nine are more than half of them, and of eleven they aren't: what was typed is held against that by itself.
  await keep.getByRole('radio', { name: 'Counted' }).check({ force: true })
  await press(keep, 'Put It to a Vote')
  // It is as many however many vote, so nobody is told otherwise: here, on the screen, or on a phone.
  const all = [keep, await as(browser, 'dan'), await as(browser, 'ana', PHONE)] as const
  await goTo(all[1], `/${code}/screen`)
  await goTo(all[2], `/${code}/live`)
  const reads = async (sentence: string) => {
    for (const page of all) {
      await expect(page.getByText(sentence, { exact: false }).filter({ visible: true }).first()).toBeVisible()
      await expect(page.getByText(/If all \d+ of us vote|if everybody votes/)).toHaveCount(0)
    }
  }
  await reads('More than half of all 9 members have to vote for it: 5 or more.')
  await keep.getByLabel('For', { exact: true }).fill('5')
  await keep.getByLabel('Against', { exact: true }).fill('0')
  await expect(keep.getByText('5 for and 0 against: it is adopted.')).toBeVisible()
  await box.fill('2')
  await press(keep, 'Save')
  await reads('More than half of all 11 members have to vote for it: 6 or more.')
  await expect(keep.getByText('Our documents count all 11 members for this, with those who can’t vote. 2 of them are suspended.')).toBeVisible()
  await expect(keep.getByText('5 for and 0 against: it is not adopted.')).toBeVisible()
  await expect(keep.getByText(`By our documents. ${MOST_OF_ALL}`)).toBeVisible()
  await expect(button(keep, 'Adopted')).toBeDisabled()
  await expect(box).toBeHidden()
  // It was one, and that is put right.
  await button(keep, 'Fix How Many Are Suspended').click()
  await box.fill('0')
  await press(keep, 'Save')
  await expect(keep.getByText('Nobody is suspended.', { exact: false })).toBeVisible()
  await press(keep, 'Adopted')
  await expect(keep.getByText('Adopted', { exact: true }).filter({ visible: true }).first()).toBeVisible()

  // Two of them were after all, as somebody finds out who writes the minutes: with the same votes it was lost.
  await end(keep)
  await goTo(keep, `/${code}/minutes/edit`)
  await keep.getByText('Which motions are in it').first().click()
  await keep.getByRole('link', { name: 'Correct What Happened' }).filter({ visible: true }).nth(1).click()
  await title(keep, 'Correct what happened')
  const many = keep.getByLabel('Members who were suspended then')
  await expect(many).toHaveValue('0')
  await many.fill('2')
  await keep.getByLabel('Why you change it').fill('Two were suspended in the spring.')
  await press(keep, 'Save the Correction')
  const read = keep.getByRole('checkbox', { name: 'I have read that, and want it saved like this' })
  await expect(read).toHaveAccessibleDescription(/It was lost, and not adopted\./)
  await fits(keep)
  await tick(read)
  await press(keep, 'Save the Correction')
  await title(keep, 'Write the minutes')
  await expect(keep.getByText('Lost. 5 for, 0 against.', { exact: true }).first()).toBeVisible()
})

for (const { what, body, counts } of [
  { what: 'the members', body: 'membership', counts: { yes: '5', no: '1' } },
  { what: 'the board', body: 'board', counts: { yes: '3', no: '1' } },
] as const)
  test(`has a vote of ${what} held to the end where our documents ask for something that no page has words for`, async ({ browser }) => {
    const keep = await as(browser, 'ben')
    const code = await begun(keep, { name: `Asked for ${body} ${RUN}`, items: [BENCHES], body })
    await goTo(keep, `/${code}/keep/motion/rescind`)
    await keep.getByLabel('What should be done?').fill('the shed stay as it is.')
    await press(keep, 'Put It on the Screen')
    const [second, vote] = [button(keep, 'Somebody Seconds It'), button(keep, 'Put It to a Vote')]
    await expect(second.or(vote).first()).toBeVisible()
    if (!(await vote.isVisible())) await press(keep, 'Somebody Seconds It')
    const says = keep.getByText('Our documents ask for something that this page can’t work out. The vote goes by Robert’s Rules. One of our rules asks for something that this page can’t tell it: “money in the budget”. Whoever keeps our documents can change that rule.', { exact: false })
    await expect(says).toBeVisible()
    await keep.reload()
    await expect(says).toBeVisible()
    await keep.getByRole('radio', { name: 'Counted' }).check({ force: true })
    await press(keep, 'Put It to a Vote')
    await keep.getByLabel('For', { exact: true }).fill(counts.yes)
    await keep.getByLabel('Against', { exact: true }).fill(counts.no)
    await expect(keep.getByText(`${counts.yes} for and ${counts.no} against: it is adopted.`)).toBeVisible()
    await expect(keep.getByText('“money in the budget”', { exact: false })).toBeVisible()
    await press(keep, 'Adopted')
    await expect(keep.getByText('Adopted', { exact: true }).filter({ visible: true }).first()).toBeVisible()
  })

test('has the roll called where our documents ask for something that no page has words for', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await about(keep, { name: `Asked at the roll ${RUN}`, items: [BENCHES], body: 'executive' })
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  for (let steps = 0; steps < 3; steps += 1) await press(keep, 'Next')
  const says = keep.getByText('Our documents ask for something that this page can’t work out, so this is more than half of those who have a vote. One of our rules asks for something that this page can’t tell it: “money in the budget”.', { exact: false })
  await expect(says).toBeVisible()
  await callRoll(keep)
  await expect(says).toBeVisible()
  await goTo(keep, `/${code}/keep/people`)
  await expect(says).toBeVisible()
  await goTo(keep, `/${code}/keep`)
  await onTo(keep, 'Benches')
})

test('has each answer at the roll whole on a phone, also with text twice as large', async ({ browser }) => {
  const keep = await withLetters(await as(browser, 'ben', PHONE), 32)
  const code = await about(keep, { name: `Large at the roll ${RUN}`, items: [BENCHES] })
  await goTo(keep, `/${code}/keep`)
  await press(keep, 'Open the Meeting')
  for (let steps = 0; steps < 3; steps += 1) await press(keep, 'Next')
  // All at one moment: a page whose letters change goes on moving for a while.
  const placesAt = async (size: number) => {
    await withLetters(keep, size)
    return button(keep, 'Absent').first().locator('..').evaluate((all) => [...all.children].map((one) => one.getBoundingClientRect()).map(({ x, y, width }) => ({ x, y, width })))
  }
  for (const size of [32, 24, 16]) {
    const places = await placesAt(size)
    expect(places).toHaveLength(4)
    for (const { x, width } of places) {
      expect(x, `${size}`).toBeGreaterThanOrEqual(0)
      expect(x + width, `${size}`).toBeLessThanOrEqual(320)
    }
    // Two by two, or one under the other: never three and one.
    const rows = Map.groupBy(places, ({ y }) => Math.round(y))
    expect([4, 2], `${size}`).toContain(rows.size)
    expect(new Set([...rows.values()].map((row) => row.length)).size, `${size}`).toBe(1)
  }
  await fits(keep)
})

test('has every word of a short change to the documents on the screen for as long as it is before the meeting', async ({ browser }) => {
  test.setTimeout(240_000)
  const kinds = Object.entries({ ...SHORT_CHANGES, ...changesAt() })
  for (const [kind, texts] of kinds) {
    const sent = await fetch(`${MOCK_ID}/test/draft?${new URLSearchParams({ name: kind.replaceAll(' ', '-') })}`, { method: 'POST', body: JSON.stringify({ title: `With ${kind}`, texts }) })
    expect(sent.status).toBe(200)
  }
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Short ${RUN}`, items: [BENCHES], changes: kinds.map(([kind]) => `With ${kind}`) })
  const room = await as(browser, 'ana')
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  await press(dan, 'Raise Your Hand')
  await goTo(room, `/${code}/screen`)
  /** All of it is in the window, however large that is, and as large as in the back of the room it has to be. */
  const isThere = async (when: string, titles: string[]) => {
    for (const [width, height] of [[1024, 768], [1280, 720], [1920, 1080]]) {
      await room.setViewportSize({ width, height })
      for (const title of titles) await expect(room.getByText(title), `${when} at ${width}`).toBeInViewport({ ratio: 1 })
      await expect(room.locator('ins, del').last(), `${when} at ${width}`).toBeInViewport({ ratio: 1 })
      const look = () => room.evaluate(() => {
        const { scrollHeight, clientHeight } = document.documentElement
        // One that is as wide has letters as large, however high it is.
        const high = Math.min(innerHeight, (innerWidth * 9) / 16)
        return { below: scrollHeight - clientHeight, part: parseFloat(getComputedStyle(document.querySelector('ins, del')!).fontSize) / high }
      })
      // It looks at itself again once the window is another.
      await expect.poll(async () => (await look()).below, `${when} at ${width}`).toBe(0)
      expect((await look()).part, `${when} at ${width}`).toBeGreaterThan(1 / 32)
    }
  }
  for (const [kind, texts] of kinds) {
    const titles = texts.map(({ title }) => title)
    await putChange(keep, `With ${kind}`)
    await expect(room.getByText('Seconded')).toBeVisible()
    await isThere(`${kind}, seconded,`, titles)
    // It is the same before the page has its script.
    expect(await (await room.request.get(`/${code}/screen`)).text()).toMatch(/<(?:ins|del)/)
    await press(keep, 'Put It to a Vote')
    await expect(room.getByText('We are voting', { exact: true })).toBeVisible()
    await isThere(`${kind}, voted on,`, titles)
    await press(keep, 'Back to the Discussion')
    await keep.getByRole('radio', { name: 'By name' }).click()
    await press(keep, 'Put It to a Vote')
    await expect(room.getByText('Say “yes”, “no”, or “abstain” when your name is called.', { exact: true })).toBeVisible()
    await isThere(`${kind}, by name,`, titles)
    await expect(dan.locator('ins, del').first()).toBeVisible()
    await fits(dan)
    await press(keep, 'Back to the Discussion')
    await press(keep, 'They Withdraw It')
  }
})

test('has what a long change to the documents is about on the screen, and its words once the secretary turns to them', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Pages ${RUN}`, items: [BENCHES], changes: ['Caring for a plot'] })
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live`)
  await onTo(keep, 'Caring for a plot')
  const room = await openScreen(keep)
  await putChange(keep, 'Caring for a plot')
  await expect(room.getByRole('listitem').filter({ hasText: 'Section 5.1: Work days' })).toBeVisible()
  await expect(room.getByText(/^All of it is at /)).toBeVisible()
  await expect(room.locator('ins, del')).toHaveCount(0)
  // On a phone there is all of it.
  await expect(dan.locator('ins').filter({ hasText: 'June 1' })).toBeVisible()
  await expect(dan.locator('ins').filter({ hasText: 'does as many hours' })).toBeVisible()

  await press(keep, 'Put It to a Vote')
  await expect(room.getByText('We are voting', { exact: true })).toBeVisible()
  await press(keep, 'Show the Words, Page by Page')
  await expect(room.getByText('1 of 3')).toBeVisible()
  await expect(room.locator('ins').filter({ hasText: 'June 1' })).toBeVisible()
  await press(keep, 'Page After')
  await expect(room.getByText('2 of 3')).toBeVisible()
  await expect(room.locator('ins').filter({ hasText: 'June 1' })).toHaveCount(0)
  await press(keep, 'Page After')
  await expect(room.getByText('Section 5.1: Work days')).toBeVisible()
  await expect(button(keep, 'Page After')).toBeDisabled()
  await press(keep, 'Take the Words off the Screen')
  await expect(room.locator('ins, del')).toHaveCount(0)
})

test('has two who keep it at once, each with what the other did', async ({ browser }) => {
  const [ben, ana] = [await as(browser, 'ben'), await as(browser, 'ana', PHONE)]
  const code = await begun(ben, { name: `Two ${RUN}`, items: [BENCHES, SEEDS] })
  await goTo(ana, `/${code}/keep`)
  await press(ana, 'It Was Moved')
  await expect(button(ben, 'Somebody Seconds It')).toBeVisible()
  // Both at once: it is seconded once, and one of them is told that there is nothing left to do, or sees it.
  await Promise.all([press(ana, 'Nobody Does'), press(ben, 'Nobody Does')])
  for (const page of [ana, ben]) await expect(button(page, 'Take It Up Again')).toBeVisible()
  await ben.getByLabel('Notes for the minutes').fill('Nobody seconded it.')
  await expect(ben.getByText('Saved', { exact: true })).toBeVisible()
  await ana.reload()
  await typeOn(ana.getByLabel('Notes for the minutes'), ' Ana asks again in May.')
  await expect(ana.getByText('Saved', { exact: true })).toBeVisible()
  await ben.reload()
  await expect(ben.getByLabel('Notes for the minutes')).toHaveValue('Nobody seconded it. Ana asks again in May.')
})

test('keeps every word of the notes while the network is gone', async ({ browser }) => {
  test.setTimeout(90_000)
  const keep = await as(browser, 'ben')
  await begun(keep, { name: `Offline ${RUN}`, items: [BENCHES] })
  const notes = keep.getByLabel('Notes for the minutes')
  await notes.fill('The bench by the pond is broken.')
  await expect(keep.getByText('Saved', { exact: true })).toBeVisible()
  await keep.context().setOffline(true)
  await typeOn(notes, ' Eva has a price for two.')
  await expect(keep.getByText('Not saved yet')).toBeVisible()
  await keep.waitForTimeout(5_000)
  await typeOn(notes, ' Finn can carry them.')
  await expect(keep.getByText('There is no connection just now.')).toBeVisible({ timeout: 20_000 })
  await keep.waitForTimeout(3_000)
  await keep.context().setOffline(false)
  await expect(keep.getByText('Saved', { exact: true })).toBeVisible({ timeout: 15_000 })
  await expect(keep.getByText('There is no connection just now.')).toHaveCount(0, { timeout: 35_000 })
  await keep.reload()
  await expect(notes).toHaveValue('The bench by the pond is broken. Eva has a price for two. Finn can carry them.')

  // The page is closed before they could be saved: the device has them the next time.
  await keep.route('**/*', (route) => (route.request().method() === 'PUT' ? route.abort() : route.continue()))
  await typeOn(notes, ' They are heavy.')
  await expect(keep.getByText('Not saved yet')).toBeVisible()
  await keep.unrouteAll({ behavior: 'wait' })
  await keep.goto(keep.url())
  await expect(notes).toHaveValue(/They are heavy\.$/)
  await expect(keep.getByText('Saved', { exact: true })).toBeVisible()
  await keep.reload()
  await expect(notes).toHaveValue(/They are heavy\.$/)
})

test('says when a press has no answer, keeps the notes meanwhile, and does nothing twice', async ({ browser }) => {
  test.setTimeout(120_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `No answer ${RUN}`, items: [BENCHES] })
  /** Whatever is pressed is held up from here on, on its way there or on its way back. */
  const holdUp = async (page: Page, where: 'there' | 'back') => {
    await page.route('**/*', async (route) => {
      if (route.request().headers()['next-action'] === undefined) return route.continue()
      if (where === 'back') await route.fetch()
    })
  }
  /** The one that was pressed says so, and nothing moves for that. */
  const presses = async (page: Page, name: string) => {
    const [one, pressed] = [button(page, name).first(), page.getByRole('button', { name: new RegExp(`^${name} ?…$`) })]
    await isTaken(one)
    await one.scrollIntoViewIfNeeded()
    const was = await one.boundingBox()
    await one.click()
    await expect(pressed).toBeVisible()
    expect(await pressed.boundingBox()).toEqual(was)
  }
  const loadAgain = async (page: Page) => {
    await expect(page.getByText('This is taking long.')).toBeVisible({ timeout: 20_000 })
    // What is held up is let go with that, so the page is another by then.
    await Promise.all([page.waitForEvent('load'), page.getByRole('link', { name: 'Load the Page Again' }).click()])
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  }

  await holdUp(keep, 'there')
  await presses(keep, 'It Was Moved')
  // What is typed doesn't wait behind that.
  await keep.getByLabel('Notes for the minutes').fill('The bench by the pond is broken.')
  await expect(keep.getByText('Saved', { exact: true })).toBeVisible()
  await loadAgain(keep)
  await expect(keep.getByLabel('Notes for the minutes')).toHaveValue('The bench by the pond is broken.')
  await press(keep, 'It Was Moved')
  // It comes after all: then the page goes on by itself.
  let letGo: () => void = () => {}
  const isLetGo = new Promise<void>((is) => (letGo = is))
  await keep.route('**/*', async (route) => {
    if (route.request().headers()['next-action'] !== undefined) await isLetGo
    await route.continue()
  })
  await presses(keep, 'Somebody Seconds It')
  await expect(keep.getByText('This is taking long.')).toBeVisible({ timeout: 20_000 })
  letGo()
  await expect(button(keep, 'Put It to a Vote')).toBeVisible()
  await expect(keep.getByText('This is taking long.')).toHaveCount(0)
  await keep.unrouteAll({ behavior: 'ignoreErrors' })
  await holdUp(keep, 'there')
  await presses(keep, 'Put It to a Vote')
  await loadAgain(keep)
  await expect(button(keep, 'Put It to a Vote')).toBeVisible()

  // It got there, and nobody heard of it: what they wrote is given back, and once is enough.
  const dan = await as(browser, 'dan', PHONE)
  await goTo(dan, `/${code}/live/motion/main`)
  await dan.getByLabel('What should be done?').fill('the organization thank Eva for the benches.')
  await holdUp(dan, 'back')
  await button(dan, 'Send It to the Secretary').click()
  await expect(keep.getByText('Dan W. has a motion')).toBeVisible()
  await loadAgain(dan)
  await expect(dan.getByLabel('What should be done?')).toHaveValue('the organization thank Eva for the benches.')
  await press(dan, 'Send It to the Secretary')
  await expect(dan.getByText('The secretary has it.')).toBeVisible()
  await expect(button(keep, 'Put It on the Floor')).toHaveCount(1)
})

test('has room on a phone for what somebody types with its keyboard open', async ({ browser }) => {
  const keep = await as(browser, 'ben', { ...PHONE, viewport: { width: 390, height: 844 } })
  await begun(keep, { name: `Keyboard ${RUN}`, items: [BENCHES] })
  const inView = async (what: ReturnType<Page['getByLabel']>) => {
    const [box, foot] = [await what.boundingBox(), await button(keep, 'Next').boundingBox()]
    const height = keep.viewportSize()!.height
    return { isIn: box!.y >= 0 && box!.y < height, isFree: foot!.y >= box!.y + Math.min(box!.height, 40) || foot!.y + foot!.height <= box!.y }
  }
  // Where the keyboard takes from the page, which is the worse of the two ways phones have.
  const notes = keep.getByLabel('Notes for the minutes')
  await notes.focus()
  await keep.setViewportSize({ width: 390, height: 420 })
  await notes.scrollIntoViewIfNeeded()
  await typeOn(notes, 'Two of us would pay for one.')
  await expect.poll(() => inView(notes)).toEqual({ isIn: true, isFree: true })
  await fits(keep)

  await keep.getByRole('link', { name: 'A Motion Was Made' }).click()
  await keep.getByRole('link', { name: 'Buy something', exact: true }).click()
  const amount = keep.getByLabel('How much')
  await amount.focus()
  await expect(amount).toHaveAttribute('inputmode', 'decimal')
  await amount.fill('60')
  await amount.scrollIntoViewIfNeeded()
  await expect.poll(async () => (await amount.boundingBox())!.y).toBeLessThan(420)
  await fits(keep)
  await keep.setViewportSize({ width: 390, height: 844 })
  await press(keep, 'Put It on the Screen')
  await expect(heading(keep)).toContainText('$60')
})

test('is held without JavaScript, by forms and by pages that load themselves again', async ({ browser }) => {
  test.setTimeout(120_000)
  const plan = await as(browser, 'ben')
  const code = await about(plan, { name: `Plain ${RUN}`, items: [BENCHES] })
  const plain = { javaScriptEnabled: false }
  const [keep, dan, room] = [await as(browser, 'ben', { ...plain, ...PHONE }), await as(browser, 'dan', { ...plain, ...PHONE }), await as(browser, 'ana', plain)]
  const pressed = async (page: Page, name: string) => {
    await Promise.all([page.waitForEvent('load'), button(page, name).first().click()])
  }
  await goTo(room, `/${code}/screen`)
  await goTo(keep, `/${code}/keep`)
  await pressed(keep, 'Open the Meeting')
  await goTo(dan, `/${code}/live`)
  await pressed(dan, 'I’m Here')
  await expect(dan.getByText('You said that you are here.')).toBeVisible()
  for (let steps = 0; steps < 3; steps += 1) await pressed(keep, 'Next')
  // Nobody touches the screen.
  await expect(room.getByText('Roll call', { exact: true }).last()).toBeVisible({ timeout: 15_000 })
  // Whoever else is there has a button like that too, in a part that is open without a script.
  while ((await heading(keep).innerText()) !== 'Everybody was called.') await pressed(keep, 'Here')
  for (let steps = 0; steps < 6 && (await heading(keep).innerText()) !== 'Benches'; steps += 1) await pressed(keep, 'Next')
  await keep.getByLabel('Notes for the minutes').fill('Written by hand.')
  await pressed(keep, 'Save the Notes')
  await expect(keep.getByLabel('Notes for the minutes')).toHaveValue('Written by hand.')
  await pressed(keep, 'It Was Moved')
  await pressed(keep, 'Somebody Seconds It')
  await pressed(keep, 'Put It to a Vote')
  await pressed(keep, 'Adopted')
  await expect(room.getByText('Adopted', { exact: true }).first()).toBeVisible({ timeout: 15_000 })
  await fits(keep)
  // A motion from a phone, with a box that nothing is taken from.
  await dan.goto(`/${code}/live/motion/main`)
  await pressed(dan, 'Send It to the Secretary')
  await expect(dan.getByText('Write what should be done.')).toBeVisible()
  await dan.getByLabel('What should be done?').fill('the organization thank Eva for the benches.')
  await pressed(dan, 'Send It to the Secretary')
  await expect(dan.getByText('I move that the organization thank Eva for the benches.')).toBeVisible()
})
