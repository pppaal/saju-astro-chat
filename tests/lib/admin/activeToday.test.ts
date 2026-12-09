import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    tarotReading: { groupBy: vi.fn() },
    counselorChatSession: { groupBy: vi.fn() },
    creditTransaction: { groupBy: vi.fn() },
  },
}))

import { prisma } from '@/lib/db/prisma'
import { loadActiveToday } from '@/lib/admin/activeToday'

const START = new Date('2026-12-08T15:00:00Z') // 2026-12-09 00:00 KST

describe('loadActiveToday', () => {
  beforeEach(() => vi.clearAllMocks())

  it('merges readings, chats and credit use per user with the latest time', async () => {
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([
      { userId: 'u13', _count: { id: 1 }, _max: { createdAt: new Date('2026-12-09T07:55:00Z') } },
    ] as any)
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([
      {
        userId: 'u13',
        _count: { id: 2 },
        _max: { lastMessageAt: new Date('2026-12-09T09:29:00Z') },
      },
    ] as any)
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([
      {
        userId: 'u13',
        _sum: { amount: -95 },
        _max: { createdAt: new Date('2026-12-09T09:28:00Z') },
      },
      { userId: 'u41', _sum: { amount: null }, _max: { createdAt: null } },
    ] as any)

    const map = await loadActiveToday(START)
    expect(map.get('u13')).toEqual({
      readings: 1,
      chats: 2,
      creditsUsed: 95,
      last: new Date('2026-12-09T09:29:00Z'),
    })
    expect(map.get('u41')).toEqual({ readings: 0, chats: 0, creditsUsed: 0, last: null })
  })

  it('filters every source from the given start', async () => {
    vi.mocked(prisma.tarotReading.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.counselorChatSession.groupBy).mockResolvedValue([] as any)
    vi.mocked(prisma.creditTransaction.groupBy).mockResolvedValue([] as any)
    expect((await loadActiveToday(START)).size).toBe(0)
    expect((vi.mocked(prisma.tarotReading.groupBy).mock.calls[0][0] as any).where).toEqual({
      createdAt: { gte: START },
    })
    expect((vi.mocked(prisma.counselorChatSession.groupBy).mock.calls[0][0] as any).where).toEqual({
      lastMessageAt: { gte: START },
    })
    expect((vi.mocked(prisma.creditTransaction.groupBy).mock.calls[0][0] as any).where).toEqual({
      type: 'CONSUME',
      createdAt: { gte: START },
    })
  })
})
