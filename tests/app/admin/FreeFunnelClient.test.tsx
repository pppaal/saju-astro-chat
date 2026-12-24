import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import FreeFunnelClient from '@/app/admin/free-funnel/FreeFunnelClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const EMPTY_EVENTS = {
  timeZone: 'America/New_York',
  today: '2026-12-09',
  days: ['2026-12-09'],
  types: [] as unknown[],
}

// 페이지 안의 결제 길목 섹션(FunnelEventsSection)도 /api/admin/funnel-events 를 부른다 —
// 자식 effect 가 먼저 돌아 1회용 응답을 가로채지 않도록 URL 로 나눠 응답한다.
function fetchOnce(body: unknown, status = 200, events: unknown = EMPTY_EVENTS) {
  mockFetch.mockImplementation(async (url: unknown) => {
    if (String(url).includes('/api/admin/funnel-events')) {
      return { ok: true, status: 200, json: async () => ({ data: events }) }
    }
    return { ok: status >= 200 && status < 300, status, json: async () => body }
  })
}

const BASE = {
  rangeDays: 30,
  funnel: { hub: 1315, tool: 778, counselor: 169, toolRate: 59.2, counselorRate: 21.7 },
  paths: [
    { path: '/free', visitors: 1315, views: 1451 },
    { path: '/fortune', visitors: 120, views: 140 },
    { path: '/r', visitors: 44, views: 51 },
  ],
  sources: [{ source: 'www.threads.net', visitors: 319 }],
  referral: { signups: 3, paid: 1, pending: 2, paidRate: 33.3 },
  shares: {
    total: 21,
    byKind: { report: 1, compatibility: 2, tarot: 3, calendar: 4, life: 5, day: 6 },
    available: true,
  },
}

