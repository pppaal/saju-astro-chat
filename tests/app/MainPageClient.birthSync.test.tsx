/**
 * 홈의 생일 맞추기 — 손님이 기기에 남긴 생일을 로그인 뒤 빈 계정으로 옮긴다.
 *
 * 예전 복사는 좌표와 '시간 모름'을 빠뜨려, 방금까지 달력을 보던 사람이 로그인하면 /calendar 가 생일을
 * 다시 물었다. 또 계정의 생일이 '시간 모름'이면 기기에 남은 다른 사람의 생일로 덮어썼다.
 *
 * 실제 birthInfoStorage · PATCH 스키마가 돌고, 계정은 한 줄짜리 가짜 서버다. 생일은 모두 지어낸 것.
 */
import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en', setLocale: vi.fn() }) }))
vi.mock('@vercel/speed-insights/next', () => ({ SpeedInsights: () => null }))
vi.mock('@/app/(main)/components', () => ({ ParticleCanvas: () => null }))
vi.mock('@/app/(main)/components/HomeChatInput', () => ({ default: () => null }))
vi.mock('@/app/(main)/components/BirthInfoModal', () => ({ default: () => null }))
vi.mock('@/components/PrefetchLinks', () => ({ default: () => null }))
vi.mock('@/components/ui/MenuDrawerPanel', () => ({ MenuDrawerPanel: () => null }))
vi.mock('@/components/pwa/PWAInstallPrompt', () => ({ default: () => null }))
vi.mock('@/lib/saju/timezone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/saju/timezone')>()),
  getUserTimezone: () => 'America/Chicago',
}))

import MainPageClient from '@/app/(main)/MainPageClient'
import { buildReportBirthQuery, type StoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { parseBirthOverrideQuery } from '@/app/calendar/loadTierData'
import { profileToCalendarBirth, type CalendarProfileRow } from '@/lib/calendar-engine/profileBirth'
import { userProfileUpdateSchema } from '@/lib/api/zodValidation'

const KEY = 'destinypal:birthInfo:v1'
const EMPTY = {
  name: null,
  birthDate: null,
  birthTime: null,
  birthTimeUnknown: null,
  gender: null,
  birthCity: null,
  latitude: null,
  longitude: null,
  tzId: null,
}
const GUEST: StoredBirthInfo = {
  name: 'Sample One',
  birthDate: '1990-05-15',
  birthTime: '14:30',
  birthTimeUnknown: false,
  gender: 'female',
  city: 'Denver, Colorado, United States',
  latitude: 39.7392,
  longitude: -104.9903,
  timeZone: 'America/Denver',
  savedAt: '2026-12-01T00:00:00.000Z',
}
const OTHER: StoredBirthInfo = {
  name: 'Sample Two',
  birthDate: '2001-07-07',
  birthTime: '09:05',
  birthTimeUnknown: false,
  gender: 'male',
  city: 'Miami, Florida, United States',
  latitude: 25.7743,
  longitude: -80.1937,
  timeZone: 'America/New_York',
  savedAt: '2026-12-01T00:00:00.000Z',
}

let account: Record<string, unknown>
let patches: Record<string, unknown>[]

/** 계정에 이 줄, 기기에 이 기록이 있는 채로 홈을 연다. 맞추기가 끝난 뒤의 상태를 돌려준다. */
async function openHome(row: Record<string, unknown>, device: Partial<StoredBirthInfo> | null) {
  account = { ...EMPTY, ...row }
  patches = []
  let settled = 0
  global.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url !== '/api/me/profile') return { ok: true, status: 200, json: async () => ({}) }
    if (init?.method === 'PATCH') {
      const body = userProfileUpdateSchema.parse(JSON.parse(String(init.body)))
      patches.push(body)
      account = { ...account, ...body }
    }
    settled += 1
    return { ok: true, status: 200, json: async () => ({ user: account }) }
  }) as unknown as typeof fetch
  localStorage.clear()
  if (device) localStorage.setItem(KEY, JSON.stringify(device))
  render(<MainPageClient initialLocale="en" initialMessages={{} as never} />)
  await waitFor(() => expect(settled).toBeGreaterThan(0))
  await new Promise((r) => setTimeout(r, 20))
  return { account, patches, device: JSON.parse(localStorage.getItem(KEY) ?? 'null') }
}

