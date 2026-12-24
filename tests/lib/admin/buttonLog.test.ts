/**
 * 관리 단추 기록 — 글자는 짧은 코드·ID 만, 기록이 실패하거나 늦어도 단추는 막히지 않는다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/auth/adminAudit', () => ({ logAdminAction: vi.fn(async () => undefined) }))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { logAdminButton } from '@/lib/admin/buttonLog'
import { logAdminAction } from '@/lib/auth/adminAudit'

const admin = {
  userId: 'admin-1',
  session: { user: { id: 'admin-1', email: 'admin@example.test' }, expires: '2099-12-31' },
} as never

const press = () =>
  logAdminButton(admin, {
    action: 'social.draft.approve',
    targetType: 'social_draft',
    targetId: 'd1',
  })

beforeEach(() => vi.mocked(logAdminAction).mockReset().mockResolvedValue(undefined))
afterEach(() => vi.useRealTimers())

describe('logAdminButton', () => {
  it('writes who, what, the ID and the result', async () => {
    await logAdminButton(admin, {
      action: 'social.draft.publish_now',
      targetType: 'social_draft',
      targetId: 'd1',
      details: { date: '2026-12-22', results: ['threads:ok', 'instagram:http_500'] },
    })
    expect(logAdminAction).toHaveBeenCalledWith({
      adminEmail: 'admin@example.test',
      adminUserId: 'admin-1',
      action: 'social.draft.publish_now',
      targetType: 'social_draft',
      targetId: 'd1',
      metadata: { date: '2026-12-22', results: ['threads:ok', 'instagram:http_500'] },
      success: true,
      errorMessage: undefined,
    })
  })

  it('a text or an address that slips in does not reach the table', async () => {
    await logAdminButton(admin, {
      action: 'social.draft.edit',
      targetType: 'social_draft',
      targetId: 'mia@example.test',
      details: { field: 'A slow start is still a start', list: ['mia@example.test'] },
      error: 'Invalid parameter: caption "A slow start"',
    })
    expect(vi.mocked(logAdminAction).mock.calls[0][0]).toMatchObject({
      targetId: 'other',
      metadata: { field: 'other', list: ['other'] },
      success: false,
      errorMessage: 'failed',
    })
  })

  it('a failed write does not throw, a write that hangs is not waited for', async () => {
    vi.mocked(logAdminAction).mockRejectedValueOnce(new Error('db down'))
    await expect(press()).resolves.toBeUndefined()

    vi.useFakeTimers()
    vi.mocked(logAdminAction).mockReturnValueOnce(new Promise(() => {}))
    const done = press()
    await vi.advanceTimersByTimeAsync(2_000)
    await expect(done).resolves.toBeUndefined()
  })
})
