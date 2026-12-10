import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import VisitorsClient from '@/app/admin/visitors/VisitorsClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const VISITORS = {
  rangeDays: 30,
  today: {
    visits: 120,
    pageviews: 400,
    loggedInVisits: 50,
    anonymousVisits: 70,
    yesterdayVisits: 100,
  },
  realtime: { active: 5, pageviews: 12 },
  conversion: { visits: 1000, signups: 30, rate: 3 },
  hourly: [
    { hour: 0, visits: 2, pageviews: 5 },
    { hour: 3, visits: 7, pageviews: 11 },
  ],
  countries: [
    { country: 'KR', visits: 80, pageviews: 200 },
    { country: '??', visits: 5, pageviews: 7 },
  ],
  summary: {
    pageviews: 1000,
    visits: 300,
    loggedInVisits: 120,
    anonymousVisits: 180,
    loginShare: 40,
  },
  daily: [
    { day: '2026-06-20', pageviews: 100, visits: 30, loggedInVisits: 10, anonymousVisits: 20 },
    { day: '2026-06-21', pageviews: 120, visits: 40, loggedInVisits: 15, anonymousVisits: 25 },
  ],
  topPaths: [{ path: '/tarot', pageviews: 200, visits: 80 }],
  topReferrers: [
    { host: 'Google', hosts: ['google.com', 'www.google.com'], pageviews: 50, visits: 20 },
  ],
  devices: [{ device: 'mobile', visits: 200 }],
}

