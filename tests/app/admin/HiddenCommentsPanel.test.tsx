/**
 * HiddenCommentsPanel — 봇이 숨긴 댓글 목록 + [숨김 해제] 버튼.
 * 핀: 목록·규칙 이름·상태 줄 · 해제 = POST {platform, commentId} 후 새 목록 · 실패 메시지 표시 ·
 * 연습 중(그림자 모드)이면 숨기지 않았다고 말하고 해제 버튼 없음 · 목록 응답이 없으면 아무것도 그리지 않음.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import HiddenCommentsPanel from '@/app/admin/social/HiddenCommentsPanel'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

const ITEM = {
  platform: 'threads',
  commentId: 'c_scam',
  postExternalId: 'T1',
  permalink: 'https://www.threads.net/t/T1',
  rule: 'handle_solicit',
  excerpt: 'DM @reader_xx for a reading',
  at: '2026-12-09T15:00:00.000Z',
}
const VIEW = {
  hidden: [ITEM],
  autoHide: { enabled: true, dailyLimit: 50, today: 1, dayKey: '2026-12-09' },
}

function respond(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

describe('HiddenCommentsPanel', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('lists bot-hidden comments with the rule, status line and post link', async () => {
    mockFetch.mockResolvedValue(respond({ success: true, data: VIEW }))
    render(<HiddenCommentsPanel />)
    const panel = await screen.findByTestId('hidden-comments')
    expect(panel.textContent).toContain('켜져 있어요. 오늘은 1건 숨겼어요. 하루에 50건까지 숨겨요.')
    expect(panel.textContent).toContain('다른 계정으로 연락하라는 글')
    // 숨긴 때는 한국 시간으로(UTC 12/9 15:00 = 한국 12/10 00:00), 어디인지는 한국어로.
    expect(panel.textContent).toContain('쓰레드 · 한국 12/10 00:00')
    expect(panel.textContent).toContain('DM @reader_xx for a reading')
    expect(screen.getByText('글 열기 ↗').getAttribute('href')).toBe(ITEM.permalink)
    expect(String(mockFetch.mock.calls[0][0])).toBe('/api/admin/social/comments')
  })

  it('Unhide posts {platform, commentId} and shows the unhidden state', async () => {
    mockFetch.mockResolvedValueOnce(respond({ success: true, data: VIEW }))
    render(<HiddenCommentsPanel />)
    const button = await screen.findByRole('button', { name: '숨김 해제' })
    mockFetch.mockResolvedValueOnce(
      respond({
        success: true,
        data: {
          ...VIEW,
          hidden: [
            { ...ITEM, unhiddenAt: '2026-12-09T16:00:00.000Z', unhiddenBy: 'a@example.com' },
          ],
        },
      })
    )
    fireEvent.click(button)
    await screen.findByText(/숨김 해제됨/)
    const [url, init] = mockFetch.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/admin/social/comments')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ platform: 'threads', commentId: 'c_scam' })
    expect(screen.queryByRole('button', { name: '숨김 해제' })).toBeNull()
  })

  it('shows the server message when unhide fails and keeps the button', async () => {
    mockFetch.mockResolvedValueOnce(respond({ success: true, data: VIEW }))
    render(<HiddenCommentsPanel />)
    const button = await screen.findByRole('button', { name: '숨김 해제' })
    mockFetch.mockResolvedValueOnce(
      respond(
        {
          success: false,
          error: { code: 'meta_permission', message: '숨김 해제 권한이 없어요', status: 502 },
        },
        502
      )
    )
    fireEvent.click(button)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      '댓글을 다시 보이게 하지 못했어요. 숨김 해제 권한이 없어요'
    )
    expect(screen.getByRole('button', { name: '숨김 해제' })).toBeTruthy()
  })

  it('shadow mode: explains it and shows "would hide" rows without an unhide button', async () => {
    mockFetch.mockResolvedValue(
      respond({
        data: {
          hidden: [{ ...ITEM, shadow: true }],
          autoHide: { ...VIEW.autoHide, mode: 'shadow' },
        },
      })
    )
    render(<HiddenCommentsPanel />)
    const panel = await screen.findByTestId('hidden-comments')
    expect(panel.textContent).toContain('연습 중이에요. 댓글을 숨기지 않고')
    expect(panel.textContent).toContain('숨겼을 댓글이에요. 숨기지는 않았어요.')
    expect(panel.textContent).not.toContain('SOCIAL_')
    expect(screen.queryByRole('button', { name: '숨김 해제' })).toBeNull()
  })

  it('off state and empty list are explained', async () => {
    mockFetch.mockResolvedValue(
      respond({ data: { hidden: [], autoHide: { ...VIEW.autoHide, enabled: false } } })
    )
    render(<HiddenCommentsPanel />)
    const panel = await screen.findByTestId('hidden-comments')
    expect(panel.textContent).toContain('꺼져 있어요. 사기 댓글이 달려도 저절로 숨기지 않아요.')
    expect(panel.textContent).toContain('숨긴 댓글이 없어요.')
  })

  it('a list that cannot be loaded is a failure with a retry, not "no hidden comments"', async () => {
    mockFetch.mockResolvedValueOnce(
      respond({ success: false, error: { code: 'INTERNAL_ERROR', message: 'redis down' } }, 500)
    )
    render(<HiddenCommentsPanel />)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('봇이 숨긴 댓글을 불러오지 못했어요.')
    expect(alert).not.toHaveTextContent('redis')
    expect(screen.queryByText('숨긴 댓글이 없어요.')).toBeNull()

    // 알아볼 수 없는 답도 실패다.
    mockFetch.mockResolvedValueOnce(respond({ data: {} }))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('서버의 답을 읽지 못했어요.')
    )

    mockFetch.mockResolvedValueOnce(respond({ success: true, data: VIEW }))
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByTestId('hidden-comments')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
