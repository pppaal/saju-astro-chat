/**
 * 방문 비콘 — 출생 쿼리 결과 화면을 고정 가상 경로로 한 번 더 센다(성장 계획 #3).
 * 보내는 본문에는 출생 쿼리 값이 없다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

const nav = vi.hoisted(() => ({ pathname: '/', search: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}))

import { VisitorBeacon } from '@/components/analytics/VisitorBeacon'

const fetchMock = vi.fn(async () => new Response('{}'))
const sentPaths = () =>
  fetchMock.mock.calls.map((c) => JSON.parse(((c as unknown[])[1] as RequestInit).body as string))

beforeEach(() => {
  cleanup()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

describe('VisitorBeacon — birth-query result view', () => {
  it('form → result on /calendar: the path once, then the virtual result path once', () => {
    nav.pathname = '/calendar'
    nav.search = ''
    const { rerender } = render(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/calendar'])
    // 폼에서 보내면 쿼리만 바뀐다(router.replace).
    nav.search = 'date=1992-03-14&time=08%3A30&tu=0&lat=30.2672&lng=-97.7431&tz=America%2FChicago'
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/calendar', '/calendar/result'])
    // 같은 결과에서 다시 그려도 또 세지 않는다.
    rerender(<VisitorBeacon />)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it.each(['/integrated-report', '/destiny'])(
    '%s: a result opened again counts once, and no birth value leaves',
    (page) => {
      const birth =
        'lang=en&date=1992-03-14&time=08%3A30&tu=0&lat=30.2672&lng=-97.7431&tz=America%2FChicago&gender=female'
      nav.pathname = page
      nav.search = 'lang=en'
      const { rerender } = render(<VisitorBeacon />)
      nav.search = birth
      rerender(<VisitorBeacon />)
      nav.search = `${birth}&name=Ann&utm_source=threads`
      rerender(<VisitorBeacon />)
      expect(sentPaths().map((b) => b.path)).toEqual([page, `${page}/result`])
      const raw = JSON.stringify(fetchMock.mock.calls)
      for (const v of ['1992-03-14', '30.2672', 'Chicago', 'Ann']) expect(raw).not.toContain(v)
    }
  )

  it('no birth value ever leaves in the beacon body', () => {
    nav.pathname = '/2027'
    nav.search =
      'date=1988-11-02&tu=1&lat=41.8781&lng=-87.6298&tz=America%2FChicago&vtz=America%2FChicago'
    render(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/2027', '/2027/result'])
    const raw = JSON.stringify(fetchMock.mock.calls)
    for (const v of ['1988-11-02', '41.8781', '-87.6298', 'Chicago']) expect(raw).not.toContain(v)
  })

  it('another birth date on the same page counts as a new result', () => {
    nav.pathname = '/calendar'
    nav.search = 'date=1992-03-14'
    const { rerender } = render(<VisitorBeacon />)
    nav.search = 'date=1988-11-02&tu=1'
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual([
      '/calendar',
      '/calendar/result',
      '/calendar/result',
    ])
  })

  it('/2027 tz bridge → preview counts one result (the vtz redirect is not a second view)', () => {
    nav.pathname = '/2027'
    nav.search = ''
    const { rerender } = render(<VisitorBeacon />)
    // 랜딩 폼에서 보내면 vtz 없이 열린다 — ViewerTzBridge('Loading…') 화면.
    const birth =
      'lang=en&date=1992-03-14&time=08%3A30&tu=0&lat=30.2672&lng=-97.7431&tz=America%2FChicago&gender=female'
    nav.search = birth
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/2027'])
    // 다리가 기기 tz 를 붙여 router.replace — 이제 미리보기.
    nav.search = `${birth}&vtz=America%2FChicago`
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/2027', '/2027/result'])
    // 같은 출생 값에서 vtz · 이름만 바뀌어도 같은 결과.
    nav.search = `${birth}&vtz=America%2FNew_York&name=Ann`
    rerender(<VisitorBeacon />)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('a /2027 link that already carries vtz counts one result', () => {
    nav.pathname = '/2027'
    nav.search = 'date=1988-11-02&tu=1&tz=America%2FChicago&gender=male&vtz=America%2FChicago'
    const { rerender } = render(<VisitorBeacon />)
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/2027', '/2027/result'])
  })

  it('pages without a result view send only their path; admin sends nothing', () => {
    nav.pathname = '/calendar/preview'
    nav.search = 'date=1992-03-14'
    const { rerender } = render(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/calendar/preview'])
    nav.pathname = '/admin/free-funnel'
    nav.search = ''
    rerender(<VisitorBeacon />)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('VisitorBeacon — a device left out of the visit count', () => {
  it('sends nothing on any page while the mark is there, and counts again without it', () => {
    const cookie = vi.spyOn(document, 'cookie', 'get').mockReturnValue('dp_no_count=1; locale=en')
    nav.pathname = '/calendar'
    nav.search = 'date=1992-03-14'
    const { rerender } = render(<VisitorBeacon />)
    nav.pathname = '/tarot'
    nav.search = ''
    rerender(<VisitorBeacon />)
    expect(fetchMock).not.toHaveBeenCalled()

    cookie.mockReturnValue('locale=en')
    nav.pathname = '/pricing'
    rerender(<VisitorBeacon />)
    expect(sentPaths().map((b) => b.path)).toEqual(['/pricing'])
    cookie.mockRestore()
  })
})
