/**
 * GET /offline — 서비스워커가 프리캐시하는 자체 완결 오프라인 문서(FX-10).
 */
import { describe, it, expect } from 'vitest'
import { GET } from '@/app/offline/route'

describe('GET /offline', () => {
  it('영어 HTML 문서를 noindex 로 돌려주고, proxy 가 준 nonce 를 인라인 스크립트에 싣는다', async () => {
    const res = GET(
      new Request('http://localhost/offline', {
        headers: { accept: 'text/html', 'x-locale': 'ko', 'x-nonce': 'nonce-xyz' },
      })
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/^text\/html/)
    expect(res.headers.get('x-robots-tag')).toMatch(/noindex/)
    const html = await res.text()
    expect(html).toContain('<html lang="en">')
    expect(html).toContain('<title>Offline · DestinyPal</title>')
    expect(html).toContain('<script nonce="nonce-xyz">')
    expect(html).not.toMatch(/[\uac00-\ud7a3]/)
  })

  it('SW 프리캐시처럼 헤더가 없어도 동작한다(nonce 생략)', async () => {
    const html = await GET(new Request('http://localhost/offline')).text()
    expect(html).toContain('id="offline-retry"')
    expect(html).not.toContain('nonce=')
  })
})
