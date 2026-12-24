/**
 * 신년 리포트 입력 — 요청 스키마(zod)와 정규화(순수 함수, 시계 없음).
 *
 * 같은 사람의 같은 출생 입력이면 같은 inputHash 가 나와야 "이미 산 리포트는 다시 과금하지 않는다"
 * 가 성립한다. 그래서 해시 전에 표기 차이를 없앤다: 시각은 24시간 'HH:MM'(AM/PM 흡수), 시간 미상은
 * birthTimeAnchor SSOT(tri-state), 좌표는 소수 4자리(약 11m), 성별은 male/female/other, 출생 tz 는
 * 상담사와 같은 resolver. 보는 사람의 tz(datesTz)는 날짜 표기일 뿐 출생 입력이 아니라 해시에 넣지
 * 않는다 — 여행 중 다시 눌러도 같은 리포트를 돌려준다(그 리포트는 처음 tz 의 날짜로 쓰여 있다).
 *
 * birthSnapshot 은 다시 보여주기·다시 계산에 필요한 값만 담는다 — 이름·도시 이름·이메일 없음.
 */
import { createHash } from 'node:crypto'
import { z } from 'zod'
import {
  dateSchema,
  latitudeSchema,
  longitudeSchema,
  timeSchema,
  timezoneSchema,
} from '@/lib/api/zodValidation'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { parseHourMinute } from '@/lib/saju/timeParse'
import { resolveBirthTimezone } from '@/lib/datetime/resolveTimezone'
import { isValidTimezone } from '@/lib/datetime/timezone'
import { resolveUserTz } from '@/lib/destiny/counselorRequest'
import { normalizeGender } from '@/lib/utils/gender'
import { ANSWERS } from '../twoReports/stored'
import type { YearReportInput } from './facts'

const blankToUndef = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v)

/** 출생 입력 — 계산에 쓰는 필드만, 모르는 필드는 거절(strict). */
export const yearReportBirthSchema = z
  .object({
    birthDate: dateSchema,
    birthTime: z.preprocess(blankToUndef, timeSchema.optional()),
    birthTimeUnknown: z.boolean().optional(),
    gender: z.preprocess(
      blankToUndef,
      z.enum(['male', 'female', 'other', 'prefer_not']).optional()
    ),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    timezone: z.preprocess(blankToUndef, timezoneSchema.optional()),
    birthCityUnknown: z.boolean().optional(),
  })
  .strict()

/**
 * POST /api/year-report 본문. userTimezone 은 보는 사람 기기 tz — 브라우저가 모르는 값
 * ('Etc/Unknown' 등)을 보내도 422 로 막지 않고 버린다(상담사 H7 과 같은 정책).
 */
export const yearReportRequestSchema = z
  .object({
    birth: yearReportBirthSchema,
    userTimezone: z.preprocess(
      (v) => (typeof v === 'string' && isValidTimezone(v) ? v : undefined),
      z.string().max(64).optional()
    ),
  })
  .strict()

export type YearReportRequest = z.infer<typeof yearReportRequestSchema>

/**
 * 새 리포트(TWO_REPORTS)의 본문 — 사기 전 질문의 답이 하나 더 있다. 답은 어느 글이 먼저 열리는지만
 * 정한다(두 글 모두 저장된다). 그래서 inputHash 에 넣지 않는다: 답을 바꿔도 같은 리포트다.
 */
export const yearlyRequestSchema = yearReportRequestSchema.extend({
  answer: z.enum(ANSWERS).optional(),
})
export type YearlyRequest = z.infer<typeof yearlyRequestSchema>

export type YearReportBirthBody = z.infer<typeof yearReportBirthSchema>

/** DB(YearReport.birthSnapshot)에 남기는 출생 값 — 다시 보여주기·계산에 필요한 것만. */
export interface YearReportBirthSnapshot {
  v: 1
  birthDate: string
  /** 'HH:MM'(24시간). 시간 미상이면 null. */
  birthTime: string | null
  timeUnknown: boolean
  gender: 'male' | 'female' | 'other'
  /** 소수 4자리. 출생지 미상이면 null. */
  latitude: number | null
  longitude: number | null
  /** 출생 IANA tz(해석된 값). */
  birthTz: string
  cityUnknown: boolean
  /** 리포트 날짜의 tz(보는 사람). 해시에는 안 들어간다. */
  datesTz: string
}

