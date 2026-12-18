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
