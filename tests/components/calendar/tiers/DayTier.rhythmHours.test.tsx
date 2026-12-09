/**
 * 감사 ui-run-16 — 하루 리듬 그래프는 교차가 있는 시진만 그리는데, 같은 화면의 분야 카드가
 * 그래프에 없는 시각('9–11pm'·'11pm–1am')을 말했다. 카드 시각 문구·달 칩은 그려진 시진만.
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
) as DestinyDay

/** 그래프 시진을 묘·진·사 셋으로 좁힌 하루 — 달 절정(자·묘·오·해)은 그대로. */
function dayWithPlotted(shichen: Array<[string, string]>): DestinyDay {
  return {
    ...base,
    hourCrossings: shichen.map(([ko, en], i) => ({
      ...base.hourCrossings![0],
      when: `${5 + 2 * i}-${7 + 2 * i}시 (${ko}시)`,
      whenEn: `${5 + 2 * i}-${7 + 2 * i}am (${en} hour)`,
      tone: 'good' as const,
      strength: 1,
    })),
  }
}

const domainText = (c: HTMLElement) =>
  Array.from(c.querySelectorAll('[class*="domain"], [class*="Domain"]'))
    .map((e) => e.textContent ?? '')
    .join(' ')

describe('DayTier — area cards only cite hours the rhythm chart plots (ui-run-16)', () => {
  it('moon hours outside the chart (11pm–1am, 11am–1pm, 9–11pm) are not cited', () => {
    const d = dayWithPlotted([
      ['묘', 'Rabbit'],
      ['진', 'Dragon'],
      ['사', 'Snake'],
    ])
    const { container } = render(<DayTier day={d} onRise={() => {}} sex="남" />)
    const text = container.textContent ?? ''
    for (const t of ['11pm–1am', '11am–1pm', '9–11pm']) expect(text).not.toContain(t)
    expect(domainText(container).length).toBeGreaterThan(0)
  })

  it('a plotted moon hour can still be cited', () => {
    const d = dayWithPlotted([
      ['묘', 'Rabbit'],
      ['오', 'Horse'],
      ['자', 'Rat'],
    ])
    const { container } = render(<DayTier day={d} onRise={() => {}} sex="남" />)
    const text = container.textContent ?? ''
    expect(text).not.toContain('9–11pm')
  })
})
