// @vitest-environment node
/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — SEO 표면.
 *
 * hreflang 은 en + x-default 만, OpenGraph 는 en_US(ko_KR 대체 없음), JSON-LD inLanguage 는 en-US,
 * 서버 로캘이 x-locale=ko 여도 메타·canonical 은 영어, robots 에 /ko 변형 없음, manifest lang en,
 * next.config 의 /ko 레거시 리다이렉트는 영어 최종 목적지로 한 번에 간다.
 * 한국어 재활성화 경로는 tests/i18n/localeSwitch.koEnabled.test.ts 와 기존 SEO 테스트(스위치 on)가 지킨다.
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi } from 'vitest'

// 서버 로캘을 'ko' 로 실어도(옛 x-locale) 영어가 나와야 한다.
vi.mock('next/headers', () => ({
  headers: async () => new Map([['x-locale', 'ko']]),
  cookies: async () => ({ get: () => ({ value: 'ko' }) }),
}))

import { generateJsonLd, generateLocalizedMetadata, getServerLocale } from '@/components/seo/SEO'
import { metadata as rootMetadata } from '@/app/layout'
import { metadata as blogMetadata } from '@/app/blog/page'
import { generateMetadata as blogPostMetadata } from '@/app/blog/[slug]/page'
import robots from '@/app/robots'
import nextConfig from '../../next.config'
import { blogPosts } from '@/data/blog-posts'
import { isBlockedBlogPost } from '@/data/blog/publicFilters'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
const ROOT = path.resolve(__dirname, '../..')

function languageKeys(meta: { alternates?: { languages?: unknown } | null }): string[] {
  return Object.keys((meta.alternates?.languages ?? {}) as Record<string, string>).sort()
}

describe('EN-only — server locale and localized metadata', () => {
  it('getServerLocale ignores x-locale=ko', async () => {
    expect(await getServerLocale()).toBe('en')
  })

  it('generateLocalizedMetadata(…, "ko") renders the English page with en/x-default hreflang only', () => {
    const meta = generateLocalizedMetadata(
      {
        en: { title: 'Fortune', description: 'English description' },
        ko: { title: '운세', description: '한국어 설명' },
        canonicalUrl: `${BASE}/fortune`,
      },
      'ko'
    )
    expect(meta.description).toBe('English description')
    expect(meta.alternates?.canonical).toBe(`${BASE}/fortune`)
    expect(languageKeys(meta)).toEqual(['en-US', 'x-default'])
    const og = meta.openGraph as { locale?: string; alternateLocale?: unknown; url?: string }
    expect(og.locale).toBe('en_US')
    expect(og.alternateLocale).toBeUndefined()
    expect(og.url).toBe(`${BASE}/fortune`)
  })

  it('JSON-LD declares en-US only', () => {
    expect(generateJsonLd({ type: 'WebSite' }).inLanguage).toEqual(['en-US'])
    expect(generateJsonLd({ type: 'WebPage', name: 'x' }).inLanguage).toEqual(['en-US'])
  })
})

describe('EN-only — root layout, blog', () => {
  it('root layout: hreflang en-US + x-default, og en_US without ko_KR, no Hangul keywords', () => {
    expect(languageKeys(rootMetadata)).toEqual(['en-US', 'x-default'])
    const og = rootMetadata.openGraph as { locale?: string; alternateLocale?: unknown }
    expect(og.locale).toBe('en_US')
    expect(og.alternateLocale).toBeUndefined()
    expect(JSON.stringify(rootMetadata.keywords)).not.toMatch(/[가-힣]/)
  })

  it('blog index: og en_US, hreflang without ko', () => {
    const og = blogMetadata.openGraph as { locale?: string; alternateLocale?: unknown }
    expect(og.locale).toBe('en_US')
    expect(og.alternateLocale).toBeUndefined()
    expect(languageKeys(blogMetadata)).toEqual(['en-US', 'x-default'])
  })

  it('blog post: og en_US, hreflang without ko', async () => {
    const post = blogPosts.find((p) => !isBlockedBlogPost(p))!
    const meta = await blogPostMetadata({ params: Promise.resolve({ slug: post.slug }) })
    const og = meta.openGraph as { locale?: string; alternateLocale?: unknown }
    expect(og.locale).toBe('en_US')
    expect(og.alternateLocale).toBeUndefined()
    expect(languageKeys(meta)).toEqual(['en-US', 'x-default'])
    expect(JSON.stringify(meta.alternates)).not.toContain('/ko')
  })
})

describe('EN-only — robots, manifest, next.config', () => {
  it('robots disallow has no /ko variants', () => {
    const rules = robots().rules
    const all = (Array.isArray(rules) ? rules : [rules]).flatMap((r) =>
      Array.isArray(r.disallow) ? r.disallow : r.disallow ? [r.disallow] : []
    )
    expect(all.length).toBeGreaterThan(0)
    expect(all.filter((p) => p.startsWith('/ko'))).toEqual([])
  })

  it('manifest.json lang is en with English name/description', () => {
    const manifest = JSON.parse(readFileSync(path.join(ROOT, 'public/manifest.json'), 'utf8'))
    expect(manifest.lang).toBe('en')
    expect(`${manifest.name} ${manifest.description}`).not.toMatch(/[가-힣]/)
  })

  it('legacy /ko redirects land on the English destination in one hop', async () => {
    type Redirect = { source: string; destination: string; permanent?: boolean }
    const list = await (nextConfig as { redirects: () => Promise<Redirect[]> }).redirects()
    const by = (src: string) => list.find((r) => r.source === src)
    expect(by('/ko/free')?.destination).toBe('/')
    expect(by('/ko/free')?.permanent).toBe(true)
    expect(by('/ko/tarot/couple/:path*')?.destination).toBe('/tarot')
    for (const r of list) {
      expect(r.destination === '/ko' || r.destination.startsWith('/ko/'), r.source).toBe(false)
    }
  })
})
