/**
 * public/push-sw.js 오프라인 폴백(FX-10) — 실제 SW 파일을 가짜 SW 전역에서 실행해 본다.
 *  - 캐시 이름을 올려(v3) 옛 디자인의 /offline 캐시를 activate 에서 지운다.
 *  - 설치 때 /offline 을 HTTP 캐시 우회 + Accept: text/html 로 프리캐시한다.
 *  - 페이지 이동이 네트워크 오류면 캐시된 /offline 을 준다(Vary 무시). 그 외 요청은 건드리지 않는다.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SW_SOURCE = readFileSync(resolve(__dirname, '../../../public/push-sw.js'), 'utf8')

type Listener = (event: Record<string, unknown>) => void

function loadSw(fetchImpl: (req: unknown) => Promise<unknown>) {
  const listeners: Record<string, Listener> = {}
  const cache = { add: vi.fn().mockResolvedValue(undefined) }
  const cachedOffline = { marker: 'cached-offline' }
  const caches = {
    open: vi.fn().mockResolvedValue(cache),
    keys: vi.fn().mockResolvedValue(['destinypal-offline-v2', 'destinypal-offline-v3', 'other']),
    delete: vi.fn().mockResolvedValue(true),
    match: vi.fn().mockResolvedValue(cachedOffline),
  }
  const self = {
    addEventListener: (type: string, fn: Listener) => {
      listeners[type] = fn
    },
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    registration: { showNotification: vi.fn() },
    location: { origin: 'https://destinypal.com' },
  }
  class FakeRequest {
    url: string
    init: Record<string, unknown>
    constructor(url: string, init: Record<string, unknown> = {}) {
      this.url = url
      this.init = init
    }
  }
  class FakeResponse {
    constructor(
      public body: unknown,
      public init: unknown
    ) {}
  }
  new Function('self', 'clients', 'caches', 'fetch', 'Response', 'Request', SW_SOURCE)(
    self,
    self.clients,
    caches,
    fetchImpl,
    FakeResponse,
    FakeRequest
  )
  return { listeners, cache, caches, cachedOffline, self }
}

async function runWaitUntil(listener: Listener, extra: Record<string, unknown> = {}) {
  let p: Promise<unknown> = Promise.resolve()
  listener({ waitUntil: (x: Promise<unknown>) => (p = x), ...extra })
  await p
}

describe('push-sw.js offline fallback', () => {
  it('install: /offline 을 v3 캐시에 Accept: text/html + cache:reload 로 프리캐시', async () => {
    const sw = loadSw(vi.fn())
    await runWaitUntil(sw.listeners.install)
    expect(sw.caches.open).toHaveBeenCalledWith('destinypal-offline-v3')
    const req = sw.cache.add.mock.calls[0][0] as { url: string; init: Record<string, unknown> }
    expect(req.url).toBe('/offline')
    expect(req.init).toMatchObject({ cache: 'reload', headers: { Accept: 'text/html' } })
    expect(sw.self.skipWaiting).toHaveBeenCalled()
  })

  it('activate: 옛 디자인 캐시(v2)와 다른 캐시를 지우고 v3 만 남긴다', async () => {
    const sw = loadSw(vi.fn())
    await runWaitUntil(sw.listeners.activate)
    const deleted = sw.caches.delete.mock.calls.map((c) => c[0])
    expect(deleted).toEqual(['destinypal-offline-v2', 'other'])
  })

  it('fetch: 오프라인 페이지 이동이면 캐시된 /offline 을 준다(Vary 무시)', async () => {
    const sw = loadSw(vi.fn().mockRejectedValue(new TypeError('offline')))
    let responded: Promise<unknown> | null = null
    sw.listeners.fetch({
      request: { method: 'GET', mode: 'navigate', url: 'https://destinypal.com/faq' },
      respondWith: (p: Promise<unknown>) => (responded = p),
    })
    expect(responded).not.toBeNull()
    await expect(responded).resolves.toBe(sw.cachedOffline)
    expect(sw.caches.match).toHaveBeenCalledWith('/offline', {
      ignoreSearch: true,
      ignoreVary: true,
    })
  })

  it('fetch: 자산·API 요청(non-navigate)은 가로채지 않는다', () => {
    const sw = loadSw(vi.fn())
    const respondWith = vi.fn()
    sw.listeners.fetch({
      request: { method: 'GET', mode: 'cors', url: 'https://destinypal.com/manifest.json' },
      respondWith,
    })
    expect(respondWith).not.toHaveBeenCalled()
  })
})
