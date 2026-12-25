/**
 * /r/{token} — 쉬운 달력 공유(성장 계획 #5)를 저장된 행(fixture)으로 그린다.
 *
 * 로컬에는 공유 저장소(Upstash Redis)가 없어 실제 토큰을 만들 수 없다 — getShareLink 대역이 라우트가
 * 저장하는 꼴 그대로의 행(달: 표시 문자열 · 1일 요일 · 짧은 글, 하루: 표시 · 날짜 라벨 · 짧은 글)을
 * 돌려주고, 서버 컴포넌트를 HTML 로 그려 본다.
 *
 *  - 달: 표시 칸(7열 · 1일 앞 빈칸 = firstDow · 칸마다 data-mark)과 범례, 점수 숫자 · 곡선 없음.
 *  - 하루: 표시 이름(Best day)과 아이콘, 점수 숫자('/100') 없음.
 *  - 두 쪽 모두 출생 정보(생년월일 · 시각 · 출생지 · 출생 말) · 가격이 HTML 에 없다.
 *  - 링크 미리보기 이미지(opengraph-image)가 실제 PNG(1200×630)로 그려진다 — 원격 fetch 없이.
 *
 * @vitest-environment node
 */
import React from 'react'
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ShareLinkPayload } from '@/lib/tarot/shareLink'

vi.mock('next/link', () => ({
  default: ({ href, children, prefetch: _p, ...rest }: Record<string, unknown>) =>
    React.createElement('a', { href, ...rest }, children as React.ReactNode),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
}))
const rows = vi.hoisted(() => new Map<string, unknown>())
vi.mock('@/lib/tarot/shareLink', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/tarot/shareLink')>()),
  getShareLink: async (t: string) => rows.get(t) ?? null,
  bumpShareViews: async () => 3,
  siteBaseUrl: () => 'https://destinypal.com',
}))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/share/ogFont', () => ({ loadOgFonts: vi.fn(async () => []) }))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import SharedReadingPage, { generateMetadata } from '@/app/r/[token]/page'
import ShareOgImage from '@/app/r/[token]/opengraph-image'
import CalendarOgImage from '@/app/calendar/opengraph-image'
import YearOgImage from '@/app/2027/opengraph-image'
import { dayShareBody, monthShareBody } from '@/lib/calendar-engine/plain/shareCalendar'
import { makeMonth } from '../../components/calendar/fortune/fixture'

const month = makeMonth('2026-12')
const mb = monthShareBody(month, 'en')
const best = month.days.find((d) => d.k === 'best')!
const db = dayShareBody(best, 'en')

// 라우트가 createShareLink 에 넘기는 행과 같은 꼴(tests/app/api/calendarShareMarks.route.test.ts).
const MONTH_ROW: ShareLinkPayload = {
  v: 1,
  kind: 'calendar',
  isKo: false,
  periodLabel: mb.periodLabel,
  headline: mb.headline,
  highlights: mb.highlights,
  marks: mb.marks,
  firstDow: mb.firstDow,
}
const DAY_ROW: ShareLinkPayload = {
  v: 1,
  kind: 'day',
  isKo: false,
  dateLabel: db.dateLabel,
  score: db.score,
  tone: db.tone,
  headline: db.headline,
  subline: db.subline,
  mark: db.mark,
}

// 'Just your birth details: …' 는 받는 사람에게 건네는 CTA 안내라 출생 값이 아니다 — 출생 말 · 값만 본다.
const NO_BIRTH = [
  /birth[- ](?:year|month|day|hour|time|Venus|Moon|Sun)\b/i,
  /\b1995\b/,
  /6:40/,
  /Seoul/,
  /\bPig\b/,
  /Venus/,
  /latitude|longitude/i,
  /\$\d|credits?\b/i,
  /date=|time=|lat=|lng=|place=|name=/,
]

async function html(token: string) {
  const el = await SharedReadingPage({ params: Promise.resolve({ token }) })
  return renderToStaticMarkup(el as React.ReactElement)
}

beforeEach(() => {
  rows.clear()
  rows.set('m1', MONTH_ROW)
  rows.set('d1', DAY_ROW)
})

