/**
 * 상담 답의 '계산이 고른 날' — 달력 페이지가 저장해 둔 달에서만 읽고, 없거나 늦으면 줄을 뺀다.
 * 답이 달을 만드는 일을 기다리지 않는지(만들지 않고 쓰지 않는지)를 본다.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const db = vi.hoisted(() => ({
  findUnique: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
}))
vi.mock('@/lib/db/prisma', () => ({ prisma: { calendarBuildCache: db } }))
const flag = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/config/calendarV2', async (orig) => ({
  ...(await orig<typeof import('@/lib/config/calendarV2')>()),
  calendarV2Enabled: () => flag.on,
}))

import {
  STORED_MONTH_LIMIT_MS,
  storedCalendarMonth,
} from '@/app/api/counselor/realtime/storedMonth'
import { plainRowKey } from '@/app/calendar/plainMonthServer'
import { buildCounselorPickedDays } from '@/lib/destiny/counselorContextCache'

const NOW = new Date('2026-12-26T12:00:00Z')
const TAG = 'abcdef1234567890'
const PERSON = {
  birthDate: '1987-02-26',
  birthTime: '20:10',
  gender: 'female' as const,
  latitude: 37.5665,
  longitude: 126.978,
  timeZone: 'Asia/Seoul',
  birthTimeUnknown: false,
}
const BODY = {
  birthDate: '1987-02-26',
  birthTime: '20:10',
  gender: 'female',
  timezone: 'Asia/Seoul',
  latitude: 37.5665,
  longitude: 126.978,
  userTimezone: 'Asia/Seoul',
}
const BOTH = { saju: true, astro: true }
const month = (ym: string) => ({
  ym,
  days: [
    { iso: `${ym}-05`, k: 'best', score: 80, good: [{ t: 'meet people' }] },
    { iso: `${ym}-09`, k: 'easy', score: 10, good: [{ t: 'rest early' }] },
  ],
})
const req = () =>
  ({ headers: new Headers(), cookies: { get: () => undefined } }) as unknown as NextRequest

beforeEach(() => {
  vi.resetAllMocks()
  flag.on = true
  vi.stubEnv('VERCEL_GIT_COMMIT_SHA', TAG)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('storedCalendarMonth', () => {
  it('finds the row the calendar page stored for this person, month and language', async () => {
    db.findUnique.mockResolvedValue({ data: month('2027-01') })
    expect(await storedCalendarMonth(req(), PERSON, '2027-01', 'en', NOW)).toEqual(month('2027-01'))
    expect(db.findUnique).toHaveBeenCalledTimes(1)
    const { birthKey, monthKey } = db.findUnique.mock.calls[0][0].where.birthKey_monthKey
    // 저장 층이 앞에 형식 표시를 붙일 수 있다 — 달력 페이지가 쓰는 키로 끝나면 같은 행이다.
    expect(monthKey.endsWith(plainRowKey('2027-01', 'en', TAG.slice(0, 12)))).toBe(true)
    expect(birthKey).toBeTruthy()
  })

  it('a month that is not stored is left out: nothing is built, nothing is written', async () => {
    db.findUnique.mockResolvedValue(null)
    expect(await storedCalendarMonth(req(), PERSON, '2027-01', 'ko', NOW)).toBeNull()
    // 저장된 달 행 하나만 물었다 — 셀도 본명도 읽지 않는다.
    expect(db.findUnique).toHaveBeenCalledTimes(1)
    expect(db.upsert).not.toHaveBeenCalled()
    expect(db.deleteMany).not.toHaveBeenCalled()
  })

  it('a slow or failing store never holds the answer', async () => {
    vi.useFakeTimers()
    db.findUnique.mockReturnValue(new Promise(() => {}))
    const slow = storedCalendarMonth(req(), PERSON, '2027-01', 'en', NOW)
    await vi.advanceTimersByTimeAsync(STORED_MONTH_LIMIT_MS)
    expect(await slow).toBeNull()
    vi.useRealTimers()
    db.findUnique.mockRejectedValue(new Error('away'))
    expect(await storedCalendarMonth(req(), PERSON, '2027-01', 'en', NOW)).toBeNull()
    expect(db.upsert).not.toHaveBeenCalled()
  })

  it('outside the months of the page, without a deploy tag or with the page off nothing is read', async () => {
    expect(await storedCalendarMonth(req(), PERSON, '2031-05', 'en', NOW)).toBeNull()
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '')
    expect(await storedCalendarMonth(req(), PERSON, '2027-01', 'en', NOW)).toBeNull()
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', TAG)
    flag.on = false
    expect(await storedCalendarMonth(req(), PERSON, '2027-01', 'en', NOW)).toBeNull()
    expect(db.findUnique).not.toHaveBeenCalled()
  })
})

describe('buildCounselorPickedDays', () => {
  const load = vi.fn()
  const run = (text: string, sources = BOTH, lang: 'ko' | 'en' = 'en') =>
    buildCounselorPickedDays(BODY as never, lang, sources, [text], NOW, load)

  it('reads only the months the question names and writes the picked days', async () => {
    load.mockImplementation(async (_: unknown, ym: string) => month(ym))
    const text = await run('best day in January 2027?')
    expect(load.mock.calls.map((c) => c[1])).toEqual(['2027-01'])
    expect(load.mock.calls[0][0]).toMatchObject({ birthDate: '1987-02-26', timeZone: 'Asia/Seoul' })
    expect(text).toMatch(/^## PICKED BY THE CALCULATION: days of 2027-01/)
    expect(text).toContain('- best day 2027-01-05 (Tue): meet people')
    expect(text).toContain('- day to take with care 2027-01-09 (Sat): rest early')
    expect(await run('2027년 1월 좋은 날은?', BOTH, 'ko')).toContain('가장 좋은 날 2027-01-05 (화)')
  })

  it('no month named, one system off, or the month not ready: no rows', async () => {
    load.mockResolvedValue(null)
    expect(await run('Am I a leader?')).toBe('')
    expect(await run('How is January 2027?', { saju: true, astro: false })).toBe('')
    expect(await run('How is January 2027?', { saju: false, astro: true })).toBe('')
    expect(load).not.toHaveBeenCalled()
    expect(await run('How is January 2027?')).toBe('')
    expect(load).toHaveBeenCalledTimes(1)
  })
})