/** 손님이 로그인 전에 보던 달의 본명(주소 길). */
function monthBefore(info: Partial<StoredBirthInfo>) {
  const sp = Object.fromEntries(
    new URLSearchParams(buildReportBirthQuery(info as StoredBirthInfo, 'en'))
  )
  const q = parseBirthOverrideQuery(sp, new Date('2026-12-20T12:00:00Z'))
  if (q.kind !== 'ok') throw new Error(q.kind)
  const { timeUnknown, cityUnknown, place: _place, name: _name, ...birth } = q.override
  return { ...birth, birthTimeUnknown: timeUnknown, birthCityUnknown: cityUnknown }
}
/** 로그인 뒤 메뉴의 /calendar 가 쓰는 본명(계정 길). */
function monthAfter(row: Record<string, unknown>) {
  const b = profileToCalendarBirth(row as unknown as CalendarProfileRow)
  return b && { ...b, birthCityUnknown: b.birthCityUnknown === true }
}

beforeEach(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
})
afterEach(cleanup)

describe('home: the birthday of a guest moves into an empty account', () => {
  it.each<[string, Partial<StoredBirthInfo>]>([
    ['time and city known', GUEST],
    ["I don't know my time", { ...GUEST, birthTime: '00:00', birthTimeUnknown: true }],
    ['really born at midnight', { ...GUEST, birthTime: '00:00', birthTimeUnknown: false }],
    [
      'no city',
      { ...GUEST, city: undefined, latitude: undefined, longitude: undefined, timeZone: undefined },
    ],
    [
      'no city and no time',
      {
        ...GUEST,
        birthTime: '00:00',
        birthTimeUnknown: true,
        city: undefined,
        latitude: undefined,
        longitude: undefined,
        timeZone: undefined,
      },
    ],
  ])('%s: the calendar draws the same month as before the sign-in', async (_label, guest) => {
    const r = await openHome({}, guest)
    expect(r.patches).toHaveLength(1)
    expect(monthAfter(r.account)).toEqual(monthBefore(guest))
  })

  it("I don't know my time: the account says so and is not left without a time", async () => {
    // 다른 기기의 상담사는 계정의 시각 칸이 비어 있으면 생일을 다시 묻는다(useCounselorData).
    const r = await openHome({}, { ...GUEST, birthTime: '00:00', birthTimeUnknown: true })
    expect(r.account).toMatchObject({ birthTime: '00:00', birthTimeUnknown: true })
  })

  it('a deleted birthday leaves old coordinates behind; the new one never mixes with them', async () => {
    const noCity = { ...GUEST, city: undefined, latitude: undefined, longitude: undefined }
    const r = await openHome({ latitude: 25.7743, longitude: -80.1937 }, noCity)
    expect(r.account).toMatchObject({ latitude: null, longitude: null })
    expect(monthAfter(r.account)).toEqual(monthBefore(noCity))
  })
})

