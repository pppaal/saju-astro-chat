/**
 * HiddenCommentsPanel — 봇이 숨긴 댓글 목록 + [숨김 해제] 버튼.
 * 핀: 목록·규칙 이름·상태 줄 · 해제 = POST {platform, commentId} 후 새 목록 · 실패 메시지 표시 ·
 * 그림자 모드 상태 줄 + 기록 항목에는 해제 버튼 없음 · 목록 응답이 없으면 아무것도 그리지 않음.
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
    expect(panel.textContent).toContain('자동 숨김 켜짐 · 오늘 1/50')
    expect(panel.textContent).toContain('@핸들 연락 권유')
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
    await screen.findByText('숨김 해제 권한이 없어요')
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
    expect(panel.textContent).toContain('그림자 모드')
    expect(panel.textContent).toContain('SOCIAL_AUTO_HIDE=on')
    expect(panel.textContent).toContain('숨겼을 댓글')
    expect(screen.queryByRole('button', { name: '숨김 해제' })).toBeNull()
  })

  it('off state and empty list are explained', async () => {
    mockFetch.mockResolvedValue(
      respond({ data: { hidden: [], autoHide: { ...VIEW.autoHide, enabled: false } } })
    )
    render(<HiddenCommentsPanel />)
    const panel = await screen.findByTestId('hidden-comments')
    expect(panel.textContent).toContain('자동 숨김 꺼짐')
    expect(panel.textContent).toContain('숨긴 댓글 없음')
  })

  it('renders nothing when the list cannot be loaded', async () => {
    mockFetch.mockResolvedValue(respond({ data: {} }))
    const { container } = render(<HiddenCommentsPanel />)
    await waitFor(() => expect(mockFetch).toHaveBeenCalled())
    expect(container.innerHTML).toBe('')
  })
})