describe('/r/{token} — a shared plain month', () => {
  it('draws the mark grid: 7 columns, blanks before the 1st, one cell per day', async () => {
    const h = await html('m1')
    expect(h).toContain('data-testid="share-month-grid"')
    const marks = [...h.matchAll(/data-mark="(\w+)"/g)].map((m) => m[1])
    expect(marks).toEqual(month.days.map((d) => d.k))
    expect(h).toContain(mb.headline)
    expect(h).toContain('December 2026')
    expect(h).toContain('Take it easy')
    expect(h).toMatch(/compared with the other days of the same month/)
  })

  it('shows no birth data, no price and no score numbers', async () => {
    const h = await html('m1')
    for (const re of NO_BIRTH) expect(h, `matched ${re}`).not.toMatch(re)
    expect(h).not.toMatch(/\/100\b/)
  })

  it('the call to action is the plain /calendar link with share tags only', async () => {
    // Header and footer are the same on every page and carry no tags (as in shareCtaUtm.test.ts).
    const h = /<main[\s\S]*<\/main>/.exec(await html('m1'))![0]
    const hrefs = [...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, '&'))
    const cal = hrefs.filter((x) => x.startsWith('/calendar'))
    expect(cal.length).toBeGreaterThan(0)
    for (const x of cal) expect(x).toMatch(/^\/calendar\?utm_source=share&utm_medium=calendar/)
  })

  it('metadata: noindex, title from the headline', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ token: 'm1' }) })
    // absolute — the root template ('%s | DestinyPal') must not add the brand a second time.
    expect(meta.title).toEqual({ absolute: `${mb.headline} — DestinyPal` })
    expect(meta.robots).toEqual({ index: false, follow: false })
  })

  it('metadata: the canonical is this /r link, not the home page', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ token: 'm1' }) })
    expect(meta.alternates).toEqual({ canonical: '/r/m1' })
    const day = await generateMetadata({ params: Promise.resolve({ token: 'd1' }) })
    expect(day.alternates).toEqual({ canonical: '/r/d1' })
    expect(day.title).toEqual({ absolute: `${db.headline} — DestinyPal` })
    expect(JSON.stringify(day.title)).not.toContain('| DestinyPal')
  })
})

describe('/r/{token} — a shared plain day', () => {
  it('shows the mark name instead of a score', async () => {
    const h = await html('d1')
    expect(h).toContain('data-testid="share-day-mark"')
    expect(h).toContain('Best day')
    expect(h).toContain(db.dateLabel)
    expect(h).toContain(db.headline)
    expect(h).not.toMatch(/\/100\b/)
    expect(h).not.toContain(`>${db.score}<`)
  })

  it('shows no birth data and no price', async () => {
    const h = await html('d1')
    for (const re of NO_BIRTH) expect(h, `matched ${re}`).not.toMatch(re)
  })

  it('an old day share without a mark still shows its score (unchanged)', async () => {
    const { mark: _m, ...old } = DAY_ROW as Record<string, unknown>
    rows.set('d0', old)
    const h = await html('d0')
    expect(h).not.toContain('data-testid="share-day-mark"')
    expect(h).toContain(String(db.score))
  })
})

// ── 링크 미리보기 PNG — 원격 fetch 0(번들 폰트만, ogFont 는 대역) ──
const fetches: string[] = []
const realFetch = globalThis.fetch
beforeAll(() => {
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.startsWith('data:')) {
      fetches.push(url)
      throw new Error(`network blocked in test: ${url}`)
    }
    return realFetch(input as RequestInfo, init)
  }) as typeof fetch
})
afterAll(() => {
  globalThis.fetch = realFetch
})

async function pngSize(res: Response) {
  expect(res.headers.get('content-type')).toBe('image/png')
  const buf = Buffer.from(await res.arrayBuffer())
  expect(buf.subarray(1, 4).toString('latin1')).toBe('PNG')
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bytes: buf.length }
}

describe('link preview images', () => {
  it('/r month share with marks renders a 1200x630 PNG', async () => {
    const res = await ShareOgImage({ params: Promise.resolve({ token: 'm1' }) })
    const s = await pngSize(res)
    expect([s.w, s.h]).toEqual([1200, 630])
    expect(s.bytes).toBeGreaterThan(5000)
  })

  it('/r day share with a mark renders a 1200x630 PNG', async () => {
    const res = await ShareOgImage({ params: Promise.resolve({ token: 'd1' }) })
    expect(await pngSize(res)).toMatchObject({ w: 1200, h: 630 })
  })

  it('/calendar (example month, no personal data) renders a 1200x630 PNG', async () => {
    const res = await CalendarOgImage()
    expect(await pngSize(res)).toMatchObject({ w: 1200, h: 630 })
  })

  it('/2027 renders a 1200x630 PNG', async () => {
    const res = await YearOgImage()
    expect(await pngSize(res)).toMatchObject({ w: 1200, h: 630 })
  })

  it('made no network requests', () => {
    expect(fetches).toEqual([])
  })
})
