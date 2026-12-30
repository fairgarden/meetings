import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'

/** How the words come out on the screen in the room, at the sizes that screens there have. */

export const SCREENS = [
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const

/** Every message of the app's own that is there with nothing filled in: what somebody writes is not among them. */
const LOCALES = path.resolve(import.meta.dirname, '../app/[tenant]/[locale]/[prefs]/[flags]/(window)/_locales/en.ftl')
const OWN = readFileSync(LOCALES, 'utf8')
  .split('\n')
  .flatMap((line) => /^[a-z][\w-]* = ([^{}]+)$/.exec(line)?.[1].trim() ?? [])

/** The words on a page that go over two lines, though nothing in them says so, and those that something is cut off of. What is there only to be read aloud has no room of its own. */
const brokenOn = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const found: string[] = []
    const all = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT)
    for (let node = all.nextNode() as Text | null; node; node = all.nextNode() as Text | null) {
      if ((node.parentElement?.getBoundingClientRect().width ?? 0) <= 1) continue
      for (const { 0: word, index } of node.data.matchAll(/[\p{L}\p{N}’]+/gu)) {
        const range = document.createRange()
        range.setStart(node, index)
        range.setEnd(node, index + word.length)
        const parts = [...range.getClientRects()].filter(({ width, height }) => width > 1 && height > 1)
        const isOver = parts.some(({ left, right }) => left < -1 || right > document.documentElement.clientWidth + 1)
        if (new Set(parts.map(({ top }) => Math.round(top))).size > 1 || isOver) found.push(word)
      }
    }
    return found
  })

/** Put in place of each of the app's own words one that is twice as long, as other languages have them. */
const twiceAsLong = (page: Page) =>
  page.evaluate((own) => {
    const ours = new Set(own)
    const all = document.createTreeWalker(document.querySelector('main') ?? document.body, NodeFilter.SHOW_TEXT)
    for (let node = all.nextNode() as Text | null; node; node = all.nextNode() as Text | null) {
      if (ours.has(node.data.trim())) node.data = node.data.replaceAll(/\p{L}{3,}/gu, (word) => word + word.toLowerCase())
    }
  }, OWN)

/** Look at the screen of a meeting at each size, as it is and with longer words. It is drawn anew afterwards. */
export const everyWordIsWhole = async (room: Page, what: string) => {
  for (const size of SCREENS) {
    await room.setViewportSize(size)
    expect(await brokenOn(room), `${what}, ${size.width} × ${size.height}`).toEqual([])
  }
  const copy = await room.context().newPage()
  await copy.goto(room.url())
  await expect(copy.getByRole('heading', { level: 1 }).filter({ visible: true })).toBeVisible()
  await twiceAsLong(copy)
  for (const size of SCREENS) {
    await copy.setViewportSize(size)
    expect(await brokenOn(copy), `${what}, with words twice as long, ${size.width} × ${size.height}`).toEqual([])
  }
  await copy.close()
}
