import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach } from 'vitest'
import { HOLDERS, neighborsOf, PEOPLE, type Holder, type Person } from '../../e2e/neighbors.ts'

const isNotVera = ({ account }: { account: string }) => account !== 'vera'
/** Have Vera be there, who is the vice president, and so books the places. */
export const withVera = (neighbors: { people: Person[]; holders: Holder[] }): void => {
  neighbors.people = [...PEOPLE]
  neighbors.holders = [...HOLDERS]
}

/** The site tests act on, and where this service is for it. */
export const TENANT = '11th.garden'
export const SITE_URL = `https://${TENANT}`

/**
 * Members, procedure, delivery and who holds what at the id service, answering over HTTP as they do beside the
 * browser tests, each at the URL this service is told it is at. They check
 * what is signed by the keys this service has in its own database.
 */
export const useNeighbors = () => {
  let url = ''
  const neighbors = neighborsOf({
    url: () => url,
    asker: () => SITE_URL,
    id: () => `${url}/id`,
    keys: async () => ({ keys: await (await import('@fairgarden/meetings/lib/client-keys')).publishedKeys(TENANT) }) as never,
  })
  const plots = neighbors.drafts.get('plot-sizes')!
  const server = http.createServer((request, response) => {
    neighbors.handle(request, response).then(
      (taken) => void (taken || response.writeHead(404).end()),
      (error: unknown) => response.writeHead(500).end(String(error))
    )
  })
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    for (const name of ['members', 'procedure', 'delivery'] as const) process.env[`FG_MEETINGS_${name.toUpperCase()}_URL`] = neighbors.urlOf(name)
  })
  beforeEach(() => {
    neighbors.kept.length = 0
    // Nobody is the vice president, unless a test has it so: see `withVera`.
    neighbors.people = PEOPLE.filter(isNotVera)
    neighbors.holders = HOLDERS.filter(isNotVera)
    neighbors.free = {}
    neighbors.drafts = new Map([['plot-sizes', { ...plots }]])
    neighbors.votes = new Map()
    neighbors.decides.again()
    neighbors.does.again()
    neighbors.byLetter = []
    neighbors.suspended = undefined
    neighbors.instead = () => undefined
    neighbors.loses = () => false
  })
  afterAll(() => {
    server.closeAllConnections()
    server.close()
  })
  return neighbors
}
