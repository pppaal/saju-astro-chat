/**
 * 일 화면 '다가오는 날' — 앞으로 7일 중 가장 센 '좋은 날'(점수 밴드)인데 'Your next big
 * day' 라고 불러, 월 화면 ✦ 큰 날(수렴)과 다른 날을 같은 이름으로 가리켰다(캘린더 감사
 * ui-run-15). EN 은 'Your next good day', 'D-3' 대신 'in 3 days'(감사 ui-run-13).
 */
import React from 'react'
import fs from 'node:fs'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import type { DestinyDay } from '@/types/calendar'

const base = JSON.parse(
  fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
) as unknown as DestinyDay

describe('DayTier next good day', () => {
  it('names it a good day and says "in 3 days"', () => {
    const day = { ...base, nextBigDay: { date: '2026-06-18', dDay: 3, score: 74 } } as DestinyDay
    const { container } = render(<DayTier day={day} onRise={() => {}} sex="남" />)
    const t = container.textContent ?? ''
    expect(t).toContain('Your next good day')
    expect(t).toContain('in 3 days')
    expect(t).not.toContain('next big day')
    expect(t).not.toMatch(/D-3\b/)
  })

  it('one day ahead reads "tomorrow" only when it is today, else "in 1 day"', () => {
    const day = { ...base, nextBigDay: { date: '2026-06-16', dDay: 1, score: 74 } } as DestinyDay
    const a = render(<DayTier day={day} onRise={() => {}} sex="남" isToday />)
    expect(a.container.textContent).toContain('tomorrow')
    a.unmount()
    const b = render(<DayTier day={day} onRise={() => {}} sex="남" isToday={false} />)
    expect(b.container.textContent).toContain('in 1 day')
  })
})
