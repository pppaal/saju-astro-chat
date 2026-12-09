/**
 * 감사 ui-run-13 (일부) — US 독자용 EN 표기: ISO 머리 날짜('2026-12-11'), 한국식 출생 줄
 * ('1990.7.4 15:20'), 영국식 철자(favourable·colours·reorganised·emphasising·grey).
 */
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import { formatBirthLine } from '@/app/calendar/loadTierData'
import type { DestinyDay } from '@/types/calendar'

describe('US English formats (ui-run-13)', () => {
  it('the EN day eyebrow reads like a US date, not ISO', () => {
    const day = JSON.parse(
      fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
    ) as DestinyDay
    const { container } = render(
      <DayTier day={{ ...day, date: '2026-12-11' }} onRise={() => {}} sex="남" />
    )
    const eyebrow = container.querySelector('[class*="eyebrow"]')
    expect(eyebrow?.textContent).toContain('Fri, Dec 11, 2026')
    expect(eyebrow?.textContent).not.toContain('2026-12-11')
  })

  it('the EN birth line uses a US date and 12-hour time', () => {
    expect(formatBirthLine('1990-07-04', '15:20', false, 'en')).toBe('Jul 4, 1990 · 3:20 PM')
    expect(formatBirthLine('1995-02-09', '00:05', false, 'en')).toBe('Feb 9, 1995 · 12:05 AM')
    expect(formatBirthLine('1995-02-09', '12:00', true, 'en')).toBe('Feb 9, 1995')
    expect(formatBirthLine('1995-02-09', '06:40', false, 'ko')).toBe('1995.2.9 06:40')
  })

  it('calendar EN copy uses US spelling', () => {
    const files = [
      'src/components/calendar/tiers/MonthTier.tsx',
      'src/components/calendar/tiers/LifetimeTier.tsx',
      'src/lib/calendar-engine/derivers/dayDeepRead.ts',
      'src/lib/calendar-engine/lifecycle/astroLifecycle.ts',
      'src/lib/calendar-engine/extractors/astro-planetary-hour.ts',
    ]
    const british = /\b(favourable|colours?|reorganised|emphasising|grey)\b/
    for (const f of files) {
      const src = fs.readFileSync(path.resolve(process.cwd(), f), 'utf8')
      // 문자열 리터럴 안만 — 주석은 보지 않는다.
      const literals = src.match(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g) ?? []
      const hits = literals.filter((l) => british.test(l))
      expect(hits, f).toEqual([])
    }
  })
})
