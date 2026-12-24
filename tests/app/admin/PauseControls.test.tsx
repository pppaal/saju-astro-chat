import React from 'react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import PauseControls from '@/app/admin/agent/components/PauseControls'
import type { PauseStateView } from '@/lib/social/agent/contract'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const RUNNING: PauseStateView = {
  readable: true,
  flags: {},
  effective: {
    threads: { paused: false, by: null, until: null },
    instagram: { paused: false, by: null, until: null },
    replies: { paused: false, by: null, until: null },
    drafts: { paused: false, by: null, until: null },
  },
}

const ALL_PAUSED: PauseStateView = {
  readable: true,
  flags: {
    all: {
      scope: 'all',
      until: null,
      reason: '',
      setBy: 'owner@x.com',
      via: 'button',
      setAt: '2026-12-09T13:00:00.000Z',
    },
  },
  effective: {
    threads: { paused: true, by: 'all', until: null },
    instagram: { paused: true, by: 'all', until: null },
    replies: { paused: true, by: 'all', until: null },
    drafts: { paused: true, by: 'all', until: null },
  },
}

const THREADS_PAUSED: PauseStateView = {
  readable: true,
  flags: {
    threads: {
      scope: 'threads',
      until: '2026-12-10T14:00:00.000Z',
      reason: 'event',
      setBy: 'owner@x.com',
      via: 'agent',
      setAt: '2026-12-09T13:00:00.000Z',
    },
  },
  effective: {
    ...RUNNING.effective,
    threads: { paused: true, by: 'threads', until: '2026-12-10T14:00:00.000Z' },
  },
}

const UNREADABLE: PauseStateView = {
  readable: false,
  flags: {},
  effective: {
    threads: { paused: true, by: 'unknown', until: null },
    instagram: { paused: true, by: 'unknown', until: null },
    replies: { paused: true, by: 'unknown', until: null },
    drafts: { paused: false, by: null, until: null },
  },
}

function ok(data: unknown) {
  return { ok: true, status: 200, json: async () => ({ success: true, data }) }
}

function calls(): Array<{ url: string; method: string; body: unknown }> {
  return mockFetch.mock.calls.map(([url, init]) => ({
    url: String(url),
    method: (init?.method as string) ?? 'GET',
    body: init?.body ? JSON.parse(init.body as string) : undefined,
  }))
}

