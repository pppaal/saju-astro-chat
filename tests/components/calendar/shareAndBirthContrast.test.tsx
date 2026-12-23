/**
 * 감사 ui-run-12 — 밝은 캘린더 셸·밝은 생년월일 모달 위에서 거의 안 보이던 글자.
 *  - 공유 버튼 글자 #e8cc8a(≈1.3:1), 오류문 #fda4af(≈1.6:1)
 *  - 모달 '시간 모름' 라벨 rgba(245,247,251,0.78) on 흰 카드(≈1.05:1)
 *  - 시간 모름 문구가 '00:00' 이라 했지만 계산 앵커는 정오(TIME_UNKNOWN_ANCHOR)
 */
import React from 'react'
import { render, screen } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/hooks/calendar/useCitySearch', () => ({
  useCitySearch: () => ({
    suggestions: [],
    selectedCity: null,
    openSug: false,
    isUserTyping: false,
    cityErr: null,
    setOpenSug: vi.fn(),
    setSelectedCity: vi.fn(),
    handleCityInputChange: vi.fn(),
    handleCitySelect: vi.fn(),
  }),
}))
vi.mock('@/lib/cities/formatter', () => ({
  formatCityForDropdown: (name: string, country: string) => `${name}, ${country}`,
}))

import { ShareDayButton } from '@/components/calendar/ShareDayButton'
import { ShareCalendarButton } from '@/components/calendar/ShareCalendarButton'
import { ShareReportButton } from '@/components/report/integrated/viral/ShareReportButton'
import { SHARE_BUTTON_TEXT, SHARE_ERROR_TEXT } from '@/components/calendar/shareColors'
import { BirthInfoFields } from '@/components/birth/BirthInfoFields'
import { TIME_UNKNOWN_ANCHOR } from '@/lib/saju/birthTimeAnchor'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'

// 공유 버튼 바탕 = 흰 셸 위 rgba(232,204,138,0.12) 틴트 ≈ rgb(250,248,242),
// 셸 배경 --cal-bg #f1f2f3 위면 ≈ rgb(240,237,230). 더 어두운 쪽으로 잰다.
const LIGHT_BG: [number, number, number] = [240, 237, 230]

function lum([r, g, b]: [number, number, number]): number {
  const f = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** 'var(--tok, #hex)' 폴백·'#hex'·'rgb(r, g, b)' 를 rgb 로. */
function toRgb(color: string): [number, number, number] {
  const hex = color.match(/#([0-9a-f]{6})/i)
  if (hex) {
    const n = parseInt(hex[1], 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const rgb = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  throw new Error(`unparsed colour: ${color}`)
}

describe('share buttons are readable on the light calendar shell (ui-run-12)', () => {
  it('Share today / Share this month / Share my type card / Share as link clear WCAG AA', () => {
    render(
      <>
        <ShareDayButton
          data={
            { isKo: false, date: '2026-12-09', score: 70, tone: 'positive', headline: 'h' } as never
          }
        />
        <ShareCalendarButton data={{ isKo: false } as never} />
        <ShareReportButton summary={{} as never} name="" dateLabel="1992-04-08" isKo={false} />
      </>
    )
    const buttons = screen.getAllByRole('button')
    expect(buttons.length).toBe(4)
    for (const b of buttons) {
      // happy-dom 은 var() 값을 style.color 에서 비운다 — 인라인 style 원문에서 color 만 읽는다.
      const css = b.getAttribute('style') ?? ''
      const color = css.match(/(?:^|;)\s*color:\s*([^;]+)/)?.[1] ?? ''
      expect(contrast(toRgb(color), LIGHT_BG)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('share text and error colours clear WCAG AA on white and on the shell', () => {
    for (const c of [SHARE_BUTTON_TEXT, SHARE_ERROR_TEXT]) {
      expect(contrast(toRgb(c), LIGHT_BG)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(toRgb(c), [255, 255, 255])).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('unknown-time copy matches the noon anchor (ui-run-12)', () => {
  const base = {
    birthDate: '',
    birthTime: '',
    timeUnknown: false,
    gender: '' as const,
    city: '',
    onChange: vi.fn(),
  }
  it('EN label says noon, never 00:00', () => {
    expect(TIME_UNKNOWN_ANCHOR).toBe('12:00')
    render(<BirthInfoFields locale="en" {...base} />)
    const label = screen.getByText(/Unknown time/)
    expect(label.textContent).toMatch(/noon/)
    expect(label.textContent).not.toMatch(/00:00/)
  })
  it('KO label says 정오, never 00:00', () => {
    render(<BirthInfoFields locale="ko" {...base} />)
    const label = screen.getByText(/시간 모름/)
    expect(label.textContent).toMatch(/정오/)
    expect(label.textContent).not.toMatch(/00:00/)
  })
})

describe('birth modal (light card) unknown-time label (ui-run-12)', () => {
  it('uses a dark ink label, not the dark-theme near-white default, and says noon', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 401 }))
    )
    render(<BirthInfoModal open initial={null} onClose={vi.fn()} onSaved={vi.fn()} locale="en" />)
    const label = screen.getByText(/Unknown time/).closest('label') as HTMLElement
    expect(label.className).not.toMatch(/rgba\(245,247,251/)
    expect(label.className).toMatch(/text-\[#57534e\]/)
    expect(document.body.textContent).toMatch(/at noon/)
    expect(document.body.textContent).not.toMatch(/defaults to 00:00/)
    vi.unstubAllGlobals()
  })
})
