import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AutomationClient from '@/app/admin/automation/AutomationClient'

const mockFetch = global.fetch as ReturnType<typeof vi.fn>

function fetchOnce(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

const ROWS = [
  {
    id: 'daily-fortune',
    label: '아침 운세 푸시',
    kind: 'cron',
    schedule: '매일 07:00 KST',
    health: 'on',
    detail: '구독 29개',
  },
  {
    id: 'anomaly',
    label: '이상징후 자동 경보',
    kind: 'cron',
    schedule: '매일 15:00 KST',
    health: 'partial',
    detail: 'GitHub 미설정',
  },
]

describe('AutomationClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('renders the automation rows and counts', async () => {
    fetchOnce({ data: { automations: ROWS } })
    render(<AutomationClient />)
    expect(await screen.findByText('아침 운세 푸시')).toBeInTheDocument()
    expect(screen.getByText('켜짐 1')).toBeInTheDocument()
    expect(screen.getByText('부분 1')).toBeInTheDocument()
  })

  it('shows an error with a retry instead of an empty 0/0/0 table when the API fails', async () => {
    fetchOnce({ error: { code: 'INTERNAL_ERROR' } }, 500)
    render(<AutomationClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('자동화 상태를 불러오지 못했어요')
    expect(screen.getByRole('alert')).toHaveTextContent('HTTP 500')
    expect(screen.queryByText('켜짐 0')).not.toBeInTheDocument()

    fetchOnce({ data: { automations: ROWS } })
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이상징후 자동 경보')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('treats a network failure as an error too', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<AutomationClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('네트워크 오류')
  })
})
