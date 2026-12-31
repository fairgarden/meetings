import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from '@playwright/test'
import { about, begin, begun, BENCHES, choose, choosePlain, end, goTo, heading, noErrors, onTo, press } from './held'
import type { Kept } from './neighbors'
import { MOCK_ID } from './sign-in'
import { as, button, comesFrom, deviceOf, fits, PHONE, RUN, sectionOf, sendNow, withLetters } from './steps'

/** Votes where nobody sees how anybody else votes, and elections: each person with a browser of their own. */

test.describe.configure({ mode: 'parallel' })

noErrors()

/** Whoever isn't at any of these, so that there are five to vote: Ana, Ben, Dan, Eva, and Finn. */
const AWAY = { 'Cleo M.': 'Absent', 'Vera K.': 'Excused' } as const

/** The motion that is before the meeting is voted on by ballot, or the election it is at: say how. */
const openBallot = async (keep: Page, way: string) => {
  const [motion, election] = [button(keep, 'Put It to a Vote'), keep.getByRole('link', { name: /^(?:Vote on It|Vote All the Same)$/ })]
  await expect(motion.or(election).first()).toBeVisible()
  if (await motion.isVisible()) {
    await keep.getByRole('radio', { name: 'By ballot' }).click()
    await press(keep, 'Put It to a Vote')
  } else await election.click()
  await choose(keep, way)
}
/** It is moved, seconded, and voted on by ballot. */
const putByBallot = async (keep: Page, way = OWN) => {
  await press(keep, 'It Was Moved')
  await press(keep, 'Somebody Seconds It')
  await openBallot(keep, way)
}
const OWN = 'Each on their own phone or computer'
const PASSED = 'On one device that goes round'

/** On somebody's own page: go to the ballot, once it is open. */
const toBallot = async (page: Page) => {
  await page.getByRole('link', { name: 'Vote Now' }).click()
  await expect(button(page, 'Cast Your Ballot')).toBeVisible()
}
/** Pick one, and look at it once more. */
const pick = async (page: Page, what: string) => {
  await choose(page, what)
  await press(page, 'Cast Your Ballot')
  await expect(heading(page)).toHaveText('Is this right?')
}
const vote = async (page: Page, what: string) => {
  await toBallot(page)
  await pick(page, what)
  await press(page, 'Yes, Cast It')
  await expect(page.getByText('You have voted.')).toBeVisible()
}
const haveVoted = (page: Page, voted: number, of: number) => expect(page.getByText(`${voted} of ${of} have voted.`, { exact: true })).toBeVisible()
/** Everybody who votes for themselves, on the page they follow the meeting on. */
const follow = async (browser: Browser, code: string, ...who: string[]): Promise<Page[]> =>
  Promise.all(
    who.map(async (one) => {
      const page = await as(browser, one, one === 'dan' || one === 'finn' ? PHONE : {})
      await goTo(page, `/${code}/live`)
      return page
    })
  )
/** A device that nobody has signed in on, let in by the secretary. */
const letIn = async (browser: Browser, keep: Page, code: string, options: BrowserContextOptions = PHONE): Promise<Page> => {
  const device = await deviceOf(browser, options)
  await device.goto(`/${code}/pass`)
  await button(device, 'Use This Device').click()
  await expect(heading(device)).toHaveText('Tell the secretary these digits')
  await keep.getByLabel('Six digits').fill(await digitsOn(device))
  await button(keep, 'Let It In').click()
  await expect(keep.getByText('Hand it to one of these, and press their name.')).toBeVisible()
  return device
}
const digitsOn = async (device: Page) => (await device.locator('main').innerText()).replace(/\D/g, '').slice(0, 6)
/** What the API tells somebody that the screen has. */
const shownTo = async (page: Page, code: string): Promise<Record<string, any>> => (await (await page.request.get(`/api/v1alpha1/meetings/${code}/screen`)).json()).status

