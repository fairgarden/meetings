import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { fileKey, isLocked, keep, keptAt, letGoOf, NotAPhotoError, photoFrom } from '@fairgarden/meetings/lib/files'
import { isId } from '@fairgarden/meetings/lib/ids'

/** A picture whose first half is red and whose second is blue, side by side. */
const picture = (width: number, height: number) => {
  const half = (background: string) => ({ create: { width: Math.floor(width / 2), height, channels: 3 as const, background } })
  return sharp({ create: { width, height, channels: 3, background: '#0000ff' } }).composite([{ input: half('#ff0000'), left: 0, top: 0 }])
}
const colorAt = async (content: Buffer, left: number, top: number) => {
  const { data } = await sharp(content).extract({ left, top, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true })
  return data[0] > data[2] ? 'red' : 'blue'
}

describe('an id', () => {
  it('is one as the database makes them, and nothing else that is as long', () => {
    expect(isId('0e0f4a4e-6d0b-4c57-9a55-0d6b9f3c1a2b')).toBe(true)
    for (const made of ['-'.repeat(36), '0'.repeat(36), '0e0f4a4e6d0b4c579a550d6b9f3c1a2b', '0E0F4A4E-6D0B-4C57-9A55-0D6B9F3C1A2B', '', 'benches']) expect(isId(made)).toBe(false)
  })
})

describe('a photo', () => {
  it('is kept with nothing in it but the picture: not where somebody stood, nor with what', async () => {
    const taken = await picture(400, 300)
      .withExif({ IFD0: { Make: 'A phone', Model: 'It is Ana’s' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '40/1 43/1 0/1', GPSLongitudeRef: 'W', GPSLongitude: '73/1 58/1 0/1' } })
      .jpeg()
      .toBuffer()
    expect((await sharp(taken).metadata()).exif!.toString('latin1')).toContain('A phone')
    const { content, type, width, height } = await photoFrom(taken)
    expect([type, width, height]).toEqual(['image/jpeg', 400, 300])
    const { exif, xmp, iptc, icc, orientation } = await sharp(content).metadata()
    expect({ exif, xmp, iptc, icc, orientation }).toEqual({})
    expect(content.toString('latin1')).not.toMatch(/A phone|Ana|Exif/)
  })

  it('is the right way up, however the phone was held', async () => {
    // A quarter turn, which a camera only writes down: red is at the top once it is turned.
    const { content, width, height } = await photoFrom(await picture(400, 200).withMetadata({ orientation: 6 }).jpeg().toBuffer())
    expect([width, height]).toEqual([200, 400])
    expect([await colorAt(content, 100, 40), await colorAt(content, 100, 360)]).toEqual(['red', 'blue'])
  })

  it('is no larger than it is ever shown, and a small one stays small', async () => {
    expect(await photoFrom(await picture(4000, 3000).jpeg().toBuffer())).toMatchObject({ width: 2400, height: 1800 })
    expect(await photoFrom(await picture(900, 3600).png().toBuffer())).toMatchObject({ width: 600, height: 2400, type: 'image/jpeg' })
    expect(await photoFrom(await picture(80, 60).webp().toBuffer())).toMatchObject({ width: 80, height: 60 })
  })

  it('that can be seen through stays so', async () => {
    const drawn = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer()
    expect(await photoFrom(drawn)).toMatchObject({ type: 'image/png' })
  })

  it('is no drawing with instructions in it, and nothing that cannot be read', async () => {
    for (const bytes of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><rect width="9" height="9"/></svg>'), Buffer.from('%PDF-1.7'), Buffer.alloc(0), (await picture(40, 40).jpeg().toBuffer()).subarray(0, 60)]) {
      await expect(photoFrom(bytes)).rejects.toBeInstanceOf(NotAPhotoError)
    }
  })
})

/** A small PDF, whose end says where everything is in a table, or in an object that is packed with it. */
const pdf = ({ end, more = '', words = '' }: { end: 'table' | 'packed'; more?: string; words?: string }) => {
  const body = `%PDF-1.7\n1 0 obj<</Type/Catalog>>endobj\n2 0 obj<</Length ${words.length}>>stream\n${words}\nendstream endobj\n`
  const last = end === 'table' ? `xref\n0 1\n0000000000 65535 f \ntrailer\n<</Size 1/Root 1 0 R${more}>>\n` : `3 0 obj\n<</Type/XRef/Size 3/W[1 2 1]/Root 1 0 R${more}/Length 4>>stream\n....\nendstream endobj\n`
  return Buffer.from(`${body}${last}startxref\n${body.length}\n%%EOF\n`, 'latin1')
}

describe('a PDF', () => {
  it('is protected where its end says so, however that is written', () => {
    expect((['table', 'packed'] as const).map((end) => [isLocked(pdf({ end, more: '/Encrypt 5 0 R/ID[<9d><9d>]' })), isLocked(pdf({ end }))])).toEqual([[true, false], [true, false]])
    // Part of a larger piece of memory, as one that was sent is.
    const sent = Buffer.concat([Buffer.from('/Encrypt'), pdf({ end: 'table' })])
    expect(isLocked(new Uint8Array(sent.buffer, sent.byteOffset + 8, sent.length - 8))).toBe(false)
  })

  it('is not where it only tells of that, or has no end that can be read', () => {
    expect(isLocked(pdf({ end: 'table', words: 'trailer <</Encrypt 5 0 R>>' }))).toBe(false)
    expect(['%PDF-1.4\n%%EOF\n', '%PDF-1.4\n/Encrypt\nstartxref\nnowhere\n', '%PDF-1.4\n/Encrypt\nstartxref\n9999\n%%EOF', ''].map((words) => isLocked(Buffer.from(words)))).toEqual([false, false, false, false])
  })
})

it('a file is kept under its site and what it belongs to, until it is let go of', async () => {
  const key = fileKey('11th.garden', 'meeting-one', 'a-file')
  expect(key).toBe('meetings/11th.garden/meeting-one/a-file')
  await keep(key, Buffer.from('The agenda'), 'text/plain')
  expect(String(await keptAt(key))).toBe('The agenda')
  await letGoOf([key, 'meetings/11th.garden/meeting-one/never-there'])
  await expect(keptAt(key)).rejects.toMatchObject({ code: 'NotFound' })
  await letGoOf([])
})
