/**
 * 로그인했는데 계정에 쓸 수 있는 생일이 없을 때 — 방금까지 손님으로 쓰던 기기의 생일로 연다.
 *
 * 예전엔 이 카드가 기기에 남은 생일을 보지 않아, 손님으로 달력을 보고 로그인한 사람에게 다시 물었다.
 * 계정에는 아무것도 쓰지 않고, 화면에 생일을 찍지 않는다. 계정에 다른 생일이 있으면 계정이 이긴다.
 */
import React from 'react'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const replace = vi.fn()
const router = { replace }
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}))

import BirthRequiredFallback from '@/app/calendar/birth-required'
import { markBirthRouteFailed } from '@/components/birth/birthRouteFailure'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'

const MINE: StoredBirthInfo = {
  name: 'Sample One',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Denver, Colorado, United States',
  latitude: 39.7392,
  longitude: -104.9903,
  timeZone: 'America/Denver',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const Q = buildReportBirthQuery(MINE, 'en')

let account: Record<string, unknown>
const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => ({
  ok: true,
  json: async () => ({ user: account }),
}))
const card = (locale: 'ko' | 'en' = 'en') => (
  <BirthRequiredFallback reason="no-birth" locale={locale} />
)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))))

beforeEach(() => {
  replace.mockClear()
  fetchMock.mockClear()
  account = { birthDate: null }
  global.fetch = fetchMock as unknown as typeof fetch
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState({}, '', '/calendar')
})
afterEach(cleanup)

describe('signed in, nothing usable in the account', () => {
  it('a birthday kept on this device opens the calendar the way guests use, and writes nothing', async () => {
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE))
    const { container, queryByText } = render(card())
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
    expect(replace).toHaveBeenCalledTimes(1)
    expect(queryByText('Add your birth details to start')).toBeNull()
    expect(container.textContent).not.toMatch(/1990|May|14:30|2:30|Denver|Sample One/)
    for (const [, init] of fetchMock.mock.calls) expect(init?.method ?? 'GET').toBe('GET')
  })

  it('works for the other page that shows this card (/destiny)', async () => {
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE))
    window.history.replaceState({}, '', '/destiny')
    render(card())
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/destiny?${Q}`))
  })

  it('nothing kept on this device → the card, as before', async () => {
    const { getByText } = render(card())
    expect(getByText('Add your birth details to start')).toBeTruthy()
    await settle()
    expect(replace).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['day', { birthDate: '1985-11-03', birthTime: '14:30', gender: 'female' }],
    ['time', { birthDate: '1990-05-15', birthTime: '09:10', gender: 'female' }],
    ['time ("I don\'t know")', { birthDate: '1990-05-15', birthTime: null, gender: 'female' }],
    ['sex', { birthDate: '1990-05-15', birthTime: '14:30', gender: 'male' }],
  ])('the account holds another %s → the account wins, the card asks as before', async (_, own) => {
    account = own
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE))
    const { findByText } = render(card())
    expect(await findByText('Add your birth details to start')).toBeTruthy()
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([
    ['a place', { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female' }],
    ['a sex', { birthDate: '1990-05-15', birthTime: '14:30' }],
    ['a place, sex saved as F', { birthDate: '1990-05-15', birthTime: '14:30', gender: 'F' }],
  ])(
    'the account holds the same birthday without %s → this device knows the rest',
    async (_, own) => {
      account = own
      localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE))
      render(card())
      await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
    }
  )

  it('time unknown on both sides is the same birthday', async () => {
    const unknown = { ...MINE, birthTime: '00:00', birthTimeUnknown: true }
    account = { birthDate: '1990-05-15', birthTime: null, birthTimeUnknown: true, gender: 'female' }
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(unknown))
    render(card())
    const q = buildReportBirthQuery(unknown, 'en')
    expect(q).toContain('tu=1')
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${q}`))
  })

  it('the account cannot be asked right now → the device birthday still opens', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE))
    render(card())
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
  })
})

describe('never stuck, never in a circle', () => {
  beforeEach(() => localStorage.setItem('destinypal:birthInfo:v1', JSON.stringify(MINE)))

  it('the server could not read that address either → the card, not "Loading…" for ever', async () => {
    const { rerender, findByText } = render(card())
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    act(() => window.history.replaceState({}, '', `/calendar?${Q}`))
    rerender(card())
    expect(await findByText('Add your birth details to start')).toBeTruthy()
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('that address failed a moment ago → the card', async () => {
    markBirthRouteFailed('/calendar', `?${Q}`)
    const { findByText } = render(card())
    expect(await findByText('Add your birth details to start')).toBeTruthy()
    expect(replace).not.toHaveBeenCalled()
  })

  it('back from the sign-in: the mark in the address disappears meanwhile, the calendar still opens', async () => {
    window.history.replaceState({}, '', '/calendar?authRefresh=1')
    const { rerender } = render(card())
    act(() => window.history.replaceState({}, '', '/calendar'))
    rerender(card())
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
  })

  it('the account never answers → after 8 seconds the device birthday opens', async () => {
    // 답이 없는 서버 — 신호로 끊어야만 끝난다.
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise((_ok, fail) =>
          init?.signal?.addEventListener('abort', () => fail(new Error('aborted')))
        )
    )
    const limit = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const c = new AbortController()
      setTimeout(() => c.abort(), ms / 100)
      return c.signal
    })
    render(card())
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/calendar?${Q}`))
    expect(limit).toHaveBeenCalledWith(8000)
    limit.mockRestore()
  })

  it('waiting is one word in the language of the page, or the frame of the calendar', () => {
    const waiting = (container: HTMLElement) => container.querySelector('main')?.textContent
    expect(waiting(render(card()).container)).toBe('Loading')
    cleanup()
    expect(waiting(render(card('ko')).container)).toBe('불러오는 중이에요')
    cleanup()
    const inFrame = <BirthRequiredFallback reason="no-birth" locale="en" waiting={<p>frame</p>} />
    expect(render(inFrame).container.innerHTML).toBe('<p>frame</p>')
  })
})
