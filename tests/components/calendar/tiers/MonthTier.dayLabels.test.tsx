/**
 * 월 화면 날 라벨 — 일 화면과 같은 판정을 말한다.
 * - 평이한(flat) 중간밴드 날은 'Mixed day' 가 아니라 'Steady day'(감사 ai-text-01).
 * - 오늘을 고르면 'Today / Today' 가 아니라 오늘의 판정도 함께(감사 ui-run-14).
 * - 피할 날(avoid 칸)의 태그와 라벨이 같은 단어(감사 ui-run-09 e).
 */
import React from 'react'
import { render, fireEvent, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { MonthTier } from '@/components/calendar/tiers/MonthTier'
import type { DestinyMonth } from '@/types/calendar'

function month(over: Partial<DestinyMonth> = {}): DestinyMonth {
  return {
    label: '2026년 12월',
    ym: '2026-12',
    woolun: { hanja: '庚子', kr: '경자', en: 'gyeongja' },
    cautionDays: ['12-16'],
    goodDays: ['12-14'],
    avoidDays: ['12-22'],
    narrative: [],
    converge: { date: '', score: 0, astro: [], saju: [], bothSystems: false, meaning: '' },
    keyDays: [{ date: '12-20', score: 3 }],
    focusDay: 9,
    calendar: [
      { d: 9, ds: '12-09', intensity: 0.7, mark: 'focus', focus: true, tone: 'positive' },
      { d: 14, ds: '12-14', intensity: 0.7, mark: 'good', focus: false, tone: 'positive' },
      {
        d: 18,
        ds: '12-18',
        intensity: 0.5,
        mark: null,
        focus: false,
        tone: 'mixed',
        flavor: 'flat',
      },
      {
        d: 19,
        ds: '12-19',
        intensity: 0.5,
        mark: null,
        focus: false,
        tone: 'mixed',
        flavor: 'volatile',
      },
      {
        d: 20,
        ds: '12-20',
        intensity: 0.5,
        mark: null,
        focus: false,
        tone: 'mixed',
        flavor: 'flat',
      },
      { d: 22, ds: '12-22', intensity: 0.1, mark: 'avoid', focus: false, tone: 'caution' },
    ],
    ...over,
  } as DestinyMonth
}

function readout(container: HTMLElement): { tag: string; label: string } {
  return {
    tag: container.querySelector('[class*="rtag"]')?.textContent ?? '',
    label: container.querySelector('[class*="rlabel"]')?.textContent ?? '',
  }
}

function pick(day: number) {
  fireEvent.click(screen.getByRole('button', { name: `View day ${day}` }))
}

describe('MonthTier day labels', () => {
  it('a flat mid-band day reads Steady day, not Mixed day', () => {
    const { container } = render(<MonthTier month={month()} onDive={() => {}} onRise={() => {}} />)
    pick(18)
    const r = readout(container)
    expect(r.label).toBe('Steady day')
    expect(r.tag).toBe('steady')
  })

  it('a volatile mid-band day still reads Mixed day', () => {
    const { container } = render(<MonthTier month={month()} onDive={() => {}} onRise={() => {}} />)
    pick(19)
    expect(readout(container).label).toBe('Mixed day')
  })

  it('a flat key day is listed as Steady day', () => {
    const { container } = render(<MonthTier month={month()} onDive={() => {}} onRise={() => {}} />)
    expect(container.textContent).toMatch(/Steady day · /)
    expect(container.textContent).not.toMatch(/Mixed day · /)
  })

  it('today shows its verdict next to the Today chip', () => {
    const { container } = render(<MonthTier month={month()} onDive={() => {}} onRise={() => {}} />)
    const r = readout(container)
    expect(r.tag).toBe('Today')
    expect(r.label).toBe('Today · Good day')
  })

  it('an avoid cell uses the same word in tag and label', () => {
    const { container } = render(<MonthTier month={month()} onDive={() => {}} onRise={() => {}} />)
    pick(22)
    const r = readout(container)
    expect(r.label).toBe('Avoid')
    expect(r.tag).toBe('avoid')
  })
})
