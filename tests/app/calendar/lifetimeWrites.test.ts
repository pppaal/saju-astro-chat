// @vitest-environment node
/**
 * /destiny 도 본명 행을 응답 뒤에, 같은 길(deferToAfter)로 쓴다 — 방문자가 쓰기를 기다리지 않고, 한 주소가
 * 하루에 남기는 결과 수에 함께 든다. 지어낸 생일.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const net = vi.hoisted(() => ({
  tasks: [] as Array<() => unknown>,
  rateLimit: vi.fn(),
}))
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (task: () => unknown) => void net.tasks.push(task),
}))
vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers({ 'x-forwarded-for': '203.0.113.7' })),
}))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({ rateLimit: net.rateLimit }))
vi.mock('@/app/calendar/assembleLifetime', () => ({ assembleLifetime: vi.fn(async () => ({})) }))
const row = vi.hoisted(() => ({
  findUnique: vi.fn(async () => null),
  upsert: vi.fn(async () => ({})),
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { natalContextCache: row } }))

import { loadLifetimeData, type BirthOverride } from '@/app/calendar/loadTierData'

const OVERRIDE: BirthOverride = {
  birthDate: '1989-05-04',
  birthTime: '11:20',
  timeUnknown: false,
  gender: 'female',
  latitude: 39.9612,
  longitude: -82.9988,
  timeZone: 'America/New_York',
  place: 'Columbus',
}
const NOW = new Date('2026-12-26T18:00:00Z')

describe('loadLifetimeData — the person row', () => {
  beforeEach(() => {
    net.tasks.length = 0
    net.rateLimit.mockReset()
    row.upsert.mockClear()
  })

  it.each([
    [true, 1],
    [false, 0],
  ])(
    'waits for after(), and the daily number decides (allowed: %s)',
    async (allowed, writes) => {
      net.rateLimit.mockImplementation(async (key: string) => ({
        allowed: key.startsWith('kept-results:') ? allowed : true,
      }))
      const r = await loadLifetimeData(OVERRIDE, NOW)
      expect(r.kind).toBe('ok')
      expect(row.upsert).not.toHaveBeenCalled()
      await Promise.all(net.tasks.map((task) => task()))
      expect(row.upsert).toHaveBeenCalledTimes(writes)
    },
    60_000
  )
})