export interface NormalizedYearReportInput {
  snapshot: YearReportBirthSnapshot
  /** sha256 hex — 대상 연도 + 정규화한 출생 입력. */
  inputHash: string
  /** buildYearReportFacts 입력. */
  factsInput: YearReportInput
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const round4 = (x: number) => Math.round(x * 10_000) / 10_000

/** 'h:mm PM' · ' 7:05 ' → '19:05'. */
export function normalizeClock(t: string): string {
  const { h, m } = parseHourMinute(t)
  return `${pad2(h)}:${pad2(m)}`
}

/** 출생 입력 해시 — 같은 사람·같은 해면 표기가 달라도 같은 값. */
export function yearReportInputHash(
  s: Omit<YearReportBirthSnapshot, 'datesTz' | 'v'>,
  targetYear: number
): string {
  const material = JSON.stringify([
    'year-report:v1',
    targetYear,
    s.birthDate,
    s.birthTime,
    s.timeUnknown,
    s.gender,
    s.latitude,
    s.longitude,
    s.birthTz,
    s.cityUnknown,
  ])
  return createHash('sha256').update(material).digest('hex')
}

/** 요청 본문 → 스냅샷·해시·사실 빌더 입력. 순수(시계 없음). */
export function normalizeYearReportInput(
  birth: YearReportBirthBody,
  userTimezone: string | undefined,
  targetYear: number
): NormalizedYearReportInput {
  const anchor = resolveBirthTimeAnchor(birth.birthTime ?? '', birth.birthTimeUnknown)
  const timeUnknown = anchor.timeUnknown
  const birthTime = timeUnknown ? null : normalizeClock(anchor.time)
  const hasCoords =
    birth.birthCityUnknown !== true &&
    typeof birth.latitude === 'number' &&
    typeof birth.longitude === 'number'
  const latitude = hasCoords ? round4(birth.latitude as number) : null
  const longitude = hasCoords ? round4(birth.longitude as number) : null
  const cityUnknown = !hasCoords
  const birthTz = resolveBirthTimezone(
    {
      timezone: birth.timezone,
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
    },
    { context: 'yearReport' }
  )
  const g = normalizeGender(birth.gender ?? undefined)
  const gender: YearReportBirthSnapshot['gender'] =
    g === 'female' ? 'female' : g === 'male' ? 'male' : 'other'
  const datesTz = resolveUserTz({
    userTimezone,
    timezone: birthTz,
    latitude: latitude ?? undefined,
    longitude: longitude ?? undefined,
    birthCityUnknown: cityUnknown,
  })

  const base = {
    birthDate: birth.birthDate,
    birthTime,
    timeUnknown,
    gender,
    latitude,
    longitude,
    birthTz,
    cityUnknown,
  }
  return {
    snapshot: { v: 1, ...base, datesTz },
    inputHash: yearReportInputHash(base, targetYear),
    factsInput: snapshotToFactsInput({ v: 1, ...base, datesTz }),
  }
}

/** 저장된 스냅샷 → 사실 빌더 입력(다시 계산할 때도 같은 규칙). */
export function snapshotToFactsInput(s: YearReportBirthSnapshot): YearReportInput {
  return {
    birthDate: s.birthDate,
    birthTime: s.birthTime ?? undefined,
    birthTimeUnknown: s.timeUnknown,
    gender: s.gender,
    latitude: s.latitude ?? undefined,
    longitude: s.longitude ?? undefined,
    timezone: s.birthTz,
    birthCityUnknown: s.cityUnknown,
    userTimezone: s.datesTz,
  }
}

/** DB Json → 스냅샷(모양이 다르면 null). */
export function parseBirthSnapshot(raw: unknown): YearReportBirthSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.birthDate !== 'string' || typeof r.birthTz !== 'string') return null
  return {
    v: 1,
    birthDate: r.birthDate,
    birthTime: typeof r.birthTime === 'string' ? r.birthTime : null,
    timeUnknown: r.timeUnknown === true,
    gender: r.gender === 'female' ? 'female' : r.gender === 'male' ? 'male' : 'other',
    latitude: typeof r.latitude === 'number' ? r.latitude : null,
    longitude: typeof r.longitude === 'number' ? r.longitude : null,
    birthTz: r.birthTz,
    cityUnknown: r.cityUnknown === true,
    datesTz: typeof r.datesTz === 'string' ? r.datesTz : r.birthTz,
  }
}
