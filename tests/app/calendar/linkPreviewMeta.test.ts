/**
 * 링크 미리보기 · 메타(성장 계획 #5).
 *
 *  - /calendar(출생 쿼리가 있어도) · /calendar/preview · /calendar/how 는 예시 달 그림
 *    (/calendar/opengraph-image — 개인 데이터 없음)을 쓴다. 파일 OG 는 이 단계 메타가 images 를 주면
 *    붙지 않아서(Next 메타 병합) 경로를 직접 넘긴다.
 *  - /calendar/how: 제 경로 canonical(예전엔 루트 '/'), 제목은 검색 결과에서 읽히는 말
 *    'How the Calendar Picks Your Good Days' 이고 '| DestinyPal' 은 루트 템플릿이 붙인다.
 *  - /2027: 입춘 순간 그림(/2027/opengraph-image) — 글은 'Your 2027 starts Wed, Feb 3, 8:46 PM ET' 와
 *    이름 붙은 존(Eastern time), 같은 순간의 다른 두 시계. 'your time' 이라고 하지 않는다.
 *
 * @vitest-environment node
 */
import { describe, it, expect, vi } from 'vitest'

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, getAll: () => [] }),
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: async () => 'en' }))
// /calendar/preview 페이지 모듈의 무거운 의존(엔진 영속 · 화면) — 메타만 본다.
vi.mock('@/lib/calendar-engine/persistence', () => ({
  getOrBuildNatalContext: vi.fn(),
  getOrBuildMonthCells: vi.fn(),
  getFocusDayCell: vi.fn(),
}))
vi.mock('@/app/calendar/assembleTiers', () => ({ assembleTiers: vi.fn() }))
vi.mock('@/app/calendar/preview/sampleModel', () => ({ loadSampleCalendarModel: vi.fn() }))
vi.mock('@/app/calendar/preview/PreviewClient', () => ({ default: () => null }))
vi.mock('@/components/calendar/fortune/FortuneCalendar', () => ({ default: () => null }))

import type { Metadata } from 'next'
import { birthPageMetadata, CALENDAR_OG_IMAGE } from '@/app/calendar/birthPageMeta'
import { generateMetadata as howMeta } from '@/app/calendar/how/page'
import { generateMetadata as previewMeta } from '@/app/calendar/preview/page'
import { year2027OgText } from '@/app/2027/yearOgText'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

function images(m: Metadata) {
  const og = (m.openGraph?.images ?? []) as Array<{ url: string }>
  const tw = (m.twitter?.images ?? []) as string[]
  return { og: og.map((i) => i.url), tw }
}

describe('calendar link previews', () => {
  it('the calendar preview image path is the example-month route', () => {
    expect(CALENDAR_OG_IMAGE).toBe('/calendar/opengraph-image')
  })

  it('/calendar uses the example month image, with or without a birth query', () => {
    for (const sp of [{}, { date: '1992-03-14', time: '08:30', place: 'Austin', name: 'Sam' }]) {
      const m = birthPageMetadata('calendar', sp, 'en')
      expect(images(m)).toEqual({
        og: [`${BASE}/calendar/opengraph-image`],
        tw: [`${BASE}/calendar/opengraph-image`],
      })
      // 공유되는 URL 은 맨 /calendar — 출생 쿼리가 canonical · og:url 에 실리지 않는다.
      expect(String(m.alternates?.canonical)).toBe(`${BASE}/calendar`)
      expect(String((m.openGraph as { url?: string }).url)).toBe(`${BASE}/calendar`)
    }
  })

  it('/destiny and /integrated-report have a picture of their own, with or without a birth query', () => {
    for (const sp of [{}, { date: '1992-03-14', name: 'Sam' }]) {
      expect(images(birthPageMetadata('destiny', sp, 'en')).og).toEqual([`${BASE}/og/destiny`])
      expect(images(birthPageMetadata('report', sp, 'en')).og).toEqual([
        `${BASE}/og/integrated-report`,
      ])
    }
  })

  it('/calendar/how: own canonical, template title, example month image', async () => {
    const m = await howMeta()
    expect(m.title).toBe('How the Calendar Picks Your Good Days')
    expect(String(m.alternates?.canonical)).toBe(`${BASE}/calendar/how`)
    expect(images(m).og).toEqual([`${BASE}/calendar/opengraph-image`])
    expect(m.openGraph?.title).toBe('How the Calendar Picks Your Good Days | DestinyPal')
  })

  it('/calendar/preview: own canonical, example title, example month image', async () => {
    const m = await previewMeta()
    expect(m.title).toBe('Example fortune calendar')
    expect(String(m.alternates?.canonical)).toBe(`${BASE}/calendar/preview`)
    expect(images(m).og).toEqual([`${BASE}/calendar/opengraph-image`])
  })
})

describe('/2027 link preview text', () => {
  it('names the moment in Eastern time, from the engine, never "your time"', () => {
    const t = year2027OgText('en')
    // 날짜 · 시각 · 존은 한 덩어리 — 그림에서 'Wed, Feb' / '3, 8:46 PM ET' 로 갈리지 않게.
    expect(t.headline).toBe('Your 2027 starts Wed,\u00a0Feb\u00a03,\u00a08:46\u00a0PM\u00a0ET')
    expect(t.sub).toMatch(
      /Ipchun, the first day of spring\. Not Jan 1\. Times shown in Eastern time\./
    )
    expect(t.more).toBe('Same moment: Wed, Feb 3, 5:46\u00a0PM PT · Thu, Feb 4, 10:46\u00a0AM KST')
    expect(t.price).toBe('See your first key weeks free')
    expect(t.address).toBe('destinypal.com/2027')
    const all = Object.values(t).join(' ')
    expect(all).not.toMatch(/your time|agree|proof|accurate|confirmed|\$|credit/i)
    expect(all).not.toMatch(/[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/)
  })

  it('/2027 metadata points at the Ipchun image', async () => {
    const { generateMetadata } = await import('@/app/2027/page')
    const m = await generateMetadata({ searchParams: Promise.resolve({}) })
    expect(m.title).toBe('Your 2027 Destiny Calendar by Birth Date')
    expect(images(m).og).toEqual([`${BASE}/2027/opengraph-image`])
    expect(String(m.alternates?.canonical)).toBe(`${BASE}/2027`)
  })
})