test('has a motion voted on by ballot, each on their own device and one of them on the call', async ({ browser }) => {
  test.setTimeout(120_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `By ballot ${RUN}`, items: [BENCHES] }, { ...AWAY, 'Eva S.': 'Online' })
  const [dan, eva, finn, room] = await follow(browser, code, 'dan', 'eva', 'finn', 'ana')
  await room.goto(`/${code}/screen`)
  await putByBallot(keep)
  // On paper somebody on the call has no vote, so that can't be picked.
  await expect(keep.getByRole('radio', { name: 'On paper' })).toBeDisabled()
  await press(keep, 'Open the Ballot')
  await haveVoted(keep, 0, 5)

  await toBallot(dan)
  await expect(heading(dan)).toContainText('buy two benches')
  // Nothing is picked for them, and nothing goes without a pick.
  await expect(dan.getByRole('radio', { checked: true })).toHaveCount(0)
  await press(dan, 'Cast Your Ballot')
  await expect(dan.getByText('Pick one, or leave it blank.')).toBeVisible()
  await pick(dan, 'Yes')
  await press(dan, 'Yes, Cast It')
  await expect(dan.getByText('You have voted.')).toBeVisible()
  await expect(dan.getByRole('link', { name: 'Vote Now' })).toHaveCount(0)
  await haveVoted(keep, 1, 5)
  await expect(room.getByText('1 of 5', { exact: false })).toBeVisible()

  // Back to what they had: it counts nothing again.
  await dan.goBack()
  if (await button(dan, 'Yes, Cast It').isVisible()) {
    await press(dan, 'Yes, Cast It')
    await expect(dan.getByText('You have voted.')).toBeVisible()
  }
  // Going back can still be on its way, and Firefox then opens the page of that.
  await expect(() => dan.goto(`/${code}/live/ballot`)).toPass()
  await expect(dan).toHaveURL(new RegExp(`/${code}/live$`))

  // Somebody looks at it, and goes back to change it.
  await toBallot(eva)
  await pick(eva, 'No')
  await expect(eva.getByRole('listitem').filter({ hasText: 'No' })).toBeVisible()
  await press(eva, 'Change It')
  await expect(eva.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
  await pick(eva, 'Leave it blank')
  await expect(eva.getByText('Nothing: your ballot is blank', { exact: false })).toBeVisible()
  await press(eva, 'Yes, Cast It')
  await expect(eva.getByText('You have voted.')).toBeVisible()

  // Two windows of one person, each with the ballot in it.
  const second = await finn.context().newPage()
  await goTo(second, `/${code}/live/ballot`)
  await pick(second, 'No')
  // This one hasn't heard yet of what is done in the other.
  await second.route('**/api/v1alpha1/meetings/*/screen', (route) => route.abort())
  await vote(finn, 'Yes')
  await press(second, 'Yes, Cast It')
  await expect(second.getByText('You have voted already, and each of us votes once.', { exact: false })).toBeVisible()
  await haveVoted(keep, 3, 5)

  // Whoever keeps the meeting sees who has not, and nobody else does.
  await button(keep, 'Who has not').click()
  await expect(keep.getByRole('listitem').filter({ hasText: 'Ana R.' }).filter({ visible: true })).toBeVisible()
  const said = await shownTo(dan, code)
  expect(said.ballot).toMatchObject({ isOpen: true, voted: 3, of: 5 })
  // How many have, and not who: by name there is only who is here, as it was called.
  const { roll, ...rest } = said
  expect(JSON.stringify(rest)).not.toMatch(/Dan W\.|Eva S\.|Finn L\./)
  for (const one of roll) expect(Object.keys(one).sort()).toEqual(['isCalled', 'name', 'status', 'votes'])

  await press(keep, 'Close the Ballot')
  await expect(button(keep, 'Adopted')).toBeEnabled()
  await expect(button(keep, 'Not Adopted')).toBeDisabled()
  // The room has the count once the chair has said it, and not before.
  await expect(room.getByText('Adopted', { exact: true })).toHaveCount(0)
  const closed = await shownTo(dan, code)
  expect([closed.ballot.isOpen, closed.pile.at(-1).count, closed.pile.at(-1).outcome]).toEqual([false, null, null])
  await press(keep, 'Adopted')
  await expect(room.getByText('Adopted', { exact: true })).toBeVisible()
  await expect(dan.getByText('Adopted', { exact: true }).first()).toBeVisible()
  expect((await shownTo(dan, code)).over.motion.count).toEqual({ for: 2, against: 0, abstained: 1 })
})

