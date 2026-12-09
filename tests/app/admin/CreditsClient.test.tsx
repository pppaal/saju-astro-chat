/**
 * 크레딧 관리 탭 — 탭을 바꾸면 ?tab= 가 바뀌고(새로고침·뒤로가기 유지), 입력값은
 * 탭 전환으로 사라지지 않는다.
 */
import React from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const replace = vi.fn()
let search = 'tab=grant&user=user07%40example.test'
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/admin/credits',
  useSearchParams: () => new URLSearchParams(search),
}))

import CreditsClient from '@/app/admin/credits/CreditsClient'

describe('CreditsClient tabs', () => {
  beforeEach(() => {
    cleanup()
    replace.mockReset()
    search = 'tab=grant&user=user07%40example.test'
  })

  it('writes the tab to the URL and keeps typed input across tab switches', () => {
    render(<CreditsClient />)
    const grantInput = screen.getByDisplayValue('user07@example.test') as HTMLInputElement
    fireEvent.change(grantInput, { target: { value: 'user08@example.test' } })

    fireEvent.click(screen.getByRole('button', { name: '환불' }))
    expect(replace).toHaveBeenLastCalledWith(
      '/admin/credits?tab=refund&user=user07%40example.test',
      { scroll: false }
    )
    fireEvent.click(screen.getByRole('button', { name: '지급(충전)' }))
    expect(replace).toHaveBeenLastCalledWith(expect.stringContaining('tab=grant'), {
      scroll: false,
    })
    expect(screen.getByDisplayValue('user08@example.test')).toBeInTheDocument()
  })

  it('opens the refund tab from ?tab=refund', () => {
    search = 'tab=refund&pid=pi_test_3'
    render(<CreditsClient />)
    expect(screen.getByRole('button', { name: '환불' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByDisplayValue('pi_test_3')).toBeVisible()
  })
})
