/**
 * BirthGate 새 props(성장 계획 #4) — title · subtitle · sample · cancelHref · form.
 *  - 넘기지 않은 페이지(/destiny · /integrated-report …)는 예전 그대로: 화면을 덮는 대화창, 'Enter birth info'
 *    · 'See my reading', 이름이 맨 위, 'e.g. Seoul', 성별 설명 없음, 취소 → 홈('/').
 *  - 처음 온 /calendar(coldCalendarCopy + 예시 달): 대화창이 아니라 예시 아래 페이지 안의 카드, 약속 한 줄,
 *    날짜가 먼저 · 이름은 '(optional)'로 맨 아래, 미국 도시 예시, 'Kept on this device', 성별을 묻는 이유,
 *    'See my calendar', 취소 → 예시 달력 전체(/calendar/preview).
 */
import React from 'react'
import { renderToString } from 'react-dom/server'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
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
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import BirthGate, { DEFAULT_GATE_CANCEL_HREF } from '@/components/birth/BirthGate'
import { COLD_CALENDAR_EXAMPLE_HREF, coldCalendarCopy } from '@/app/calendar/coldGateCopy'

const STORED = {
  birthDate: '1992-03-14',
  birthTime: '08:30',
  birthTimeUnknown: false,
  gender: 'female',
  latitude: 30.2672,
  longitude: -97.7431,
  timeZone: 'America/Chicago',
  savedAt: '2026-12-01T00:00:00.000Z',
}

const vi404 = vi.fn(async () => new Response('{}', { status: 401 }))

beforeEach(() => {
  nav.replace.mockClear()
  nav.push.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi404)
  window.history.replaceState({}, '', '/calendar')
})

/** 문서 순서상 a 가 b 보다 앞인가. */
const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

function ColdGate() {
  const copy = coldCalendarCopy('en')
  return (
    <BirthGate
      base="/calendar"
      locale="en"
      signedIn={false}
      title={copy.title}
      subtitle={copy.subtitle}
      form={copy.form}
      cancelHref={COLD_CALENDAR_EXAMPLE_HREF}
      sample={<section data-testid="sample-peek">Example</section>}
    />
  )
}

describe('BirthGate before scripts run', () => {
  it('has the headline and the sentence in the HTML of the server; only the form waits', () => {
    const html = renderToString(
      <BirthGate
        base="/destiny"
        locale="en"
        title="Your life on one curve"
        subtitle="A timeline."
      />
    )
    expect(html).toMatch(/<h1[^>]*>Your life on one curve<\/h1>/)
    expect(html).toContain('A timeline.')
    expect(html).toContain('Loading…')
    expect(html).not.toContain('role="dialog"')
  })
})

describe('BirthGate defaults (pages that pass none of the new props)', () => {
  it('keeps the old modal dialog, copy, field order and cancel target', async () => {
    render(<BirthGate base="/destiny" locale="en" signedIn={false} />)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Enter your birth info to see your reading' })
    ).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: 'Enter birth info' })).toBeTruthy()
    expect(screen.getByText(/Saved once, reused across every service/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See my reading' })).toBeTruthy()
    // 이름이 맨 위(라벨 'Name', 예시 글 'Name (optional)').
    const name = screen.getByLabelText('Name') as HTMLInputElement
    expect(name.placeholder).toBe('Name (optional)')
    expect(before(name, screen.getByLabelText('Year'))).toBe(true)
    expect((screen.getByLabelText('Birth city (optional)') as HTMLInputElement).placeholder).toBe(
      'e.g. Seoul'
    )
    expect(screen.queryByText(/Why we ask/)).toBeNull()
    expect(screen.getByLabelText('Gender').getAttribute('aria-describedby')).toBeNull()
    expect(screen.queryByTestId('sample-peek')).toBeNull()
    // 예시 먼저 화면만의 것(폼으로 내려가기 · 브랜드 줄)은 없다.
    expect(screen.queryByTestId('gate-jump')).toBeNull()
    expect(screen.queryByTestId('gate-brand')).toBeNull()
    // 하단 카드를 비키게 하는 건 대화창 자신(aria-modal) — 페이지 안 카드 표시는 없다.
    expect(document.querySelector('[data-bottom-cards-aside]')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(nav.push).toHaveBeenCalledWith(DEFAULT_GATE_CANCEL_HREF)
    expect(DEFAULT_GATE_CANCEL_HREF).toBe('/')
  })

  it('a custom cancel target without a sample still uses the modal', async () => {
    render(<BirthGate base="/integrated-report" locale="en" signedIn={false} cancelHref="/free" />)
    expect((await screen.findByRole('dialog')).getAttribute('aria-modal')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(nav.push).toHaveBeenCalledWith('/free')
  })
})