test('elects a secretary in the second round, of three who stand', async ({ browser }) => {
  test.setTimeout(150_000)
  const keep = await as(browser, 'ben')
  const name = `Three stand ${RUN}`
  const code = await about(keep, { name, elections: ['secretary'] })
  // Somebody is nominated before the meeting, and says that they would.
  const eva = await as(browser, 'eva')
  await eva.goto(`/${code}`)
  await eva.getByRole('link', { name: 'Secretary' }).first().click()
  await button(eva, 'Nominate somebody').click()
  await eva.getByLabel('Who?').fill('Finn L.')
  await eva.getByLabel('Who?').press('Tab')
  await button(eva, 'Nominate').click()
  await expect(eva.getByRole('heading', { name: 'Finn L.' })).toBeVisible()
  const finn = await as(browser, 'finn', PHONE)
  await finn.goto('/')
  await finn.getByRole('link', { name: new RegExp(name) }).filter({ hasText: 'Secretary' }).or(finn.getByRole('link', { name: new RegExp(name) })).first().click()
  await goTo(finn, new URL(eva.url()).pathname)
  await button(finn, 'I’ll Stand').click()
  await expect(finn.getByText('You stand in this election.')).toBeVisible()
  await fits(finn)

  await begin(keep, code, AWAY, 'Secretary')
  const [dan, ana] = await follow(browser, code, 'dan', 'ana')
  await goTo(finn, `/${code}/live`)
  await goTo(eva, `/${code}/live`)
  const room = await ana.context().newPage()
  await room.goto(`/${code}/screen`)
  await press(keep, 'Ask for Nominations')
  await press(dan, 'I’ll Stand')
  await expect(dan.getByText('You stand in this election: Secretary.')).toBeVisible()
  await ana.getByRole('link', { name: 'Nominate Somebody' }).click()
  await ana.getByLabel('Who should it be?').fill('Eva S.')
  await ana.getByLabel('Who should it be?').press('Tab')
  await button(ana, 'Nominate Them').click()
  await expect(ana).toHaveURL(new RegExp(`/${code}/live$`))
  await press(eva, 'I’ll Stand')
  for (const one of ['Finn L.', 'Dan W.', 'Eva S.']) await expect(room.getByText(one, { exact: false }).first()).toBeVisible()
  await press(keep, 'Nominations Are Closed')

  const own = await keep.context().newPage()
  await goTo(own, `/${code}/live`)
  await openBallot(keep, OWN)
  await press(keep, 'Open the Ballot')
  for (const [page, whom] of [[ana, 'Dan W.'], [own, 'Dan W.'], [dan, 'Eva S.'], [eva, 'Eva S.'], [finn, 'Finn L.']] as const) await vote(page, whom)
  await expect(keep.getByText('Everybody has voted.')).toBeVisible()
  await press(keep, 'Close the Ballot')
  await expect(keep.getByText('It takes 3 of 5 votes')).toBeVisible()
  await expect(keep.getByText('It is a tie.')).toBeVisible()
  await press(keep, 'Say That You Vote Again')
  await expect(room.getByText('Nobody is elected yet').first()).toBeVisible()
  await expect(room.getByText('It takes 3 of 5 votes.', { exact: false })).toBeVisible()

  // Again, with everybody still on it.
  await openBallot(keep, OWN)
  await press(keep, 'Open the Ballot')
  await expect(keep.getByText('Ballot 2', { exact: true })).toBeVisible()
  await toBallot(dan)
  await expect(dan.getByRole('radio')).toHaveCount(5)
  await goTo(dan, `/${code}/live`)
  for (const [page, whom] of [[ana, 'Dan W.'], [own, 'Dan W.'], [finn, 'Dan W.'], [eva, 'Eva S.'], [dan, 'Eva S.']] as const) await vote(page, whom)
  await press(keep, 'Close the Ballot')
  await press(keep, 'Say Who Is Elected')
  for (const page of [room, dan, finn]) await expect(page.getByText('Dan W. is elected', { exact: false }).first()).toBeVisible()
  // The chair said it too early: it can be said again.
  await button(keep, 'Undo: who was elected').click()
  await expect(button(keep, 'Say Who Is Elected')).toBeVisible()
  await press(keep, 'Say Who Is Elected')
  await expect(room.getByText('Dan W. is elected', { exact: false }).first()).toBeVisible()
})

test('holds no election for what is filled by now, unless the meeting wants to all the same', async ({ browser }) => {
  test.setTimeout(150_000)
  const [keep, dan, finn] = await Promise.all([as(browser, 'ben'), as(browser, 'dan', PHONE), as(browser, 'finn')])
  // Who was elected there turns out only once it is over.
  const before = await begin(keep, await about(keep, { name: `Left open ${RUN}`, elections: ['treasurer'] }), AWAY, 'Treasurer')
  await press(keep, 'Ask for Nominations')
  await goTo(dan, `/${before}/live`)
  await press(dan, 'I’ll Stand')
  await expect(keep.getByRole('heading', { name: 'Dan W.' })).toBeVisible()
  await press(keep, 'Nominations Are Closed')
  await press(keep, 'Declare Them Elected')
  await end(keep)

  const code = await about(keep, { name: `Filled by now ${RUN}`, elections: ['treasurer'] })
  await goTo(finn, new URL(keep.url()).pathname)
  await button(finn, 'I’ll Stand').click()
  await expect(finn.getByText('You stand in this election.')).toBeVisible()
  await comesFrom(code, before)
  await goTo(dan, new URL(keep.url()).pathname)
  await expect(dan.getByText('This is filled by now: Dan W. was elected on', { exact: false })).toBeVisible()
  await expect(button(dan, 'I’ll Stand')).toHaveCount(0)

  await begin(keep, code, AWAY, 'Treasurer')
  const room = await finn.context().newPage()
  await goTo(room, `/${code}/screen`)
  await goTo(dan, `/${code}/live`)
  await expect(keep.getByText('This is filled by now: Dan W. was elected on', { exact: false }).filter({ visible: true })).toHaveCount(1)
  await expect(keep.getByText('Say aloud:')).toHaveCount(0)
  await expect(button(keep, 'Ask for Nominations')).toBeHidden()
  // The one button that stands out is the way on.
  const own = async (name: string) => button(keep, name).evaluate((it) => getComputedStyle(it).backgroundColor)
  expect(await own('Next')).not.toBe(await own('Back'))
  for (const page of [room, dan]) await expect(page.getByText('This is filled by now: Dan W. was elected on', { exact: false }).first()).toBeVisible()
  for (const page of [room, dan]) for (const words of ['We elect one person.', 'Finn L.']) await expect(page.getByText(words, { exact: false })).toHaveCount(0)
  await expect(button(dan, 'I’ll Stand')).toHaveCount(0)
  await expect(dan.getByRole('link', { name: 'Nominate Somebody' })).toHaveCount(0)
  await fits(dan)

  await keep.getByText('Hold the election all the same').first().click()
  await press(keep, 'Ask for Nominations')
  await expect(button(dan, 'I’ll Stand')).toBeVisible()
  await expect(room.getByText('Finn L.')).toBeVisible()
  expect(await own('Next')).toBe(await own('Back'))
  await button(keep, 'Undo: the change to who stands').click()
  await expect(button(dan, 'I’ll Stand')).toHaveCount(0)

  // As the meeting ends it is among what nothing was decided about, and there is no guessing why.
  await onTo(keep, 'Adjourn')
  await expect(keep.getByRole('listitem').filter({ hasText: 'Election of the Treasurer' }).getByText(/^Filled by now/)).toBeVisible()
  await button(keep, 'Let It Go: Election of the Treasurer').click()
  await press(keep, 'End the Meeting')
})

