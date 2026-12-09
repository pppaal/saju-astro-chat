import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

const pathname = vi.hoisted(() => ({ value: '/admin' }))
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.value,
}))

import AdminNav from '@/app/admin/AdminNav'

describe('AdminNav — 소셜 에이전트 링크', () => {
  it('lists 소셜 에이전트 → /admin/agent in the 콘텐츠 group, after 소셜 자동화', () => {
    pathname.value = '/admin'
    render(<AdminNav />)
    fireEvent.click(screen.getByRole('button', { name: /콘텐츠/ }))
    const links = screen.getAllByRole('link').filter((a) => a.getAttribute('href') !== '/admin')
    const hrefs = links.map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(['/admin/social', '/admin/agent'])
    expect(screen.getByRole('link', { name: '소셜 에이전트' })).toHaveAttribute(
      'href',
      '/admin/agent'
    )
  })

  it('highlights only 소셜 에이전트 on /admin/agent', () => {
    pathname.value = '/admin/agent'
    render(<AdminNav />)
    const group = screen.getByRole('button', { name: /콘텐츠/ })
    expect(group.className).toContain('bg-stone-900')
    fireEvent.click(group)
    const menu = group.parentElement as HTMLElement
    expect(within(menu).getByRole('link', { name: '소셜 에이전트' }).className).toContain(
      'bg-stone-100'
    )
    expect(within(menu).getByRole('link', { name: '소셜 자동화' }).className).not.toContain(
      'bg-stone-100'
    )
  })
})
