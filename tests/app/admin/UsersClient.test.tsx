import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import UsersClient from '@/app/admin/users/UsersClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const SEARCH_RESULT = {
  users: [
    {
      id: 'u1',
      email: 'alice@x.com',
      name: 'Alice',
      role: 'user',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'u2',
      email: 'bob@x.com',
      name: 'Bob',
      role: 'admin',
      createdAt: '2026-02-01T00:00:00.000Z',
    },
  ],
  capped: false,
}

const DETAIL = {
  user: {
    id: 'u1',
    email: 'alice@x.com',
    name: 'Alice',
    role: 'user',
    image: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    hasPassword: true,
    providers: ['google'],
  },
  credits: { usable: 100, bonusCredits: 10, totalBonusReceived: 30 },
  activity: { tarot: 4, counselor: 2, total: 6, lastActiveAt: '2026-06-01T00:00:00.000Z' },
  spend: {
    purchasedCredits: 240,
    consumedCredits: 140,
    firstPurchaseAt: '2026-03-01T00:00:00.000Z',
  },
  purchases: {
    paidCount: 2,
    recent: [
      {
        amount: 40,
        remaining: 20,
        source: 'stripe',
        expired: false,
        createdAt: '2026-03-01T00:00:00.000Z',
        stripePaymentId: 'pi_1',
      },
      {
        amount: 10,
        remaining: 0,
        source: 'bonus',
        expired: true,
        createdAt: '2026-02-01T00:00:00.000Z',
        stripePaymentId: null,
      },
    ],
  },
  timeline: [{ type: 'tarot', label: '타로', detail: 'reading x', at: '2026-06-01T00:00:00.000Z' }],
}

function typeAndSearch(query: string) {
  fireEvent.change(screen.getByPlaceholderText('이메일 / 이름 / 유저 ID'), {
    target: { value: query },
  })
  fireEvent.click(screen.getByRole('button', { name: '검색' }))
}

