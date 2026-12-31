import { expect, test, type Page } from '@playwright/test'
import { begin, end, goTo, heading, noErrors, onTo, openScreen, press } from './held'
import type { Kept } from './neighbors'
import { MOCK_ID } from './sign-in'
import { add, as, button, fits, minutesLater, PHONE, RUN, schedule, sendNow, title } from './steps'

/** What the members send to a committee, on its agenda and back; and what they have only once a committee has approved it. */

test.describe.configure({ mode: 'parallel' })

noErrors()

/** Until something is there that is done by itself, a while after what was pressed. */
const inTime = (check: () => Promise<void>) => expect(check).toPass({ timeout: 75_000 })
/** Whom an email went to that is about something, by its subject. */
const emailed = async (what: string) => ((await (await fetch(`${MOCK_ID}/test/kept`)).json()) as Kept[]).flatMap(({ path, body }) => (path === 'deliveries' && String(body?.spec.subject).includes(what) ? [String(body!.spec.recipient.account)] : [])).sort()
/** What a page has of something: more than one of it is there where a picture of the screen is beside it. */
const says = (page: Page, words: string | RegExp) => page.getByText(words).filter({ visible: true }).first()

test('a motion and some work go from the members to a committee, and come back with what it says of them', async ({ browser }) => {
  test.setTimeout(400_000)
  const [ben, dan, finn] = [await as(browser, 'ben'), await as(browser, 'dan'), await as(browser, 'finn', PHONE)]
  const [hoses, leaves] = [`Hoses ${RUN}`, `raking the leaves ${RUN}`]
  // Two of the members' and one of the committee's, all of them soon, so that no other test has one between.
  const first = await schedule(ben, { name: `Sends it on ${RUN}`, minutes: 5 })
  const second = await schedule(ben, { name: `Has it back ${RUN}`, minutes: 6 })
  const theirs = await schedule(dan, { name: `Tools tonight ${RUN}`, body: 'committee:tool', minutes: 15 })
  await add(ben, first, hoses, 'the organization buy three hoses, for up to $90.')
  // Whatever there is for others is in the same item.
  for (const [committee, what, called] of [['Tool Committee', leaves, 'Work for the Tool Committee'], ['Compost Committee', 'turning the piles', 'Work for the committees']] as const) {
    await goTo(ben, `/${first}/add/work`)
    await ben.getByRole('radio', { name: committee }).click()
    await ben.getByLabel('What is to be done?').first().fill(what)
    await button(ben, 'Add to the Agenda').click()
    await title(ben, called)
  }
  await fits(ben)
  // Whose each of it is stands over it as a heading, under what the heading over that says.
  for (const [path, level] of [[`/${first}`, 3], ['/year', 4]] as const) {
    await goTo(ben, path)
    const its = ben.getByRole('listitem').filter({ has: ben.getByRole('link', { name: path === '/year' ? `Sends it on ${RUN}` : 'Work for the committees', exact: true }) })
    await expect(its.getByRole('heading', { name: 'Work for the committees', level })).toBeVisible()
    for (const name of ['Tool Committee', 'Compost Committee']) await expect(its.getByRole('heading', { name, level: level + 1 })).toBeVisible()
    await fits(ben)
  }

  await begin(ben, first, {}, hoses)
  // The button that was pressed is gone each time: whoever hears the page goes on from what it says now.
  await press(ben, 'It Was Moved')
  await expect(heading(ben)).toBeFocused()
  await press(ben, 'Somebody Seconds It')
  await expect(heading(ben)).toBeFocused()
  await goTo(ben, `/${first}/keep/motion/refer`)
  await ben.getByRole('radio', { name: 'Tool Committee' }).click()
  await ben.getByLabel('What it should do').fill('look at this, and at what others pay.')
  await press(ben, 'Put It on the Screen')
  await press(ben, 'Somebody Seconds It')
  // Theirs is on the same day, and later than the next of the members': it can report at the one after that, or is left as it is.
  await expect(says(ben, /^The Tool Committee doesn’t meet before /)).toBeVisible()
  await expect(ben.getByRole('button', { name: /^Report on / }).first()).toBeVisible()
  await press(ben, 'Put It to a Vote')
  await expect(heading(ben)).toBeFocused()
  await press(ben, 'Adopted')
  await expect(says(ben, 'Sent to the Tool Committee')).toBeVisible()
  await expect(heading(ben)).toBeFocused()
  // One question of the chair's for all of the work there is.
  await onTo(ben, 'Work for the committees')
  const room = await openScreen(ben)
  await expect(room.getByText(leaves, { exact: false })).toBeVisible()
  await fits(room)
  // Somebody has a question about one of them, which is a motion of its own then: the other goes all the same.
  await button(ben, 'Somebody Objects').click()
  // With nothing picked it says so over the boxes, and at the first of them.
  await press(ben, 'Take It Out and Vote on It Next')
  await expect(ben.getByText('Pick what they object to, or vote on all of it.', { exact: true })).toBeVisible()
  await expect(ben.getByRole('checkbox').first()).toBeFocused()
  await expect(ben.getByRole('checkbox').first()).toHaveAccessibleDescription(/Pick what they object to/)
  const piles = ben.getByRole('checkbox', { name: /^Turning the piles/ })
  await piles.click()
  await press(ben, 'Take It Out and Vote on It Next')
  await expect(piles).toHaveCount(0)
  // The boxes are gone, and what becomes of it is said where they go on from, and in the room.
  const apart = 'Voted on by itself, right after this: Turning the piles.'
  await expect(ben.locator('div[tabindex="-1"]', { hasText: apart })).toBeFocused()
  await expect(button(ben, 'Vote on All of It Now')).toHaveCount(0)
  await expect(room.getByText(apart, { exact: true })).toBeVisible()
  await fits(room)
  await press(ben, 'No Objection')
  await onTo(ben, 'Turning the piles')
  await press(ben, 'It Was Moved')
  await press(ben, 'Somebody Seconds It')
  await press(ben, 'Put It to a Vote')
  await press(ben, 'Adopted')
  await end(ben)

  // Whoever is on the committee has it, on their own agenda and before everything else; and nobody besides.
  await goTo(dan, '/')
  await expect(says(dan, new RegExp(`^Sent to you by the members: ${hoses}, to report on `))).toBeVisible()
  const work = dan.getByRole('link', { name: `Work from the members: ${leaves}` })
  await expect(work).toBeVisible()
  await dan.getByRole('link', { name: `Sent to you by the members: ${hoses}` }).click()
  await title(dan, hoses)
  await expect(dan.getByText('the organization buy three hoses, for up to $90.', { exact: false }).first()).toBeVisible()
  await expect(dan.getByText('They asked: “look at this, and at what others pay.”')).toBeVisible()
  await expect(dan.getByRole('link', { name: /^Your meeting on / })).toBeVisible()
  await fits(dan)
  const asked = new URL(dan.url()).pathname
  expect((await finn.goto(asked))!.status()).toBe(404)
  await minutesLater(first)
  await inTime(async () => {
    await goTo(dan, asked)
    expect(await emailed(hoses)).toEqual(['dan', 'eva'])
  })

  // What is done of the work is said without a meeting.
  await goTo(dan, '/')
  await work.click()
  await dan.getByLabel('Done on').fill(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }))
  await button(dan, 'Say How It Stands').click()
  await expect(dan.getByText('Saved', { exact: true })).toBeVisible()

  // At its own meeting it recommends other words, by a vote of its own.
  await begin(dan, theirs, {}, hoses)
  await expect(says(dan, /^Sent by the members for a report by /)).toBeVisible()
  await dan.getByText('Adopt it with other words', { exact: true }).click()
  await dan.getByLabel('How it should read').fill('the organization buy two hoses, for up to $60.')
  await dan.getByLabel('What did you find out?').fill('Two reach every bed.')
  await press(dan, 'It Was Moved')
  await expect(heading(dan)).toBeVisible()
  await press(dan, 'Put It to a Vote')
  await press(dan, 'Adopted')
  await end(dan)

  // The members read it before they meet, with what is other in it.
  await goTo(finn, `/${second}`)
  await expect(finn.getByText('Sent to the Tool Committee, which recommends it with other words', { exact: false })).toBeVisible()
  await expect(finn.getByText('Done on', { exact: false }).first()).toBeVisible()
  await finn.getByRole('link', { name: hoses, exact: true }).click()
  await title(finn, hoses)
  await expect(finn.getByText('Two reach every bed.')).toBeVisible()
  await expect(finn.locator('ins').first()).toBeVisible()
  await fits(finn)

  // They decide on it with the committee's words, which need nobody to second them.
  await begin(ben, second, {}, hoses)
  await expect(says(ben, 'The Tool Committee recommends it with other words.')).toBeVisible()
  await press(ben, 'It Was Moved')
  await expect(heading(ben)).toBeVisible()
  await expect(button(ben, 'Somebody Seconds It')).toHaveCount(0)
  await press(ben, 'Put It to a Vote')
  await press(ben, 'Adopted')
  // Whoever keeps the meeting has it in front of them all the while, to read it out.
  await expect(says(ben, 'The Tool Committee recommends it with other words.')).toBeVisible()
  await press(ben, 'Put It to a Vote')
  await expect(button(ben, 'Adopted')).toBeVisible()
  await expect(says(ben, 'The Tool Committee recommends it with other words.')).toBeVisible()
  await press(ben, 'Adopted')
  await end(ben)
  await goTo(finn, `/${second}/items/${new URL(finn.url()).pathname.split('/').at(-1)}`)
  await expect(says(finn, 'the organization buy two hoses, for up to $60.')).toBeVisible()
  // Nothing is asked of the committee any more.
  await goTo(dan, '/')
  await expect(dan.getByText(hoses, { exact: false })).toHaveCount(0)
  await goTo(dan, asked)
  await expect(dan.getByText('Nothing is asked of you any more.')).toBeVisible()
})

