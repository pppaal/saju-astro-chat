/**
 * 월 화면 "Try this" — 지난 날짜를 권하지 않는다(캘린더 감사 ui-run-05 · ai-text-04).
 * 9일에 "12/5 무렵엔 큰 결정을 미루세요"처럼 이미 지난 조심일·최고일을 짚던 버그.
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { MonthTier } from '@/components/calendar/tiers/MonthTier'
import type { DestinyMonth } from '@/types/calendar'

function month(over: Partial<DestinyMonth>): DestinyMonth {
  return {
    label: '2026년 12월',
    ym: '2026-12',
    woolun: { hanja: '庚子', kr: '경자', en: 'gyeongja' },
    cautionDays: ['12-04', '12-16'],
    goodDays: ['12-03', '12-05', '12-14'],
    bestDay: { date: '12-05', score: 90 },
    avoidDays: ['12-08', '12-22'],
    narrative: [],
    converge: { date: '', score: 0, astro: [], saju: [], bothSystems: false, meaning: '' },
    keyDays: [],
    focusDay: 9,
    calendar: [
      { d: 9, ds: '12-09', intensity: 0.5, mark: null, focus: true },
      { d: 14, ds: '12-14', intensity: 0.7, mark: 'good', focus: false },
      { d: 16, ds: '12-16', intensity: 0.3, mark: 'caution', focus: false },
    ],
    ...over,
  } as DestinyMonth
}

const tryThis = () => screen.getByText('Try this').parentElement?.textContent ?? ''

describe('MonthTier — Try this names only today-or-later dates', () => {
  it('skips a best day and a caution day that already passed', () => {
    render(<MonthTier month={month({})} onDive={() => {}} onRise={() => {}} />)
    const line = tryThis()
    expect(line).toContain('12/14')
    expect(line).toContain('12/16')
    expect(line).not.toMatch(/12\/(3|4|5|8)\b/)
  })

  it('keeps the best day when it is still ahead', () => {
    render(
      <MonthTier
        month={month({ bestDay: { date: '12-20', score: 91 } })}
        onDive={() => {}}
        onRise={() => {}}
      />
    )
    expect(tryThis()).toContain('12/20')
  })

  it('drops the hold clause when no caution day is left', () => {
    render(
      <MonthTier
        month={month({ cautionDays: ['12-02'], avoidDays: ['12-04'] })}
        onDive={() => {}}
        onRise={() => {}}
      />
    )
    const line = tryThis()
    expect(line).not.toMatch(/hold big decisions/i)
    expect(line).toContain('12/14')
  })
})
