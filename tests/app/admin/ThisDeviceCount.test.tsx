/**
 * 방문자 화면의 "이 기기는 방문 수에서 빼기" 단추 — 진짜 쿠키(countMark)로 켜고 끈다.
 */
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import ThisDeviceCount from '@/app/admin/visitors/ThisDeviceCount'
import { COUNT_MARK_COOKIE, isDeviceUncounted, setDeviceUncounted } from '@/lib/analytics/countMark'

const LEAVE_OUT = { name: '이 기기는 방문 수에서 빼기' }
const COUNT_AGAIN = { name: '이 기기도 다시 세기' }

describe('ThisDeviceCount', () => {
  beforeEach(() => {
    setDeviceUncounted(false)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    setDeviceUncounted(false)
  })

  it('opening the screen changes nothing: only the button sets the mark', () => {
    render(<ThisDeviceCount />)
    expect(screen.getByRole('status')).toHaveTextContent('이 기기도 방문 수에 들어가요')
    expect(isDeviceUncounted()).toBe(false)
    expect(document.cookie).not.toContain(COUNT_MARK_COOKIE)
  })

  it('takes this device out of the visits, and back in', () => {
    render(<ThisDeviceCount />)
    fireEvent.click(screen.getByRole('button', LEAVE_OUT))
    expect(isDeviceUncounted()).toBe(true)
    expect(screen.getByRole('status')).toHaveTextContent('이 기기는 방문 수에서 빠져 있어요.')

    fireEvent.click(screen.getByRole('button', COUNT_AGAIN))
    expect(isDeviceUncounted()).toBe(false)
    expect(screen.getByRole('button', LEAVE_OUT)).toBeInTheDocument()
  })

  it('shows the mark that is already on this browser', async () => {
    setDeviceUncounted(true)
    render(<ThisDeviceCount />)
    expect(await screen.findByRole('button', COUNT_AGAIN)).toBeInTheDocument()
  })

  it('says so when the browser blocks cookies, and does not look changed', () => {
    render(<ThisDeviceCount />)
    vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', LEAVE_OUT))
    expect(screen.getByRole('alert')).toHaveTextContent('바꾸지 못했어요.')
    expect(screen.getByRole('status')).toHaveTextContent('이 기기도 방문 수에 들어가요')
    expect(screen.getByRole('button', LEAVE_OUT)).toBeInTheDocument()

    vi.restoreAllMocks()
    fireEvent.click(screen.getByRole('button', LEAVE_OUT))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(isDeviceUncounted()).toBe(true)
  })
})
