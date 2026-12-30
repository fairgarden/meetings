import { readdirSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { openApiFor } from '@fairgarden/meetings/lib/openapi'
import { ROOT } from './helpers/database'

const API = path.join(ROOT, 'app/api/[tenant]/v1alpha1')

it('describes every address that there is, and no other', async () => {
  const { paths, components } = JSON.parse(JSON.stringify(openApiFor({ url: 'https://11th.garden/meetings', issuer: 'https://11th.garden/id' })))
  const routes = readdirSync(API, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('/route.ts'))
  expect(routes.length).toBeGreaterThan(0)
  expect(Object.keys(paths).sort()).toEqual(routes.map((file) => `/api/v1alpha1/${path.dirname(file).replaceAll(/\[(\w+)\]/g, '{$1}')}`).sort())
  for (const file of routes) {
    const { POST, GET, PUT } = (await import(path.join(API, file))) as Record<string, unknown>
    const described = Object.keys(paths[`/api/v1alpha1/${path.dirname(file).replaceAll(/\[(\w+)\]/g, '{$1}')}`])
    expect(described.sort(), file).toEqual([...(GET ? ['get'] : []), ...(POST ? ['post'] : []), ...(PUT ? ['put'] : [])])
  }
  // What each names is there to be found.
  for (const [, name] of JSON.stringify(paths).matchAll(/"#\/components\/schemas\/(\w+)"/g)) expect(Object.keys(components.schemas)).toContain(name)
  for (const { security } of Object.values(paths).flatMap((one) => Object.values(one as object)) as { security: Record<string, unknown>[] }[]) for (const scheme of security.flatMap((one) => Object.keys(one))) expect(Object.keys(components.securitySchemes)).toContain(scheme)
})