test('has one device go round, on which each has their own turn', async ({ browser }) => {
  test.setTimeout(150_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Goes round ${RUN}`, items: [BENCHES] }, { ...AWAY, 'Eva S.': 'Online' })
  const [dan, eva] = await follow(browser, code, 'dan', 'eva')
  await putByBallot(keep, PASSED)
  await press(keep, 'Open the Ballot')
  // Neither the one that the meeting is held from, nor one that nobody let in.
  await goTo(await keep.context().newPage(), `/${code}/pass`)
  await expect(keep.context().pages().at(-1)!.getByText('The meeting is held from this device.', { exact: false })).toBeVisible()
  await keep.getByLabel('Six digits').fill('000000')
  await button(keep, 'Let It In').click()
  await expect(keep.getByText('No device shows those.', { exact: false })).toBeVisible()
  const device = await letIn(browser, keep, code)
  await expect(heading(device)).toHaveText('Ready')
  await expect(dan.getByText('The secretary is passing a device around the room.', { exact: false })).toBeVisible()
  await expect(dan.getByRole('link', { name: 'Vote Now' })).toHaveCount(0)
  // Whoever is on the call votes on their own, and is not among those it is handed to.
  await expect(button(keep, 'Eva S.')).toHaveCount(0)
  await vote(eva, 'No')

  // Handed to the wrong one.
  await press(keep, 'Dan W.')
  await expect(heading(device)).toHaveText('Dan W., it is your turn')
  await press(device, 'That’s Not Me')
  await expect(heading(device)).toHaveText('Hand it back to the secretary')
  await expect(keep.getByText('They said it was not them.')).toBeVisible()

  await press(keep, 'Finn L.')
  await press(device, 'That’s Me')
  await expect(keep.getByText('Finn L. has it, and is voting.')).toBeVisible()
  await expect(button(device, 'Cast Your Ballot')).toBeVisible()
  const second = await device.context().newPage()
  await goTo(second, `/${code}/pass`)
  await pick(second, 'No')
  await pick(device, 'Yes')
  await fits(device)
  await press(device, 'Yes, Cast It')
  await expect(heading(device)).toHaveText('Thank you')
  await expect(device.getByRole('radio')).toHaveCount(0)
  await second.bringToFront()
  await expect(async () => {
    if (await button(second, 'Yes, Cast It').isVisible()) await button(second, 'Yes, Cast It').click()
    await expect(heading(second)).toHaveText('Thank you', { timeout: 1_000 })
  }).toPass()
  await haveVoted(keep, 2, 5)
  // Nothing of it comes back with the button for that.
  await device.reload()
  await device.goBack().catch(() => undefined)
  // Going back can still be on its way.
  await expect(() => goTo(device, `/${code}/pass`)).toPass()
  await expect(device.getByText('Benches')).toHaveCount(0)
  await expect(button(device, 'Cast Your Ballot')).toHaveCount(0)

  await press(keep, 'Dan W.')
  await press(device, 'That’s Me')
  await expect(button(device, 'Cast Your Ballot')).toBeVisible()
  await expect(device.getByRole('radio', { checked: true })).toHaveCount(0)
  // It is taken back before they have voted, and given to them again.
  await press(keep, 'Take the Turn Back')
  await expect(button(device, 'Cast Your Ballot')).toHaveCount(0)
  await press(keep, 'Dan W.')
  await press(device, 'That’s Me')
  await pick(device, 'Yes')
  // Long enough that their own phone has what came before their vote.
  await dan.waitForTimeout(4_000)
  await press(device, 'Yes, Cast It')
  await haveVoted(keep, 3, 5)
  await expect(dan.getByText('You have voted.')).toBeVisible()
  await press(keep, 'Close the Ballot')
  await press(keep, 'Adopted')
  await expect(heading(device)).toHaveText(/^(?:Nobody needs this device just now|Voting device)$/)
})

test('has a ballot on paper counted, and saves no count that doesn’t add up', async ({ browser }) => {
  test.setTimeout(90_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `On paper ${RUN}`, items: [BENCHES] }, AWAY)
  const [dan] = await follow(browser, code, 'dan')
  await putByBallot(keep, 'On paper')
  await press(keep, 'Open the Ballot')
  await expect(keep.getByText('Write two names.')).toBeVisible()
  await expect(keep.getByRole('radio', { name: 'On paper' })).toBeChecked()
  for (const [label, name] of [['One', 'Dan W.'], ['The other', 'Eva S.']] as const) {
    await keep.getByLabel(label, { exact: true }).fill(name)
    await keep.getByLabel(label, { exact: true }).press('Tab')
  }
  await press(keep, 'Open the Ballot')
  await expect(dan.getByText('You vote on paper.', { exact: false })).toBeVisible()

  const address = await keep.getByRole('link', { name: 'Print the Ballots' }).getAttribute('href')
  const printed = await keep.request.get(address!)
  expect([printed.status(), printed.headers()['content-type'], printed.headers()['cache-control']]).toEqual([200, 'application/pdf', 'private, no-store'])
  expect((await dan.request.get(address!)).status()).toBe(404)

  const count = async (numbers: Record<string, string>) => {
    for (const [label, many] of Object.entries(numbers)) await keep.getByLabel(new RegExp(`^${label}(?: \\(optional\\))?$`)).first().fill(many)
    await press(keep, 'That Is the Count')
  }
  await count({ 'Slips in all': '5', Yes: '3', No: '1' })
  await expect(keep.getByText('That is fewer votes than slips.', { exact: false })).toBeVisible()
  await expect(keep.getByLabel('Slips in all')).toHaveValue('5')
  await count({ Yes: '4', No: '2' })
  await expect(keep.getByText('That is more votes than those slips can have on them.', { exact: false })).toBeVisible()
  await count({ Yes: '2', No: '2', Blank: '1' })
  await expect(button(keep, 'Not Adopted')).toBeEnabled()
  await expect(button(keep, 'Adopted')).toBeDisabled()
  // One of them was read wrong.
  await button(keep, 'Correct the Count').click()
  await count({ Yes: '3', No: '1' })
  await expect(button(keep, 'Adopted')).toBeEnabled()
  await press(keep, 'Adopted')
  await expect(dan.getByText('Adopted', { exact: true }).first()).toBeVisible()
})

/** What the id service was told of an election at a meeting. */
const toldOf = async (name: string): Promise<Record<string, any>[]> => ((await (await fetch(`${MOCK_ID}/test/kept`)).json()) as Kept[]).flatMap(({ path, body }) => (path === 'electionresults' && body?.spec.meeting.name.includes(name) ? [body.spec] : []))

test('elects two directors at once, with a ballot from home, and tells who they are once somebody has looked it over', async ({ browser }) => {
  test.setTimeout(180_000)
  const keep = await as(browser, 'ben')
  const name = `Two at once ${RUN}`
  const code = await about(keep, { name, elections: ['director'] })
  const [eva, finn, dan] = [await as(browser, 'eva', PHONE), await as(browser, 'finn', PHONE), await as(browser, 'dan')]
  await keep.goto(`/${code}`)
  await keep.getByRole('link', { name: 'Director' }).first().click()
  await expect(keep).toHaveURL(/\/items\//)
  const item = new URL(keep.url()).pathname
  for (const page of [eva, finn, dan]) {
    await goTo(page, item)
    await button(page, 'I’ll Stand').click()
    await expect(page.getByText('You stand in this election.')).toBeVisible()
  }
  // Not before everybody has the notice.
  await expect(eva.getByRole('link', { name: 'Vote from Home' })).toHaveCount(0)
  await keep.goto(`/${code}/notice`)
  await sendNow(keep)
  const sure = button(keep.getByRole('alertdialog'), 'Send the Notice')
  await sure.click()
  await expect(keep.getByRole('heading', { level: 1, name: 'The notice', exact: true })).toBeVisible()
  await goTo(eva, item)

  const send = async (page: Page, ...whom: string[]) => {
    await goTo(page, item)
    await page.getByRole('link', { name: /^(?:Vote from Home|Change It)$/ }).click()
    for (const one of whom) await page.getByRole('checkbox', { name: one }).check()
    await fits(page)
    await press(page, 'Cast Your Ballot')
    await expect(heading(page)).toHaveText('Is this right?')
    // Whoever counts slips could tell, so nothing here says that nobody can.
    await expect(page.getByText('the people who count the paper could work out how you voted.', { exact: false })).toBeVisible()
    await expect(page.getByText('Nobody sees how you vote.', { exact: false })).toHaveCount(0)
    await press(page, 'Yes, Send It')
    await expect(page.getByText('Your ballot is sent.')).toBeVisible()
  }
  await send(eva, 'Finn L.')
  // They see that they sent one, and never what; they can send another in its place.
  expect((await eva.request.get(`${item}/ballot`)).headers()['cache-control']).toContain('no-store')
  await send(eva, 'Eva S.', 'Finn L.')
  await send(finn, 'Dan W.', 'Finn L.')
  await button(finn, 'Take It Back').click()
  await expect(finn.getByRole('link', { name: 'Vote from Home' })).toBeVisible()
  await send(finn, 'Dan W.', 'Finn L.')

  // One of them comes, and the other doesn't.
  await begin(keep, code, { ...AWAY, 'Eva S.': 'Absent' }, 'Director')
  await press(keep, 'Ask for Nominations')
  await press(keep, 'Nominations Are Closed')
  await openBallot(keep, OWN)
  await expect(keep.getByText('Somebody voted from home.', { exact: false }).first()).toBeVisible()
  await expect(keep.getByRole('radio', { name: 'By raised hands' })).toBeDisabled()
  await press(keep, 'Open the Ballot')
  await expect(keep.getByText('What was sent from home is counted with the rest.', { exact: false })).toBeVisible()
  await expect(keep.getByText('That was thrown away unopened, and they vote here.', { exact: false })).toBeVisible()
  // How many it was is not said.
  await haveVoted(keep, 0, 4)
  await goTo(eva, item)
  await expect(eva.getByRole('link', { name: /^(?:Vote from Home|Change It)$/ })).toHaveCount(0)

  for (const page of [finn, dan]) {
    await goTo(page, `/${code}/live`)
    await toBallot(page)
    for (const one of ['Eva S.', 'Finn L.']) await page.getByRole('checkbox', { name: one }).check()
    if (page === finn) {
      // Three for two seats.
      await page.getByRole('checkbox', { name: 'Dan W.' }).check()
      await press(page, 'Cast Your Ballot')
      await expect(page.getByText('That is more names than there are seats.', { exact: false })).toBeVisible()
      await page.getByRole('checkbox', { name: 'Dan W.' }).uncheck()
    }
    await press(page, 'Cast Your Ballot')
    await press(page, 'Yes, Cast It')
    await expect(page.getByText('You have voted.')).toBeVisible()
  }
  await press(keep, 'Close the Ballot')
  await press(keep, 'Say Who Is Elected')
  await expect(dan.getByText('Eva S. and Finn L. are elected', { exact: false }).first()).toBeVisible()
  // One of them wasn't there, and had said before that they would.
  await expect(button(keep, 'They Take It')).toHaveCount(0)

  while (!(await button(keep, 'End the Meeting').isVisible())) await press(keep, 'Next')
  await press(keep, 'End the Meeting')
  await expect(keep.getByRole('heading', { name: 'Who does what from now on' })).toBeVisible()
  const told = sectionOf(keep, 'Who does what from now on')
  await expect(told.getByText('Eva S.', { exact: false }).first()).toBeVisible()
  expect(await toldOf(name)).toEqual([])
  await press(keep, 'Tell the Other Apps')
  await expect.poll(async () => (await toldOf(name)).length, { timeout: 20_000 }).toBe(1)
  const [{ position, takesOffice, leavesOffice, ...rest }] = await toldOf(name)
  expect(position.title).toBe('Director')
  expect(takesOffice.map(({ account }: { account: string }) => account).sort()).toEqual(['eva', 'finn'])
  expect(leavesOffice).toEqual([])
  // Not how many voted, and not who else stood.
  expect(JSON.stringify(rest)).not.toMatch(/dan|vote|ballot/i)
  await expect(async () => {
    await keep.reload()
    await expect(told.getByText(/^Told on /)).toBeVisible({ timeout: 1_000 })
  }).toPass()
})

for (const isPlain of [false, true])
  test(`tells whoever has not voted as it is closed that they can ask the chair, ${isPlain ? 'without' : 'with'} scripts`, async ({ browser }) => {
    test.setTimeout(150_000)
    const keep = await as(browser, 'ben')
    const code = await begun(keep, { name: `Closed before, ${isPlain ? 'plain' : 'by script'} ${RUN}`, items: [BENCHES] }, AWAY)
    const its = { ...PHONE, javaScriptEnabled: !isPlain }
    const [dan, eva, finn] = [await as(browser, 'dan', its), await as(browser, 'eva', its), await as(browser, 'finn', its)]
    const room = await as(browser, 'ana')
    await room.goto(`/${code}/screen`)
    /** Pressed, and what comes of it. */
    const does = async (page: Page, name: string) => {
      if (isPlain) await Promise.all([page.waitForEvent('load'), button(page, name).first().click()])
      else await press(page, name)
    }
    const picks = async (page: Page) => {
      await goTo(page, `/${code}/live`)
      await page.getByRole('link', { name: 'Vote Now' }).click()
      await (isPlain ? choosePlain : choose)(page, 'Yes')
      await does(page, 'Cast Your Ballot')
      await expect(heading(page)).toHaveText('Is this right?')
    }
    await putByBallot(keep)
    await press(keep, 'Open the Ballot')
    await picks(eva)
    await does(eva, 'Yes, Cast It')
    await picks(dan)
    // Finn would rather not vote, and only follows it.
    await goTo(finn, `/${code}/live`)
    await expect(finn.getByRole('link', { name: 'Vote Now' })).toBeVisible()

    await press(keep, 'Close the Ballot')
    // It is closed as Dan presses, a moment too late.
    await does(dan, 'Yes, Cast It')
    const LATE = 'The ballot closed before you voted. If you still want to vote, ask the chair now.'
    for (const page of [dan, finn]) {
      await expect(page.getByText(LATE)).toBeVisible({ timeout: 20_000 })
      await page.reload()
      await expect(page.getByText(LATE)).toBeVisible()
      await expect(page.getByText('You have voted.')).toHaveCount(0)
      await fits(page)
    }
    await goTo(eva, `/${code}/live`)
    await expect(eva.getByText('You have voted.')).toBeVisible()
    await expect(eva.getByText(LATE)).toHaveCount(0)
    // Nobody else is told who that is.
    expect(await room.locator('main').innerText()).not.toMatch(/Dan W\.|Finn L\.|before you voted/)
    expect(JSON.stringify((({ roll: _, ...rest }) => rest)(await shownTo(finn, code)))).not.toMatch(/Dan W\.|Finn L\./)

    // Once the chair has said what came of it, nobody knows any more who voted: everybody reads the same, until the next item.
    await press(keep, 'Adopted')
    const SINCE = 'If the last ballot closed before you voted, tell the chair now.'
    for (const page of [dan, finn, eva]) {
      await goTo(page, `/${code}/live`)
      await expect(page.getByText(SINCE)).toBeVisible()
      await expect(page.getByText(LATE)).toHaveCount(0)
      await fits(page)
    }
  })

test('can be voted in without JavaScript, on one’s own device and on the one that goes round', async ({ browser }) => {
  test.setTimeout(150_000)
  const plan = await as(browser, 'ben')
  const code = await begun(plan, { name: `Plain ballot ${RUN}`, items: [BENCHES], elections: ['treasurer'] }, AWAY)
  const plain = { javaScriptEnabled: false }
  const [keep, dan] = [await as(browser, 'ben', { ...plain, ...PHONE }), await as(browser, 'dan', { ...plain, ...PHONE })]
  const pressed = async (page: Page, name: string) => {
    await Promise.all([page.waitForEvent('load'), button(page, name).first().click()])
  }
  await goTo(keep, `/${code}/keep`)
  await pressed(keep, 'It Was Moved')
  await pressed(keep, 'Somebody Seconds It')
  await choosePlain(keep, 'By ballot')
  await pressed(keep, 'Put It to a Vote')
  await choosePlain(keep, OWN)
  await pressed(keep, 'Open the Ballot')
  await haveVoted(keep, 0, 5)
  await fits(keep)

  await goTo(dan, `/${code}/live`)
  await dan.getByRole('link', { name: 'Vote Now' }).click()
  await pressed(dan, 'Cast Your Ballot')
  await expect(dan.getByText('Pick one, or leave it blank.')).toBeVisible()
  await choosePlain(dan, 'No')
  await pressed(dan, 'Cast Your Ballot')
  await expect(heading(dan)).toHaveText('Is this right?')
  await fits(dan)
  // What they picked is not in the address, where the browser would keep it.
  expect(new URL(dan.url()).search).toBe('')
  await pressed(dan, 'Yes, Cast It')
  await expect(dan.getByText('You have voted.')).toBeVisible()
  await pressed(keep, 'Close the Ballot')
  await pressed(keep, 'Not Adopted')

  for (let steps = 0; steps < 20 && !(await heading(keep).innerText()).includes('Treasurer'); steps += 1) await pressed(keep, 'Next')
  await pressed(keep, 'Ask for Nominations')
  for (const one of ['Cleo M.', 'Finn L.']) {
    await keep.getByLabel('Who is nominated').fill(one)
    await pressed(keep, 'Write It Down')
  }
  await pressed(keep, 'Nominations Are Closed')
  await keep.getByRole('link', { name: 'Vote on It' }).click()
  await choosePlain(keep, PASSED)
  await pressed(keep, 'Open the Ballot')
  const device = await deviceOf(browser, { ...plain, ...PHONE })
  await device.goto(`/${code}/pass`)
  await pressed(device, 'Use This Device')
  await keep.getByLabel('Six digits').fill(await digitsOn(device))
  await pressed(keep, 'Let It In')
  await pressed(keep, 'Dan W.')
  // It loads itself again until it is somebody's turn.
  await expect(heading(device)).toHaveText('Dan W., it is your turn', { timeout: 15_000 })
  await pressed(device, 'That’s Me')
  await choosePlain(device, 'Somebody else')
  await device.getByLabel('Their name').fill('Eva S.')
  // Nothing loads itself again while somebody fills it in.
  await device.waitForTimeout(6_000)
  await expect(device.getByLabel('Their name')).toHaveValue('Eva S.')
  await pressed(device, 'Cast Your Ballot')
  await expect(device.getByRole('listitem').filter({ hasText: 'Eva S.' })).toBeVisible()
  await pressed(device, 'Yes, Cast It')
  await expect(heading(device)).toHaveText('Thank you')
  await fits(device)
  // That page has fields that somebody may be filling in, so it is as it was until it is opened again.
  await goTo(keep, `/${code}/keep`)
  await expect(keep.getByText('They have voted. Take it back.')).toBeVisible()
})

/** Go on with the tab key until something has the focus, as somebody without a mouse does. */
const tabTo = async (page: Page, what: Locator) => {
  for (let steps = 0; steps < 40; steps += 1) {
    if (await what.evaluate((node) => node === document.activeElement)) return
    await page.keyboard.press('Tab')
  }
  await expect(what).toBeFocused()
}

test('can be voted in with a keyboard alone, and says what happens to whoever hears the page', async ({ browser }) => {
  test.setTimeout(90_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `By keys ${RUN}`, items: [BENCHES] }, AWAY)
  const [ana] = await follow(browser, code, 'ana')
  await putByBallot(keep)
  await press(keep, 'Open the Ballot')
  await expect(keep.getByRole('status').filter({ hasText: '0 of 5 have voted.' })).toBeVisible()

  const way = ana.getByRole('link', { name: 'Vote Now' })
  await expect(way).toBeVisible()
  await tabTo(ana, way)
  await ana.keyboard.press('Enter')
  const one = ana.getByRole('radiogroup', { name: 'Pick one' }).or(ana.getByRole('group', { name: 'Pick one' })).first()
  await expect(one).toBeVisible()
  await expect(one).toHaveAccessibleDescription(/Nobody sees how you vote\./)
  await tabTo(ana, ana.getByRole('radio', { name: 'Yes' }))
  // What is wrong is said beside what it is about.
  await tabTo(ana, button(ana, 'Cast Your Ballot'))
  await ana.keyboard.press('Enter')
  await expect(ana.getByRole('alert').filter({ hasText: 'Pick one, or leave it blank.' })).toBeVisible()
  await tabTo(ana, ana.getByRole('radio', { name: 'Yes' }))
  await ana.keyboard.press('ArrowDown')
  await expect(ana.getByRole('radio', { name: 'No', exact: true })).toBeChecked()
  await tabTo(ana, button(ana, 'Cast Your Ballot'))
  await ana.keyboard.press('Enter')
  // The page is another one now, and starts from its heading.
  await expect(heading(ana)).toHaveText('Is this right?')
  await expect(heading(ana)).toBeFocused()
  await tabTo(ana, button(ana, 'Yes, Cast It'))
  await ana.keyboard.press('Enter')
  await expect(ana.getByText('You have voted.')).toBeVisible()
  await haveVoted(keep, 1, 5)

  await tabTo(keep, button(keep, 'Close the Ballot'))
  await keep.keyboard.press('Enter')
  await expect(button(keep, 'Not Adopted')).toBeEnabled()
})

test('fits on the narrowest phone, with text twice as large', async ({ browser }) => {
  test.setTimeout(120_000)
  const large = (page: Page): Promise<Page> => withLetters(page, 32)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Large ${RUN}`, items: [BENCHES], elections: ['director'] }, AWAY)
  const [dan] = await follow(browser, code, 'dan')
  const phone = await large(await as(browser, 'ben', PHONE))
  await large(dan)
  const isFine = async (page: Page, what: string) => {
    await fits(page, what)
    // Nothing is cut off, or lies on something else that can be pressed.
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main button, main a, main label')].flatMap((node) => {
        const { width, height, left, right } = node.getBoundingClientRect()
        return width > 0 && height > 0 && (left < -1 || right > innerWidth + 1) ? [node.innerText] : []
      })
    )
    expect(hidden, what).toEqual([])
  }
  await putByBallot(keep)
  await goTo(phone, `/${code}/keep/ballot`)
  await isFine(phone, 'how it is held')
  await press(keep, 'Open the Ballot')
  await goTo(phone, `/${code}/keep`)
  await isFine(phone, 'while it is open')
  await toBallot(dan)
  await isFine(dan, 'the ballot')
  await pick(dan, 'Yes')
  await isFine(dan, 'the look-over')
  await press(dan, 'Yes, Cast It')
  await isFine(dan, 'voted')
  await press(keep, 'Close the Ballot')
  await phone.reload()
  await isFine(phone, 'the count')
  await press(keep, 'Adopted')
  await onTo(keep, 'Director')
  await press(keep, 'Ask for Nominations')
  await press(dan, 'I’ll Stand')
  await isFine(dan, 'nominations')
  await phone.reload()
  await isFine(phone, 'who stands')
  await press(keep, 'Nominations Are Closed')
  await openBallot(keep, PASSED)
  await press(keep, 'Open the Ballot')
  const device = await letIn(browser, keep, code)
  await large(device)
  await isFine(device, 'ready')
  await press(keep, 'Finn L.')
  await expect(heading(device)).toHaveText('Finn L., it is your turn')
  await isFine(device, 'whose turn it is')
  await press(device, 'That’s Me')
  await expect(button(device, 'Cast Your Ballot')).toBeVisible()
  await isFine(device, 'two seats')
  await phone.reload()
  await isFine(phone, 'the device')
})

test('keeps nothing of a ballot in the browser', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Nothing kept ${RUN}`, items: [BENCHES] }, AWAY)
  const [dan] = await follow(browser, code, 'dan')
  await putByBallot(keep)
  await press(keep, 'Open the Ballot')
  for (const path of [`/${code}/live/ballot`, `/${code}/pass`]) {
    const said = await dan.request.get(path)
    expect([path, said.status(), said.headers()['cache-control']]).toEqual([path, 200, expect.stringContaining('no-store')])
  }
  await vote(dan, 'No')
  const kept = await dan.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, history.state, location.href]))
  expect(kept).not.toMatch(/"picks"|"no"|pick=/)
})