describe('FreeFunnelClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('shows a tile for every share kind so the tiles add up to the total', async () => {
    fetchOnce({ data: BASE })
    render(<FreeFunnelClient />)
    expect(await screen.findByText('총 공유 링크 생성')).toBeInTheDocument()
    for (const label of ['통합 리포트', '궁합', '타로', '운흐름', '인생 흐름', '하루 운세']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getByText('21')).toBeInTheDocument()
    expect(screen.getByText('6')).toBeInTheDocument()
  })

  it('says share counts are unavailable instead of showing zeros when Redis is down', async () => {
    fetchOnce({
      data: {
        ...BASE,
        shares: {
          total: 0,
          byKind: { report: 0, compatibility: 0, tarot: 0, calendar: 0, life: 0, day: 0 },
          available: false,
        },
      },
    })
    render(<FreeFunnelClient />)
    expect(await screen.findByText(/공유 링크 수를 불러오지 못했어요/)).toBeInTheDocument()
    expect(screen.queryByText('총 공유 링크 생성')).not.toBeInTheDocument()
  })

  it('labels the share landing path and the newly counted free tools', async () => {
    fetchOnce({ data: BASE })
    render(<FreeFunnelClient />)
    expect(await screen.findByText('공유 링크 도착 (/r)')).toBeInTheDocument()
    expect(screen.getByText('띠 운세')).toBeInTheDocument()
  })

  it('shows persisted paywall events and labels the free-result counselor beacons', async () => {
    fetchOnce({ data: BASE }, 200, {
      ...EMPTY_EVENTS,
      types: [
        { type: 'checkout_started', total: 4, people: 3, byDay: { '2026-12-09': 4 } },
        {
          type: 'destiny.counselor_question',
          total: 5,
          people: 5,
          byDay: { '2026-12-09': 5 },
        },
      ],
    })
    render(<FreeFunnelClient />)
    expect(await screen.findByText('인생 흐름 → 추천 질문')).toBeInTheDocument()
    expect(screen.getByText('12/09 (오늘)')).toBeInTheDocument()
  })

  it('describes referral rates against the same signup cohort', async () => {
    fetchOnce({ data: BASE })
    render(<FreeFunnelClient />)
    expect(await screen.findByText(/이 기간 추천 가입자 중 33.3%/)).toBeInTheDocument()
    expect(screen.getByText('이 기간 추천 가입자 중 첫 결제를 기다리는 사람')).toBeInTheDocument()
  })

  it('says that referrals could not be read instead of showing nobody', async () => {
    fetchOnce({ data: { ...BASE, referral: null } })
    render(<FreeFunnelClient />)
    expect(await screen.findByText(/친구 추천 기록을 불러오지 못했어요/)).toBeInTheDocument()
    expect(screen.queryByText('추천으로 가입')).not.toBeInTheDocument()
    // 나머지 숫자는 그대로 보인다.
    expect(screen.getByText('총 공유 링크 생성')).toBeInTheDocument()
  })

  it('has no referral rate when nobody signed up by referral', async () => {
    fetchOnce({ data: { ...BASE, referral: { signups: 0, paid: 0, pending: 0, paidRate: 0 } } })
    render(<FreeFunnelClient />)
    expect(
      await screen.findByText(/추천으로 가입한 사람이 없어서 아직 비율이 없어요/)
    ).toBeVisible()
    expect(screen.queryByText(/추천 가입자 중 0%/)).not.toBeInTheDocument()
  })

  // 성장 계획 #2 · #3 — 무료 달력 · 2027 단계 표(기록 0 이어도 줄), 새 경로 라벨, 일반 비콘 표와 분리.
  it('shows the free calendar and 2027 steps with labels, totals and ratios', async () => {
    const day = '2026-12-09'
    fetchOnce({ data: BASE }, 200, {
      ...EMPTY_EVENTS,
      types: [
        { type: 'calendar.form_view', total: 40, people: 38, byDay: { [day]: 40 } },
        { type: 'calendar.shown', total: 30, people: 29, byDay: { [day]: 30 } },
        { type: 'year.form_view', total: 20, people: 20, byDay: { [day]: 20 } },
        { type: 'year.preview_view', total: 10, people: 10, byDay: { [day]: 10 } },
        { type: 'year.unlock_click', total: 2, people: 2, byDay: { [day]: 2 } },
      ],
    })
    render(<FreeFunnelClient />)
    const table = await screen.findByTestId('growth-steps')
    for (const label of [
      '달력 · 생일 폼 보임',
      '달력 · 내 달력 보임',
      "달력 · '왜' 펼침",
      '달력 · 다른 달로',
      '달력 · 공유',
      '2027 · 생일 폼 보임',
      '2027 · 무료 미리보기 보임',
      "2027 · '열기' 누름",
      '2027 · 카드 저장',
    ]) {
      expect(table.textContent).toContain(label)
    }
    // 비율은 사람 수로: 내 달력 ÷ 달력 폼 = 29 ÷ 38 = 76.3%(건수 30 ÷ 40 = 75% 가 아님),
    // 2027 미리보기 ÷ 폼 = 50%, 열기 ÷ 미리보기 = 20%.
    const ratios = screen.getByTestId('growth-ratios').textContent ?? ''
    expect(ratios).toContain('사람 기준')
    expect(ratios).toContain('76.3%')
    expect(ratios).not.toContain('75%')
    expect(ratios).toContain('50%')
    expect(ratios).toContain('20%')
    // 일반 비콘 표에는 같은 이벤트를 다시 싣지 않는다(한 줄만).
    expect(screen.getAllByText('달력 · 내 달력 보임')).toHaveLength(1)
  })

  it('labels the 2027 preview, the sample month and the result-view paths', async () => {
    fetchOnce({
      data: {
        ...BASE,
        paths: [
          { path: '/2027', visitors: 9, views: 10 },
          { path: '/2027/result', visitors: 5, views: 6 },
          { path: '/calendar/preview', visitors: 7, views: 8 },
          { path: '/calendar/result', visitors: 4, views: 4 },
        ],
      },
    })
    render(<FreeFunnelClient />)
    expect(await screen.findByText('나의 2027 (무료 미리보기)')).toBeInTheDocument()
    expect(screen.getByText('나의 2027 · 미리보기 결과')).toBeInTheDocument()
    expect(screen.getByText('운흐름 캘린더 · 예시 달')).toBeInTheDocument()
    expect(screen.getByText('운흐름 캘린더 · 내 결과')).toBeInTheDocument()
  })

  it('does not show filled-in zeros when the visits could not be read', async () => {
    fetchOnce({
      data: {
        ...BASE,
        unavailable: true,
        funnel: { hub: 0, tool: 0, counselor: 0, toolRate: 0, counselorRate: 0 },
        paths: [],
        sources: [],
      },
    })
    render(<FreeFunnelClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('방문 기록을 불러오지 못했어요.')
    expect(alert).toHaveTextContent('아무도 안 왔다는 뜻이 아니에요')
    expect(screen.queryByText('어디까지 갔는지 (사람 수)')).not.toBeInTheDocument()
    expect(screen.queryByText(/들어온 사람이 없어요/)).not.toBeInTheDocument()
    // 읽을 수 있었던 것은 그대로 보인다.
    expect(screen.getByText('총 공유 링크 생성')).toBeInTheDocument()

    fetchOnce({ data: BASE })
    fireEvent.click(within(alert).getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('어디까지 갔는지 (사람 수)')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says that nobody came to the free pages when the count is really zero', async () => {
    fetchOnce({
      data: {
        ...BASE,
        funnel: { hub: 0, tool: 0, counselor: 0, toolRate: 0, counselorRate: 0 },
        paths: [],
        sources: [],
      },
    })
    render(<FreeFunnelClient />)
    expect(
      await screen.findByText('이 기간에는 무료 페이지(/free)에 들어온 사람이 없어요.')
    ).toBeInTheDocument()
    expect(screen.getByText('이 기간에는 무료 페이지로 들어온 사람이 없어요.')).toBeInTheDocument()
    expect(
      screen.getByText('이 기간에는 무료 도구와 상담사 화면에 온 사람이 없어요.')
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says a failed load is a failed load, and loads again on tap', async () => {
    fetchOnce({ error: { message: 'Internal server error' } }, 500)
    render(<FreeFunnelClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '무료 페이지 기록을 불러오지 못했어요.'
    )
    expect(screen.queryByText('Internal server error')).not.toBeInTheDocument()

    fetchOnce({ data: BASE })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('총 공유 링크 생성')).toBeInTheDocument()
  })

  it('loads only the payment steps again when only those failed', async () => {
    let eventsWork = false
    mockFetch.mockImplementation(async (url: unknown) => {
      if (!String(url).includes('/api/admin/funnel-events')) {
        return { ok: true, status: 200, json: async () => ({ data: BASE }) }
      }
      return eventsWork
        ? { ok: true, status: 200, json: async () => ({ data: EMPTY_EVENTS }) }
        : { ok: false, status: 500, json: async () => ({ error: { message: 'boom' } }) }
    })
    render(<FreeFunnelClient />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('결제 길목 기록을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('boom')
    expect(screen.getByText('총 공유 링크 생성')).toBeInTheDocument()

    eventsWork = true
    fireEvent.click(within(alert).getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(screen.getByText('이 기간에는 아직 기록이 없어요.')).toBeInTheDocument()
    const calls = mockFetch.mock.calls.map(([url]) => String(url))
    expect(calls.filter((u) => u.includes('/free-funnel?'))).toHaveLength(1)
  })

  it('says that the store for the payment steps is missing, not that there were none', async () => {
    fetchOnce({ data: BASE }, 200, { ...EMPTY_EVENTS, days: [], notReady: true })
    render(<FreeFunnelClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('기록을 모으는 자리가 아직 없어요')
  })
})
