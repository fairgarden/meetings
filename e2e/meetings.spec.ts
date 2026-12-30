import { expect, test, type Page } from '@playwright/test'
import { letIn, MOCK_ID, signInOn } from './sign-in'

test.describe.configure({ mode: 'parallel' })

/** What a page threw, or complained of, while anybody was on it. */
const thrown: string[] = []
test.beforeEach(({ context }) => {
  context.on('weberror', (error) => thrown.push(error.error().message))
  context.on('console', (said) => {
    // That a page is not there is said by the browser too. Where people sign in here has letters from elsewhere, which Firefox misses once somebody has gone on.
    if (said.type() === 'error' && !/status of (?:404|40[13])|downloadable font.*gstatic/.test(said.text())) thrown.push(said.text())
  })
})
test.afterEach(() => {
  expect(thrown.splice(0)).toEqual([])
})

/** An account of this run's: a server that is still up has those of the last one too. */
const RUN = Date.now().toString(36)

const title = (page: Page, name: string) => expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
/** A menu opens with JavaScript alone, which can be there a moment after the page. */
const openAccount = (page: Page) =>
  expect(async () => {
    const isOpen = page.getByRole('button', { name: /Account/, expanded: true })
    if (!(await isOpen.isVisible())) await page.getByRole('button', { name: /Account/ }).click()
    await expect(isOpen).toBeVisible({ timeout: 1_000 })
  }).toPass()

/** Somebody who has just signed in, and whose browser kept nothing of it. */
const loseSession = (page: Page) => page.context().clearCookies({ name: 'fg_meetings_session' })

