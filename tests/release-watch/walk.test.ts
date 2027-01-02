// @vitest-environment node
//
// The browser look with a real Chrome, on little pages of a server on this machine. Skipped where no Chrome
// is installed; the machines that run the workflow have one.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { openChrome } from '../../scripts/release-watch/chrome.mjs'
import { walkAll, walkPage } from '../../scripts/release-watch/walk.mjs'
import { sha } from './world'

const NOW = sha('a')
const chrome = await openChrome()
type Way = {
  status?: number
  headers?: Record<string, string>
  commit?: string
  nonce?: string
  button?: string
  script?: string
}
const REACTS = `const b = document.querySelector('button')
  b['__reactProps$x'] = {}
  b.addEventListener('click', () => b.setAttribute('aria-expanded', 'true'))`
const BUTTON = '<button aria-haspopup="dialog" aria-expanded="false">Menu</button>'

describe.skipIf(!chrome)('one page in a real browser', () => {
  const ways = new Map<string, Way>()
  const got: string[] = []
  const passes: unknown[] = []
  let server: Server
  let base = ''

  beforeAll(async () => {
    server = createServer((ask, answer) => {
      got.push(`${ask.method} ${ask.url}`)
      passes.push(ask.headers['x-vercel-protection-bypass'])
      const way = ways.get(ask.url ?? '')
      if (!way) {
        answer.statusCode = 404
        return answer.end()
      }
      answer.writeHead(way.status ?? 200, {
        'content-type': 'text/html',
        'content-security-policy': "script-src 'self' 'nonce-good'",
        ...way.headers,
      })
      answer.end(`<!DOCTYPE html><html><head><meta name="baggage"
        content="sentry-release=${way.commit ?? NOW}"></head><body><header>${way.button ?? BUTTON}</header>
        <script nonce="${way.nonce ?? 'good'}">${way.script ?? REACTS}</script></body></html>`)
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await chrome?.close()
    server.close()
  })

  const walk = async (way: Way, more = {}) => {
    const path = `/p${ways.size}`
    ways.set(path, way)
    got.length = 0
    return walkPage(chrome, { base, path, commit: NOW, ...more } as any)
  }

  it('the button reacts: ok', async () => expect(await walk({})).toBe('ok'))
  it('the fault of 1 January, scripts without permission: broken', async () =>
    expect(await walk({ nonce: '' })).toBe('broken'))
  it('another version: no word about this one', async () =>
    expect(await walk({ commit: sha('b') })).toBe('other'))
  it('no version on the page: cannot', async () =>
    expect(await walk({ commit: 'x' })).toBe('cannot'))
  it('the host is late, or our code crashed', async () => {
    expect(await walk({ status: 504 })).toBe('cannot')
    expect(
      await walk({ status: 500, headers: { 'x-vercel-error': 'MIDDLEWARE_INVOCATION_FAILED' } })
    ).toBe('broken')
  })
  it('a button that is attached and does nothing: broken', { timeout: 30_000 }, async () =>
    expect(await walk({ script: `document.querySelector('button')['__reactProps$x'] = {}` })).toBe(
      'broken'
    )
  )
  it('sends nothing, counts nobody, asks no other house', async () => {
    const script = `${REACTS}
      fetch('/api/anything', { method: 'POST', body: 'x' }).catch(() => {})
      fetch('/api/track/visit').catch(() => {})
      fetch('https://example.com/').catch(() => {})
      navigator.sendBeacon('/api/csp-report', 'x')
      if (localStorage.getItem('destinypal-consent') === 'denied') fetch('/said-no')`
    expect(await walk({ script })).toBe('ok')
    await new Promise((done) => setTimeout(done, 300))
    const asked = got.filter((one) => !one.includes('favicon'))
    expect(asked).toEqual([expect.stringMatching(/^GET \/p\d+$/), 'GET /said-no'])
  })
  it('the pass for our own address reaches our own address', async () => {
    passes.length = 0
    expect(await walk({}, { pass: 'the-pass' })).toBe('ok')
    expect(passes[0]).toBe('the-pass')
  })
})

it('no browser on the machine: nobody can look, nobody is called dead', async () => {
  expect(await walkAll(null as never, { base: 'https://x.test', commit: NOW } as never)).toEqual({
    '/': 'cannot',
    '/calendar': 'cannot',
    '/tarot': 'cannot',
    '/2027': 'cannot',
  })
})