describe('VisitorsClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows loading then renders visitor dashboard', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)

    expect(screen.getByText('불러오는 중…')).toBeInTheDocument()

    await waitFor(() => expect(screen.getByText('오늘 방문자 (KST)')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledWith('/api/admin/visitors?days=30', { cache: 'no-store' })
    // Summary cards, realtime, conversion, country/path/referrer/device sections.
    expect(screen.getByText('실시간 활성 (최근 30분)')).toBeInTheDocument()
    expect(screen.getByText('방문 → 가입 전환')).toBeInTheDocument()
    expect(screen.getByText('국가/지역별')).toBeInTheDocument()
    expect(screen.getByText('인기 경로')).toBeInTheDocument()
    expect(screen.getByText('/tarot')).toBeInTheDocument()
    expect(screen.getByText('Google')).toBeInTheDocument()
    expect(screen.getByText('google.com, www.google.com')).toBeInTheDocument()
    expect(screen.getByText(/mobile/)).toBeInTheDocument()
  })

  it('compares today with yesterday up to the same time, not all of yesterday', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        today: { ...VISITORS.today, visits: 89, yesterdayVisits: 182, yesterdaySameTimeVisits: 64 },
      },
    })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (KST)')).toBeInTheDocument())
    // 89 vs 64 → ▲39%, not ▼51% against the full 182
    expect(screen.getByText(/어제 이 시각까지 64/)).toBeInTheDocument()
    expect(screen.getByText(/▲39%/)).toBeInTheDocument()
    expect(screen.queryByText(/▼51%/)).not.toBeInTheDocument()
    expect(screen.getByText('어제 전체 182')).toBeInTheDocument()
  })

  it('labels about 8 dates on long ranges, always today, and starts scrolled to the latest day', async () => {
    const daily = Array.from({ length: 90 }, (_, i) => {
      const d = new Date(Date.UTC(2026, 8, 11 + i))
      return {
        day: d.toISOString().slice(0, 10),
        pageviews: 10,
        visits: 5 + (i % 7),
        loggedInVisits: 2,
        anonymousVisits: 3 + (i % 7),
      }
    })
    const scrollWidth = vi
      .spyOn(HTMLElement.prototype, 'scrollWidth', 'get')
      .mockImplementation(() => 838)
    fetchOnce({ data: { ...VISITORS, rangeDays: 90, daily } })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByTestId('daily-scroller')).toBeInTheDocument())

    const labels = Array.from(screen.getByTestId('daily-scroller').querySelectorAll('span'))
      .map((el) => el.textContent)
      .filter(Boolean)
    expect(labels.length).toBeLessThanOrEqual(9)
    expect(labels[labels.length - 1]).toBe('12-09')
    await waitFor(() => expect(screen.getByTestId('daily-scroller').scrollLeft).toBe(838))
    scrollWidth.mockRestore()
  })

  it('renders the notReady state', async () => {
    fetchOnce({
      data: {
        rangeDays: 30,
        notReady: true,
        summary: {},
        daily: [],
        topPaths: [],
        topReferrers: [],
        devices: [],
      },
    })
    render(<VisitorsClient />)

    await waitFor(() =>
      expect(screen.getByText(/방문자 집계 테이블이 아직 준비 중/)).toBeInTheDocument()
    )
  })

  it('renders an error banner on failure', async () => {
    fetchOnce({ error: { message: '방문자 로드 실패' } }, 500)
    render(<VisitorsClient />)

    await waitFor(() => expect(screen.getByText('방문자 로드 실패')).toBeInTheDocument())
  })

  it('renders an error banner when fetch rejects', async () => {
    mockFetch.mockRejectedValueOnce(new Error('netfail'))
    render(<VisitorsClient />)

    await waitFor(() => expect(screen.getByText('netfail')).toBeInTheDocument())
  })

  it('re-fetches with a new range when a range button is clicked', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (KST)')).toBeInTheDocument())

    fetchOnce({ data: VISITORS })
    fireEvent.click(screen.getByRole('button', { name: '전체' }))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith('/api/admin/visitors?days=all', { cache: 'no-store' })
    )
  })

  it('shows empty daily/country/device states', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        today: undefined,
        realtime: undefined,
        conversion: undefined,
        hourly: undefined,
        countries: [],
        daily: [],
        topPaths: [],
        topReferrers: [],
        devices: [],
      },
    })
    render(<VisitorsClient />)

    await waitFor(() => expect(screen.getByText('순방문 (일 기준)')).toBeInTheDocument())
    expect(screen.getByText(/아직 방문 데이터가 없습니다/)).toBeInTheDocument()
    // ListCard + device empty states.
    expect(screen.getAllByText('데이터 없음').length).toBeGreaterThan(0)
  })

  it('renders the by-source breakdown (US Eastern) for the site and /free', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        bySource: {
          timeZone: 'America/New_York',
          fromDay: '2026-11-11',
          today: '2026-12-10',
          site: { threads: 12, instagram: 7, other: 4, direct: 30 },
          free: { threads: 9, instagram: 5, other: 1, direct: 2 },
          todaySite: { threads: 3, instagram: 1, other: 0, direct: 5 },
          todayFree: { threads: 2, instagram: 1, other: 0, direct: 0 },
          inApp: [
            { app: 'threads', visits: 6 },
            { app: 'unknown', visits: 3 },
          ],
          topUtm: [{ source: 'threads', medium: 'bio', campaign: null, visits: 8 }],
        },
        bySourceNotReady: false,
      },
    })
    render(<VisitorsClient />)
    const section = await screen.findByTestId('source-breakdown')
    expect(section).toHaveTextContent('출처별 방문 · 미국 동부 기준')
    expect(section).toHaveTextContent('2026-11-11 ~ 2026-12-10')
    const rows = Array.from(section.querySelectorAll('tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent)
    )
    expect(rows[0]).toEqual(['Threads', '12', '9', '3', '2'])
    expect(rows[1]).toEqual(['Instagram', '7', '5', '1', '1'])
    // 예전 응답(tiktok·youtube 키 없음)도 0 으로 그려진다.
    expect(rows[2]).toEqual(['TikTok', '0', '0', '0', '0'])
    expect(rows[3]).toEqual(['YouTube', '0', '0', '0', '0'])
    expect(rows[5][0]).toMatch(/^직접/)
    // 합계 행
    expect(rows[6]).toEqual(['합계', '53', '17', '9', '3'])
    expect(section).toHaveTextContent('Threads 앱 · 6')
    expect(section).toHaveTextContent('기록 전 · 3')
    expect(section).toHaveTextContent('threads / bio')
  })

  it('shows TikTok and YouTube as their own by-source rows', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        bySource: {
          timeZone: 'America/New_York',
          fromDay: '2026-11-11',
          today: '2026-12-10',
          site: { threads: 1, instagram: 2, tiktok: 6, youtube: 3, other: 4, direct: 5 },
          free: { threads: 0, instagram: 1, tiktok: 6, youtube: 2, other: 0, direct: 1 },
          todaySite: { threads: 0, instagram: 0, tiktok: 2, youtube: 1, other: 0, direct: 1 },
          todayFree: { threads: 0, instagram: 0, tiktok: 2, youtube: 0, other: 0, direct: 0 },
          inApp: [],
          topUtm: [{ source: 'tiktok', medium: 'bio', campaign: null, visits: 6 }],
        },
        bySourceNotReady: false,
      },
    })
    render(<VisitorsClient />)
    const section = await screen.findByTestId('source-breakdown')
    const rows = Array.from(section.querySelectorAll('tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent)
    )
    expect(rows[2]).toEqual(['TikTok', '6', '6', '2', '2'])
    expect(rows[3]).toEqual(['YouTube', '3', '2', '1', '0'])
    expect(rows[6]).toEqual(['합계', '21', '10', '4', '2'])
    expect(section).toHaveTextContent('tiktok / bio')
  })

  it('shows a preparing note when the source columns were just created', async () => {
    fetchOnce({ data: { ...VISITORS, bySource: null, bySourceNotReady: true } })
    render(<VisitorsClient />)
    const section = await screen.findByTestId('source-breakdown')
    expect(section).toHaveTextContent('출처 기록 컬럼을 준비했습니다')
  })

  it('hides the breakdown for older API responses without bySource', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (KST)')).toBeInTheDocument())
    expect(screen.queryByTestId('source-breakdown')).not.toBeInTheDocument()
  })
})
