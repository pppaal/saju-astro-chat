// @vitest-environment node
/**
 * 같은 사람 = 저장된 달 하나. 손님 길(주소의 생일)과 계정 길(로그인 뒤, 홈이 옮긴 생일)이 같은
 * 본명 · 같은 저장 키를 내야 한다 — 갈리면 로그인하는 사람마다 데이터베이스가 달을 두 벌 갖는다.
 *
 * 지어낸 240 명: 도시 있음 · 존 없는 도시 · 도시 없음 × 시각 앎 · 진짜 자정 · 모름 · 플래그 없는 옛 기록.
 * 실제 링크 만들기 · 검사 스키마 · persistence 키가 돈다(캐시 hit 을 돌려줘 엔진은 돌지 않는다).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth/session', () => ({
  getServerSession: vi.fn(async () => ({ user: { id: 'u1' } })),
}))
vi.mock('next/headers', () => ({ headers: vi.fn(async () => new Headers()) }))
vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))
vi.mock('@/lib/cache/redis-rate-limit', () => ({ rateLimit: async () => ({ allowed: true }) }))
vi.mock('@/lib/saju/timezone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/saju/timezone')>()),
  getUserTimezone: () => 'America/Chicago',
}))

import { prisma } from '@/lib/db/prisma'
import { CALENDAR_ENGINE_VERSION } from '@/lib/cache/engineVersions'
import { planBirthSync } from '@/app/(main)/birthAccountSync'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { birthInputToBody } from '@/app/2027/loadYearTeaser'
import { parseBirthOverride, resolveBirthGuard, type BirthInput } from '@/app/calendar/loadTierData'
import { getOrBuildMonthCells, getOrBuildNatalContext } from '@/lib/calendar-engine/persistence'
import { userProfileUpdateSchema } from '@/lib/api/zodValidation'
import { normalizeYearReportInput } from '@/lib/destiny/yearReport/input'

const CITIES: [string, number, number, string][] = [
  ['Denver, Colorado, United States', 39.7392, -104.9903, 'America/Denver'],
  ['New York City, New York, United States', 40.71427, -74.00597, 'America/New_York'],
  ['Los Angeles, California, United States', 34.05223, -118.24368, 'America/Los_Angeles'],
  ['Honolulu, Hawaii, United States', 21.30694, -157.85833, 'Pacific/Honolulu'],
  ['Phoenix, Arizona, United States', 33.44838, -112.07404, 'America/Phoenix'],
  ['Seoul, South Korea', 37.566, 126.9784, 'Asia/Seoul'],
  ['London, United Kingdom', 51.50853, -0.12574, 'Europe/London'],
  ['Kathmandu, Nepal', 27.70169, 85.3206, 'Asia/Kathmandu'],
  ['Sydney, Australia', -33.86785, 151.20732, 'Australia/Sydney'],
  ['São Paulo, Brazil', -23.5475, -46.63611, 'America/Sao_Paulo'],
]

/** 씨앗이 고정된 난수(mulberry32) — 언제 돌려도 같은 240 명. */
let seed = 20261223
function pick(size: number): number {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) % size
}
const two = (v: number) => String(v).padStart(2, '0')

function person(n: number): StoredBirthInfo {
  const [city, latitude, longitude, timeZone] = CITIES[pick(CITIES.length)]
  const clock = `${two(pick(24))}:${two(pick(60))}`
  const time = [
    { birthTime: clock, birthTimeUnknown: false },
    { birthTime: '00:00', birthTimeUnknown: false },
    { birthTime: '00:00', birthTimeUnknown: true },
    { birthTime: n % 8 < 4 ? '00:00' : clock },
  ][n % 4]
  const place = [{ city, latitude, longitude, timeZone }, { city, latitude, longitude }, {}][
    Math.floor(n / 4) % 3
  ]
  return {
    birthDate: `${1930 + pick(85)}-${two(1 + pick(12))}-${two(1 + pick(28))}`,
    gender: pick(2) ? 'female' : 'male',
    savedAt: '2026-12-01T00:00:00.000Z',
    ...time,
    ...place,
  }
}
const PEOPLE = Array.from({ length: 240 }, (_, n) => person(n))

const db = prisma as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>
let keys: string[] = []
beforeEach(() => {
  db.natalContextCache.findUnique.mockImplementation(async ({ where }) => {
    keys.push(where.birthKey)
    return { engineSignature: CALENDAR_ENGINE_VERSION, data: {} }
  })
  db.calendarBuildCache = {
    findUnique: vi.fn(async ({ where }) => {
      keys.push(Object.values(where.birthKey_monthKey as object).join('|'))
      return { data: [] }
    }),
  }
})

/** 이 본명이 읽고 쓰는 저장 키(본명 행 + 그 달 행). */
async function savedKeys(birth: BirthInput): Promise<string[]> {
  keys = []
  const natal = await getOrBuildNatalContext(birth)
  await getOrBuildMonthCells(birth, natal, 2026, 12)
  return keys
}

/** 손님 길 — 기기의 생일이 주소로 간다. */
async function asGuest(info: StoredBirthInfo): Promise<BirthInput> {
  const sp = Object.fromEntries(new URLSearchParams(buildReportBirthQuery(info, 'en')))
  const g = await resolveBirthGuard(parseBirthOverride(sp), 'en')
  if (g.kind !== 'ok') throw new Error(`guest: ${g.kind}`)
  return g.birth
}

/** 계정 길 — 홈이 빈 계정으로 옮긴 것을 서버 검사 스키마로 읽고, 메뉴의 /calendar 처럼 연다. */
async function asMember(info: StoredBirthInfo): Promise<BirthInput> {
  const row = userProfileUpdateSchema.parse(planBirthSync({}, info).account)
  db.user.findUnique.mockResolvedValueOnce({ name: null, profile: row })
  const g = await resolveBirthGuard(null, 'en')
  if (g.kind !== 'ok') throw new Error(`member: ${g.kind}`)
  return g.birth
}

describe('240 made-up people: before and after the sign-in', () => {
  it('one saved month per person, the same for the guest and for the member', async () => {
    const all = new Set<string>()
    for (const p of PEOPLE) {
      const guest = await savedKeys(await asGuest(p))
      expect(guest).toHaveLength(2)
      expect(await savedKeys(await asMember(p)), JSON.stringify(p)).toEqual(guest)
      all.add(guest[0])
    }
    // 서로 다른 사람은 서로 다른 달 — 키가 늘 같은 값이라 통과하는 일이 없게.
    expect(all.size).toBe(PEOPLE.length)
  })

  it('unknown stays unknown, midnight stays midnight', async () => {
    for (const p of PEOPLE) {
      const b = await asMember(p)
      expect(b.birthCityUnknown === true, JSON.stringify(p)).toBe(p.latitude === undefined)
      const unknown = p.birthTimeUnknown ?? p.birthTime === '00:00'
      expect(b.birthTimeUnknown, JSON.stringify(p)).toBe(unknown)
      expect(b.birthTime).toBe(unknown ? '12:00' : p.birthTime)
    }
  })

  it('the 2027 calendar sees the same person too, so nobody is asked to buy it twice', async () => {
    const hash = (b: BirthInput) =>
      normalizeYearReportInput(birthInputToBody(b), 'America/Chicago', 2027).inputHash
    for (const p of PEOPLE) {
      expect(hash(await asMember(p)), JSON.stringify(p)).toBe(hash(await asGuest(p)))
    }
  })
})
