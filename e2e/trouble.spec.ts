import { expect, test } from '@playwright/test'
import { about, BENCHES, goTo, onTo, press } from './held'
import { as, breaks, button, fits, isWhole, PHONE, RUN, title } from './steps'

/** What is there in place of a page that the server could not make. */

for (const { what, name, at, helps } of [
  { what: 'a page about a meeting', name: 'Fails', at: '', helps: 'the agenda is in it' },
  { what: 'a page of one that is being held', name: 'Fails while held', at: '/live', helps: 'Whoever keeps it writes down by hand each motion, who made it, and how the vote came out' },
])
  test(`says that nothing is lost, and how to go on, in place of ${what} that fails`, async ({ browser }) => {
    const ben = await as(browser, 'ben', PHONE)
    const code = await about(ben, { name: `${name} ${RUN}`, items: [BENCHES] })
    if (at) {
      await goTo(ben, `/${code}/keep`)
      await press(ben, 'Open the Meeting')
      await onTo(ben, 'Benches')
    }
    await breaks(code)
    await ben.goto(`/${code}${at}`)
    await title(ben, 'This page can’t be shown right now')
    await expect(ben).toHaveTitle('This page can’t be shown right now')
    await expect(ben.getByText('Nothing that was saved is lost. Load the page again.')).toBeVisible()
    await expect(ben.getByText(helps, { exact: false })).toBeVisible()
    await fits(ben)
    await isWhole(code)
    await ben.getByRole('link', { name: 'Load the Page Again' }).click()
    await expect(ben.getByText('Benches').first()).toBeVisible()
    await expect(ben).toHaveURL(`/${code}${at}`)
    await expect(ben.getByText('This page can’t be shown right now')).toHaveCount(0)
  })

test('says so in the tab and to whoever listens, also where somebody was led there from inside the app', async ({ browser }) => {
  const ben = await as(browser, 'ben', PHONE)
  const code = await about(ben, { name: `Fails by a link ${RUN}`, items: [BENCHES] })
  const failed = async () => {
    await title(ben, 'This page can’t be shown right now')
    // What they pressed is gone, so they are at what is there in its place.
    await expect(ben.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(ben).toHaveTitle('This page can’t be shown right now')
    // The title of the page that failed can come later than what is in its place.
    await ben.waitForTimeout(1000)
    await expect(ben).toHaveTitle('This page can’t be shown right now')
  }
  await goTo(ben, '/')
  await breaks(code)
  await ben.getByRole('link', { name: new RegExp(`Fails by a link ${RUN}`) }).first().click()
  await failed()
  await isWhole(code)
  // On another page the tab says what that is.
  await goTo(ben, `/${code}/keep`)
  await press(ben, 'Open the Meeting')
  await onTo(ben, 'Benches')
  await breaks(code)
  await button(ben, 'Next').click()
  await failed()
  await fits(ben)
  // An app on a phone has no way back: from this window there is one to the meeting's page.
  await isWhole(code)
  await ben.getByRole('link', { name: 'To the Meeting’s Page' }).click()
  await expect(ben).toHaveURL(`/${code}`)
  await title(ben, `Fails by a link ${RUN}`)
  await expect(ben).toHaveTitle(new RegExp(`Fails by a link ${RUN}`))
})
