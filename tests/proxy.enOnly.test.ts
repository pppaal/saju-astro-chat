/**
 * src/proxy.ts — 영어 전용(owner decision 20, KO_ENABLED=false 기본값) 동작.
 *
 * - /ko · /ko/ · /ko/* 는 영어 URL 로 308(쿼리 유지, ?lang/?locale 핀만 제거). /ko/api/* 는 손대지 않는다.
 * - ?lang=ko · ?locale=ko · locale=ko 쿠키 · Accept-Language ko 는 무시 → x-locale/Content-Language 'en'.
 * - locale 쿠키는 쓰지도 덮어쓰지도 않는다 — 저장된 locale=ko 는 그대로 남아(무시되다가) KO 를
 *   다시 켜면 다시 유효해진다. 아래 'switch flip' 블록이 켠 뒤 ko 로 돌아오는지 지킨다.
 * - /ko//evil.com 같은 이중 슬래시는 접어서 같은 오리진 경로로만 리다이렉트한다(오픈 리다이렉트 방지).
 * - 리다이렉트 목적지를 다시 proxy 에 넣어도 또 리다이렉트되지 않는다(루프 없음).
 * 한국어 재활성화(KO_ENABLED=true) 경로는 tests/proxy.test.ts 가 스위치를 켜서 지킨다.
 */

import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'
import { KO_ENABLED } from '@/i18n/localeSwitch'

const ORIGIN = 'http://localhost:3000'

function req(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; cookies?: Record<string, string> }
) {
  const r = new NextRequest(`${ORIGIN}${path}`, { method: init?.method ?? 'GET' })
  for (const [k, v] of Object.entries(init?.headers ?? {})) {
    r.headers.set(k, v)
  }
  for (const [k, v] of Object.entries(init?.cookies ?? {})) {
    r.cookies.set(k, v)
  }
  return r
}

/** NextResponse.next/rewrite 가 넘기는 요청 헤더 덮어쓰기(x-middleware-request-*)에서 x-locale 을 읽는다. */
function forwardedLocale(res: Response): string | null {
  return res.headers.get('x-middleware-request-x-locale')
}

function location(res: Response): URL {
  const raw = res.headers.get('location')
  expect(raw).toBeTruthy()
  return new URL(raw!)
}

describe('locale switch default', () => {
  it('ships EN-only (KO_ENABLED=false)', () => {
    expect(KO_ENABLED).toBe(false)
  })
})

