/**
 * Tests for src/proxy.ts (Next 16 middleware — CSRF + locale + CSP).
 *
 * 커버: 삭제 서비스 경로 리다이렉트, API 라우트의 CSRF(메서드/스킵/오리진),
 * HTML 응답의 CSP/로케일 헤더와 로케일 쿠키.
 *
 * 이 파일은 로케일 스위치를 **켠 상태(KO_ENABLED=true)** 로 돈다 — 한국어 재활성화 경로
 * (/ko 리라이트 · ?lang/쿠키/Accept-Language ko) 가 계속 동작하는지 지키는 회귀 테스트.
 * 제품 기본값(영어 전용) 동작은 tests/proxy.enOnly.test.ts.
 */

import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'

vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

const ORIGIN = 'http://localhost:3000'

function req(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; cookies?: Record<string, string> }
) {
  const r = new NextRequest(`${ORIGIN}${path}`, { method: init?.method ?? 'GET' })
  // undici strips forbidden header names (origin/host) from the Request
  // constructor in this environment, so set them after construction.
  for (const [k, v] of Object.entries(init?.headers ?? {})) {
    r.headers.set(k, v)
  }
  if (init?.cookies) {
    for (const [k, v] of Object.entries(init.cookies)) {
      r.cookies.set(k, v)
    }
  }
  return r
}