describe('home: an account that has a birthday always wins', () => {
  const MINE = {
    name: 'Account Owner',
    birthDate: '1985-11-03',
    birthTime: '08:15',
    birthTimeUnknown: false,
    gender: 'male',
    birthCity: 'Boston, Massachusetts, United States',
    latitude: 42.3584,
    longitude: -71.0598,
    tzId: 'America/New_York',
  }

  it.each<[string, Record<string, unknown>]>([
    ['complete', MINE],
    ['time unknown', { ...MINE, birthTime: null, birthTimeUnknown: true }],
    ['old one-letter sex', { ...MINE, gender: 'M' }],
    ['no sex', { ...MINE, gender: null }],
    ['no city, no zone', { ...MINE, birthCity: null, latitude: null, longitude: null, tzId: null }],
  ])('%s: the birthday of somebody else on this phone is not written into it', async (_l, row) => {
    const r = await openHome(row, OTHER)
    expect(r.patches).toEqual([])
  })

  it('the phone takes the birthday of the account, with "time unknown" and nothing of the other person', async () => {
    const r = await openHome(
      {
        ...MINE,
        birthTime: null,
        birthTimeUnknown: true,
        latitude: null,
        longitude: null,
        tzId: null,
      },
      OTHER
    )
    expect(r.device).toMatchObject({
      name: 'Account Owner',
      birthDate: '1985-11-03',
      birthTime: '00:00',
      birthTimeUnknown: true,
      gender: 'male',
      city: 'Boston, Massachusetts, United States',
    })
    expect(r.device.latitude).toBeUndefined()
    expect(r.device.longitude).toBeUndefined()
    expect(r.device.timeZone).toBeUndefined()
  })

  it('a real midnight stays a real midnight on the phone', async () => {
    const r = await openHome({ ...MINE, birthTime: '00:00', birthTimeUnknown: false }, null)
    expect(r.device).toMatchObject({ birthTime: '00:00', birthTimeUnknown: false })
  })
})

describe('home: accounts filled by the old copy (no coordinates, no "time unknown")', () => {
  const HALF = {
    birthDate: GUEST.birthDate,
    birthTime: GUEST.birthTime,
    gender: GUEST.gender,
    birthCity: GUEST.city,
    tzId: GUEST.timeZone,
  }

  it('the same birthday on this phone fills only what is missing', async () => {
    const r = await openHome(HALF, GUEST)
    expect(r.patches).toEqual([
      { latitude: 39.7392, longitude: -104.9903, birthTimeUnknown: false },
    ])
    expect(monthAfter(r.account)).toEqual(monthBefore(GUEST))
  })

  it('born at midnight: the account learns that the time is known', async () => {
    const midnight = { ...GUEST, birthTime: '00:00' }
    const r = await openHome({ ...HALF, birthTime: '00:00' }, midnight)
    expect(monthAfter(r.account)).toMatchObject({ birthTime: '00:00', birthTimeUnknown: false })
  })

  it('nothing missing → nothing sent', async () => {
    const r = await openHome(
      { ...HALF, latitude: 39.7392, longitude: -104.9903, birthTimeUnknown: false },
      GUEST
    )
    expect(r.patches).toEqual([])
    expect(r.device).toMatchObject({ latitude: 39.7392, timeZone: 'America/Denver' })
  })

  // 로그인한 채 생일 창에서 도시 없이 저장하면 시간대도 빈 채로 남는다(BirthInfoModal).
  const NO_CITY = {
    ...GUEST,
    birthTime: '00:00',
    birthTimeUnknown: true,
    city: undefined,
    latitude: undefined,
    longitude: undefined,
    timeZone: undefined,
  }
  const SAVED_SIGNED_IN = {
    birthDate: GUEST.birthDate,
    birthTime: null,
    birthTimeUnknown: true,
    gender: GUEST.gender,
  }

  it('saved while signed in, without a city: the account learns the zone, so another phone opens too', async () => {
    const r = await openHome(SAVED_SIGNED_IN, NO_CITY)
    expect(r.patches).toEqual([{ tzId: 'America/Chicago' }])
    expect(monthAfter(r.account)).toEqual(monthBefore(NO_CITY))
  })

  it.each<[string, Record<string, unknown>, Partial<StoredBirthInfo>]>([
    ['the zone is there', { ...SAVED_SIGNED_IN, tzId: 'Asia/Tokyo' }, NO_CITY],
    ['the exact place is there', { ...SAVED_SIGNED_IN, latitude: 1.3, longitude: 103.8 }, NO_CITY],
    ['somebody else on this phone', SAVED_SIGNED_IN, OTHER],
    ['the city differs', { ...SAVED_SIGNED_IN, birthCity: 'Boston' }, NO_CITY],
  ])('%s → no zone is sent', async (_label, row, device) => {
    expect((await openHome(row, device)).patches).toEqual([])
  })
})
