// next.config headers() — /api 응답은 no-store, 소셜 카드 이미지(/api/social/card)만 빠진다(라우트가
// 렌더된 카드에 하루 캐시를 직접 단다). 규칙은 Next 빌드가 routes-manifest 에 싣는 것과 같은 정규식
// (build-custom-route)으로 맞춰 본다: 같은 키는 나중 규칙이 이긴다.
import { describe, it, expect } from 'vitest'
import { buildCustomRoute } from 'next/dist/lib/build-custom-route'
import nextConfig from '../../next.config'

type Rule = { source: string; headers: Array<{ key: string; value: string }> }

async function cacheControlFor(pathname: string): Promise<string | undefined> {
  const rules = ((await nextConfig.headers?.()) ?? []) as Rule[]
  let value: string | undefined
  for (const rule of rules) {
    const { regex } = buildCustomRoute('header', { ...rule, source: rule.source })
    if (!new RegExp(regex).test(pathname)) continue
    for (const h of rule.headers) if (h.key.toLowerCase() === 'cache-control') value = h.value
  }
  return value
}

describe('next.config — /api Cache-Control', () => {
  it('소셜 카드 이미지는 설정이 Cache-Control 을 달지 않는다(라우트의 하루 캐시가 남는다)', async () => {
    expect(await cacheControlFor('/api/social/card')).toBeUndefined()
    expect(await cacheControlFor('/api/social/card/')).toBeUndefined()
  })

  it('자동 만화 그림도 라우트의 하루 캐시가 남는다', async () => {
    const id = '0b0f6c1e-1f3f-4a55-9d0b-3f4f1f0c9a11'
    expect(await cacheControlFor(`/api/social/toon/2027-01-04/${id}/0`)).toBeUndefined()
    expect(await cacheControlFor('/api/social/toon')).toBe('no-store, max-age=0')
    expect(await cacheControlFor('/api/admin/social/toons')).toBe('no-store, max-age=0')
  })

  it('무료 결과 다음 카드(/api/next-card)는 라우트의 1분 캐시가 남는다', async () => {
    expect(await cacheControlFor('/api/next-card')).toBeUndefined()
    expect(await cacheControlFor('/api/next-card/x')).toBe('no-store, max-age=0')
    expect(await cacheControlFor('/api/next-cards')).toBe('no-store, max-age=0')
  })

  it('다른 /api 경로는 그대로 no-store — 비슷한 이름·하위 경로·/api 자체 포함', async () => {
    for (const p of [
      '/api',
      '/api/',
      '/api/health',
      '/api/social',
      '/api/social/cards',
      '/api/social/card-preview',
      '/api/social/card/extra',
      '/api/admin/social/card',
      '/api/webhook/stripe',
      '/api/cron/social-publish',
    ]) {
      expect(await cacheControlFor(p), p).toBe('no-store, max-age=0')
    }
  })

  it('페이지·정적 파일 규칙은 그대로', async () => {
    expect(await cacheControlFor('/pricing')).toBe(
      'public, s-maxage=900, stale-while-revalidate=86400'
    )
    expect(await cacheControlFor('/images/logo.png')).toBe('public, max-age=31536000, immutable')
  })
})
