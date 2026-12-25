/**
 * 오늘의 타로 페이지 — 기기 타임존을 GET · POST 둘 다에 실어 보낸다(카드가 보는 사람의 자정에 바뀌게).
 */
import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

  const reading = {
    date: '2026-12-23',
    card: { name: 'The Star', nameKo: '별', isReversed: true, image: '/x.webp' },
    hook: 'One small light is enough today',
    message: 'Leave one window open.\n\nThen sleep.',
  }

  it('shows the card on paper: header, menu and footer of the site, the card turned, no emoji', async () => {
    localStorage.setItem('dp_tarot_streak', JSON.stringify({ lastDate: '2026-12-22', count: 4 }))
    apiFetch.mockResolvedValueOnce(json({ data: { ready: true, reading } }))
    const { container } = render(<DailyTarotPage />)

    await screen.findByText('One small light is enough today')
    expect(container.querySelector('[data-paper]')).not.toBeNull()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'One card, one message for today'
    )
    expect(screen.getByText('The Star, reversed')).toBeInTheDocument()
    expect(screen.getByText('Leave one window open. Then sleep.')).toBeInTheDocument()
    expect(await screen.findByText(/5 days in a row/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ask the cards' })).toHaveAttribute('href', '/tarot')
    expect(container.textContent).not.toMatch(/(?![©®™])[\p{Extended_Pictographic}←-⇿]/u)
  })

  it('says it when no card came, and tries again', async () => {
    apiFetch
      .mockResolvedValueOnce(json({ data: { ready: false } }))
      .mockResolvedValueOnce({ ok: false, json: async () => null })
      .mockResolvedValueOnce(json({ data: { reading } }))
    render(<DailyTarotPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/draw a card/)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('One small light is enough today')).toBeInTheDocument()
  })
})
