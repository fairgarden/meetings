import { expect, test } from '@playwright/test'
import type { Screen } from '../lib/live/screen-shape.ts'
import { asCrowded, CROWDED } from './crowded'
import { begun, BENCHES, goTo, noErrors, press } from './held'
import { SCREENS } from './room'
import { as, RUN } from './steps'

/** Nobody can scroll on the wall: whatever there is to read there is in the window, with every line that can be beside it, and none of it much smaller than the rest is. */
const LEAST = 0.75

noErrors()

test('has all of it on the screen, however much that is', async ({ browser }) => {
  test.setTimeout(300_000)
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Crowded ${RUN}`, items: [BENCHES] })
  const room = await as(browser, 'ana')
  await goTo(room, `/${code}/screen`)
  const api = `/api/v1alpha1/meetings/${code}/screen`
  const { status, ...answer } = (await (await room.request.get(api)).json()) as { status: Omit<Screen, 'meeting'> }
  let { revision } = status
  let now: Omit<Screen, 'meeting'> = status
  await room.route(`**${api}`, (route) => route.fulfill({ json: { ...answer, status: { ...now, revision } } }))
  const [cut, small]: string[][] = [[], []]
  for (const [what, its] of Object.entries(CROWDED)) {
    revision += 1
    now = asCrowded({ ...status, meeting: code }, its, `Number ${revision}`)
    await room.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(room.getByText(`Number ${revision}`, { exact: true }).first()).toBeVisible()
    for (const size of SCREENS) {
      await room.setViewportSize(size)
      const { below, fit } = await room.evaluate(async () => {
        const page = document.documentElement
        // It looks at itself again once the window is another.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        return { below: Math.max(page.scrollHeight - page.clientHeight, page.scrollWidth - page.clientWidth), fit: Number(page.style.getPropertyValue('--fit') || 1) }
      })
      if (below > 0) cut.push(`${what}: ${below} px at ${size.width} × ${size.height}`)
      if (fit < LEAST) small.push(`${what}: ${fit} at ${size.width} × ${size.height}`)
    }
  }
  expect(cut).toEqual([])
  expect(small).toEqual([])
})

test('says that there is no connection in a line of its own, under whoever has raised a hand', async ({ browser }) => {
  const keep = await as(browser, 'ben')
  const code = await begun(keep, { name: `Out of reach ${RUN}`, items: [BENCHES] })
  const dan = await as(browser, 'dan')
  await goTo(dan, `/${code}/live`)
  await press(dan, 'Raise Your Hand')
  const room = await as(browser, 'ana')
  await goTo(room, `/${code}/screen`)
  const [hands, lost] = [room.getByText('Hands raised:'), room.getByText('There is no connection just now, so what is here may be old.')]
  await expect(hands).toBeVisible()
  await room.route(`**/api/v1alpha1/meetings/${code}/screen`, (route) => route.abort())
  await expect(lost).toBeVisible({ timeout: 30_000 })
  for (const size of SCREENS) {
    await room.setViewportSize(size)
    await expect(lost).toBeInViewport({ ratio: 1 })
    const [over, under] = [(await hands.boundingBox())!, (await lost.boundingBox())!]
    expect(under.y, `at ${size.width}`).toBeGreaterThanOrEqual(over.y + over.height)
    expect(await room.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), `at ${size.width}`).toBe(0)
  }
})
