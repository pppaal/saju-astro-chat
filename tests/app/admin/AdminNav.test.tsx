import React from 'react'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/push' }))

import AdminNav from '@/app/admin/AdminNav'

describe('AdminNav', () => {
  const originalWidth = window.innerWidth
  let rectSpy: ReturnType<typeof vi.spyOn> | null = null
  let widthDesc: PropertyDescriptor | undefined

  beforeEach(() => {
    widthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  })
  afterEach(() => {
    rectSpy?.mockRestore()
    rectSpy = null
    if (widthDesc) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', widthDesc)
    Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true })
  })

  it('closes an open menu on Escape', () => {
    render(<AdminNav />)
    fireEvent.click(screen.getByRole('button', { name: /모니터링/ }))
    expect(screen.getByRole('link', { name: '푸시 진단' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('link', { name: '푸시 진단' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /모니터링/ })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('leads to the page of the sales AI from the numbers menu', () => {
    render(<AdminNav />)
    fireEvent.click(screen.getByRole('button', { name: /지표/ }))
    expect(screen.getByRole('link', { name: '매출 AI' })).toHaveAttribute('href', '/admin/sales')
  })

  it('right-aligns a menu that would run past the right edge of a phone screen', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 160,
    })
    rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 232,
      right: 330,
      top: 0,
      bottom: 0,
      width: 98,
      height: 30,
    } as DOMRect)
    render(<AdminNav />)
    fireEvent.click(screen.getByRole('button', { name: /모니터링/ }))
    const menu = screen.getByRole('link', { name: '푸시 진단' }).parentElement!
    expect(menu).toHaveAttribute('data-align', 'right')
    expect(menu.className).toContain('right-0')
  })

  it('keeps a menu left-aligned when it fits', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get: () => 160,
    })
    rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 600,
      right: 700,
      top: 0,
      bottom: 0,
      width: 100,
      height: 30,
    } as DOMRect)
    render(<AdminNav />)
    fireEvent.click(screen.getByRole('button', { name: /운영/ }))
    const menu = screen.getByRole('link', { name: '유저 검색' }).parentElement!
    expect(menu).toHaveAttribute('data-align', 'left')
  })
})
