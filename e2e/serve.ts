import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { writeVotes } from './votes.ts'
import { writeYear } from './year.ts'

/**
 * The service as the browser tests see it: built for production (the bundle is
 * where the worst bugs hide) and served on its own port, with a fresh embedded
 * database and storage every run, and the documents of a garden to go by
 * (`test/documents`, `year.ts`, and `votes.ts`). `E2E_DEV=1` serves `next dev` instead, which starts
 * faster while writing tests, and `E2E_SKIP_BUILD=1` the build there is.
 * `E2E_ONLY_BUILD=1` stops at the build: see `build.ts`.
 */

const ROOT = path.resolve(import.meta.dirname, '..')
const PORT = process.env.MEETINGS_PORT ?? '3160'
const DATA = path.join(ROOT, process.env.FG_MEETINGS_DATA_DIR ?? 'e2e/.data')
const dev = process.env.E2E_DEV === '1'

rmSync(DATA, { recursive: true, force: true })

const bin = (name: string) => path.join(ROOT, 'node_modules', '.bin', name)
if (!dev && process.env.E2E_SKIP_BUILD !== '1') {
  const { status } = spawnSync(bin('next'), ['build'], { cwd: ROOT, stdio: 'inherit' })
  if (status !== 0) process.exit(status ?? 1)
}
if (process.env.E2E_ONLY_BUILD === '1') process.exit(0)

const policy = path.join(DATA, 'policy')
mkdirSync(policy, { recursive: true })
cpSync(path.join(ROOT, 'test', 'documents'), path.join(policy, 'policies'), { recursive: true })
writeYear(path.join(policy, 'policies'))
writeVotes(path.join(policy, 'policies'))
execFileSync(bin('fg-policy'), ['build', '--minify'], { cwd: policy, stdio: 'ignore' })
const documents = {
  FG_POLICY_BUNDLE: path.join(policy, 'policies.min.tar.br'),
  FG_POLICY_WHOLE_BUNDLE: path.join(policy, 'policies.tar.gz'),
  // Made here, a moment ago.
  FG_POLICY_ALLOW_UNSIGNED: 'true',
}

const server = spawn(bin('next'), [dev ? 'dev' : 'start', '-p', PORT], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...documents } })
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => server.kill(signal))
server.on('exit', (code) => process.exit(code ?? 0))