test.describe('signing in', () => {
  test('is with the id service at once, for whoever opens a page', async ({ request }) => {
    for (const [path, page] of [
      ['/', '/'],
      ['/past?from=3', '/past?from=3'],
      ['/policy', '/policy'],
      ['/abc-def-ghi/live', '/abc-def-ghi/live'],
    ]) {
      const answer = await request.get(path, { maxRedirects: 0 })
      const to = new URL(answer.headers().location, 'http://localhost:3160')
      expect([answer.status(), to.pathname, to.searchParams.get('returnTo')], path).toEqual([307, '/auth/login', page])
      const on = await request.get(to.href, { maxRedirects: 0 })
      expect([on.status(), on.headers().location.startsWith(`${MOCK_ID}/auth?`)], path).toEqual([303, true])
    }
    // Nothing else begins one: not a script, nor a page the browser has ready in case, nor a form.
    for (const [name, value] of [['sec-fetch-mode', 'cors'], ['sec-purpose', 'prefetch']]) {
      const answer = await request.get('/auth/login?returnTo=/past', { maxRedirects: 0, headers: { [name]: value } })
      expect([answer.status(), answer.headers()['set-cookie']]).toEqual([204, undefined])
    }
    expect((await request.post('/auth/login?returnTo=/past', { maxRedirects: 0 })).status()).toBe(405)
    // What is for anybody, or for another service, still answers.
    for (const path of ['/auth/jwks', '/api/openapi/v3']) expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(200)
  })

  test('is back to the page somebody came for', async ({ page }) => {
    await page.goto('/decisions?from=3')
    await letIn(page, 'finn', 'Decisions')
    await expect(page).toHaveURL('/decisions?from=3')
    await openAccount(page)
    await expect(page.getByText('Finn L.', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Your account' })).toHaveAttribute('href', `${MOCK_ID}/account`)
  })

  test('works without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await signInOn(await context.newPage(), 'finn')
    await page.goto('/policy')
    await title(page, 'Our rules')
    await expect(page.getByRole('link', { name: 'Notice of a meeting' }).locator('visible=true')).toHaveAttribute('href', /^#/)
    await context.close()
  })

  for (const javaScriptEnabled of [true, false]) {
    test(`that did not work is said, and can be tried again ${javaScriptEnabled ? 'with' : 'without'} JavaScript`, async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled, viewport: { width: 320, height: 640 } })
      const page = await context.newPage()
      await page.goto('/past')
      await page.getByRole('link', { name: /Cancel/ }).click()
      await title(page, "You’re not signed in")
      await expect(page.getByText('You cancelled signing in.')).toBeVisible()
      await expect(page).toHaveURL('/?error=access_denied')
      // Nothing of anybody's to somebody who has not signed in, and nothing that sends them on by itself.
      await expect(page.getByRole('navigation', { name: 'Meetings' })).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
      await page.reload()
      await title(page, "You’re not signed in")
      await page.getByRole('link', { name: 'Try Again' }).click()
      await letIn(page, 'finn', 'Past meetings')
      await expect(page).toHaveURL('/past')
      await context.close()
    })
  }

  test('does not go round in circles where the browser keeps no session', async ({ page }) => {
    await page.goto('/past')
    await letIn(page, 'finn', 'Past meetings')
    await loseSession(page)
    await page.goto('/past')
    await title(page, "You’re not signed in")
    await expect(page.getByText("Your browser didn’t keep the sign-in.")).toBeVisible()
    // The id service still knows them, so they are in at once.
    await page.getByRole('link', { name: 'Try Again' }).click()
    await title(page, 'Past meetings')
    // And a browser that keeps nothing at all comes back to be told the same.
    await page.context().clearCookies()
    await page.goto('/past')
    await page.context().clearCookies({ name: /^fg_meetings_/ })
    await page.getByPlaceholder('Enter any login').fill('finn')
    await page.getByPlaceholder('and password').fill('anything')
    await page.getByRole('button', { name: 'Sign-in' }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByText("Your browser didn’t keep the sign-in.")).toBeVisible()
  })

  test('says so where the id service cannot be reached, or it took too long', async ({ page }) => {
    await page.goto('/past?away')
    await expect(page).toHaveURL('/?error=unreachable')
    await title(page, "You’re not signed in")
    await expect(page.getByText("Your account can’t be reached right now.")).toBeVisible()
    await expect(page.getByRole('link', { name: 'Try Again' })).toHaveAttribute('href', /returnTo=%2Fpast%3Faway/)
    await page.goto(`/auth/callback?code=any&state=00000000long-ago.${Buffer.from('/decisions').toString('base64url')}`)
    await expect(page.getByText('Signing in took too long.')).toBeVisible()
    await page.getByRole('link', { name: 'Try Again' }).click()
    await letIn(page, 'finn', 'Decisions')
  })

  test('in several tabs at once takes each to its own page', async ({ context }) => {
    const tabs = await Promise.all(['/past', '/decisions', '/policy'].map(async (path) => {
      const tab = await context.newPage()
      await tab.goto(path)
      return tab
    }))
    const [past, decisions, policy] = tabs
    await letIn(decisions, 'finn', 'Decisions')
    // One whose own sign-in is not here any more goes to its page as well, and shows no error.
    const flows = (await context.cookies()).filter(({ name }) => name.startsWith('fg_meetings_flow_'))
    expect(flows).toHaveLength(2)
    await context.clearCookies({ name: flows[0].name })
    for (const [tab, heading, path] of [
      [past, 'Past meetings', '/past'],
      [policy, 'Our rules', '/policy'],
    ] as const) {
      await letIn(tab, 'finn', heading)
      await expect(tab).toHaveURL(path)
    }
  })

  test('is over once they sign out, in every tab, and nobody is sent to sign in again', async ({ page, context }) => {
    await signInOn(page, 'finn')
    const other = await context.newPage()
    await other.goto('/past')
    await title(other, 'Past meetings')
    await openAccount(page)
    await page.getByRole('link', { name: 'Sign Out' }).or(page.getByRole('button', { name: 'Sign Out' })).click()
    // The id service asks whether they are out of everything, and is where they stay.
    await page.getByRole('button', { name: /Yes, sign me out/ }).click()
    await expect(page).toHaveURL(new RegExp(`^${MOCK_ID}/session/end`))
    await other.goto('/past')
    await expect(other).toHaveURL(new RegExp(`^${MOCK_ID}/`))
    // In a tab that is open still, going to another page is opening one.
    await letIn(other, 'finn', 'Past meetings')
  })

  test('says that somebody is signed out here alone, where their account could not be', async ({ page }) => {
    await page.goto('/?error=signed_out_here')
    await title(page, "You’re not signed in")
    await expect(page.getByText('You are signed out here.')).toBeVisible()
    await page.getByRole('link', { name: 'Sign In' }).click()
    await letIn(page, 'finn', 'Meetings')
  })

  test('is over once the members service says that they are something else now', async ({ page }) => {
    const login = `finn-${RUN}`
    await signInOn(page, login)
    expect((await fetch(`${MOCK_ID}/test/changed?sub=${login}`, { method: 'POST' })).status).toBe(200)
    // In the middle of things, by a link: a script asks for the page, and the browser opens it.
    await page.getByRole('navigation', { name: 'Meetings' }).getByRole('link', { name: 'Decisions' }).click()
    await title(page, "You’re not signed in")
    await expect(page.getByText('You were signed out while you were signing in.')).toBeVisible()
    await page.getByRole('link', { name: 'Try Again' }).click()
    await title(page, 'Decisions')
  })
})

