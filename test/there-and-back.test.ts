import { beforeAll, expect, it, vi } from 'vitest'
import { declaredMigrations, migrate, readMigrations, rollback } from '@fairgarden/distribution/migrations'
import { addItem } from '@fairgarden/meetings/lib/agenda'
import { draftOf, sayRight } from '@fairgarden/meetings/lib/minutes/keeping'
import { wholeMeeting } from '@fairgarden/meetings/lib/meetings'
import { addWork } from '@fairgarden/meetings/lib/referrals/working'
import type { Site } from '@fairgarden/meetings/lib/site'
import { ROOT } from './helpers/database'
import { BLANK, useMeetings } from './helpers/meeting'
import { TENANT } from './helpers/neighbors'
import { ana, ben, dan } from './helpers/people'
import { doingAt, onIt, toCome } from './helpers/referring'

/** The migrations since there is something between a meeting and a committee, taken back and run again over what is in them. */

vi.mock('@fairgarden/meetings/lib/storage', () => ({ storage: async () => ({ upload: async () => undefined, download: async () => new Blob([]), delete: async () => undefined, has: () => false }) }))

const its = useMeetings()
const { siteOf, planned, inSession, database, neighbors, now, overAndSent, approving } = its
const { referred, over, held, decided } = doingAt(its)
let site: Site
beforeAll(() => void (site = siteOf()))

const TOOLS = 'committee:tool'
/** All that there is, but for what was run. */
const everything = async (): Promise<Record<string, Record<string, unknown>[]>> => {
  const { rows } = await database.pool.query("select table_name as name from information_schema.tables where table_name like 'meetings_%' and table_type = 'BASE TABLE' and table_name <> 'meetings_migrations' order by 1")
  const all: Record<string, Record<string, unknown>[]> = {}
  for (const { name } of rows) all[name] = (await database.pool.query(`select to_jsonb(t) as row from ${name} t order by to_jsonb(t)::text`)).rows.map(({ row }) => row)
  return all
}

it('go back and on again over a draft that waited, a report, and work, also in minutes that are approved', { timeout: 60_000 }, async () => {
  Object.assign(neighbors.drafts.get('plot-sizes')!, { approvals: [{ from: TOOLS, name: 'the Tool Committee', met: false }], wordForWord: false })
  const one = await planned({ title: 'Cold frame', motion: 'the organization build a cold frame by the shed.', moverName: 'Rosa P.' })
  const { id: draft } = await addItem(site, one.code, ana, { ...BLANK, kind: 'amendment', title: 'Smaller plots', draft: 'plot-sizes', mover: 'eva', approvals: neighbors.drafts.get('plot-sizes')!.approvals ?? [], wordForWord: false })
  const { id: work } = await addWork(site, one.code, ben, { committee: 'Tool Committee', tasks: [{ id: 'shears', title: 'sharpening the shears', due: null }] }, 'en')
  const [theirs, more] = [await toCome(site, TOOLS, dan, 12), await toCome(site, TOOLS, dan, 14)]
  await inSession(one)
  await referred(one, one.ids[0])
  await one.press('step', { step: `item:${work}` })
  await one.press('no-objection', { item: work })
  await overAndSent(one)

  const meeting = await held(theirs, dan)
  const { id: item } = (await onIt(theirs)).find(({ asks }) => asks!.what === 'report')!
  await meeting.press('step', { step: `item:${item}` })
  await meeting.press('recommend', { item, mover: 'Eva S.', recommends: 'adopt', report: 'We like it.' })
  await decided(meeting)
  await over(meeting)
  const theirNext = await held(more, dan)
  await sayRight(site, theirs, dan, 'chair', (await draftOf(site, theirs))!.digest)
  const minutes = (await now(more)).items.find(({ minutesOf }) => minutesOf === theirs)!
  await theirNext.press('step', { step: `item:${minutes.id}` })
  await theirNext.press('approve-minutes', { item: minutes.id })
  const next = await approving(one.code)
  await next.approve()
  await next.over()

  const itsState = async () => (await database.pool.query('select state from meetings_items where id = $1', [draft])).rows[0].state
  expect(await itsState()).toBe('waits')
  const migrations = declaredMigrations(ROOT)!
  const before = await everything()
  for (let nth = readMigrations(migrations.directory).length; nth > 19; nth -= 1) await rollback(database.pool, migrations.directory, migrations)
  expect(await itsState()).toBe('asked')
  await migrate(database.pool, migrations.directory, migrations)

  // What those have a place for is gone, and what waited was only asked for. The rest is as it was, and approved minutes can’t be written to.
  const after = await everything()
  const added = ['approvals', 'word_for_word', 'back_on', 'referral', 'asks', 'recommends', 'work', 'tasks', 'year', 'gone_by_itself', 'said_at']
  const rest = (rows: Record<string, unknown>[]) => rows.map((row) => Object.fromEntries(Object.entries(row).flatMap(([column, is]) => (added.includes(column) ? [] : [[column, column === 'state' && is === 'waits' ? 'asked' : is]])))).sort((one, other) => JSON.stringify(one).localeCompare(JSON.stringify(other)))
  expect(Object.keys(after)).toEqual(Object.keys(before))
  for (const name of Object.keys(before)) if (!['meetings_referrals', 'meetings_steps'].includes(name)) expect(rest(after[name]), name).toEqual(rest(before[name]))
  expect((await wholeMeeting(TENANT, one.code))!.items.length).toBeGreaterThan(2)
  await expect(database.pool.query("update meetings_items set title = 'Another' where meeting = $1", [one.code])).rejects.toThrow()
})