describe('proxy — EN-only: /ko URLs redirect permanently to the English path', () => {
  it('/ko → 308 /', () => {
    const res = proxy(req('/ko', { headers: { accept: 'text/html' } }))
    expect(res.status).toBe(308)
    expect(res.headers.get('location')).toBe(`${ORIGIN}/`)
  })

  it('/ko/ → 308 /', () => {
    const res = proxy(req('/ko/', { headers: { accept: 'text/html' } }))
    expect(res.status).toBe(308)
    expect(location(res).pathname).toBe('/')
  })

  it('/ko/tarot?x=1 → 308 /tarot?x=1 (query kept)', () => {
    const res = proxy(req('/ko/tarot?x=1', { headers: { accept: 'text/html' } }))
    expect(res.status).toBe(308)
    const loc = location(res)
    expect(loc.pathname).toBe('/tarot')
    expect(loc.search).toBe('?x=1')
  })

  it('/ko/pricing?lang=ko&x=1 → 308 /pricing?x=1 (lang pin dropped)', () => {
    const res = proxy(req('/ko/pricing?lang=ko&x=1', { headers: { accept: 'text/html' } }))
    expect(res.status).toBe(308)
    const loc = location(res)
    expect(loc.pathname).toBe('/pricing')
    expect(loc.searchParams.get('x')).toBe('1')
    expect(loc.searchParams.has('lang')).toBe(false)
  })

  it('drops ?locale too and keeps other params', () => {
    const res = proxy(req('/ko/tarot/cards/the-fool?locale=ko&utm_source=a', {}))
    expect(res.status).toBe(308)
    const loc = location(res)
    expect(loc.pathname).toBe('/tarot/cards/the-fool')
    expect(loc.searchParams.get('utm_source')).toBe('a')
    expect(loc.searchParams.has('locale')).toBe(false)
  })

  it('redirects even when the request is not HTML (crawlers) and with a ko cookie', () => {
    const res = proxy(
      req('/ko/faq', {
        headers: { accept: '*/*', 'accept-language': 'ko-KR,ko;q=0.9' },
        cookies: { locale: 'ko' },
      })
    )
    expect(res.status).toBe(308)
    expect(location(res).pathname).toBe('/faq')
  })

  it('no redirect loop: the redirect target is served, not redirected again', () => {
    for (const from of ['/ko', '/ko/', '/ko/tarot?x=1', '/ko/pricing?lang=ko&x=1']) {
      const first = proxy(req(from, { headers: { accept: 'text/html' } }))
      expect(first.status).toBe(308)
      const loc = location(first)
      const second = proxy(
        req(`${loc.pathname}${loc.search}`, {
          headers: { accept: 'text/html', 'accept-language': 'ko-KR' },
          cookies: { locale: 'ko' },
        })
      )
      expect(second.status).not.toBe(308)
      expect(second.headers.get('location')).toBeNull()
      expect(second.headers.get('Content-Language')).toBe('en')
    }
  })

  it('/ko/api/* is neither rewritten nor redirected (CSRF gate stays intact)', () => {
    const res = proxy(req('/ko/api/health', { headers: { accept: 'text/html' } }))
    expect(res.status).not.toBe(308)
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('/ko under a removed service still goes straight home (one hop)', () => {
    const res = proxy(req('/ko/astrology'))
    expect(res.status).toBe(307)
    expect(location(res).pathname).toBe('/')
  })

  it('/ko//evil.com stays on this origin (repeated slashes collapsed, no protocol-relative Location)', () => {
    // Next 는 같은 호스트 Location 을 상대경로로 줄인다 — 경로가 '//evil.com' 이면 그게 그대로
    // 프로토콜 상대 URL 이 되어 외부로 나간다. 목적지 경로는 반드시 단일 슬래시로 시작해야 한다.
    for (const [from, to] of [
      ['/ko//evil.com', '/evil.com'],
      ['/ko///evil.com/x?y=1', '/evil.com/x?y=1'],
      ['/ko/\\evil.com', '/evil.com'],
      ['/ko//\\evil.com', '/evil.com'],
      ['/ko//', '/'],
    ] as const) {
      const res = proxy(req(from, { headers: { accept: 'text/html' } }))
      expect(res.status).toBe(308)
      const raw = res.headers.get('location')!
      expect(raw).toBe(`${ORIGIN}${to}`)
      const loc = new URL(raw)
      expect(loc.origin).toBe(ORIGIN)
      expect(loc.pathname.startsWith('//')).toBe(false)
      expect(loc.pathname.includes('\\')).toBe(false)
    }
  })

  it('/ko//api/* is treated as an API path after collapsing (no redirect, no rewrite)', () => {
    const res = proxy(req('/ko//api/health', { headers: { accept: 'text/html' } }))
    expect(res.status).not.toBe(308)
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('/korea-page-like prefixes are untouched', () => {
    const res = proxy(req('/korea-page', { headers: { accept: 'text/html' } }))
    expect(res.status).not.toBe(308)
    expect(res.headers.get('location')).toBeNull()
  })
})

describe('proxy — EN-only: every locale signal resolves to en', () => {
  it('Accept-Language ko → en (Content-Language / x-locale), and no locale cookie is set', () => {
    const res = proxy(
      req('/', { headers: { accept: 'text/html', 'accept-language': 'ko-KR,ko;q=0.9' } })
    )
    expect(res.headers.get('Content-Language')).toBe('en')
    expect(forwardedLocale(res)).toBe('en')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('a stored locale=ko cookie is ignored but not overwritten', () => {
    const res = proxy(req('/', { headers: { accept: 'text/html' }, cookies: { locale: 'ko' } }))
    expect(res.headers.get('Content-Language')).toBe('en')
    expect(forwardedLocale(res)).toBe('en')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('ko cookie + Accept-Language ko together still give en', () => {
    const res = proxy(
      req('/tarot', {
        headers: { accept: 'text/html', 'accept-language': 'ko' },
        cookies: { locale: 'ko' },
      })
    )
    expect(res.status).not.toBe(308)
    expect(forwardedLocale(res)).toBe('en')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('a stored locale=en cookie is kept (no Set-Cookie churn)', () => {
    const res = proxy(req('/', { headers: { accept: 'text/html' }, cookies: { locale: 'en' } }))
    expect(res.headers.get('Content-Language')).toBe('en')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('?lang=ko is ignored', () => {
    const res = proxy(
      req('/integrated-report?date=1990-01-01&lang=ko', { headers: { accept: 'text/html' } })
    )
    expect(res.status).not.toBe(308)
    expect(res.headers.get('Content-Language')).toBe('en')
    expect(forwardedLocale(res)).toBe('en')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('?locale=ko on an RSC request is ignored', () => {
    const res = proxy(req('/pricing?locale=ko', { headers: { rsc: '1' } }))
    expect(forwardedLocale(res)).toBe('en')
  })
})

// 스위치를 다시 켰을 때(KO_SWITCH=true) 영어 전용 기간의 방문자가 한국어로 돌아오는지 —
// 영어 전용 중 proxy 가 남긴 쿠키(이제는 없음)를 그대로 들고 KO-on proxy 로 다시 요청한다.
describe('proxy — switch flip after EN-only visits restores Korean', () => {
  async function loadKoOnProxy() {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    try {
      return (await import('@/proxy')).proxy
    } finally {
      vi.doUnmock('@/i18n/localeSwitch')
    }
  }

  /** 브라우저처럼: 요청 때 보낸 쿠키 + 응답 Set-Cookie 를 합친 다음 요청용 쿠키. */
  function carried(sent: Record<string, string>, res: ReturnType<typeof proxy>) {
    const jar: Record<string, string> = { ...sent }
    for (const c of res.cookies.getAll()) jar[c.name] = c.value
    return jar
  }

  it('Accept-Language ko visitor with no cookie: EN now, ko after the flip', async () => {
    const headers = { accept: 'text/html', 'accept-language': 'ko-KR,ko;q=0.9' }
    const enRes = proxy(req('/', { headers }))
    expect(enRes.headers.get('Content-Language')).toBe('en')
    const jar = carried({}, enRes)
    expect(jar.locale).toBeUndefined()

    const koOnProxy = await loadKoOnProxy()
    const koRes = koOnProxy(req('/', { headers, cookies: jar }))
    expect(koRes.headers.get('Content-Language')).toBe('ko')
    expect(forwardedLocale(koRes)).toBe('ko')
  })

  it('a visitor who had picked ko keeps locale=ko through EN-only and gets ko after the flip', async () => {
    const headers = { accept: 'text/html', 'accept-language': 'en-US,en;q=0.9' }
    const enRes = proxy(req('/tarot', { headers, cookies: { locale: 'ko' } }))
    expect(enRes.headers.get('Content-Language')).toBe('en')
    const jar = carried({ locale: 'ko' }, enRes)
    expect(jar.locale).toBe('ko')

    const koOnProxy = await loadKoOnProxy()
    const koRes = koOnProxy(req('/tarot', { headers, cookies: jar }))
    expect(koRes.headers.get('Content-Language')).toBe('ko')
  })
})