test.describe('somebody who is no member', () => {
  test('is told so on every page, and nothing else', async ({ page }) => {
    await signInOn(page, 'guest', 'This is for members')
    await expect(page.getByText('You are signed in as guest@example.com')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Become a Member' })).toHaveAttribute('href', `${MOCK_ID}/members`)
    for (const path of ['/past', '/decisions', '/policy', '/abc-def-ghi/live', '/abc-def-ghi/screen']) {
      await page.goto(path)
      await title(page, 'This is for members')
      await expect(page).toHaveURL('/')
    }
    await expect(page.getByText('Quorum')).toHaveCount(0)
    // Whoever they came as, they can leave as that.
    await openAccount(page)
    await expect(page.getByText('Sign Out')).toBeVisible()
  })

  test('comes to the page they wanted once they are one', async ({ page }) => {
    const login = `guest-${RUN}`
    await page.goto('/policy')
    await letIn(page, login, 'This is for members')
    const again = page.getByRole('link', { name: 'Check Again' })
    await again.click()
    const consent = page.getByRole('button', { name: 'Continue' })
    const letThrough = async (heading: string) => {
      await expect(consent.or(page.getByRole('heading', { name: heading, level: 1 }))).toBeVisible()
      if (await consent.isVisible()) await consent.click()
      await title(page, heading)
    }
    await letThrough('This is for members')
    await expect(page.getByText('this site was still not told')).toBeVisible()
    expect((await fetch(`${MOCK_ID}/test/joined?sub=${login}`, { method: 'POST' })).status).toBe(200)
    await again.click()
    await letThrough('Our rules')
    await expect(page).toHaveURL('/policy')
  })
})

test.describe('the frame', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`fits a phone, a tablet and a laptop, in the ${colorScheme}`, async ({ browser }) => {
      const context = await browser.newContext({ colorScheme })
      const page = await signInOn(await context.newPage(), 'ana')
      const grounds = new Set<string>()
      for (const width of [320, 768, 1280]) {
        await page.setViewportSize({ width, height: 720 })
        for (const [path, heading] of [
          ['/', 'Meetings'],
          ['/past', 'Past meetings'],
          ['/decisions', 'Decisions'],
          ['/policy', 'Our rules'],
        ]) {
          await page.goto(path)
          await title(page, heading)
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} at ${width}`).toBeLessThanOrEqual(0)
        }
        const sidebar = page.getByRole('navigation', { name: 'Meetings' }).locator('visible=true')
        const menu = page.getByRole('button', { name: 'Menu' })
        if (width < 1024) {
          await expect(sidebar).toHaveCount(0)
          await menu.click()
          await expect(page.getByRole('dialog').getByRole('link', { name: 'Our rules' })).toHaveAttribute('aria-current', 'page')
          await page.getByRole('dialog').getByRole('link', { name: 'Decisions' }).click()
          await title(page, 'Decisions')
          await expect(page.getByRole('dialog')).toHaveCount(0)
        } else {
          await expect(menu).toBeHidden()
          await expect(sidebar.getByRole('link', { name: 'Our rules' })).toHaveAttribute('aria-current', 'page')
          await sidebar.getByRole('link', { name: 'Past meetings' }).click()
          await title(page, 'Past meetings')
        }
        grounds.add(await page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      }
      expect([...grounds]).toEqual([colorScheme === 'light' ? 'rgb(255, 247, 237)' : 'rgb(30, 22, 15)'])
      await context.close()
    })
  }

  test('keeps the theme somebody chose, on every page', async ({ page }) => {
    await signInOn(page, 'eva')
    await openAccount(page)
    await page.getByRole('button', { name: 'Dark' }).or(page.getByRole('radio', { name: 'Dark' })).click()
    const dark = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    await expect.poll(dark).toBe('rgb(30, 22, 15)')
    for (const path of ['/past', '/abc-def-ghi/screen']) {
      await page.goto(path)
      expect(await dark(), path).toBe('rgb(30, 22, 15)')
    }
  })

  test('says that there is nothing at an address, and where the rest is', async ({ page }) => {
    await signInOn(page, 'eva')
    expect((await page.goto('/nowhere/at-all'))!.status()).toBe(404)
    await title(page, 'There is nothing at this address')
    await page.getByRole('link', { name: 'Go to Past Meetings' }).click()
    await title(page, 'Past meetings')
  })

  test('is in nobody else’s', async ({ request }) => {
    for (const path of ['/', '/policy', '/abc-def-ghi/live', '/api/openapi/v3']) {
      const headers = (await request.get(path, { maxRedirects: 0 })).headers()
      expect([headers['content-security-policy'], headers['x-frame-options'], headers['x-content-type-options']], path).toEqual(["frame-ancestors 'none'", 'DENY', 'nosniff'])
    }
  })
})

test('a page that fills the window says that there is no such meeting, with nothing around it', async ({ page }) => {
  await signInOn(page, 'eva')
  await page.setViewportSize({ width: 320, height: 640 })
  for (const which of ['live', 'keep', 'screen']) {
    expect((await page.goto(`/abc-def-ghi/${which}`))!.status(), which).toBe(404)
    await title(page, 'There is no such meeting')
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('banner')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), which).toBeLessThanOrEqual(0)
  }
  await page.getByRole('link', { name: 'Go to Meetings' }).click()
  await title(page, 'Meetings')
  // A device that nobody is signed in on isn't told which meetings there are.
  await page.goto('/abc-def-ghi/pass')
  await title(page, 'Nobody needs this device just now')
})

test('the organization’s rules are in its own words, with what a program reads under them', async ({ page }) => {
  await signInOn(page, 'eva')
  await page.setViewportSize({ width: 390, height: 740 })
  await page.goto('/policy')
  await expect(page.getByRole('paragraph').filter({ hasText: 'told of a meeting 10 days before it' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Section 1.2 of the bylaws' })).toHaveAttribute('href', new RegExp(`^${MOCK_ID}/procedure/policies/`))
  await expect(page.getByText('input.facts["notice-days"] >= 10')).toBeHidden()
  await page.getByRole('button', { name: 'Read the Rego' }).nth(1).click()
  await expect(page.getByText('input.facts["notice-days"] >= 10')).toBeVisible()
  // One line on a phone that opens the list, and a column of its own where there is room.
  await page.getByRole('button', { name: /Contents/ }).click()
  await page.getByRole('link', { name: 'Quorum' }).locator('visible=true').click()
  await expect(page.getByRole('heading', { name: 'Quorum' })).toBeInViewport()
  await page.setViewportSize({ width: 1440, height: 740 })
  await expect(page.getByRole('button', { name: /Contents/ })).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('link')).toHaveCount(await page.getByRole('main').getByRole('heading', { level: 2 }).count())
  // Going on to a page without any, none is left behind.
  await page.getByRole('navigation', { name: 'Meetings' }).getByRole('link', { name: 'Decisions' }).click()
  await title(page, 'Decisions')
  await expect(page.getByRole('navigation', { name: 'Contents' })).toHaveCount(0)
})

test('the API says what there is to ask', async ({ request }) => {
  const { paths, servers } = await (await request.get('/api/openapi/v3')).json()
  expect(servers).toEqual([{ url: 'http://localhost:3160' }])
  expect(Object.keys(paths)).toContain('/api/v1alpha1/policydeliveries')
  expect((await request.post('/api/v1alpha1/policydeliveries', { data: {} })).status()).toBe(401)
  expect((await request.post('/api/webhooks/due')).status()).toBe(202)
})
