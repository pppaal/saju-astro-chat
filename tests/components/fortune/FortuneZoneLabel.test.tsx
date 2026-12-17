/**
 * /fortune · /fortune/[animal] 의 "Dates follow ___ time" — 서버가 그린 도시(IP 로 짐작한 존)를 먼저 그대로
 * 그리고(하이드레이션 일치), 마운트 뒤 날짜가 기기의 오늘과 같으면 기기 존의 도시로 바꾼다(FortuneZoneCity).
 * 날짜가 다를 때의 한 번 새로 받기(FortuneZoneSync)와 sessionStorage 가드는 그대로다.
 */
import React from 'react'
import { renderToString } from 'react-dom/server'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { zoneDate } from '@/lib/fortune/viewerZone'

const h = vi.hoisted(() => ({
  device: 'Europe/London' as string | null,
  cookie: null as string | null,
  written: [] as string[],
  refresh: vi.fn(),
}))
vi.mock('@/lib/datetime/dayBasisShared', () => ({
  VIEWER_TZ_COOKIE: 'dp_tz',
  deviceTimeZone: () => h.device,
  readBrowserCookie: () => h.cookie,
  writeBrowserCookie: (_n: string, v: string) => {
    h.written.push(v)
    h.cookie = v
    return true
  },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: h.refresh }) }))

import FortuneZoneCity from '@/components/fortune/FortuneZoneCity'
import FortuneZoneSync from '@/components/fortune/FortuneZoneSync'

const CHICAGO = 'America/Chicago'
const today = (tz: string) => zoneDate(tz, new Date())!

beforeEach(() => {
  h.device = 'Europe/London'
  h.cookie = null
  h.written = []
  h.refresh.mockReset()
  sessionStorage.clear()
})
afterEach(() => cleanup())

describe('FortuneZoneCity', () => {
  it('server HTML keeps the server city (no hydration mismatch), then names the device city', () => {
    const date = today('Europe/London')
    const html = renderToString(<FortuneZoneCity serverZone={CHICAGO} serverDate={date} />)
    expect(html).toContain('Chicago')
    render(<FortuneZoneCity serverZone={CHICAGO} serverDate={date} />)
    expect(screen.getByTestId('fortune-zone-city')).toHaveTextContent('London')
  })

  it('Los Angeles visitor, same date → “Los Angeles”', () => {
    h.device = 'America/Los_Angeles'
    render(<FortuneZoneCity serverZone={CHICAGO} serverDate={today('America/Los_Angeles')} />)
    expect(screen.getByTestId('fortune-zone-city')).toHaveTextContent('Los Angeles')
  })

  it('date differs from the device date → keeps the server city', () => {
    h.device = 'Asia/Tokyo'
    render(<FortuneZoneCity serverZone={CHICAGO} serverDate="1999-01-01" />)
    expect(screen.getByTestId('fortune-zone-city')).toHaveTextContent('Chicago')
  })

  it('KO label uses the same city swap', () => {
    const date = today('Europe/London')
    render(
      <p>
        날짜는 <FortuneZoneCity serverZone="Asia/Seoul" serverDate={date} /> 시간 기준이에요.
      </p>
    )
    expect(screen.getByText(/날짜는/)).toHaveTextContent('날짜는 London 시간 기준이에요.')
  })
})

describe('FortuneZoneSync (unchanged behaviour)', () => {
  it('writes the device zone to dp_tz and does not refresh when the date matches', () => {
    render(<FortuneZoneSync serverDate={today('Europe/London')} />)
    expect(h.written).toEqual(['Europe/London'])
    expect(h.refresh).not.toHaveBeenCalled()
  })

  it('refreshes once when the date differs; the sessionStorage guard stops a second refresh', () => {
    h.device = 'Asia/Tokyo'
    render(<FortuneZoneSync serverDate="1999-01-01" />)
    expect(h.refresh).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(`dp_fortune_day_refreshed:${today('Asia/Tokyo')}`)).toBe('1')
    cleanup()
    render(<FortuneZoneSync serverDate="1999-01-01" />)
    expect(h.refresh).toHaveBeenCalledTimes(1)
  })
})
