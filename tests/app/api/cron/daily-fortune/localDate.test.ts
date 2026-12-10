/**
 * /api/cron/daily-fortune — 운세 날짜 = 수신자 현지 날짜.
 *
 * 타임존이 저장돼 있으면 그 존의 오늘, 없으면 America/New_York(영어 전용 중엔 모든
 * 수신자가 en). 예전엔 무조건 Asia/Seoul 이라 22:00 UTC 발송에서 타임존 없는 미국
 * 사용자가 한국 날짜(= 다음 날) 운세를 받았다. 발송 대상은 바뀌지 않는다.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/rateLimit', () => ({
  rateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
vi.mock('@/lib/db/prisma', () => ({
  prisma: {
    pushSubscription: {
      findMany: vi.fn(),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  },
}))
const sendNotification = vi.fn()
vi.mock('@/lib/push/webPush', () => ({ getWebPush: vi.fn() }))
vi.mock('@/lib/push/dailyFortuneMessage', () => ({
  buildDailyFortuneMessage: vi.fn(() => ({ title: 't', body: 'b' })),
}))

import { GET } from '@/app/api/cron/daily-fortune/route'
import { prisma } from '@/lib/db/prisma'
import { getWebPush } from '@/lib/push/webPush'
import { buildDailyFortuneMessage } from '@/lib/push/dailyFortuneMessage'

const SECRET = 'cron-secret-for-test'

function makeRequest() {
  return new NextRequest('http://localhost:3000/api/cron/daily-fortune', {
    method: 'GET',
    headers: { authorization: `Bearer ${SECRET}` },
  })
}

function sub(id: string, locale: string, tzId: string | null) {
  return {
    id,
    endpoint: `https://push.example.com/${id}`,
    p256dh: 'p',
    auth: 'a',
    locale,
    failCount: 0,
    user: { profile: { birthDate: '1995-02-09', tzId } },
  }
}

/** buildDailyFortuneMessage 에 넘어간 날짜(YYYY-MM-DD)를 구독 순서대로. */
function datesPassed(): string[] {
  return vi
    .mocked(buildDailyFortuneMessage)
    .mock.calls.map(([arg]) => (arg as { date: Date }).date.toISOString().slice(0, 10))
}

describe('/api/cron/daily-fortune local date', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.clearAllMocks()
    process.env = { ...originalEnv, CRON_SECRET: SECRET }
    vi.mocked(getWebPush).mockReturnValue({ sendNotification } as never)
    sendNotification.mockResolvedValue({ statusCode: 201 })
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
    process.env = originalEnv
  })

  it('at the new 13:00 UTC run, no-timezone users get the New York date (not the next Korean day)', async () => {
    // 2026-12-10 13:00 UTC = 08:00 EST, 22:00 KST — 같은 날짜.
    vi.setSystemTime(new Date('2026-12-10T13:00:00Z'))
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
      sub('no-tz', 'en', null),
      sub('legacy-ko-row', 'ko', null), // 영어 전용 중엔 옛 'ko' 행도 en → New York
      sub('la', 'en', 'America/Los_Angeles'),
    ] as never)

    const res = await GET(makeRequest())
    expect(res.status).toBe(200)
    expect(datesPassed()).toEqual(['2026-12-10', '2026-12-10', '2026-12-10'])
    expect(sendNotification).toHaveBeenCalledTimes(3)
  })

  it('a late-evening ET run would still use the ET date, not the Korean next day', async () => {
    // 2026-12-10 23:30 UTC = 18:30 EST (12-10) = 08:30 KST (12-11).
    vi.setSystemTime(new Date('2026-12-10T23:30:00Z'))
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
      sub('no-tz', 'en', null),
      sub('seoul', 'en', 'Asia/Seoul'),
      sub('bad-tz', 'en', 'Not/AZone'),
    ] as never)

    await GET(makeRequest())
    // 저장된 Seoul 은 존중(현지 날짜), 없거나 깨진 값은 New York.
    expect(datesPassed()).toEqual(['2026-12-10', '2026-12-11', '2026-12-10'])
  })

  it('stored timezone decides the date near midnight (LA still on the previous day)', async () => {
    // 2026-12-11 05:30 UTC = 00:30 EST (12-11), 21:30 PST (12-10).
    vi.setSystemTime(new Date('2026-12-11T05:30:00Z'))
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
      sub('ny', 'en', 'America/New_York'),
      sub('la', 'en', 'America/Los_Angeles'),
    ] as never)

    await GET(makeRequest())
    expect(datesPassed()).toEqual(['2026-12-11', '2026-12-10'])
  })

  it('does not change who receives the push (every subscription is still sent)', async () => {
    vi.setSystemTime(new Date('2026-12-10T13:00:00Z'))
    vi.mocked(prisma.pushSubscription.findMany).mockResolvedValue([
      sub('a', 'en', null),
      { ...sub('b', 'en', null), user: { profile: null } },
      { ...sub('c', 'ko', null), user: null },
    ] as never)

    const json = await (await GET(makeRequest())).json()
    expect(json).toMatchObject({ success: true, sent: 3 })
    // findMany 는 필터 없이 전체(대상 조건 불변).
    const args = vi.mocked(prisma.pushSubscription.findMany).mock.calls[0][0] as {
      where?: unknown
    }
    expect(args.where).toBeUndefined()
  })
})
