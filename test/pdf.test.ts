import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { NoPrinterError, printPage } from '@fairgarden/meetings/lib/pdf'

/** A page of this service as a PDF, with the browser that Playwright has installed. */

const asked: { path: string; cookie: string | undefined }[] = []
const server = http.createServer((request, response) => {
  asked.push({ path: request.url!, cookie: request.headers.cookie })
  if (request.url === '/elsewhere') return void response.writeHead(302, { location: '/page' }).end()
  if (request.url !== '/page') return void response.writeHead(404).end()
  // The browser says what it could load and run, in what it asks for next.
  response
    .writeHead(200, { 'content-type': 'text/html' })
    .end('<!doctype html><title>Minutes</title><h1>Minutes</h1><img src="/here.png"><img src="http://127.0.0.1:1/there.png"><script>new Image().src = "/ran.png"</script>')
})
let site = { url: '', base: '' }
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  site = { url: base, base }
})
afterAll(() => {
  server.closeAllConnections()
  server.close()
  vi.unstubAllEnvs()
})

const request = () => new Request(`${site.url}/page.pdf`, { headers: { cookie: 'fg_meetings_session=a.b=c; other=1' } })

it('is the page as whoever asked for it sees it, and nothing on it runs', async () => {
  const pdf = Buffer.from(await printPage(site, '/page', request(), 'The “Maple” garden & <others>'))
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(asked.map(({ path }) => path).filter((path) => path !== '/favicon.ico')).toEqual(['/page', '/here.png'])
  expect(asked[0].cookie).toBe('fg_meetings_session=a.b=c; other=1')
}, 60_000)

it('is none of a page that sends whoever asks somewhere else, or is not there', async () => {
  await expect(printPage(site, '/elsewhere', request(), '')).rejects.toThrow('the page to print answered 200 at /page')
  await expect(printPage(site, '/nowhere', request(), '')).rejects.toThrow('the page to print answered 404 at /nowhere')
}, 60_000)

it('says so where there is no browser to print with', async () => {
  vi.stubEnv('FG_MEETINGS_CHROMIUM', '/nowhere/chromium')
  await expect(printPage(site, '/page', request(), '')).rejects.toBeInstanceOf(NoPrinterError)
})
