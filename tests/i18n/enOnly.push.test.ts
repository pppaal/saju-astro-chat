// @vitest-environment node
/**
 * 영어 전용(owner decision 20) — 푸시 알림 문구가 영어 수신자에게 영어로 나가는지.
 *
 * 1) EN 템플릿이 존재하고 한글이 섞이지 않는다(일진 푸시는 날짜·생일을 돌려 전 분기 훑기).
 * 2) 그 EN 템플릿이 실제로 쓰인다 — 옛 'ko' 행(Prisma locale 컬럼 기본값)을 읽는 cron 도
 *    스위치(enabledLocale)를 거쳐 영어 payload 를 만든다(keyday-push · winback-push).
 *    daily-fortune 리더는 enOnly.api.test 가 잠근다.
 *
 * 이메일: 코드에 이메일 발송 경로가 없다(정책 문서가 Resend 를 이름만 언급) — 검사 대상 없음.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
// cron 인증은 cronAuth.all.test 가 잠근다 — 여기선 핸들러만 본다.
vi.mock('@/lib/api/middleware/cronGuard', () => ({
  withCronAuth: (_name: string, handler: (req: Request) => Promise<Response>) => handler,
}))
const sent: Array<{ id: string; title: string; body: string }> = []
vi.mock('@/lib/push/sender', () => ({
  sendPushToTargets: vi.fn(
    async (
      targets: Array<{ id: string }>,
      build: (t: { id: string }) => { title: string; body: string } | null
    ) => {
      for (const t of targets) {
        const p = build(t)
        if (p) sent.push({ id: t.id, title: p.title, body: p.body })
      }
      return { sent: sent.length, failed: 0, pruned: 0 }
    }
  ),
}))
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGetMany: vi.fn(async (keys: string[]) => keys.map(() => null)),
  cacheSet: vi.fn(async () => true),
}))
// keyday 엔진 빌드는 keyDay.test 가 잠근다 — 여기선 로케일 라우팅만 본다.
vi.mock('@/lib/push/keyDay', () => ({
  buildKeyDayPayload: vi.fn(async (_birth: unknown, locale: 'ko' | 'en') =>
    locale === 'en'
      ? { title: 'Today is your big day ✨', body: 'A strong day for a fresh start.', tag: 'k' }
      : { title: '오늘은 당신의 큰 날 ✨', body: '새 출발에 힘이 실리는 날.', tag: 'k' }
  ),
}))

import { prisma } from '@/lib/db/prisma'
import { buildDailyFortuneMessage } from '@/lib/push/dailyFortuneMessage'
import { buildKeyDayPayload } from '@/lib/push/keyDay'
import { GET as keydayPush } from '@/app/api/cron/keyday-push/route'
import { GET as winbackPush } from '@/app/api/cron/winback-push/route'

const HANGUL = /[가-힣ㄱ-ㆎ]/
const db = prisma as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>

const PROFILE = {
  birthDate: '1995-02-09',
  birthTime: '06:40',
  birthTimeUnknown: false,
  gender: 'male',
  latitude: 37.5665,
  longitude: 126.978,
  tzId: 'Asia/Seoul',
}

function sub(id: string, locale: string | null) {
  return {
    id,
    endpoint: `https://push.example.com/${id}`,
    p256dh: 'p',
    auth: 'a',
    failCount: 0,
    locale,
    userId: `user-${id}`,
    user: { profile: PROFILE },
  }
}

beforeEach(() => {
  sent.length = 0
  vi.clearAllMocks()
})

describe('EN push templates contain no Hangul', () => {
  it('daily fortune (en): every day of a 60-day sweep × several birth dates × no-birth fallback', () => {
    const births = [null, '1995-02-09', '1988-11-23', '2001-07-04', '1979-03-30', 'not-a-date']
    for (const birthDate of births) {
      for (let i = 0; i < 60; i++) {
        const date = new Date(Date.UTC(2026, 0, 1 + i))
        const msg = buildDailyFortuneMessage({ birthDate, date, locale: 'en' })
        expect(HANGUL.test(`${msg.title} ${msg.body}`), `${birthDate} ${date.toISOString()}`).toBe(
          false
        )
      }
    }
  })
})

describe('cron readers pick the EN template for legacy ko rows', () => {
  it('keyday-push: a subscription stored as "ko" is built and sent in English only', async () => {
    db.pushSubscription.findMany.mockResolvedValue([
      sub('legacy-ko', 'ko'),
      sub('null-locale', null),
    ])
    const res = await keydayPush(new Request('http://localhost/api/cron/keyday-push') as never)
    expect(res.status).toBe(200)

    const locales = vi.mocked(buildKeyDayPayload).mock.calls.map((c) => c[1])
    expect(locales).toContain('en')
    expect(locales).not.toContain('ko')
    expect(sent.map((s) => s.id).sort()).toEqual(['legacy-ko', 'null-locale'])
    for (const s of sent) expect(HANGUL.test(`${s.title} ${s.body}`)).toBe(false)
  })

  it('winback-push: a dormant user whose subscription is stored as "ko" gets an English nudge (all 3 daily variants)', async () => {
    db.pushSubscription.findMany.mockResolvedValue([sub('dormant-ko', 'ko')])
    // creditTransaction 은 전역 prisma 목(tests/setup.ts)에 없어 여기서 붙인다.
    db.creditTransaction = { groupBy: vi.fn() }
    db.creditTransaction.groupBy.mockResolvedValue([
      { userId: 'user-dormant-ko', _max: { createdAt: new Date('2020-01-01T00:00:00Z') } },
    ])
    // 미끼 문구는 날짜로 3종이 돈다 — 연속 3일을 돌려 전부 본다.
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const titles = new Set<string>()
      for (let d = 0; d < 3; d++) {
        sent.length = 0
        vi.setSystemTime(new Date(Date.UTC(2026, 10, 10 + d, 4, 0, 0)))
        const res = await winbackPush(
          new Request('http://localhost/api/cron/winback-push') as never
        )
        expect(res.status).toBe(200)
        expect(sent).toHaveLength(1)
        expect(HANGUL.test(`${sent[0].title} ${sent[0].body}`)).toBe(false)
        titles.add(sent[0].title)
      }
      expect(titles.size).toBe(3)
    } finally {
      vi.useRealTimers()
    }
  })
})
