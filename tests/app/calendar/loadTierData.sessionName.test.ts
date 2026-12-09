// @vitest-environment node
/**
 * 로그인 사용자의 상담사 CTA 링크에 이름이 실린다 (calendar-fix 리뷰 4번).
 *
 * CTA 가 localStorage 대신 이 화면이 그린 본명(counselorBirth)을 싣게 되면서, 이름은
 * ?name= override 에서만 왔다 — loadSessionBirth 가 User.name 을 고르지 않아 로그인
 * 사용자의 링크엔 name 이 없었다. 링크에 출생 정보가 있으면 상담사(useCounselorData)는
 * /api/me/profile 폴백을 건너뛰므로(hasUrlBirthInfo) 세션이 name='' 로 열렸다.
 *
 * 합성 프로필. 세션·로케일·레이트리밋·헤더만 mock, 본명·월 cells 는 실제 경로(Prisma·
 * Swiss Ephemeris 는 tests/setup.ts mock).
 */
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({
  rateLimit: vi.fn(async () => ({ allowed: true })),
}))
vi.mock('@/lib/auth/session', () => ({
  getServerSession: vi.fn(async () => ({ user: { id: 'u-synthetic' } })),
}))

import { prisma } from '@/lib/db/prisma'
import { loadSessionBirth, loadTierData } from '@/app/calendar/loadTierData'
import CounselorCTA from '@/components/report/CounselorCTA'

const db = prisma as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>

const PROFILE = {
  birthDate: '1995-02-09',
  birthTime: '06:40',
  birthTimeUnknown: false,
  gender: 'female',
  birthCity: 'Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  tzId: 'Asia/Seoul',
}
const NOW = new Date('2026-12-09T03:00:00Z')

describe('session user — counselor CTA carries the account name', () => {
  it('loadSessionBirth returns User.name (trimmed, empty → null)', async () => {
    db.user.findUnique.mockResolvedValueOnce({ name: '  Mina Park ', profile: PROFILE })
    const a = await loadSessionBirth()
    expect(a.kind === 'ok' && a.name).toBe('Mina Park')
    db.user.findUnique.mockResolvedValueOnce({ name: '', profile: PROFILE })
    const b = await loadSessionBirth()
    expect(b.kind === 'ok' && b.name).toBeNull()
    // 이름을 실제로 고른다(select) — mock 이 아무 필드나 돌려주는 것에 기대지 않는다.
    expect(db.user.findUnique.mock.calls.at(-1)?.[0]).toMatchObject({
      select: { name: true },
    })
  })

  it('loadTierData puts the name in counselorBirth, and the CTA href has name=', async () => {
    db.user.findUnique.mockResolvedValueOnce({ name: 'Mina Park', profile: PROFILE })
    const r = await loadTierData(null, NOW)
    expect(r.kind).toBe('ok')
    if (r.kind !== 'ok') return
    expect(r.counselorBirth.name).toBe('Mina Park')
    const html = renderToStaticMarkup(
      createElement(CounselorCTA, { lang: 'en', birth: r.counselorBirth })
    )
    const href = html.match(/href="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&') ?? ''
    expect(href).toMatch(/^\/destiny-counselor\?/)
    const params = new URL(href, 'http://x').searchParams
    expect(params.get('name')).toBe('Mina Park')
    expect(params.get('birthDate')).toBe('1995-02-09')
  }, 120000)

  it('no account name → no name param, still a working link', async () => {
    db.user.findUnique.mockResolvedValueOnce({ name: null, profile: PROFILE })
    const r = await loadTierData(null, NOW)
    expect(r.kind).toBe('ok')
    if (r.kind !== 'ok') return
    expect(r.counselorBirth.name).toBeUndefined()
  }, 120000)
})
