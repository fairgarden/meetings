import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { looked } from './looked.ts'
import type { Part } from './ran.ts'

/**
 * `node test/parts/check.ts <folder>`: whether the parts whose `ran-….json` are
 * there ran every test file there is, and each once. It needs nothing
 * installed.
 */

const those = (folder: string, isOne: (name: string) => boolean) => readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((one) => isOne(path.basename(one)))

const [folder] = process.argv.slice(2)
const parts = those(folder, (name) => /^ran-\d+\.json$/.test(name)).map((one) => JSON.parse(readFileSync(path.join(folder, one), 'utf8')) as Part)
// By what is on the disk, and not by what the parts say there is.
const files = those(path.join(import.meta.dirname, '..'), (name) => name.endsWith('.test.ts')).map((one) => path.basename(one, '.test.ts'))
const { wrong, said } = looked(parts, files)
for (const { part, of, ran } of parts.sort((one, other) => one.part - other.part)) console.log(`Part ${part} of ${of}: ${ran.length} files, ${ran.reduce((sum, { seconds }) => sum + seconds, 0)} s of tests`)
// What GitHub shows beside the checks.
for (const one of said) console.log(`::warning file=test/parts/how-long.ts::${one}`)
for (const one of wrong) console.log(`::error::${one}`)
if (wrong.length > 0) process.exit(1)
console.log('Every test file ran, once.')