describe('PauseControls', () => {
  const originalConfirm = window.confirm
  beforeEach(() => {
    mockFetch.mockReset()
  })
  afterEach(() => {
    window.confirm = originalConfirm
  })

  it('pauses everything in one tap: POST {scope:all, until:null}, no confirm', async () => {
    const confirmSpy = vi.fn(() => true)
    window.confirm = confirmSpy
    mockFetch.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return ok(ALL_PAUSED)
      return ok(RUNNING)
    })
    render(<PauseControls />)
    await waitFor(() => expect(screen.getAllByText('진행 중').length).toBeGreaterThan(0))

    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))

    await waitFor(() => expect(screen.getByText('전체 정지됨')).toBeInTheDocument())
    const post = calls().find((c) => c.method === 'POST')
    expect(post).toEqual({
      url: '/api/admin/social/pause',
      method: 'POST',
      body: { scope: 'all', until: null },
    })
    expect(confirmSpy).not.toHaveBeenCalled()
    // 대상 행은 "전체 정지 때문"으로 표시
    expect(
      within(screen.getByTestId('pause-row-threads')).getByText('정지 (전체 정지 때문)')
    ).toBeInTheDocument()
  })

  it('resumes one scope with DELETE ?scope=threads', async () => {
    mockFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') return ok(RUNNING)
      return ok(THREADS_PAUSED)
    })
    const onChange = vi.fn()
    render(<PauseControls state={THREADS_PAUSED} onChange={onChange} />)
    const row = screen.getByTestId('pause-row-threads')
    // 폰에서도 보이게 한국 시간과 미국 동부 시간을 함께 쓴다
    expect(
      within(row).getByText(/^정지 · 한국 12\/10 23:00 \(미국 동부 12\/10 09:00\)까지$/)
    ).toBeInTheDocument()

    fireEvent.click(within(row).getByRole('button', { name: '쓰레드 재개' }))

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(RUNNING))
    const del = calls().find((c) => c.method === 'DELETE')
    expect(del?.url).toBe('/api/admin/social/pause?scope=threads')
    expect(screen.getByRole('status')).toHaveTextContent('쓰레드 재개했어요')
  })

  it('asks for confirmation before resuming everything', async () => {
    const confirmSpy = vi.fn(() => false)
    window.confirm = confirmSpy
    render(<PauseControls state={ALL_PAUSED} />)
    fireEvent.click(screen.getByRole('button', { name: '전체 재개' }))
    expect(confirmSpy).toHaveBeenCalled()
    expect(calls().some((c) => c.method === 'DELETE')).toBe(false)
  })

  it('sends the chosen preset and reason for a single scope', async () => {
    mockFetch.mockImplementation(async () => ok(THREADS_PAUSED))
    render(<PauseControls state={RUNNING} />)
    fireEvent.change(screen.getByLabelText('사유 (선택)'), { target: { value: '이벤트 준비' } })
    fireEvent.change(screen.getByLabelText('쓰레드 정지 기간'), { target: { value: '1h' } })
    const before = Date.now()
    fireEvent.click(screen.getByRole('button', { name: '쓰레드 정지' }))
    await waitFor(() => expect(calls().some((c) => c.method === 'POST')).toBe(true))
    const post = calls().find((c) => c.method === 'POST')!
    const body = post.body as { scope: string; until: string; reason: string }
    expect(body.scope).toBe('threads')
    expect(body.reason).toBe('이벤트 준비')
    const untilMs = new Date(body.until).getTime()
    expect(untilMs - before).toBeGreaterThan(3590_000)
    expect(untilMs - before).toBeLessThan(3610_000)
  })

  it('shows the unreadable state chips (posting and replies held, drafts continue)', () => {
    render(<PauseControls state={UNREADABLE} />)
    expect(
      within(screen.getByTestId('pause-row-threads')).getByText('상태 확인 불가 — 게시·답글은 멈춤')
    ).toBeInTheDocument()
    expect(
      within(screen.getByTestId('pause-row-drafts')).getByText('상태 확인 불가 — 초안 생성은 계속')
    ).toBeInTheDocument()
  })

  it('a generic 503 does not claim posting is already held, and the state is re-read', async () => {
    mockFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return {
          ok: false,
          status: 503,
          json: async () => ({
            success: false,
            error: { code: 'SERVICE_UNAVAILABLE', status: 503 },
          }),
        }
      }
      return ok(RUNNING)
    })
    render(<PauseControls state={RUNNING} />)
    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument())
    expect(screen.getByRole('status')).not.toHaveTextContent('이미 멈춰')
    await waitFor(() =>
      expect(calls().some((c) => c.method === 'GET' || c.method === undefined)).toBe(true)
    )
  })

  it('write_failed_live says posting is still running; write_failed (storage down) says it is held', async () => {
    let code = 'write_failed_live'
    let message = '멈춤이 저장되지 않았어요. 글은 아직 저절로 올라가고 있어요. 다시 눌러 주세요.'
    mockFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return {
          ok: false,
          status: 503,
          json: async () => ({ success: false, error: { code, message, status: 503 } }),
        }
      }
      return ok(RUNNING)
    })
    const { unmount } = render(<PauseControls state={RUNNING} />)
    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('글은 아직 저절로 올라가고 있어요')
    )
    unmount()
    code = 'write_failed'
    message = '저장하지 못했어요. 저장하는 곳에 문제가 있어서 자동 글과 답글은 이미 멈춰 있어요.'
    render(<PauseControls state={RUNNING} />)
    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('이미 멈춰 있어요'))
  })

  it('the full stop leaves draft generation running and explains the daily drafts window', () => {
    render(<PauseControls state={RUNNING} />)
    expect(screen.getByText(/초안 생성은 계속돼요/)).toBeInTheDocument()
    // 시간은 vercel.json 과 맞춰 보는 목록(automationJobs)에서 온다.
    expect(screen.getByTestId('drafts-window-note')).toHaveTextContent(
      /매일 \d+번, 17:35 .*19:35 \(한국 시간\)에 만들어져요/
    )
    expect(
      screen.getAllByRole('option', { name: '미국 동부 아침 9시까지' }).length
    ).toBeGreaterThan(0)
  })

  it('a state that cannot be read says so, can be retried and keeps the typed reason', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    render(<PauseControls />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('정지 상태를 불러오지 못했어요.')
    expect(within(screen.getByTestId('pause-row-threads')).getByText('모름')).toBeInTheDocument()
    expect(screen.queryByText('확인 중…')).toBeNull()
    // 상태를 몰라도 멈추는 단추는 눌린다.
    expect(screen.getByRole('button', { name: '⏹ 전체 정지' })).toBeEnabled()

    fireEvent.change(screen.getByLabelText('사유 (선택)'), { target: { value: '행사 준비' } })
    mockFetch.mockResolvedValueOnce(ok(RUNNING))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(screen.getAllByText('진행 중').length).toBeGreaterThan(0))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('사유 (선택)')).toHaveValue('행사 준비')
  })

  it('a lost answer does not claim that nothing was sent, and the state is re-read', async () => {
    mockFetch.mockImplementation(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') throw new TypeError('Failed to fetch')
      return ok(ALL_PAUSED)
    })
    render(<PauseControls state={RUNNING} />)
    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    expect(await screen.findByText(/정지됐는지 알 수 없어요/)).toHaveTextContent(
      '연결을 확인하고 다시 해 주세요.'
    )
    expect(calls().map((c) => c.method)).toEqual(['POST', 'GET'])
    // 실제로는 멈춰 있었다 — 다시 읽은 상태가 칩에 나온다.
    expect((await screen.findAllByText('전체 정지')).length).toBeGreaterThan(0)
  })

  it('never calls an agent route', async () => {
    mockFetch.mockImplementation(async (_url: string, init?: RequestInit) =>
      ok(init?.method === 'POST' ? ALL_PAUSED : RUNNING)
    )
    window.confirm = vi.fn(() => true)
    render(<PauseControls />)
    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    fireEvent.click(screen.getByRole('button', { name: '⏹ 전체 정지' }))
    await waitFor(() => expect(screen.getByText('전체 정지됨')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: '전체 재개' }))
    await waitFor(() => expect(calls().some((c) => c.method === 'DELETE')).toBe(true))
    for (const c of calls()) {
      expect(c.url.startsWith('/api/admin/social/pause')).toBe(true)
      expect(c.url).not.toContain('/agent')
    }
  })
})
