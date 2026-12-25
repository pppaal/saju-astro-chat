/**
 * The first visit to /calendar (nobody's birthday known): the promise, a button down to the form, the
 * example month, then the site's own birthday form.
 *  - 'calendar.form_view' is counted once, and only when the form is really seen.
 *  - A birthday kept on this device goes straight to the calendar.
 *  - The cookie banner steps aside for the form (globals.css, data-bottom-cards-aside).
 *  - A city that was typed but not picked holds the form back: its days would follow the clock of Seoul.
 */
import React from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => nav,
  usePathname: () => '/calendar',
  useSearchParams: () => new URLSearchParams(window.location.search),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))
vi.mock('@/app/calendar/preview/sampleModel', () => ({ loadSampleCalendarModel: vi.fn() }))
vi.mock('@/app/calendar/SamplePeek', () => ({
  default: () => <section data-testid="sample-peek">Example</section>,
  SamplePeekSkeleton: () => <section data-testid="sample-peek">Example</section>,
}))

import ColdCalendarGate from '@/app/calendar/ColdCalendarGate'
import { coldCalendarCopy } from '@/app/calendar/coldGateCopy'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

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

beforeEach(() => {
  nav.replace.mockClear()
  trackFunnel.mockReset()
  resetFunnelOnceForTests()
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{"results":[]}', { status: 200 }))
  )
  window.history.replaceState({}, '', '/calendar')
})

/** Does a come before b on the page? */
const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
const visit = async (lang: 'en' | 'ko' = 'en') => {
  await act(async () => {
    render(<ColdCalendarGate lang={lang} />)
  })
}
const fill = () => {
  for (const [label, value] of [
    ['Birth month', '3'],
    ['Day', '14'],
    ['Year', '1992'],
    ['Gender', 'female'],
  ]) {
    const list = screen.getByLabelText(label) as HTMLSelectElement
    const option = [...list.options].find((o) => o.value === value || Number(o.value) === +value)!
    fireEvent.change(list, { target: { value: option.value } })
  }
}

describe('/calendar for a first visitor', () => {
  it('shows the promise, the way down, the example and the form, with no window over the page', async () => {
    await visit()
    const h1 = screen.getByRole('heading', {
      level: 1,
      name: 'Your good and take-it-easy days this month, with the reason for each.',
    })
    expect(
      screen.getByText(
        'A destiny calendar from your birth date, by Korean saju and Western astrology. Free, no sign-in.'
      )
    ).toBeTruthy()
    const jump = screen
      .getAllByRole('link', { name: 'See my calendar' })
      .find((a) => a.getAttribute('href')?.startsWith('#'))!
    const peek = screen.getByTestId('sample-peek')
    const title = screen.getByRole('heading', { level: 2, name: 'Your birth details' })
    const order = [h1, jump, peek, title]
    order.slice(1).forEach((el, i) => expect(before(order[i], el)).toBe(true))
    // The button lands on the form.
    const target = document.getElementById(jump.getAttribute('href')!.slice(1))!
    expect(target.contains(title)).toBe(true)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText('Kept on this device, not in an account.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'See my calendar' })).toBeTruthy()
  })

  it('asks for the date first and the name last, and says why it asks for the gender', async () => {
    await visit()
    const fields = ['Birth month', 'Day', 'Year', 'Gender', 'City of birth'].map((label) =>
      screen.getByLabelText(label)
    )
    const name = screen.getByLabelText(/^Name/)
    fields.push(name)
    fields.slice(1).forEach((el, i) => expect(before(fields[i], el)).toBe(true))
    expect(name.hasAttribute('required')).toBe(false)
    expect(screen.getByText('In saju it decides which way your 10-year cycles run.')).toBeTruthy()
  })

  it('lets the cookie banner step aside for the form, not for the example', async () => {
    await visit()
    const aside = document.querySelectorAll('[data-bottom-cards-aside]')
    expect(aside).toHaveLength(1)
    expect(aside[0].contains(screen.getByRole('button', { name: 'See my calendar' }))).toBe(true)
    expect(aside[0].contains(screen.getByTestId('sample-peek'))).toBe(false)
    expect(aside[0].closest('[hidden]')).toBeNull()
  })

  it('counts the form once, by its name only', async () => {
    await visit()
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Ada' } })
    expect(trackFunnel.mock.calls).toEqual([['calendar.form_view']])
  })

  it('a birthday kept on this device goes straight to the calendar and counts no form', async () => {
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(STORED))
    await visit()
    await waitFor(() => expect(nav.replace).toHaveBeenCalledTimes(1))
    expect(String(nav.replace.mock.calls[0][0])).toMatch(/^\/calendar\?/)
    expect(screen.getByTestId('sample-peek')).toBeTruthy()
    expect(screen.getByText('Opening your reading')).toBeTruthy()
    expect(trackFunnel).not.toHaveBeenCalled()
  })

  it('a filled form opens the calendar, and the account is never written', async () => {
    await visit()
    fill()
    fireEvent.click(screen.getByLabelText('I don’t know the time'))
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!)
    })
    const to = new URL(String(nav.replace.mock.calls[0][0]), 'https://x.test')
    expect(to.pathname).toBe('/calendar')
    expect(to.searchParams.get('date')).toBe('1992-03-14')
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url))).not.toContain('/api/me/profile')
  })

  it('a city that was typed but not picked holds the form back', async () => {
    await visit()
    fill()
    const city = screen.getByLabelText('City of birth')
    fireEvent.change(city, { target: { value: 'Chicag' } })
    await waitFor(() => expect(screen.getByText(/^Pick the city from the list/)).toBeTruthy())
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!)
    })
    expect(nav.replace).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(city)
  })

  it('a city that is not on the list holds the form back too, and an empty field does not', async () => {
    await visit()
    fill()
    const city = screen.getByLabelText('City of birth')
    fireEvent.change(city, { target: { value: 'Nowhereville' } })
    // The answer of the city search has arrived: other words under the field, the same rule.
    await waitFor(() => expect(screen.getByText(/^We don’t have that city/)).toBeTruthy())
    const send = () =>
      act(async () => {
        fireEvent.submit(document.querySelector('form')!)
      })
    await send()
    expect(nav.replace).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(city)
    fireEvent.change(city, { target: { value: '' } })
    await send()
    expect(nav.replace).toHaveBeenCalledTimes(1)
  })

  it('has its Korean pair', async () => {
    const ko = coldCalendarCopy('ko')
    await visit('ko')
    expect(screen.getByRole('heading', { level: 1, name: ko.title })).toBeTruthy()
    expect(screen.getByRole('button', { name: '내 달력 보기' })).toBeTruthy()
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
