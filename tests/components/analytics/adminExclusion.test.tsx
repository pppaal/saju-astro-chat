/**
 * 어드민 화면에는 외부 분석(GA)·세션 리플레이(Clarity)가 붙지 않는다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

let pathname = '/'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/contexts/ConsentContext', () => ({ useConsent: () => ({ status: 'granted' }) }))
vi.mock('next/script', () => ({
  default: (props: { id?: string; src?: string }) => (
    <div data-testid="script" data-id={props.id ?? ''} data-src={props.src ?? ''} />
  ),
}))

import { MicrosoftClarity } from '@/components/analytics/MicrosoftClarity'
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import { isAdminPath } from '@/components/analytics/isAdminPath'

describe('analytics on admin pages', () => {
  beforeEach(() => {
    cleanup()
    ;(window as any).clarity = vi.fn()
  })
  afterEach(() => {
    delete (window as any).clarity
  })

  it('isAdminPath matches only the admin tree', () => {
    expect(isAdminPath('/admin')).toBe(true)
    expect(isAdminPath('/admin/users')).toBe(true)
    expect(isAdminPath('/ko/admin/revenue')).toBe(true)
    expect(isAdminPath('/administrator')).toBe(false)
    expect(isAdminPath('/pricing')).toBe(false)
    expect(isAdminPath(null)).toBe(false)
  })

  it('Clarity loads on public pages', () => {
    pathname = '/pricing'
    const { queryAllByTestId } = render(<MicrosoftClarity clarityId="abc123" />)
    expect(queryAllByTestId('script')).toHaveLength(1)
    expect((window as any).clarity).not.toHaveBeenCalled()
  })

  it('Clarity does not load on admin pages and stops an already running recorder', () => {
    pathname = '/admin/users'
    const { queryAllByTestId } = render(<MicrosoftClarity clarityId="abc123" />)
    expect(queryAllByTestId('script')).toHaveLength(0)
    expect((window as any).clarity).toHaveBeenCalledWith('stop')
  })

  it('Google Analytics does not load on admin pages', () => {
    pathname = '/admin'
    const { queryAllByTestId } = render(<GoogleAnalytics gaId="G-TEST123" />)
    expect(queryAllByTestId('script')).toHaveLength(0)
    pathname = '/pricing'
    cleanup()
    const again = render(<GoogleAnalytics gaId="G-TEST123" />)
    expect(again.queryAllByTestId('script').length).toBeGreaterThan(0)
  })
})
