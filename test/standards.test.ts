import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PACKAGES, STANDARDS } from '@fairgarden/meetings/lib/standards'
import { ROOT } from './helpers/database'

/**
 * That there is one list of what is asked of an organization's documents. A
 * delivered policy has only what is in it: what is asked past it has an answer
 * for as long as a site runs what it was deployed with, and none from the
 * first document that is adopted.
 */

/** The code, without what is said beside it. */
const code = ['lib', 'app'].flatMap((folder) =>
  readdirSync(path.join(ROOT, folder), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.tsx?$/.test(file) && !file.endsWith('.d.ts'))
    .map((file) => {
      const text = readFileSync(path.join(ROOT, folder, file), 'utf8')
      return { file: path.join(folder, file), text: text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '') }
    })
)
const where = (pattern: RegExp) => code.filter(({ text }) => pattern.test(text)).map(({ file }) => file)

describe('what is asked of the documents', () => {
  it('is named in one list, and nowhere else', () => {
    expect(where(/\.fairgarden\.org\/policies\/[a-z$]/)).toEqual(['lib/standards.ts'])
    expect(where(/org\/fairgarden\//)).toEqual(['lib/standards.ts'])
  })

  it('is asked in one place, by that list', () => {
    expect(where(/\bcreatePolicy\b|\bopenPolicy\b/)).toEqual(['lib/policy.ts'])
    expect(where(/\breceivePolicy\(/)).toEqual(['lib/policy-deliveries.ts'])
  })

  it('has a package for each', () => {
    expect(PACKAGES).toHaveLength(Object.keys(STANDARDS).length)
    expect(new Set(PACKAGES).size).toBe(PACKAGES.length)
    expect(PACKAGES).toContain('org/fairgarden/membership/policies/holding-office')
    for (const one of PACKAGES) expect(one).toMatch(/^org\/fairgarden\/[a-z]+\/policies\/[a-z-]+$/)
  })
})
