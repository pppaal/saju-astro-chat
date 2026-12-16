/**
 * deferToAfter — 요청 안에서는 next/server after() 에 맡기고, 요청 밖(테스트 · 스크립트)에서는
 * 바로 시작만 한다(기다리지 않는다).
 */
import { describe, it, expect, vi } from 'vitest'

const after = vi.fn()
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (task: () => unknown) => after(task),
}))

import { deferToAfter } from '@/app/calendar/deferWrite'

describe('deferToAfter', () => {
  it('hands the write to after() inside a request', () => {
    const task = vi.fn(async () => undefined)
    deferToAfter(task)
    expect(after).toHaveBeenCalledWith(task)
    expect(task).not.toHaveBeenCalled()
  })

  it('outside a request scope (after() throws) it just starts the write', () => {
    after.mockImplementationOnce(() => {
      throw new Error('`after` was called outside a request scope')
    })
    const task = vi.fn(async () => undefined)
    expect(() => deferToAfter(task)).not.toThrow()
    expect(task).toHaveBeenCalledTimes(1)
  })
})
