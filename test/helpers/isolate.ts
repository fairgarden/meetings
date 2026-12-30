import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll } from 'vitest'
import { setAhead } from './clock.ts'

/**
 * Run before every test file: should anything reach for the embedded
 * database without a test database set up — a config read too early, say —
 * it starts an empty one of its own in a temporary directory, never the
 * development database in .data/meetings. It is on the day that the run is to
 * be on: see `clock.ts`.
 */
if (process.env.TEST_NOW) setAhead(Date.parse(process.env.TEST_NOW) - Date.now())

const dir = mkdtempSync(path.join(tmpdir(), 'fg-meetings-test-'))
process.env.FG_MEETINGS_DATA_DIR = dir
// Below the ports that connections are made from: one of those can have any port above 32767 for a moment.
process.env.FG_MEETINGS_EMBEDDED_DATABASE_PORT = String(20000 + (process.pid % 1000))
// Nor another file's S3, which goes when that file is done.
process.env.FG_MEETINGS_EMBEDDED_S3_PORT = String(21000 + (process.pid % 1000))

afterAll(() => rmSync(dir, { recursive: true, force: true }))
