import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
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

    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/visitors?days=30',
      expect.objectContaining({ cache: 'no-store' })
    )
    // Summary cards, realtime, conversion, country/path/referrer/device sections.
    expect(screen.getByText('실시간 활성 (최근 30분)')).toBeInTheDocument()
    expect(screen.getByText('방문 → 가입 전환')).toBeInTheDocument()
    expect(screen.getByText('국가/지역별')).toBeInTheDocument()
    expect(screen.getByText('인기 경로')).toBeInTheDocument()
    expect(screen.getByText('/tarot')).toBeInTheDocument()
    expect(screen.getByText('Google')).toBeInTheDocument()
    expect(screen.getByText('google.com, www.google.com')).toBeInTheDocument()
    expect(screen.getByText(/휴대폰/)).toBeInTheDocument()
  })

  it('compares today with yesterday up to the same time, not all of yesterday', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        today: { ...VISITORS.today, visits: 89, yesterdayVisits: 182, yesterdaySameTimeVisits: 64 },
      },
    })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())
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

  it('says that the store is missing, not that nobody came', async () => {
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

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('방문 기록을 불러오지 못했어요.')
    expect(alert).toHaveTextContent('기록을 모으는 자리가 아직 없어요')
    expect(screen.queryByText(/아직 방문 기록이 없어요/)).not.toBeInTheDocument()

    fetchOnce({ data: VISITORS })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())
  })

  it('renders an error banner on failure', async () => {
    fetchOnce({ error: { message: '방문자 로드 실패' } }, 500)
    render(<VisitorsClient />)

    await waitFor(() => expect(screen.getByText('방문자 로드 실패')).toBeInTheDocument())
  })

  it('says a lost connection in plain Korean, and loads again on tap', async () => {
    mockFetch.mockRejectedValueOnce(new Error('netfail'))
    render(<VisitorsClient />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('방문 기록을 불러오지 못했어요.')
    expect(alert).toHaveTextContent('인터넷 연결이 끊겼거나')
    expect(alert).not.toHaveTextContent('netfail')

    fetchOnce({ data: VISITORS })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that nobody came yet instead of a page of zeros', async () => {
    fetchOnce({
      data: {
        ...VISITORS,
        today: {
          visits: 0,
          pageviews: 0,
          loggedInVisits: 0,
          anonymousVisits: 0,
          yesterdayVisits: 0,
        },
        realtime: { active: 0, pageviews: 0 },
        conversion: { visits: 0, signups: 0, rate: 0 },
        summary: {
          pageviews: 0,
          visits: 0,
          loggedInVisits: 0,
          anonymousVisits: 0,
          loginShare: 0,
        },
        countries: [],
        daily: [],
        topPaths: [],
        topReferrers: [],
        devices: [],
      },
    })
    render(<VisitorsClient />)
    expect(await screen.findByText('이 기간에는 아직 방문 기록이 없어요.')).toBeInTheDocument()
    expect(screen.queryByText('순방문 (일 기준)')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('re-fetches with a new range when a range button is clicked', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())

    fetchOnce({ data: VISITORS })
    fireEvent.click(screen.getByRole('button', { name: '전체' }))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/visitors?days=all',
        expect.objectContaining({ cache: 'no-store' })
      )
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
    // 칸마다 무엇이 비어 있는지 말한다.
    expect(screen.getByText('이 기간에는 날짜별 방문 기록이 없어요.')).toBeInTheDocument()
    expect(screen.getByText('이 기간에는 나라 기록이 없어요.')).toBeInTheDocument()
    expect(screen.getByText('이 기간에는 본 페이지 기록이 없어요.')).toBeInTheDocument()
    expect(screen.getByText(/다른 사이트에서 넘어온 기록이 없어요/)).toBeInTheDocument()
    expect(screen.getByText('이 기간에는 기기 기록이 없어요.')).toBeInTheDocument()
  })

  it('says who is not counted', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)
    expect(await screen.findByText(/세지 않는 방문: 로봇/)).toHaveTextContent('로그인한 관리자')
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

  it('says that the sources could not be read, and keeps the other numbers', async () => {
    fetchOnce({ data: { ...VISITORS, bySource: null, bySourceNotReady: true } })
    render(<VisitorsClient />)
    const section = await screen.findByTestId('source-breakdown')
    expect(section).toHaveTextContent('출처별 방문을 불러오지 못했어요.')
    expect(section).toHaveTextContent('출처를 적는 자리가 아직 준비되지 않았어요')
    expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument()

    fetchOnce({ data: { ...VISITORS, bySource: null, bySourceNotReady: false } })
    fireEvent.click(within(section).getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(section).toHaveTextContent('다른 숫자는 그대로 봐도 돼요.'))
  })

  it('hides the breakdown for older API responses without bySource', async () => {
    fetchOnce({ data: VISITORS })
    render(<VisitorsClient />)
    await waitFor(() => expect(screen.getByText('오늘 방문자 (한국 시간)')).toBeInTheDocument())
    expect(screen.queryByTestId('source-breakdown')).not.toBeInTheDocument()
  })

  it('keeps the button for this device on screen even when the numbers failed to load', async () => {
    mockFetch.mockRejectedValueOnce(new Error('netfail'))
    render(<VisitorsClient />)
    await screen.findByRole('alert')
    expect(screen.getByRole('button', { name: '이 기기는 방문 수에서 빼기' })).toBeInTheDocument()
  })
})
