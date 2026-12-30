import { storage } from './storage.ts'

/** What people put beside a meeting: documents and photos, in the store, by key. The database has only what each is called and where it is. */

/** Where one is: the tenant's, what it belongs to, and which it is there. None is made from what somebody called it. */
export const fileKey = (tenant: string, of: string, id: string): string => `meetings/${tenant}/${of}/${id}`

export const keep = async (key: string, content: Uint8Array, contentType: string): Promise<void> => {
  await (await storage()).upload(key, Buffer.from(content), { contentType })
}

export const keptAt = async (key: string): Promise<Buffer> => Buffer.from(await (await (await storage()).download(key)).arrayBuffer())

/** Nobody needs it any more. One that is gone already is as good. */
export const letGoOf = async (keys: readonly string[]): Promise<void> => {
  if (keys.length === 0) return
  const store = await storage()
  await Promise.all(
    keys.map((key) =>
      store.delete(key).catch((error: unknown) => {
        if ((error as { code?: string }).code !== 'NotFound') throw error
      })
    )
  )
}

/**
 * Whether a PDF is protected, which the end of one says where anybody can read
 * it. Some of those open without a password all the same, and only don't let
 * themselves be changed.
 */
export const isLocked = (pdf: Uint8Array): boolean => {
  const bytes = Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength)
  const between = (from: number, word: string) => bytes.toString('latin1', from, Math.max(from, bytes.indexOf(word, from)))
  const last = bytes.lastIndexOf('startxref')
  const at = Number(/^startxref\s+(\d+)/.exec(last < 0 ? '' : bytes.toString('latin1', last, last + 40))?.[1] ?? NaN)
  if (!(at < last)) return false
  // Either a table of where everything is, with a trailer after it, or an object that is both.
  const trailer = bytes.toString('latin1', at, at + 4) === 'xref' ? bytes.indexOf('trailer', at) : -1
  return /\/Encrypt(?![a-z])/i.test(trailer < 0 ? between(at, 'stream') : between(trailer, 'startxref'))
}

/** It is no picture, or none that can be read. */
export class NotAPhotoError extends Error {
  constructor(cause?: unknown) {
    super('That is no photo this service can read', { cause })
    this.name = 'NotAPhotoError'
  }
}

export interface Photo {
  content: Buffer
  type: 'image/jpeg' | 'image/png'
  width: number
  height: number
}

/** As wide or as high as a projector shows, and a page prints. */
const LONGEST_SIDE = 2400
/** More than any camera takes. A small file can say that it is far larger than fits in memory. */
const MOST_PIXELS = 120_000_000
/** What a camera or a screenshot is. A drawing with instructions in it, as an SVG is, is none of these. */
const PHOTOS = new Set(['jpeg', 'png', 'webp', 'heif', 'gif', 'tiff'])

/**
 * A photo as it is kept: the right way up, no larger than it is ever shown, and
 * written anew, so that nothing is left in it but the picture. A phone puts
 * where somebody stood into every one, and when, and which phone it was.
 */
export const photoFrom = async (bytes: Uint8Array): Promise<Photo> => {
  // Loaded where there is a photo, and by nobody else: it is a program of its own.
  const { default: sharp } = await import('sharp')
  try {
    const picture = sharp(bytes, { limitInputPixels: MOST_PIXELS })
    const { format, hasAlpha } = await picture.metadata()
    if (!format || !PHOTOS.has(format)) throw new Error(`It is ${format ?? 'nothing known'}`)
    // Only what can be seen through needs a format that has that: a screenshot often only says that it could be.
    const isClear = hasAlpha && !(await picture.clone().stats()).isOpaque
    const upright = picture.autoOrient().resize({ width: LONGEST_SIDE, height: LONGEST_SIDE, fit: 'inside', withoutEnlargement: true })
    const { data, info } = await (isClear ? upright.png() : upright.jpeg({ quality: 82, mozjpeg: true })).toBuffer({ resolveWithObject: true })
    return { content: data, type: isClear ? 'image/png' : 'image/jpeg', width: info.width, height: info.height }
  } catch (error) {
    throw new NotAPhotoError(error)
  }
}
