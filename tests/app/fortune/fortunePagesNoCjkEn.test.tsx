/**
 * /fortune · /fortune/[animal] — EN 방문자는 한글 · 한자를 보지 않는다(오너 결정: 날짜 줄의 일진 한자도 EN 에선 숨김).
 *
 * 예전엔 EN 날짜 줄 끝에 '(乙丑)' 를 괄호 주석으로 두었다('December 17, 2026 · Today is a Yin Wood Ox day (乙丑)').
 * EN: 보이는 글 · title · aria-* · alt · placeholder 어디에도 CJK 가 없다 — 인덱스 + 12띠 × 60갑자 한 바퀴,
 * 인덱스의 '내 띠 찾기' 결과(띠 · 입춘 전 · 입춘 날 · 연도만)까지. KO: 일진 한자와 그 title 은 예전 그대로.
 * 날짜는 주입(결정론) — 2026-12-17 = 乙丑(소의 날).
 */
import React from 'react'
import { render, cleanup, fireEvent, screen } from '@testing-library/react'
import { describe, it, expect, vi, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ locale: 'en' as 'ko' | 'en', iso: '2026-12-17' }))

vi.mock('@/app/fortune/fortuneToday', () => ({
  fortuneToday: async () => {
    const [y, m, d] = h.iso.split('-').map(Number)
    return {
      now: new Date(Date.UTC(y, m - 1, d, 17)),
      locale: h.locale,
      zone: { timeZone: 'America/New_York', source: 'default' },
      ymd: { y, m, d },
    }
  },
}))
vi.mock('@/components/fortune/FortuneZoneSync', () => ({ default: () => null }))
vi.mock('@/components/seo/JsonLd', () => ({ JsonLd: () => null }))

import FortuneIndexPage from '@/app/fortune/page'
import ZodiacFortunePage from '@/app/fortune/[animal]/page'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'

