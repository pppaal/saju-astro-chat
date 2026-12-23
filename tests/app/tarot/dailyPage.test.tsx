/**
 * 오늘의 타로 페이지 — 기기 타임존을 GET · POST 둘 다에 실어 보낸다(카드가 보는 사람의 자정에 바뀌게).
 */
import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

const apiFetch = vi.fn()
vi.mock('@/lib/api', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/lib/datetime/dayBasisShared', () => ({ deviceTimeZone: () => 'America/Chicago' }))
vi.mock('@/components/tarot/ShareTarotButton', () => ({ ShareTarotButton: () => null }))
vi.mock('@/components/referral/ReferralInviteButton', () => ({ ReferralInviteButton: () => null }))

import DailyTarotPage from '@/app/tarot/daily/page'

const json = (body: unknown) => ({ ok: true, json: async () => body })

beforeEach(() => {
  apiFetch.mockReset()
  localStorage.clear()
})

describe('/tarot/daily', () => {
  it('카드를 찾을 때도 뽑을 때도 기기 타임존을 보낸다', async () => {
    const reading = {
      date: '2026-12-23',
      card: { name: 'The Star', nameKo: '별', isReversed: false, image: '/x.webp' },
      hook: 'One small light is enough today',
      message: 'Leave one window open.',
    }
    apiFetch
      .mockResolvedValueOnce(json({ data: { ready: false } }))
      .mockResolvedValueOnce(json({ data: { reading } }))

    render(<DailyTarotPage />)

    await waitFor(() => expect(screen.getByText('The Star')).toBeInTheDocument())
    const calls = apiFetch.mock.calls.map(([, init]) => [init.method, init.headers['x-dp-tz']])
    expect(calls).toEqual([
      ['GET', 'America/Chicago'],
      ['POST', 'America/Chicago'],
    ])
  })
})
