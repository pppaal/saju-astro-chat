// @vitest-environment node
/**
 * 가역성 증명 — 로케일 스위치를 켜면(KO_ENABLED=true) 영어 전용 이전 동작이 그대로 돌아온다.
 * (owner decision 20: "Korean code and ko/en pairs stay behind ONE switch".)
 *
 * /ko 리라이트 · ko 쿠키/Accept-Language · sitemap /ko 쌍 · hreflang ko-KR · ko → KRW ·
 * next.config 의 /ko 목적지 · robots 의 /ko 변형 · 'ko' 소셜 자동 발행.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

import { KO_ENABLED, ENABLED_LOCALES, enabledLocale } from '@/i18n/localeSwitch'
import { proxy } from '@/proxy'
import sitemap from '@/app/sitemap'
import robots from '@/app/robots'
import { generateLocalizedMetadata } from '@/components/seo/SEO'
import { metadata as rootMetadata } from '@/app/layout'
import { currencyForLocale } from '@/lib/config/pricing'
import { resolveCounselorLang } from '@/lib/destiny/counselorRequest'
import { autoPublishLocales } from '@/lib/social/publish'
import nextConfig from '../../next.config'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

afterEach(() => vi.unstubAllEnvs())

describe('KO re-enabled (switch flipped on)', () => {
  it('the switch reports ko as served', () => {
    expect(KO_ENABLED).toBe(true)
    expect(ENABLED_LOCALES).toEqual(['en', 'ko'])
    expect(enabledLocale('ko')).toBe('ko')
    expect(enabledLocale(undefined, 'ko')).toBe('ko')
  })

  it('proxy rewrites /ko/pricing to /pricing with locale ko (no redirect)', () => {
    const r = new NextRequest('http://localhost:3000/ko/pricing')
    r.headers.set('accept', 'text/html')
    const res = proxy(r)
    expect(res.status).not.toBe(308)
    expect(res.headers.get('x-middleware-rewrite')).toContain('/pricing')
    expect(res.headers.get('Content-Language')).toBe('ko')
  })

  it('proxy honours Accept-Language ko again', () => {
    const r = new NextRequest('http://localhost:3000/')
    r.headers.set('accept', 'text/html')
    r.headers.set('accept-language', 'ko-KR,ko;q=0.9')
    expect(proxy(r).headers.get('Content-Language')).toBe('ko')
  })

  it('sitemap lists /ko twins with ko alternates', () => {
    const entries = sitemap()
    expect(entries.some((e) => e.url === `${BASE}/ko/pricing`)).toBe(true)
    const pricing = entries.find((e) => e.url === `${BASE}/pricing`)
    expect((pricing?.alternates?.languages as Record<string, string>).ko).toBe(`${BASE}/ko/pricing`)
  })

  it('hreflang carries ko-KR again (page metadata and root layout)', () => {
    const meta = generateLocalizedMetadata(
      { en: { title: 'a', description: 'b' }, ko: { title: '가', description: '나' } },
      'ko'
    )
    expect(meta.alternates?.canonical).toBe(`${BASE}/ko`)
    expect((meta.alternates?.languages as Record<string, string>)['ko-KR']).toBe(`${BASE}/ko`)
    expect((rootMetadata.alternates?.languages as Record<string, string>)['ko-KR']).toBe('/ko')
  })

  it('ko maps to KRW and ko counselor prompts again', () => {
    expect(currencyForLocale('ko')).toBe('KRW')
    const req = { cookies: { get: () => undefined } }
    expect(resolveCounselorLang({ lang: 'ko' }, req)).toBe('ko')
    expect(resolveCounselorLang({}, req)).toBe('ko')
  })

  it('next.config sends /ko legacy paths to /ko destinations; robots blocks /ko variants', async () => {
    type Redirect = { source: string; destination: string }
    const list = await (nextConfig as { redirects: () => Promise<Redirect[]> }).redirects()
    expect(list.find((r) => r.source === '/ko/free')?.destination).toBe('/ko')
    expect(list.find((r) => r.source === '/ko/tarot/couple/:path*')?.destination).toBe('/ko/tarot')
    const rules = robots().rules
    const first = Array.isArray(rules) ? rules[0] : rules
    expect(first.disallow).toContain('/ko/profile/')
  })

  it('social auto-publish includes ko again', () => {
    vi.stubEnv('SOCIAL_AUTO_PUBLISH', 'true')
    expect(autoPublishLocales()).toEqual(['ko', 'en'])
  })
})
