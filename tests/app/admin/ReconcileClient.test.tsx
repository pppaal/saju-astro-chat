import React from 'react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ReconcileClient from '@/app/admin/reconcile/ReconcileClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const RESULT = {
  query: 'pi_123',
  apply: false,
  sessionsFound: 2,
  summary: { ok: 1, missing: 1 },
  results: [
    {
      sessionId: 'cs_1',
      status: 'ok',
      userId: 'u1',
      email: 'a@x.com',
      pack: '40',
      credits: 40,
      paymentIntentId: 'pi_1',
    },
    {
      sessionId: 'cs_2',
      status: 'missing',
      userId: 'u2',
      email: 'b@x.com',
      pack: '100',
      credits: 100,
      paymentIntentId: 'pi_2',
      detail: '웹훅 누락',
    },
  ],
}

function typeQuery(q: string) {
  fireEvent.change(screen.getByPlaceholderText('pi_3Q… / cs_… / ch_… / buyer@email.com'), {
    target: { value: q },
  })
}

describe('ReconcileClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the form and instructions', () => {
    render(<ReconcileClient />)
    expect(screen.getByText('결제 점검·복구')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '점검 (확인만)' })).toBeInTheDocument()
  })

  it('validates short queries without fetching', () => {
    render(<ReconcileClient />)
    typeQuery('ab')
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))
    expect(screen.getByRole('alert')).toHaveTextContent('이메일을 넣어 주세요')
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('runs a check (apply=false) and renders result rows', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_123')
    fetchOnce({ data: RESULT })
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))
    const [url, init] = mockFetch.mock.calls[0]
    expect(url).toBe('/api/admin/reconcile-purchase')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ query: 'pi_123', apply: false })

    await waitFor(() => expect(screen.getByText('정상(이미 반영됨)')).toBeInTheDocument())
    expect(screen.getByText('누락 — 복구 대상')).toBeInTheDocument()
    expect(screen.getByText('웹훅 누락')).toBeInTheDocument()
    // Banner that prompts recovery for missing rows.
    expect(screen.getByText(/누락 1건/)).toBeInTheDocument()
  })

  it('shows empty state when no sessions found', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_none')
    fetchOnce({
      data: { query: 'pi_none', apply: false, sessionsFound: 0, summary: {}, results: [] },
    })
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))

    await waitFor(() =>
      expect(screen.getByText(/Stripe에서 이 결제를 찾지 못했어요/)).toBeInTheDocument()
    )
  })

  it('shows an error banner on failure', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_123')
    fetchOnce({ error: { message: '점검 실패' } }, 500)
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))

    await waitFor(() => expect(screen.getByText('점검 실패')).toBeInTheDocument())
  })

  it('says plainly that no answer came, and keeps what was typed', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_123')
    mockFetch.mockRejectedValueOnce(new Error('reconcile boom'))
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('인터넷 연결이 끊겼거나')
    expect(screen.queryByText(/boom/)).toBeNull()
    expect(screen.getByDisplayValue('pi_123')).toBeInTheDocument()
  })

  it('does not print English notes or statuses of the server', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_123')
    fetchOnce({
      data: {
        ...RESULT,
        results: [
          { sessionId: 'cs_1', status: 'ok', detail: 'already credited (P2002)' },
          { sessionId: 'cs_2', status: 'some_new_status', detail: 'grant failed' },
        ],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))
    await waitFor(() => expect(screen.getByText('정상(이미 반영됨)')).toBeInTheDocument())
    expect(screen.getByText('확인 필요')).toBeInTheDocument()
    expect(screen.queryByText(/P2002|grant failed|some_new_status/)).toBeNull()
  })

  async function dryRunWithMissing() {
    typeQuery('pi_123')
    fetchOnce({ data: RESULT })
    fireEvent.click(screen.getByRole('button', { name: '점검 (확인만)' }))
    await waitFor(() => expect(screen.getByText(/누락 1건/)).toBeInTheDocument())
  }

  it('keeps 복구 disabled until a dry run for the same query finds missing rows', async () => {
    render(<ReconcileClient />)
    typeQuery('pi_123')
    const apply = screen.getByRole('button', { name: '복구 (크레딧 지급)' })
    expect(apply).toBeDisabled()
    await dryRunWithMissing()
    expect(apply).not.toBeDisabled()
    // 입력을 바꾸면 다시 점검해야 한다.
    typeQuery('pi_999')
    expect(apply).toBeDisabled()
  })

  it('confirms before applying recovery (apply=true)', async () => {
    window.confirm = vi.fn(() => true)
    render(<ReconcileClient />)
    await dryRunWithMissing()
    fetchOnce({ data: { ...RESULT, apply: true } })
    fireEvent.click(screen.getByRole('button', { name: '복구 (크레딧 지급)' }))

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2))
    expect(JSON.parse(mockFetch.mock.calls[1][1].body)).toEqual({ query: 'pi_123', apply: true })
    await waitFor(() => expect(screen.getByText(/복구 실행/)).toBeInTheDocument())
  })

  it('asks to check again when the recovery got no answer', async () => {
    window.confirm = vi.fn(() => true)
    render(<ReconcileClient />)
    await dryRunWithMissing()
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fireEvent.click(screen.getByRole('button', { name: '복구 (크레딧 지급)' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('크레딧이 이미 들어갔을 수 있어요')
    expect(alert).toHaveTextContent('‘점검’을 다시 눌러')
  })

  it('does not fetch when the apply confirmation is cancelled', async () => {
    window.confirm = vi.fn(() => false)
    render(<ReconcileClient />)
    await dryRunWithMissing()
    fireEvent.click(screen.getByRole('button', { name: '복구 (크레딧 지급)' }))

    expect(mockFetch).toHaveBeenCalledTimes(1) // 점검 1회뿐
  })
})
