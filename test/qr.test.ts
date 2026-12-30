import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { qrOf } from '@fairgarden/meetings/lib/qr'

/** What a camera reads of it: drawn as it is on the page, six dots to a square. */
const read = (address: string): string | undefined => {
  const { across, path } = qrOf(address)
  const dark = new Set<string>()
  for (const [, x, y, long] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let at = 0; at < Number(long); at += 1) dark.add(`${Number(x) + at} ${y}`)
  const wide = across * 6
  const pixels = new Uint8ClampedArray(wide ** 2 * 4)
  for (let row = 0; row < wide; row += 1)
    for (let column = 0; column < wide; column += 1) {
      const light = dark.has(`${Math.floor(column / 6)} ${Math.floor(row / 6)}`) ? 0 : 255
      pixels.set([light, light, light, 255], (row * wide + column) * 4)
    }
  return jsQR(pixels, wide, wide)?.data
}

describe('the code on the screen', () => {
  it('leads to where the meeting is followed, and has nothing else in it', () => {
    for (const address of ['https://garden.example.org/meetings/k7m2qp/live', 'https://meetings.a-garden-with-a-long-name.example.org/k7m2qp/live']) expect(read(address)).toBe(address)
  })
})
