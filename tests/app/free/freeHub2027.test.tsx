/**
 * /free 허브의 무료 2027 미리보기 카드(성장 계획 #2) — 판매 킬 스위치(YEAR_REPORT_2027)가 켜졌을 때만,
 * 달력 카드 바로 뒤에. 달력 카드 문구는 '쉬어 갈 날' 표현(광고 안전 — 돈 · 건강 약속 없음).
 */
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/lib/metrics/index', () => ({ recordCounter: vi.fn() }))

import FreeFunnelHub from '@/app/free/page'
import { FREE_TOOL_PATHS } from '@/lib/free/freeToolPaths'

const cardHrefs = (root: HTMLElement) =>
  Array.from(root.querySelectorAll('.fh-cards a')).map((a) => a.getAttribute('href'))

afterEach(() => {
  cleanup()
  delete process.env.YEAR_REPORT_2027
})

describe('/free hub — 2027 card', () => {
  it('shows "When does your 2027 start" right after the calendar card (flag on by default)', async () => {
    const { container } = render(await FreeFunnelHub())
    const hrefs = cardHrefs(container)
    expect(hrefs).toEqual([...FREE_TOOL_PATHS])
    expect(hrefs.indexOf('/2027')).toBe(hrefs.indexOf('/calendar') + 1)
    const card = container.querySelector('.fh-cards a[href="/2027"]')!
    expect(card.textContent).toContain('When does your 2027 start')
    expect(card.textContent).toContain('A free preview from your birth date')
    const cal = container.querySelector('.fh-cards a[href="/calendar"]')!
    expect(cal.textContent).toContain('take-it-easy days')
    for (const t of [card.textContent ?? '', cal.textContent ?? '']) {
      expect(t).not.toMatch(/money|wealth|health|rich|cure|guarantee/i)
    }
  })

  it('drops the 2027 card when the year sales kill switch is off (the page would 404)', async () => {
    process.env.YEAR_REPORT_2027 = 'off'
    const { container } = render(await FreeFunnelHub())
    const hrefs = cardHrefs(container)
    expect(hrefs).not.toContain('/2027')
    expect(hrefs).toContain('/calendar')
  })
})
