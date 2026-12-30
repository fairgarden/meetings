import { expect, type Page } from '@playwright/test'

export const MOCK_ID = 'http://localhost:3161'

/** Sign in through the mock id service's development screens, on a page that is there already, to a page with this heading. */
export const letIn = async (page: Page, login: string, heading: string): Promise<Page> => {
  await expect(page).toHaveURL(new RegExp(`^${MOCK_ID}/`))
  await page.getByPlaceholder('Enter any login').fill(login)
  await page.getByPlaceholder('and password').fill('anything')
  await page.getByRole('button', { name: 'Sign-in' }).click()
  // It asks once what this service may know.
  const [consent, there] = [page.getByRole('button', { name: 'Continue' }), page.getByRole('heading', { name: heading, level: 1 })]
  await expect(consent.or(there)).toBeVisible()
  if (await consent.isVisible()) await consent.click()
  await expect(there).toBeVisible()
  return page
}

/** The same from this service's own front page, which sends them there by itself. */
export const signInOn = async (page: Page, login: string, heading = 'Meetings'): Promise<Page> => {
  await page.goto('/')
  return letIn(page, login, heading)
}
