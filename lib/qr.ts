import { encode } from 'uqr'

/**
 * An address as a QR code, drawn here: one path in a square, dark on light
 * with the light edge that a camera finds it by. At the level with the most to
 * spare, as it is read from the back of a room. It only has the address in it:
 * whoever isn't signed in goes to the id service, as with a link.
 */
export interface QrCode {
  /** How many squares it is across, its edge included. */
  across: number
  /** The dark ones, as an SVG path. */
  path: string
}

/** The light around it: the standard asks for four squares. */
const EDGE = 4

export const qrOf = (address: string): QrCode => {
  const { data, size } = encode(address, { ecc: 'H', border: EDGE })
  // A row at a time, dark squares beside each other as one: no line shows between them.
  const path = data
    .flatMap((row, y) => [...row.map((dark) => (dark ? '#' : ' ')).join('').matchAll(/#+/g)].map(({ 0: { length }, index }) => `M${index} ${y}h${length}v1h-${length}z`))
    .join('')
  return { across: size, path }
}