/** 한글(자모 · 호환 자모 · 음절) + 한자(통합 · 확장 A · 호환). */
const CJK =
  /[\u1100-\u11FF\u3130-\u318F\uA960-\uA97F\uAC00-\uD7AF\uD7B0-\uD7FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/
const ATTRS = ['title', 'aria-label', 'aria-description', 'aria-valuetext', 'alt', 'placeholder']

/** 보이는 글과 접근성 속성에서 CJK 가 든 조각을 모은다(없으면 빈 배열). */
function cjkIn(root: HTMLElement): string[] {
  const out: string[] = []
  const text = root.textContent ?? ''
  if (CJK.test(text)) {
    const i = text.search(CJK)
    out.push(`text: …${text.slice(Math.max(0, i - 40), i + 8)}…`)
  }
  for (const el of Array.from(root.querySelectorAll('*'))) {
    for (const a of ATTRS) {
      const v = el.getAttribute(a)
      if (v && CJK.test(v)) out.push(`${el.tagName.toLowerCase()}[${a}]="${v}"`)
    }
  }
  return out
}

function isoPlus(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

async function renderIndex() {
  return render(await FortuneIndexPage())
}
async function renderAnimal(slug: string) {
  return render(await ZodiacFortunePage({ params: Promise.resolve({ animal: slug }) }))
}

afterEach(() => {
  cleanup()
  h.locale = 'en'
  h.iso = '2026-12-17'
})

describe('/fortune EN — no Hangul or hanja anywhere', () => {
  it('2026-12-17 (乙丑): date line reads "Today is a Yin Wood Ox day" with no hanja note or CJK title', async () => {
    const { container } = await renderIndex()
    const line = Array.from(container.querySelectorAll('p')).find((p) =>
      /Today is a/.test(p.textContent ?? '')
    )
    expect(line?.textContent).toBe('December 17, 2026 · Today is a Yin Wood Ox day')
    expect(container.textContent).not.toContain('乙丑')
    expect(container.querySelector('[title*="Chinese characters"]')).toBeNull()
    expect(cjkIn(container)).toEqual([])
  })

  it('index page: 0 CJK on every day of a full 60-day cycle', async () => {
    const bad: string[] = []
    for (let i = 0; i < 60; i++) {
      h.iso = isoPlus('2026-11-20', i)
      const { container, unmount } = await renderIndex()
      for (const x of cjkIn(container)) bad.push(`${h.iso} ${x}`)
      unmount()
    }
    expect(bad).toEqual([])
  })

  it('find-your-animal results (animal · before Ipchun · Ipchun day · year only): 0 CJK', async () => {
    const { container } = await renderIndex()
    const pick = (id: string, value: string) => {
      const el = container.querySelector<HTMLSelectElement>(`#${id}`)
      expect(el, id).not.toBeNull()
      fireEvent.change(el!, { target: { value } })
    }
    const cases: Array<[string, string, string]> = [
      ['1992', '3', ''], // 원숭이 — 입춘 뒤
      ['1992', '1', ''], // 입춘 전 → 앞 해(양)
      ['1992', '2', '4'], // 입춘 날
      ['1992', '2', '20'], // 2월, 입춘 뒤
      ['1985', '', ''], // 연도만 → '대부분 …'
    ]
    const bad: string[] = []
    const kinds = new Set<string>()
    for (const [y, m, d] of cases) {
      pick('fya-year', y)
      pick('fya-month', m)
      if (d) pick('fya-day', d)
      const status = screen.getByRole('status')
      kinds.add(status.textContent?.split(/[.?]/)[0] ?? '')
      for (const x of cjkIn(container)) bad.push(`${y}-${m}-${d} ${x}`)
    }
    // 다섯 경우가 실제로 서로 다른 결과 글을 냈다(피커가 돌았다).
    expect(kinds.size).toBeGreaterThanOrEqual(4)
    expect(bad).toEqual([])
  })
})

describe('/fortune/[animal] EN — no Hangul or hanja on any of the 12 pages', () => {
  it('ox on 2026-12-17: date line has no "(乙丑)"', async () => {
    const { container } = await renderAnimal('ox')
    const line = Array.from(container.querySelectorAll('p')).find((p) =>
      /Today is a/.test(p.textContent ?? '')
    )
    expect(line?.textContent).toBe('December 17, 2026 · Today is a Yin Wood Ox day')
    expect(cjkIn(container)).toEqual([])
  })

  it('12 animals × a full 60-day cycle: 0 CJK in text and title/aria attributes', async () => {
    expect(ZODIAC_ANIMALS).toHaveLength(12)
    const bad: string[] = []
    for (let i = 0; i < 60; i++) {
      h.iso = isoPlus('2026-11-20', i)
      for (const a of ZODIAC_ANIMALS) {
        const { container, unmount } = await renderAnimal(a.slug)
        for (const x of cjkIn(container)) bad.push(`${h.iso} ${a.slug} ${x}`)
        unmount()
      }
    }
    expect(bad).toEqual([])
  }, 120_000)
})

describe('KO keeps the day hanja exactly as before', () => {
  it('/fortune KO: "(乙丑)" with title "오늘의 일진(한자)"', async () => {
    h.locale = 'ko'
    const { container } = await renderIndex()
    const span = container.querySelector('span[title="오늘의 일진(한자)"]')
    expect(span?.textContent).toBe('(乙丑)')
    expect(span?.parentElement?.textContent).toBe(
      '2026년 12월 17일 · 오늘은 음의 나무 소의 날 (乙丑)'
    )
  })

  it('/fortune/ox KO: "(乙丑)" with title "오늘의 일진(한자)"', async () => {
    h.locale = 'ko'
    const { container } = await renderAnimal('ox')
    const span = container.querySelector('span[title="오늘의 일진(한자)"]')
    expect(span?.textContent).toBe('(乙丑)')
    expect(span?.parentElement?.textContent).toMatch(/· 오늘은 .+의 날 \(乙丑\)$/)
  })
})
