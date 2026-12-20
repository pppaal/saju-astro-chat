/**
 * /2027 무료 미리보기 — 무료 달력으로 가는 교차 링크(성장 계획 #2)와 '미리보기 보임' 이벤트(#3, 한 화면에 한 번).
 */
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string
    children: React.ReactNode
    prefetch?: boolean
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

import YearPreview from '@/components/yearReport/YearPreview'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

const NOW = new Date('2027-01-20T17:00:00Z')
const FX = JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', 'A.json'), 'utf-8'))
const cal = buildYearCalendar(FX.cross, FX.facts, FX.cross.datesTz, NOW)
const view = buildYearPreviewView(cal, 'en')
const show = () => (
  <YearPreview view={view} tz={cal.tz} serverToday="2027-01-20" pay={<div>pay</div>} />
)

beforeEach(() => {
  trackFunnel.mockReset()
  resetFunnelOnceForTests()
  window.history.replaceState(null, '', '/2027?date=1992-03-14&vtz=America%2FChicago')
})
afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe('YearPreview growth bits', () => {
  it('offers the free My 2027 card under the first key weeks (growth plan #5)', () => {
    render(show())
    const btn = screen.getByTestId('y27-card-save')
    expect(btn.textContent).toContain('Save my 2027 card')
    expect(screen.getByTestId('y27-card-note').textContent).toBe(
      'Free. No name or birth date on the card.'
    )
  })

  it('links to the free calendar: "See this month\'s days, free" → /calendar', () => {
    render(show())
    const a = screen.getByRole('link', { name: "See this month's days, free" })
    expect(a.getAttribute('href')).toBe('/calendar')
    expect(a.getAttribute('data-cross')).toBe('calendar')
  })

  it("a click on the calendar cross-link sends 'year.calendar_click' (name only), origin-only referrer", () => {
    const stop = (e: Event) => e.preventDefault()
    document.addEventListener('click', stop, true)
    try {
      render(show())
      trackFunnel.mockReset()
      const a = screen.getByRole('link', { name: "See this month's days, free" })
      expect(a.getAttribute('referrerpolicy')).toBe('origin')
      fireEvent.click(a)
      expect(trackFunnel.mock.calls).toEqual([['year.calendar_click']])
    } finally {
      document.removeEventListener('click', stop, true)
    }
  })

  it("sends 'year.preview_view' once per view, with the event name only", () => {
    const { rerender, unmount } = render(show())
    rerender(show())
    unmount()
    render(show())
    expect(trackFunnel.mock.calls).toEqual([['year.preview_view']])
  })

  it('first screen: one-line year row, and the no-birth-time note sits under the first key weeks (not in the hero)', () => {
    const fxB = JSON.parse(
      readFileSync(join(__dirname, '../../fixtures/yearReport', 'B.json'), 'utf-8')
    )
    const calB = buildYearCalendar(fxB.cross, fxB.facts, fxB.cross.datesTz, NOW)
    const vB = buildYearPreviewView(calB, 'en')
    expect(vB.unknown).not.toBeNull()
    const { container } = render(
      <YearPreview view={vB} tz={calB.tz} serverToday="2027-01-20" pay={<div>pay</div>} />
    )
    const hero = container.querySelector('section[aria-labelledby="yr-headline"]')!
    // 위 막대가 이미 'Your 2027' — 한 줄은 해 이름 · 무료 안내만.
    expect(hero.firstElementChild!.lastElementChild!.textContent).toBe(
      `${vB.yearName} year\u00a0· A free look before you unlock`
    )
    const note = screen.getByTestId('year-preview-unknown')
    const first = screen.getByTestId('year-preview-first')
    expect(hero.contains(note)).toBe(false)
    // 첫 몇 주 → 한계 안내 → 카드 저장(사기 전, 공유하기 전에 읽힌다).
    expect(first.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      note.compareDocumentPosition(screen.getByTestId('y27-card-save')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(note.textContent).toMatch(/^Without your birth time: /)
    expect(note.textContent).toContain('the bars above and “You, in one picture” further down')
  })

  it('a different birth query is a new view', () => {
    const { unmount } = render(show())
    unmount()
    window.history.replaceState(null, '', '/2027?date=1988-11-02&tu=1&vtz=America%2FChicago')
    render(show())
    expect(trackFunnel.mock.calls).toEqual([['year.preview_view'], ['year.preview_view']])
  })
})
