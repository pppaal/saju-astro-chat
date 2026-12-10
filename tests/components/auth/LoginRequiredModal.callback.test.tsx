/**
 * 로그인 모달 → 로그인 후 돌아올 곳. 호출부가 callbackUrl 을 안 주면 현재 주소를 *쿼리까지*
 * 넘긴다(구글·이메일 코드 공통) — ?persons=… 같은 쿼리가 빠지면 같은 화면으로 못 돌아온다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act } from '@testing-library/react'

const panelProps = vi.hoisted(() => ({ last: null as null | { callbackUrl?: string } }))

vi.mock('next-auth/react', () => ({ getProviders: vi.fn(async () => ({ google: {} })) }))
vi.mock('next/navigation', () => ({ usePathname: () => '/compatibility/counselor' }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: 'en', t: (_k: string, f?: string) => f ?? _k }),
}))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: (props: { callbackUrl?: string }) => {
    panelProps.last = props
    return <div data-testid="panel" />
  },
}))

import LoginRequiredModal from '@/components/auth/LoginRequiredModal'

describe('LoginRequiredModal callbackUrl', () => {
  const original = window.location.href
  beforeEach(() => {
    cleanup()
    panelProps.last = null
    window.history.replaceState({}, '', '/compatibility/counselor?persons=abc&tab=love')
  })
  afterEach(() => {
    cleanup()
    window.history.replaceState({}, '', original)
  })

  it('returns to the current page with its query when no callbackUrl is given', async () => {
    await act(async () => {
      render(<LoginRequiredModal isOpen onClose={() => {}} />)
    })
    expect(panelProps.last?.callbackUrl).toBe('/compatibility/counselor?persons=abc&tab=love')
  })

  it('keeps an explicit callbackUrl from the caller', async () => {
    await act(async () => {
      render(<LoginRequiredModal isOpen onClose={() => {}} callbackUrl="/pricing?pack=plus" />)
    })
    expect(panelProps.last?.callbackUrl).toBe('/pricing?pack=plus')
  })
})
