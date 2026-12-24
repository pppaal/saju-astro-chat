/**
 * 관리 화면이 멈췄을 때 — 무엇을 하면 되는지만 보이고, 오류 원문·스택은 보이지 않는다.
 */
import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const logged = vi.hoisted(() => vi.fn())
vi.mock('@/lib/logger', () => ({
  logger: { error: logged, warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import AdminError from '@/app/admin/error'

const broken = Object.assign(new Error('Invalid `prisma.pageView.findMany()` invocation'), {
  digest: '2338171902',
  stack: 'Error: Invalid\n    at VisitorsPage (page.tsx:12:9)',
})

describe('AdminError', () => {
  afterEach(() => {
    cleanup()
    logged.mockReset()
  })

  it('tells what to do in Korean and shows no message, number or stack', () => {
    const { container } = render(<AdminError error={broken} reset={vi.fn()} retry={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('이 화면을 열지 못했어요.')
    expect(container.textContent).not.toMatch(/[A-Za-z]/)
    expect(container.textContent).not.toContain('2338171902')
    // 원문은 사라지지 않는다 — 로거에 남는다.
    expect(logged).toHaveBeenCalledWith(
      '[admin] page error',
      expect.objectContaining({ message: broken.message, digest: broken.digest })
    )
  })

  it('asks the server again, not only clears the error', () => {
    const reset = vi.fn()
    const retry = vi.fn()
    render(<AdminError error={broken} reset={reset} retry={retry} />)
    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(retry).toHaveBeenCalledTimes(1)
    expect(reset).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: '개요로 가기' })).toHaveAttribute('href', '/admin')
  })
})
