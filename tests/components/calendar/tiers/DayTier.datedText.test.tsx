/**
 * 다른 날을 열면 '오늘/내일' 문장이 아니라 그날 문장으로(캘린더 감사 ai-text-07).
 * 한 줄·분야별 카드·밴드 노트·행동 처방·공유 버튼 라벨.
 */
import React from 'react'
import fs from 'node:fs'
import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import { undateText } from '@/lib/calendar-engine/derivers/datedText'
import type { DestinyDay } from '@/types/calendar'

const base = JSON.parse(
  fs.readFileSync(process.cwd() + '/tests/fixtures/calendar/audit-day.json', 'utf-8')
) as unknown as DestinyDay

const TODAY_WORDS = /\b(today|tomorrow|tonight)\b|today['’]s/i
const SEL = [
  '[class*="novLine"]',
  '[class*="domainNote"]',
  '[class*="domainBody"]',
  '[class*="chipList"] li',
  '[class*="tip"]',
].join(',')

function textOf(container: HTMLElement): string[] {
  return [...container.querySelectorAll(SEL)].map((e) => e.textContent ?? '')
}

describe('undateText', () => {
  it('rewrites EN today/tomorrow/tonight', () => {
    expect(undateText('Today, Moon is the signal.', false)).toBe('On this day, Moon is the signal.')
    expect(undateText('money leaks today — hold.', false)).toBe('money leaks that day — hold.')
    expect(undateText('decline today’s pitch', false)).toBe('decline the day’s pitch')
    expect(undateText('Look again tomorrow morning.', false)).toBe('Look again the next morning.')
    expect(undateText('Today leans steady.', false)).toBe('This day leans steady.')
    expect(undateText('rest tonight', false)).toBe('rest that night')
  })
  it('rewrites KO 오늘/내일', () => {
    expect(undateText('오늘은 쉬어요. 내일 아침에 다시.', true)).toBe(
      '이날은 쉬어요. 다음 날 아침에 다시.'
    )
  })
})

describe('DayTier on another day', () => {
  it('no today/tomorrow/tonight in the one-line, area cards, band note or actions', () => {
    const leaks: string[] = []
    let todayHits = 0
    for (let d = 1; d <= 28; d++) {
      const date = `2026-06-${String(d).padStart(2, '0')}`
      const day = { ...base, date, seed: d * 7 } as DestinyDay
      const other = render(<DayTier day={day} onRise={() => {}} sex="남" isToday={false} />)
      leaks.push(...textOf(other.container).filter((t) => TODAY_WORDS.test(t)))
      other.unmount()
      const today = render(<DayTier day={day} onRise={() => {}} sex="남" isToday />)
      todayHits += textOf(today.container).filter((t) => TODAY_WORDS.test(t)).length
      today.unmount()
    }
    // 전제: 오늘이면 이 문장들에 'today' 가 실제로 나온다(검사가 헛돌지 않게).
    expect(todayHits).toBeGreaterThan(0)
    expect(leaks).toEqual([])
  })

  it('the share button says Share this day', () => {
    const { container } = render(<DayTier day={base} onRise={() => {}} sex="남" isToday={false} />)
    expect(container.textContent).toContain('Share this day')
    expect(container.textContent).not.toContain('Share today')
  })
})

describe('MonthTier readout on another day', () => {
  it('rewrites the day one-line when the selected date is not today', async () => {
    const { MonthTier } = await import('@/components/calendar/tiers/MonthTier')
    const { fireEvent, screen } = await import('@testing-library/react')
    const month = {
      label: '2026년 12월',
      ym: '2026-12',
      woolun: { hanja: '庚子', kr: '경자', en: 'gyeongja' },
      cautionDays: [],
      goodDays: ['12-14'],
      avoidDays: [],
      narrative: [],
      converge: { date: '', score: 0, astro: [], saju: [], bothSystems: false, meaning: '' },
      keyDays: [],
      focusDay: 9,
      calendar: [
        {
          d: 9,
          ds: '12-09',
          intensity: 0.5,
          mark: 'focus',
          focus: true,
          tone: 'positive',
          oneLineEn: 'The current is at your back today.',
        },
        {
          d: 14,
          ds: '12-14',
          intensity: 0.7,
          mark: 'good',
          focus: false,
          tone: 'positive',
          oneLineEn: 'Reaching out and proposing land well today.',
        },
      ],
    } as unknown as import('@/types/calendar').DestinyMonth
    const { container } = render(<MonthTier month={month} onDive={() => {}} onRise={() => {}} />)
    expect(container.textContent).toContain('The current is at your back today.')
    fireEvent.click(screen.getByRole('button', { name: 'View day 14' }))
    expect(container.textContent).toContain('Reaching out and proposing land well that day.')
  })
})
