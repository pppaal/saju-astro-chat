/**
 * 공유 결과 페이지(/r/[token]) 안의 모든 링크는 utm_source=share&utm_medium=<공유 종류> 를
 * 단다 — 방문 비콘이 이 값을 PageView 에 남겨 어드민 '출처별 방문'에서 공유 유입을 센다.
 * 종류마다 실제로 그려서 <main> 안의 링크를 본다(머리말 · 꼬리말은 사이트 공통이라 꼬리표가 없다).
 *
 * @vitest-environment node
 */
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SHARED_ROWS, type SharedRow } from './rows'

vi.mock('next/link', () => ({
  default: ({ href, children, prefetch: _p, ...rest }: Record<string, unknown>) =>
    React.createElement('a', { href, ...rest }, children as React.ReactNode),
}))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  usePathname: () => '/r/x',
  useRouter: () => ({}),
}))
vi.mock('@/lib/tarot/shareLink', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async (token: string) => SHARED_ROWS[token as SharedRow],
  bumpShareViews: async () => 12,
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import SharedReadingPage from '@/app/r/[token]/page'

async function links(token: SharedRow) {
  const page = await SharedReadingPage({ params: Promise.resolve({ token }) })
  const html = renderToStaticMarkup(page)
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
  return [...main.matchAll(/<a [^>]*href="([^"]+)"/g)].map(([, href]) =>
    href.replaceAll('&amp;', '&')
  )
}

const KINDS = Object.keys(SHARED_ROWS) as SharedRow[]

describe('/r/[token] share page CTAs carry share UTM tags', () => {
  it.each(KINDS)('%s: every link in the page names the share and its kind', async (kind) => {
    const found = await links(kind)
    expect(found.length).toBeGreaterThan(0)
    for (const href of found) {
      const query = new URL(href, 'https://x.test').searchParams
      expect(query.get('utm_source'), href).toBe('share')
      expect(query.get('utm_medium'), href).toBe(kind)
    }
  })

  // 받은 사람은 방금 본 것과 같은 무료 결과로 바로 간다: 달력 → 달력, 인생 곡선 → 인생 곡선.
  it.each([
    ['calendar', '/calendar'],
    ['day', '/calendar'],
    ['life', '/destiny'],
    ['report', '/integrated-report'],
    ['tarot', '/tarot/daily'],
    ['compatibility', '/compatibility/free'],
  ] as const)('%s: the button opens %s', async (kind, path) => {
    const paths = (await links(kind)).map((href) => new URL(href, 'https://x.test').pathname)
    expect(paths.filter((p) => p !== '/')).toContain(path)
    expect(new Set(paths.filter((p) => p !== '/'))).toEqual(new Set([path]))
  })

  it('the invite links keep their invite param (tags are appended, not replacing it)', async () => {
    for (const kind of ['report', 'compatibility'] as const) {
      const invites = (await links(kind)).map((href) =>
        new URL(href, 'https://x.test').searchParams.get('invite')
      )
      expect(invites, kind).toContain(kind)
    }
  })
})
