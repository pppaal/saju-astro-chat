import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const pathname = { current: '/admin/users' }
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ translate: (_k: string, d: string) => d, locale: 'en' }),
}))

import Footer from '@/components/ui/Footer'

describe('Footer on admin pages', () => {
  it('is hidden under /admin', () => {
    pathname.current = '/admin/users'
    const { container } = render(<Footer />)
    expect(container.querySelector('footer')).toBeNull()
    pathname.current = '/admin'
    const second = render(<Footer />)
    expect(second.container.querySelector('footer')).toBeNull()
  })

  it('still shows on public pages like /about', () => {
    pathname.current = '/about'
    const { container } = render(<Footer />)
    expect(container.querySelector('footer')).not.toBeNull()
  })
})
