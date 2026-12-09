import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import FreeFunnelClient from '@/app/admin/free-funnel/FreeFunnelClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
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
    expect(await screen.findByText(/공유 생성수를 불러오지 못했어요/)).toBeInTheDocument()
    expect(screen.queryByText('총 공유 링크 생성')).not.toBeInTheDocument()
  })

  it('labels the share landing path and the newly counted free tools', async () => {
    fetchOnce({ data: BASE })
    render(<FreeFunnelClient />)
    expect(await screen.findByText('공유 링크 도착 (/r)')).toBeInTheDocument()
    expect(screen.getByText('띠 운세')).toBeInTheDocument()
  })

  it('describes referral rates against the same signup cohort', async () => {
    fetchOnce({ data: BASE })
    render(<FreeFunnelClient />)
    expect(await screen.findByText(/이 기간 추천 가입자 중 33.3%/)).toBeInTheDocument()
    expect(screen.getByText('이 기간 추천 가입자 중 아직 미결제')).toBeInTheDocument()
  })
})
