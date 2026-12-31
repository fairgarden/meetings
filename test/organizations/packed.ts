import path from 'node:path'
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib'

/**
 * The documents of all the organizations that the tests go by, in one file. A
 * compiled policy is for the most part the same as any other, so that all of
 * them together take little more than one.
 */

export const DOCUMENTS = path.join(import.meta.dirname, 'documents.br')
export const ANSWERS = path.join(import.meta.dirname, 'answers.json')

/** How many bytes the list of them takes, at the front. */
const LENGTH = 4

/** Each by its name: a bundle as procedure delivers it. */
export const packed = (documents: ReadonlyMap<string, Uint8Array>): Uint8Array => {
  const each = [...documents].map(([name, bundle]) => [name, brotliDecompressSync(bundle)] as const)
  const list = Buffer.from(JSON.stringify(each.map(([name, { length }]) => [name, length])))
  const length = Buffer.alloc(LENGTH)
  length.writeUInt32BE(list.length)
  const all = Buffer.concat([length, list, ...each.map(([, bundle]) => bundle)])
  // A window as wide as brotli has, so that each finds what it has in common with those before it.
  return brotliCompressSync(all, { params: { [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS, [constants.BROTLI_PARAM_SIZE_HINT]: all.length } })
}

export const unpacked = (file: Uint8Array): Map<string, Uint8Array> => {
  const all = brotliDecompressSync(file)
  const start = LENGTH + all.readUInt32BE()
  const list = JSON.parse(all.subarray(LENGTH, start).toString()) as [name: string, length: number][]
  let at = start
  return new Map(list.map(([name, length]) => [name, brotliCompressSync(all.subarray(at, (at += length)), { params: { [constants.BROTLI_PARAM_QUALITY]: 1 } })]))
}
