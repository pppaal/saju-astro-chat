/**
 * 통합 리포트 렌더 — 미상 하우스를 정직하게 (감사 CR-5).
 *
 *  - CR-5: 출생시각/출생지 미상이면 어댑터가 하우스를 비운다(house 0, houses []). 화면은 그걸
 *    '0H' 와 "12개 영역 모두 비어 있음 — 걱정 마세요"로 그렸다.
 *
 * 엔진 전용 PR(이 브랜치): main 화면에 넣는 건 지우기만 하는 가드뿐이다(새 안내 문구 · 배너 ·
 * 체질 카드 배지는 없음 — owner 결정 O-3, 26b73fd 제외). 그래서 여기선 미상 표시 자체가 아니라
 * '0H'·빈 하우스 풀이가 사라졌는지와 대조군만 본다.
 *
 * 배선 검사라 전역 swisseph 목 위에서 돈다(값이 아니라 구조를 본다).
 */
import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/components/report/integrated/IntegratedReport.module.css', () => ({
  default: new Proxy({}, { get: (_t, k) => k }),
}))
vi.mock('@/components/report/integrated/viral/ViralTopCard.module.css', () => ({
  default: new Proxy({}, { get: (_t, k) => k }),
}))

import { IntegratedReport } from '@/components/report/integrated/IntegratedReport'
import { buildReportContext } from '@/app/(main)/integrated-report/buildReportContext'
import { natalToReportData, buildCrossRows } from '@/components/report/integrated/adapter'
import { UI } from '@/components/report/integrated/integratedReportLabels'

const NOW = new Date('2026-11-25T03:00:00Z')
const strip = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

async function renderReport(opts: {
  timeUnknown?: boolean
  cityUnknown?: boolean
  lang: 'ko' | 'en'
}) {
  const ctx = (await buildReportContext({
    birthDate: '1997-03-21',
    birthTime: opts.timeUnknown ? '12:00' : '14:30',
    gender: 'female',
    latitude: 37.5665,
    longitude: 126.978,
    timeZone: 'Asia/Seoul',
    birthTimeUnknown: !!opts.timeUnknown,
    birthCityUnknown: !!opts.cityUnknown,
  })) as unknown as Record<string, unknown>
  ctx.input = {
    ...(ctx.input as object),
    birthTimeUnknown: !!opts.timeUnknown,
    birthCityUnknown: !!opts.cityUnknown,
    name: 'X',
    gender: 'female',
    place: 'P',
    timeZone: 'Asia/Seoul',
  }
  const data = natalToReportData(ctx, opts.lang, NOW)
  const cross = buildCrossRows(ctx, opts.lang, NOW)
  const html = renderToStaticMarkup(
    React.createElement(IntegratedReport, { data, cross, lang: opts.lang })
  )
  return { html, text: strip(html), data, cross }
}

const EMPTY_EN = 'Empty —'
const EMPTY_KO = '비어 있음 —'

describe('CR-5 — 하우스 미상은 미상으로', () => {
  for (const lang of ['en', 'ko'] as const) {
    it(`시각 미상(${lang}) — '0H'·빈 하우스 풀이가 없다`, async () => {
      const { text, data } = await renderReport({ timeUnknown: true, lang })
      expect(data.astro.placeUnreliable).toBe(true)
      expect(text).not.toMatch(/(^|[^\d])0H\b/)
      expect(text).not.toContain(lang === 'en' ? EMPTY_EN : EMPTY_KO)
    })
  }

  it('도시 미상(시각은 앎) — 같은 처리', async () => {
    const { text, data } = await renderReport({ cityUnknown: true, lang: 'en' })
    expect(data.astro.placeUnreliable).toBe(true)
    expect(text).not.toMatch(/(^|[^\d])0H\b/)
    expect(text).not.toContain(EMPTY_EN)
  })

  it('대조군(시각·도시 앎) — 하우스 번호·계산법이 그대로 나온다', async () => {
    const { html, text, data } = await renderReport({ lang: 'en' })
    expect(data.astro.placeUnreliable).toBe(false)
    expect(html).toMatch(/class="plH">\d{1,2}H</)
    expect(text).toContain(UI.houseLab.en)
  })
})
