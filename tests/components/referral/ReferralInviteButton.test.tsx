import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const session = vi.hoisted(() => ({ status: 'unauthenticated' as string }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: session.status }) }))
const showLogin = vi.hoisted(() => vi.fn())
const modal = vi.hoisted(() => ({ present: true }))
vi.mock('@/contexts/LoginModalContext', () => ({
  useOptionalLoginModal: () => (modal.present ? { showLogin, hideLogin: vi.fn() } : null),
}))
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: vi.fn() }))

import { ReferralInviteButton } from '@/components/referral/ReferralInviteButton'
import { REFERRER_CREDITS, REFEREE_CREDITS } from '@/lib/referral/rewards'

beforeEach(() => {
  session.status = 'unauthenticated'
  modal.present = true
  showLogin.mockReset()
  window.history.replaceState(null, '', '/integrated-report?date=1995-02-09&gender=female')
})
afterEach(() => cleanup())

describe('ReferralInviteButton', () => {
  it('shows guests a sign-in line with the real reward rule', () => {
    render(<ReferralInviteButton isKo={false} />)
    expect(
      screen.getByRole('button', { name: 'Sign in to get your invite link' })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        `When a friend signs up with your link and makes their first purchase: you +${REFERRER_CREDITS}, they +${REFEREE_CREDITS} credits.`
      )
    ).toBeInTheDocument()
  })

  it('guest sign-in opens the login prompt and returns to this result (with its query)', () => {
    render(<ReferralInviteButton isKo={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to get your invite link' }))
    expect(showLogin).toHaveBeenCalledWith('/integrated-report?date=1995-02-09&gender=female')
  })

  it('ko pair for guests', () => {
    render(<ReferralInviteButton isKo />)
    expect(screen.getByRole('button', { name: '로그인하고 내 초대 링크 받기' })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`나 \\+${REFERRER_CREDITS}`))).toBeInTheDocument()
  })

  // 결과가 React state·게스트 id 에만 있는 화면(무료 궁합·오늘의 타로) — 로그인 왕복이
  // 결과를 지우거나 바꾸므로 게스트에겐 예전처럼 아무것도 안 그린다.
  it('guestSignIn={false}: nothing for guests, the invite button for signed-in users', () => {
    const { container } = render(<ReferralInviteButton isKo={false} guestSignIn={false} />)
    expect(container).toBeEmptyDOMElement()
    expect(showLogin).not.toHaveBeenCalled()
    cleanup()
    session.status = 'authenticated'
    render(<ReferralInviteButton isKo={false} guestSignIn={false} />)
    expect(
      screen.getByRole('button', { name: `Invite a friend, earn ${REFERRER_CREDITS} credits` })
    ).toBeInTheDocument()
  })

  it('the compat free result and the daily tarot card turn the guest sign-in off', async () => {
    const { readFileSync } = await import('node:fs')
    const path = await import('node:path')
    for (const file of ['src/app/compatibility/free/page.tsx', 'src/app/tarot/daily/page.tsx']) {
      const src = readFileSync(path.join(process.cwd(), file), 'utf8')
      const uses = src.match(/<ReferralInviteButton[^>]*\/>/g) ?? []
      expect(uses.length).toBeGreaterThan(0)
      for (const u of uses) expect(u).toContain('guestSignIn={false}')
    }
  })

  it('renders nothing while the session is loading', () => {
    session.status = 'loading'
    const { container } = render(<ReferralInviteButton isKo={false} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('signed-in users still get the invite button (unchanged)', () => {
    session.status = 'authenticated'
    render(<ReferralInviteButton isKo={false} />)
    expect(
      screen.getByRole('button', { name: `Invite a friend, earn ${REFERRER_CREDITS} credits` })
    ).toBeInTheDocument()
    expect(screen.queryByText(/Sign in to get your invite link/)).toBeNull()
  })
})
