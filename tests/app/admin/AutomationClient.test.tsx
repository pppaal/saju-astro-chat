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
    label: '오늘의 운세 알림',
    kind: 'cron',
    schedule: '매일 22:00 (한국 시간)',
    health: 'on',
    detail: '알림을 켠 모든 기기에 오늘의 운세 한 줄을 보내요. 지금 알림을 켠 기기는 29대예요.',
  },
  {
    id: 'site-error',
    label: '새 오류 알림',
    kind: 'webhook',
    schedule: '새 오류가 생길 때',
    health: 'partial',
    detail: '알림을 켠 관리자 기기가 없어요. 푸시 진단 화면에서 켜 주세요.',
  },
]

describe('AutomationClient', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('renders the automation rows and counts', async () => {
    fetchOnce({ data: { automations: ROWS } })
    render(<AutomationClient />)
    expect(await screen.findByText('오늘의 운세 알림')).toBeInTheDocument()
    expect(screen.getByText('켜짐 1')).toBeInTheDocument()
    expect(screen.getByText('부분 1')).toBeInTheDocument()
    // 시간과 설명은 서버가 쓴 말 그대로.
    expect(screen.getByText('매일 22:00 (한국 시간)')).toBeInTheDocument()
    expect(screen.getByText(/푸시 진단 화면에서 켜 주세요/)).toBeInTheDocument()
    expect(screen.getByText('일이 생길 때')).toBeInTheDocument()
  })

  it('shows an error with a retry instead of an empty 0/0/0 table when the API fails', async () => {
    fetchOnce({ error: { code: 'INTERNAL_ERROR' } }, 500)
    render(<AutomationClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('자동화 상태를 불러오지 못했어요')
    expect(screen.getByRole('alert')).toHaveTextContent('서버에 문제가 생겼어요')
    expect(screen.getByRole('alert')).not.toHaveTextContent(/500|INTERNAL_ERROR/)
    expect(screen.queryByText('켜짐 0')).not.toBeInTheDocument()

    fetchOnce({ data: { automations: ROWS } })
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('새 오류 알림')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('treats a network failure as an error too', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<AutomationClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('인터넷 연결이 끊겼거나')
    expect(screen.getByRole('alert')).not.toHaveTextContent('Failed to fetch')
  })

  it('treats an empty list as a failed load, because the site always has jobs', async () => {
    fetchOnce({ data: { automations: [] } })
    render(<AutomationClient />)
    expect(await screen.findByRole('alert')).toHaveTextContent('자동화 상태를 불러오지 못했어요')
    expect(screen.queryByText('켜짐 0')).not.toBeInTheDocument()
  })
})
