/**
 * 색·라벨 한 체계(캘린더 감사 ui-run-09):
 * (a) 'Stack everything on the green days' — 그리드엔 초록 칸이 없다(좋은 날 = 금빛).
 * (b) 무색(평범한) 칸이 범례에 없었다.
 * (c) 'Deeper color means a smoother day' — 조심 회색이 좋은 날 금빛보다 진하다.
 * (d) 일 화면 '다가오는 며칠' 칸 색이 그리드와 달랐다(좋은 날 초록, 평범한 날 조심 회색).
 */
import React from 'react'
import fs from 'node:fs'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { monthShareHook } from '@/lib/share/shareHook'
import { MonthTier } from '@/components/calendar/tiers/MonthTier'
import { DayTier } from '@/components/calendar/tiers/DayTier'
import type { DestinyDay, DestinyMonth } from '@/types/calendar'

describe('month hook copy', () => {
  it('never mentions green days', () => {
    for (const tone of ['bright', 'careful', 'mixed', 'steady'] as const)
      for (let seed = 0; seed < 30; seed++)
        for (const ko of [true, false]) {
          const h = monthShareHook({ tone, seed, monthSalt: 0, ko })
          expect(`${h.headline} ${h.subline ?? ''}`).not.toMatch(/green|초록/i)
        }
  })
})

const month = {
  label: '2026년 12월',
  ym: '2026-12',
  woolun: { hanja: '庚子', kr: '경자', en: 'gyeongja' },
  cautionDays: ['12-16'],
  goodDays: ['12-14'],
  avoidDays: ['12-22'],
  narrative: [],
  converge: { date: '', score: 0, astro: [], saju: [], bothSystems: false, meaning: '' },
  keyDays: [],
  focusDay: 9,
  calendar: [
    { d: 9, ds: '12-09', intensity: 0.5, mark: 'focus', focus: true },
    { d: 14, ds: '12-14', intensity: 0.7, mark: 'good', focus: false },
    { d: 15, ds: '12-15', intensity: 0.5, mark: null, focus: false },
  ],
} as unknown as DestinyMonth

describe('MonthTier legend', () => {
  it('lists the plain (uncoloured) day and does not claim deeper = smoother', () => {
    const { container } = render(<MonthTier month={month} onDive={() => {}} onRise={() => {}} />)
    const legend = container.querySelector('[class*="legend"]')?.textContent ?? ''
    expect(legend).toContain('Steady day')
    expect(container.textContent).not.toContain('Deeper color means a smoother day')
  })
})

describe('DayTier next-days strip uses the grid colours', () => {
  it('good = gold, plain = surface, caution = grey, avoid = red', () => {
    const base = JSON.parse(
      fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
    ) as DestinyDay
    const day = {
      ...base,
      upcoming: [
        { date: '2026-06-16', score: 72 },
        { date: '2026-06-17', score: 50 },
        { date: '2026-06-18', score: 35 },
        { date: '2026-06-19', score: 20 },
      ],
    } as DestinyDay
    const { container } = render(<DayTier day={day} onRise={() => {}} sex="남" />)
    const boxes = [...container.querySelectorAll('[class*="upBox"]')].map(
      (e) => (e as HTMLElement).style.background
    )
    expect(boxes).toEqual([
      'var(--gold-bg)',
      'var(--surface)',
      'var(--surface-3)',
      'var(--crimson-bg)',
    ])
  })
})