test('a change to the documents is on the agenda once its committee has approved it', async ({ browser }) => {
  test.setTimeout(200_000)
  const [ben, dan, finn] = [await as(browser, 'ben'), await as(browser, 'dan', PHONE), await as(browser, 'finn', PHONE)]
  const [name, what] = [`shed-${RUN}`, `Locks for the shed ${RUN}`]
  const draft = { title: what, approvals: [{ from: 'committee:tool', name: 'the Tool Committee', met: false }], texts: [{ title: 'Section 4.1: The shed', before: 'The shed is open.', after: 'The shed is locked at night.' }] }
  expect((await fetch(`${MOCK_ID}/test/draft?name=${name}`, { method: 'POST', body: JSON.stringify(draft) })).status).toBe(200)
  const code = await schedule(ben, { name: `Waits for them ${RUN}`, days: 43 })
  await goTo(ben, `/${code}/add/amendment`)
  await ben.getByRole('radio', { name: what }).click()
  // It says beforehand that it doesn't go on the agenda by that.
  await expect(ben.getByText('The Tool Committee approves it first, before it goes on the agenda.', { exact: false }).first()).toBeVisible()
  await fits(ben)
  await button(ben, 'Add to the Agenda').click()
  await title(ben, what)
  await expect(ben.getByText('This is not on the agenda yet.')).toBeVisible()
  await expect(says(ben, /The Tool Committee approves it first/)).toBeVisible()
  await fits(ben)
  // The notice would go out without it, and says so before anybody sends it.
  await goTo(ben, `/${code}/notice`)
  const left = `“${what}” is not in it: the Tool Committee has not approved it yet.`
  await expect(ben.getByText(left)).toBeVisible()
  await sendNow(ben)
  await expect(ben.getByRole('alertdialog').getByText(left)).toBeVisible()
  await fits(ben)
  // It is beside the agenda for everybody, and the committee is asked.
  await goTo(finn, `/${code}`)
  await expect(finn.getByText('Waits for the approval of its committee')).toBeVisible()
  await goTo(dan, '/')
  await dan.getByRole('link', { name: `Approve this for the members: ${what}` }).click()
  await title(dan, what)
  await expect(dan.getByRole('link', { name: 'Open in Procedure' })).toBeVisible()
  await expect(dan.getByText('Whoever is on the Tool Committee and didn’t write the draft can approve it in Procedure', { exact: false })).toBeVisible()
  await fits(dan)

  expect((await fetch(`${MOCK_ID}/test/approved?name=${name}`, { method: 'POST' })).status).toBe(200)
  await minutesLater(code)
  await inTime(async () => {
    await goTo(finn, `/${code}`)
    await expect(finn.getByText('Waits for the approval of its committee')).toHaveCount(0, { timeout: 2_000 })
  })
  await finn.getByRole('link', { name: what, exact: true }).click()
  await expect(finn.getByText('Approved by the Tool Committee.', { exact: false })).toBeVisible()
  await goTo(dan, '/')
  await expect(dan.getByText(what, { exact: false })).toHaveCount(0)
})