describe('UsersClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('renders search input and heading', () => {
    render(<UsersClient />)
    expect(screen.getByText('유저 검색')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('이메일 / 이름 / 유저 ID')).toBeInTheDocument()
  })

  it('validates short queries without calling fetch', () => {
    render(<UsersClient />)
    typeAndSearch('a')
    expect(screen.getByRole('alert')).toHaveTextContent('두 글자 이상 넣어 주세요.')
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('searches and renders the result rows', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/users?q=alice',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())
    expect(screen.getByText('bob@x.com')).toBeInTheDocument()
    expect(screen.getByText(/검색 결과 \(2/)).toBeInTheDocument()
    // 역할은 영문 코드가 아니라 우리말로.
    expect(screen.getByText('회원')).toBeInTheDocument()
    expect(screen.getByText('관리자')).toBeInTheDocument()
  })

  it('shows empty state when no users match', async () => {
    render(<UsersClient />)
    fetchOnce({ data: { users: [], capped: false } })
    typeAndSearch('nobody')

    expect(await screen.findByText('이렇게 가입한 유저가 없어요.')).toBeInTheDocument()
  })

  it('says a failed search is a failed search, keeps the typed words, and searches again on tap', async () => {
    render(<UsersClient />)
    fetchOnce({ error: { message: 'Internal server error' } }, 500)
    typeAndSearch('alice')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('검색 결과를 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('Internal server error')
    expect(screen.queryByText('이렇게 가입한 유저가 없어요.')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('이메일 / 이름 / 유저 ID')).toHaveValue('alice')

    fetchOnce({ data: SEARCH_RESULT })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('alice@x.com')).toBeInTheDocument()
    expect(mockFetch).toHaveBeenLastCalledWith(
      '/api/admin/users?q=alice',
      expect.objectContaining({ cache: 'no-store' })
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('does not leave the people of an earlier search on screen when the next one fails', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    expect(await screen.findByText('alice@x.com')).toBeInTheDocument()

    fetchOnce({}, 502)
    typeAndSearch('someone else')
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('alice@x.com')).not.toBeInTheDocument()
  })

  it('opens user detail when a result row is clicked', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())

    fetchOnce({ data: DETAIL })
    fireEvent.click(screen.getByText('Alice'))

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/users/u1',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    await waitFor(() => expect(screen.getByText('유저 상세')).toBeInTheDocument())
    // Detail metrics & purchase history rendered.
    expect(screen.getByText('사용가능 잔액')).toBeInTheDocument()
    expect(screen.getByText('+40')).toBeInTheDocument()
    expect(screen.getByText('최근 활동 타임라인')).toBeInTheDocument()
    // Refund link only for non-expired stripe purchase with remaining > 0.
    expect(screen.getByText('환불')).toBeInTheDocument()
  })

  it('reads a member again when the open row is tapped once more', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())
    const reads = () => mockFetch.mock.calls.filter(([url]) => url === '/api/admin/users/u1').length

    fetchOnce({ data: DETAIL })
    fireEvent.click(screen.getByText('Alice'))
    expect(await screen.findByText('사용가능 잔액')).toBeInTheDocument()
    expect(reads()).toBe(1)

    // 크레딧을 주고 돌아와 다시 누르면 새 숫자가 보여야 한다.
    fetchOnce({
      data: { ...DETAIL, credits: { usable: 777, bonusCredits: 777, totalBonusReceived: 777 } },
    })
    fireEvent.click(screen.getAllByText('Alice')[0])
    await waitFor(() => expect(screen.getAllByText('777').length).toBeGreaterThan(0))
    expect(reads()).toBe(2)
  })

  it('says that one member could not be read, and reads again on tap', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())

    fetchOnce({ error: { message: 'Internal server error' } }, 500)
    fireEvent.click(screen.getByText('Alice'))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('이 유저의 내용을 불러오지 못했어요.')
    // 검색 결과는 그대로 있다.
    expect(screen.getByText('bob@x.com')).toBeInTheDocument()

    fetchOnce({ data: DETAIL })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('사용가능 잔액')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('names where credits came from in Korean', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())

    const lot = (source: string) => ({ ...DETAIL.purchases.recent[1], expired: false, source })
    fetchOnce({
      data: {
        ...DETAIL,
        purchases: { paidCount: 0, recent: [lot('gift'), lot('signup'), lot('brand_new_code')] },
        timeline: [
          {
            type: 'purchase',
            label: '보너스(gift)',
            detail: '+10 크레딧',
            at: DETAIL.user.createdAt,
          },
        ],
      },
    })
    fireEvent.click(screen.getByText('Alice'))
    expect(await screen.findByText('가입 보너스')).toBeInTheDocument()
    expect(screen.getAllByText('운영자 선물')).toHaveLength(2) // 표와 타임라인
    expect(screen.getByText('기타 지급')).toBeInTheDocument() // 처음 보는 코드
    expect(document.body.textContent).not.toMatch(/gift|signup|brand_new_code/)
  })

  it('marks refunded packs, the cut purchase list and a resumed session start', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())

    fetchOnce({
      data: {
        ...DETAIL,
        spend: { ...DETAIL.spend, refundedCount: 1, refundedCredits: 40 },
        purchases: {
          paidCount: 2,
          totalLots: 13,
          recent: [
            {
              ...DETAIL.purchases.recent[0],
              expired: true,
              remaining: 0,
              refunded: true,
              refundReason: '관리자 환불',
            },
            DETAIL.purchases.recent[1],
          ],
        },
        timeline: [
          {
            type: 'counselor',
            label: '사주 상담',
            detail: '−95 크레딧 · 95회 차감',
            at: '2026-06-03T12:00:00.000Z',
            startedAt: '2026-06-01T00:00:00.000Z',
          },
        ],
      },
    })
    fireEvent.click(screen.getByText('Alice'))

    await waitFor(() => expect(screen.getByText('유저 상세')).toBeInTheDocument())
    expect(screen.getByText('환불됨 · 관리자 환불')).toBeInTheDocument()
    expect(screen.getByText(/환불 40 · 순 200/)).toBeInTheDocument()
    expect(screen.getByText(/환불 1건 포함/)).toBeInTheDocument()
    expect(screen.getByText(/최근 2건 \/ 전체 13건 표시/)).toBeInTheDocument()
    expect(screen.getByText(/−95 크레딧 · 95회 차감.*시작/)).toBeInTheDocument()
    // 환불된 팩엔 환불 버튼이 없다
    expect(screen.queryByText('환불')).not.toBeInTheDocument()
  })

  it('runs the search from a deep link and opens an exact User ID match', async () => {
    fetchOnce({ data: SEARCH_RESULT })
    fetchOnce({ data: DETAIL })
    render(<UsersClient initialQuery="u1" />)

    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/users?q=u1',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/admin/users/u1',
        expect.objectContaining({ cache: 'no-store' })
      )
    )
    await waitFor(() => expect(screen.getByText('유저 상세')).toBeInTheDocument())
    expect(screen.getByPlaceholderText('이메일 / 이름 / 유저 ID')).toHaveValue('u1')
    expect(mockFetch).toHaveBeenCalledTimes(2)
  })

  it('does not open a detail from a deep link that matches several users', async () => {
    fetchOnce({ data: SEARCH_RESULT })
    render(<UsersClient initialQuery="example" />)
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('유저 상세')).not.toBeInTheDocument()
  })

  it('renders empty purchase history when there are no purchases', async () => {
    render(<UsersClient />)
    fetchOnce({ data: SEARCH_RESULT })
    typeAndSearch('alice')
    await waitFor(() => expect(screen.getByText('alice@x.com')).toBeInTheDocument())

    fetchOnce({
      data: {
        ...DETAIL,
        purchases: { paidCount: 0, recent: [] },
        timeline: [],
      },
    })
    fireEvent.click(screen.getByText('Alice'))

    expect(await screen.findByText('크레딧을 사거나 받은 기록이 없어요.')).toBeInTheDocument()
    expect(screen.getByText('아직 남은 활동이 없어요.')).toBeInTheDocument()
  })
})