describe('BirthGate cold /calendar (sample + form copy)', () => {
  it('shows the promise and the example above an in-page form (no modal dialog)', async () => {
    render(<ColdGate />)
    const h1 = screen.getByRole('heading', {
      level: 1,
      name: 'Your good and take-it-easy days this month, with the reason for each.',
    })
    expect(
      screen.getByText(
        'A destiny calendar from your birth date, by Korean saju and Western astrology. Free, no sign-in.'
      )
    ).toBeTruthy()
    const peek = screen.getByTestId('sample-peek')
    const formTitle = await screen.findByRole('heading', { level: 2, name: 'Your birth details' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector('[aria-modal="true"]')).toBeNull()
    expect(before(h1, peek)).toBe(true)
    expect(before(peek, formTitle)).toBe(true)
    expect(screen.getByText('Kept on this device, not in an account.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See my calendar' })).toBeTruthy()
  })

  it('the in-page form card steps the cookie banner aside, as the modal did', async () => {
    // 첫 방문 쿠키 배너가 폼 아래쪽(Cancel · 'See my calendar')을 덮었다(1440×900). 대화창 자리에 선 카드라
    // 대화창처럼 하단 카드를 비키게 한다(globals.css 의 data-bottom-cards-aside 규칙).
    render(<ColdGate />)
    const formTitle = await screen.findByRole('heading', { level: 2, name: 'Your birth details' })
    const aside = document.querySelectorAll('[data-bottom-cards-aside]')
    expect(aside).toHaveLength(1)
    // 표시는 폼 카드에만 — 약속 · 예시 달 · 브랜드 줄은 그 밖이다.
    expect(aside[0].contains(formTitle)).toBe(true)
    expect(aside[0].contains(screen.getByRole('button', { name: 'See my calendar' }))).toBe(true)
    expect(aside[0].contains(screen.getByRole('button', { name: 'Cancel' }))).toBe(true)
    expect(aside[0].contains(screen.getByTestId('sample-peek'))).toBe(false)
    expect(aside[0].closest('[hidden]')).toBeNull()
  })

  it("phone first screen: brand line and a 'See my calendar ↓' jump to the form under the promise", async () => {
    render(<ColdGate />)
    const brand = screen.getByTestId('gate-brand')
    expect(brand.getAttribute('href')).toBe('/')
    expect(brand.textContent).toBe('DestinyPal')
    const jump = screen.getByTestId('gate-jump')
    expect(jump.textContent).toBe('See my calendar↓')
    expect(jump.getAttribute('href')).toBe('#birth-gate-form')
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(before(brand, h1)).toBe(true)
    expect(before(h1, jump)).toBe(true)
    // 내려가는 곳 = 폼 카드(예시 달 아래).
    const formTitle = await screen.findByRole('heading', { level: 2, name: 'Your birth details' })
    const target = document.getElementById('birth-gate-form')!
    expect(target.contains(formTitle)).toBe(true)
    expect(before(screen.getByTestId('sample-peek'), target)).toBe(true)
  })

  it('date first, name optional and last, US city example, why gender is asked', async () => {
    render(<ColdGate />)
    const name = (await screen.findByLabelText('Name (optional)')) as HTMLInputElement
    const year = screen.getByLabelText('Year')
    const gender = screen.getByLabelText('Gender')
    const city = screen.getByLabelText('Birth city (optional)') as HTMLInputElement
    expect(before(year, gender)).toBe(true)
    expect(before(city, name)).toBe(true)
    expect(name.placeholder).toBe('')
    expect(city.placeholder).toBe('e.g. Austin, Texas')
    const note = screen.getByText(
      'Why we ask: saju uses it to set the direction of your 10-year cycles.'
    )
    expect(gender.getAttribute('aria-describedby')).toBe(note.id)
  })

  it('Cancel goes to the full example calendar', async () => {
    render(<ColdGate />)
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(nav.push).toHaveBeenCalledWith('/calendar/preview')
    expect(COLD_CALENDAR_EXAMPLE_HREF).toBe('/calendar/preview')
  })

  it('a saved birth still goes straight to the calendar; the example shows meanwhile', async () => {
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(STORED))
    render(<ColdGate />)
    expect(screen.getByTestId('sample-peek')).toBeTruthy()
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1))
    expect(String(nav.replace.mock.calls[0][0])).toMatch(/^\/calendar\?/)
    expect(screen.queryByRole('button', { name: 'See my calendar' })).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading…')
    // 폼을 안 보이는 동안(바로 내 달력으로 가는 중)은 하단 카드를 비키게 하지 않는다 — 대화창 시절과 같다.
    expect(document.querySelector('[data-bottom-cards-aside]')).toBeNull()
  })

  it('Korean pair: same shape, Korean copy', async () => {
    const ko = coldCalendarCopy('ko')
    render(
      <BirthGate
        base="/calendar"
        locale="ko"
        signedIn={false}
        title={ko.title}
        subtitle={ko.subtitle}
        form={ko.form}
        cancelHref={COLD_CALENDAR_EXAMPLE_HREF}
        sample={<section data-testid="sample-peek">예시</section>}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: ko.title })).toBeTruthy()
    expect(await screen.findByRole('button', { name: '내 달력 보기' })).toBeTruthy()
    expect(screen.getByLabelText('이름 (선택)')).toBeTruthy()
    expect(screen.getByText(ko.form.genderNote)).toBeTruthy()
    expect(screen.getByTestId('gate-jump').textContent).toBe('내 달력 보기↓')
  })
})

describe('coldCalendarCopy', () => {
  it('EN is the approved wording, then what the page is; no money or health promises', () => {
    const en = coldCalendarCopy('en')
    expect(en.title).toBe('Your good and take-it-easy days this month, with the reason for each.')
    // People look for a "destiny calendar". A page can only be found by words that stand on it.
    expect(en.subtitle).toBe(
      'A destiny calendar from your birth date, by Korean saju and Western astrology. Free, no sign-in.'
    )
    expect(en.form.submitLabel).toBe('See my calendar')
    expect(en.form.subtitle).toMatch(/^Kept on this device/)
    const all = JSON.stringify([en, coldCalendarCopy('ko')])
    expect(all).not.toMatch(/money|wealth|health|lucky|jackpot|cure/i)
    expect(JSON.stringify(en)).not.toMatch(/[\uac00-\ud7a3]/)
  })
})