describe('proxy — removed service routes', () => {
  it('삭제된 공개 서비스 경로는 홈으로 307 리다이렉트', () => {
    const res = proxy(req('/astrology'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(`${ORIGIN}/`)
  })

  it('삭제 서비스의 하위 경로도 리다이렉트', () => {
    const res = proxy(req('/saju/result'))
    expect(res.status).toBe(307)
  })

  it('삭제 서비스 prefix 와 같은 이름의 API 경로는 리다이렉트하지 않는다', () => {
    const res = proxy(req('/api/astrology', { method: 'GET' }))
    expect(res.status).not.toBe(307)
  })
})

describe('proxy — API CSRF gating', () => {
  it('비변경 메서드(GET)는 통과한다', () => {
    const res = proxy(req('/api/me/foo', { method: 'GET' }))
    expect(res.status).not.toBe(403)
  })

  it('CSRF 스킵 라우트(stripe webhook)는 origin 없이도 통과', () => {
    const res = proxy(req('/api/webhook/stripe', { method: 'POST' }))
    expect(res.status).not.toBe(403)
  })

  it('CSRF 스킵 prefix(/api/auth/...)는 통과', () => {
    const res = proxy(req('/api/auth/callback/google', { method: 'POST' }))
    expect(res.status).not.toBe(403)
  })

  it('변경 메서드(POST)에 유효하지 않은 origin 이면 403', () => {
    const res = proxy(
      req('/api/me/push-subscription', {
        method: 'POST',
        headers: { origin: 'https://evil.example.com', host: 'localhost:3000' },
      })
    )
    expect(res.status).toBe(403)
  })

  it('변경 메서드라도 동일 호스트 origin 이면 통과', () => {
    const res = proxy(
      req('/api/me/push-subscription', {
        method: 'POST',
        headers: { origin: ORIGIN, host: 'localhost:3000' },
      })
    )
    expect(res.status).not.toBe(403)
  })

  it('DELETE 도 변경 메서드로 origin 검증 대상', () => {
    const res = proxy(
      req('/api/me/push-subscription', {
        method: 'DELETE',
        headers: { origin: 'https://evil.example.com', host: 'localhost:3000' },
      })
    )
    expect(res.status).toBe(403)
  })
})

describe('proxy — non-API requests', () => {
  it('HTML 이 아닌 요청은 헤더 가공 없이 통과', () => {
    const res = proxy(req('/some.png', { headers: { accept: 'image/png' } }))
    expect(res.headers.get('Content-Security-Policy')).toBeNull()
  })

  it('HTML 요청에 CSP / Content-Language / Vary 헤더를 붙인다', () => {
    const res = proxy(
      req('/', { headers: { accept: 'text/html', 'accept-language': 'ko-KR,ko;q=0.9' } })
    )
    const csp = res.headers.get('Content-Security-Policy')
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain('script-src')
    expect(csp).toContain('nonce-')
    expect(res.headers.get('Content-Language')).toBe('ko')
    expect(res.headers.get('Vary')).toBe('Cookie, Accept-Language')
  })

  it('Accept-Language 기반 로케일을 첫 방문 시 쿠키로 저장한다', () => {
    const res = proxy(
      req('/', { headers: { accept: 'text/html', 'accept-language': 'ko-KR,ko;q=0.9' } })
    )
    const cookie = res.cookies.get('locale')
    expect(cookie?.value).toBe('ko')
  })

  it('지원하지 않는 Accept-Language 는 기본 로케일(en)로 폴백', () => {
    const res = proxy(
      req('/', { headers: { accept: 'text/html', 'accept-language': 'fr-FR,fr;q=0.9' } })
    )
    expect(res.headers.get('Content-Language')).toBe('en')
  })

  it('Accept-Language 헤더가 없으면 기본 로케일(en)', () => {
    const res = proxy(req('/', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('Content-Language')).toBe('en')
  })

  it('locale 쿠키가 이미 있으면 그 값을 쓰고 쿠키를 다시 굽지 않는다', () => {
    const res = proxy(
      req('/', {
        headers: { accept: 'text/html', 'accept-language': 'en-US' },
        cookies: { locale: 'ko' },
      })
    )
    expect(res.headers.get('Content-Language')).toBe('ko')
    // fromCookie=true 이므로 Set-Cookie 를 다시 굽지 않는다
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('?lang 쿼리 핀이 로케일을 강제하고 쿠키로 저장한다(공유 링크 일관성)', () => {
    // 영어 브라우저인데 ?lang=ko 공유 링크 — 전역 UI(동의·헤더)까지 한국어로.
    const res = proxy(
      req('/integrated-report?date=1990-01-01&lang=ko', {
        headers: { accept: 'text/html', 'accept-language': 'en-US' },
      })
    )
    expect(res.headers.get('Content-Language')).toBe('ko')
    expect(res.cookies.get('locale')?.value).toBe('ko')
  })

  it('?lang 핀은 기존 쿠키보다 우선한다(리포트 본문과 전역 UI 일치)', () => {
    const res = proxy(
      req('/integrated-report?lang=en', {
        headers: { accept: 'text/html', 'accept-language': 'ko-KR' },
        cookies: { locale: 'ko' },
      })
    )
    expect(res.headers.get('Content-Language')).toBe('en')
  })

  it('지원하지 않는 ?lang 값은 무시하고 쿠키/헤더로 폴백', () => {
    const res = proxy(
      req('/?lang=fr', {
        headers: { accept: 'text/html', 'accept-language': 'en-US' },
        cookies: { locale: 'ko' },
      })
    )
    expect(res.headers.get('Content-Language')).toBe('ko')
  })

  // Next 는 요청 헤더의 CSP 에서 nonce 를 읽어 자기 스크립트에 붙인다. 응답에만 실으면 `next start`
  // 에서는 되고 운영에서는 모든 스크립트가 막힌다(단추가 전부 죽음). 그래서 요청 쪽을 따로 지킨다.
  it.each(['/', '/auth/signin?callbackUrl=%2Fadmin', '/admin/users', '/ko/pricing'])(
    'HTML 요청 %s: 페이지를 그리는 쪽에도 응답과 똑같은 CSP 를 넘긴다',
    (path) => {
      const res = proxy(req(path, { headers: { accept: 'text/html' } }))
      const csp = res.headers.get('Content-Security-Policy')
      const nonce = res.headers.get('x-middleware-request-x-nonce')
      expect(nonce).toMatch(/^[0-9a-f-]{36}$/)
      expect(csp).toContain(`'nonce-${nonce}'`)
      expect(res.headers.get('x-middleware-request-content-security-policy')).toBe(csp)
      const passed = (res.headers.get('x-middleware-override-headers') ?? '').split(',')
      expect(passed).toContain('content-security-policy')
      expect(passed).toContain('x-nonce')
    }
  )

  it('방문자가 보낸 CSP·nonce 헤더는 페이지로 넘어가지 않는다', () => {
    const sent = {
      'x-nonce': 'evil',
      'content-security-policy': "script-src 'nonce-evil'",
      'content-security-policy-report-only': "script-src 'nonce-evil'",
    }
    for (const accept of ['text/html', 'text/x-component']) {
      const res = proxy(req('/pricing', { headers: { ...sent, accept } }))
      const all = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join('\n')
      expect(all).not.toContain('evil')
      const passed = (res.headers.get('x-middleware-override-headers') ?? '').split(',')
      expect(passed).not.toContain('content-security-policy-report-only')
      expect(passed.includes('content-security-policy')).toBe(accept === 'text/html')
    }
  })

  it('/admin HTML 경로는 CSP 에 unsafe-eval 을 허용한다', () => {
    const res = proxy(req('/admin/dashboard', { headers: { accept: 'text/html' } }))
    const csp = res.headers.get('Content-Security-Policy')
    expect(csp).toContain("'unsafe-eval'")
  })

  // NOTE: 비프로덕션(test) 빌드에서는 _isProd=false 라 공개 경로의 script-src
  // 에도 'unsafe-eval' 이 포함된다(dev 편의). 따라서 admin 전용 분기는 prod
  // 빌드에서만 의미가 있으며, 여기서는 admin 경로가 CSP 를 생성하는지만 검증.
  it('admin 경로도 정상적으로 CSP / 로케일 헤더를 생성한다', () => {
    const res = proxy(req('/admin/dashboard', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'")
    expect(res.headers.get('Content-Language')).toBeTruthy()
  })
})

describe('proxy — admin path for the sign-in callback', () => {
  it('passes the requested admin path (with query) to the layout', () => {
    const res = proxy(req('/admin/users?q=user13', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/admin/users?q=user13')
  })

  it('sets it for RSC navigations too', () => {
    const res = proxy(req('/admin/automation', { headers: { rsc: '1' } }))
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/admin/automation')
  })

  it('drops a client-sent x-pathname on non-admin pages', () => {
    const res = proxy(
      req('/free', { headers: { accept: 'text/html', 'x-pathname': '//evil.example' } })
    )
    expect(res.headers.get('x-middleware-request-x-pathname')).toBeNull()
    expect(res.headers.get('x-middleware-override-headers') ?? '').not.toContain('x-pathname')
  })

  it('overwrites a client-sent x-pathname on admin pages', () => {
    const res = proxy(
      req('/admin/push', { headers: { accept: 'text/html', 'x-pathname': '//evil.example' } })
    )
    expect(res.headers.get('x-middleware-request-x-pathname')).toBe('/admin/push')
  })
})

describe('proxy — /ko 경로 프리픽스 (한국어 고유 URL)', () => {
  it('/ko 는 / 로 리라이트하고 로케일을 ko 로 강제한다', () => {
    const res = proxy(req('/ko', { headers: { accept: 'text/html', 'accept-language': 'en-US' } }))
    expect(res.headers.get('x-middleware-rewrite')).toContain(`${ORIGIN}/`)
    expect(res.headers.get('Content-Language')).toBe('ko')
    expect(res.cookies.get('locale')?.value).toBe('ko')
  })

  it('/ko 하위 경로는 스트립된 실제 경로로 리라이트한다', () => {
    const res = proxy(req('/ko/free', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('x-middleware-rewrite')).toContain('/free')
    expect(res.headers.get('x-middleware-rewrite')).not.toContain('/ko/')
    expect(res.headers.get('Content-Language')).toBe('ko')
  })

  it('accept 가 text/html 이 아니어도 /ko 는 리라이트된다(크롤러 대응)', () => {
    const res = proxy(req('/ko/free', { headers: { accept: '*/*' } }))
    expect(res.headers.get('x-middleware-rewrite')).toContain('/free')
    expect(res.headers.get('Content-Language')).toBe('ko')
  })

  it('en 쿠키가 있어도 /ko URL 이 우선하고 쿠키를 ko 로 갱신한다', () => {
    const res = proxy(
      req('/ko/free', { headers: { accept: 'text/html' }, cookies: { locale: 'en' } })
    )
    expect(res.headers.get('Content-Language')).toBe('ko')
    expect(res.cookies.get('locale')?.value).toBe('ko')
  })

  it('쿠키가 이미 ko 면 다시 굽지 않는다', () => {
    const res = proxy(
      req('/ko/free', { headers: { accept: 'text/html' }, cookies: { locale: 'ko' } })
    )
    expect(res.headers.get('Content-Language')).toBe('ko')
    expect(res.cookies.get('locale')).toBeUndefined()
  })

  it('/ko 아래 삭제 서비스 경로도 홈으로 리다이렉트한다', () => {
    const res = proxy(req('/ko/astrology'))
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe(`${ORIGIN}/`)
  })

  it('/ko/api 는 로케일 리라이트 대상이 아니다(CSRF 게이트 우회 방지)', () => {
    const res = proxy(req('/ko/api/saju', { method: 'GET', headers: { accept: 'text/html' } }))
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('/ko//evil.com 은 슬래시를 접어 같은 오리진의 /evil.com 으로만 리라이트한다', () => {
    const res = proxy(req('/ko//evil.com', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('x-middleware-rewrite')).toBe(`${ORIGIN}/evil.com`)
  })

  it('/ko//api/* 도 접은 뒤 API 로 판정해 리라이트하지 않는다', () => {
    const res = proxy(req('/ko//api/saju', { headers: { accept: 'text/html' } }))
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it('/korea-page 같은 유사 프리픽스는 건드리지 않는다', () => {
    const res = proxy(
      req('/korea-page', { headers: { accept: 'text/html', 'accept-language': 'en-US' } })
    )
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
    expect(res.headers.get('Content-Language')).toBe('en')
  })
})

describe('proxy — addresses with a broken % sign', () => {
  const html = { headers: { accept: 'text/html' } }

  it.each([
    ['/blog/100%', '/blog/100~/~/~/~'],
    ['/shared/%E0', '/shared/~E0/~/~/~'],
    ['/blog/a%zz?utm=1', '/blog/a~zz/~/~/~?utm=1'],
  ])('%s leads to an address that no page has, so "not found" shows', (path, served) => {
    const res = proxy(req(path, html))
    expect(res.headers.get('x-middleware-rewrite')).toBe(`${ORIGIN}${served}`)
    expect(res.headers.get('location')).toBeNull()
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'")
  })

  it('also for a caller that does not ask for a web page, such as a link checker', () => {
    const res = proxy(req('/blog/100%', { headers: { accept: '*/*' } }))
    expect(res.headers.get('x-middleware-rewrite')).toBe(`${ORIGIN}/blog/100~/~/~/~`)
    const readable = proxy(req('/blog/what-is-saju', { headers: { accept: '*/*' } }))
    expect(readable.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it.each(['/blog/caf%C3%A9', '/blog/100%25', '/fortune/rat', '/'])('%s stays as it is', (path) => {
    expect(proxy(req(path, html)).headers.get('x-middleware-rewrite')).toBeNull()
  })
})

describe('proxy config', () => {
  it('matcher 는 앱/API 경로는 잡고 정적 자산은 제외한다', async () => {
    const { config } = await import('@/proxy')
    const patterns = Array.isArray(config.matcher) ? config.matcher : [config.matcher]
    expect(patterns).toHaveLength(1)
    const re = new RegExp(`^${patterns[0]}$`)
    // 앱·API·RSC 경로는 매칭
    expect(re.test('/')).toBe(true)
    expect(re.test('/api/saju')).toBe(true)
    expect(re.test('/destiny-counselor')).toBe(true)
    // 정적 자산·파비콘은 제외(매 요청 헛돌지 않게)
    expect(re.test('/_next/static/chunks/main.js')).toBe(false)
    expect(re.test('/_next/image')).toBe(false)
    expect(re.test('/favicon.ico')).toBe(false)
    expect(re.test('/logo.png')).toBe(false)
    expect(re.test('/fonts/inter.woff2')).toBe(false)
  })
})
