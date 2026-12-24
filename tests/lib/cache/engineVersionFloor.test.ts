// tests/lib/cache/engineVersionFloor.test.ts
//
// 엔진 버전 하한 — 子初換日(ST-1·ST-2) 엔진은 SAJU_ENGINE_VERSION 6 · CALENDAR_ENGINE_VERSION 'v19'
// 로 나간다. PR #1704 의 s5 · cv18 은 子 버그가 남은 엔진이고, 프리뷰 배포가 그 키로 Redis·DB 에
// 썼을 수 있다. 그래서 이 값들은 뒤로 갈 수 없다: #1704 가 이 브랜치 위로 리베이스되며 옛 값으로
// 충돌을 풀면 여기서 빨개진다. 다음 엔진 변경은 s7 · 'v20' 이상을 쓴다.
// 캐시 키가 상수를 실제로 접는지도 본다 — 키 문자열에 숫자를 손으로 적으면 bump 가 무효화를 못 한다.

import { describe, expect, it } from 'vitest'
import {
  CALENDAR_ENGINE_VERSION,
  ENGINE_VERSION_TAG,
  HELLENISTIC_CACHE_VERSION,
  NATAL_CHART_CACHE_VERSION,
  SAJU_ENGINE_VERSION,
  TRANSIT_CHART_CACHE_VERSION,
} from '@/lib/cache/engineVersions'
import { CacheKeys } from '@/lib/cache/redis-cache'
import { COMPAT_YEARS_FORMAT_VERSION } from '@/lib/compatibility/compatTimingCache'
import { COUNSELOR_CTX_FORMAT_VERSION } from '@/lib/destiny/counselorContextCache'

describe('engine version floor (engine-only release, 子初換日)', () => {
  it('SAJU_ENGINE_VERSION >= 6', () => {
    expect(SAJU_ENGINE_VERSION).toBeGreaterThanOrEqual(6)
  })

  it("CALENDAR_ENGINE_VERSION >= 'v19'", () => {
    expect(CALENDAR_ENGINE_VERSION).toMatch(/^v\d+$/)
    expect(Number(CALENDAR_ENGINE_VERSION.slice(1))).toBeGreaterThanOrEqual(19)
  })

  // 일식·월식 정점이 출생 tz 민용 날짜로 옮겨 가(캘린더 감사 engine-accuracy-18) 그해 셀의
  // 식 신호 창·peak 가 바뀐다. CalendarBuildCache 에 구워진 옛 셀을 버려야 하므로 v20 이상.
  it("CALENDAR_ENGINE_VERSION >= 'v20' (eclipse local date)", () => {
    expect(Number(CALENDAR_ENGINE_VERSION.slice(1))).toBeGreaterThanOrEqual(20)
  })

  // 셀에 그날 사실(dayFacts)이 붙고 일 등급 보정·층 정리·문구 수정이 구워진다(cal3 cross-v2).
  // 옛 셀에는 dayFacts 가 없어 하루 교차 줄을 못 만들므로 v21 이상.
  it("CALENDAR_ENGINE_VERSION >= 'v21' (day facts + grade fix)", () => {
    expect(Number(CALENDAR_ENGINE_VERSION.slice(1))).toBeGreaterThanOrEqual(21)
  })

  // 시각 미상 본명에 그날 사인을 넘은 행성(signChanges)이 실린다. 옛 NatalContextCache 행에는 없어
  // 정오 사인 하나를 계속 말하므로 v22 이상.
  it("CALENDAR_ENGINE_VERSION >= 'v22' (unknown-time sign changes)", () => {
    expect(Number(CALENDAR_ENGINE_VERSION.slice(1))).toBeGreaterThanOrEqual(22)
  })

  // 1970년 전 역사가 Intl 에 합쳐진 존의 출생 instant 가 바뀐다(pre1970Offsets).
  it('SAJU_ENGINE_VERSION >= 7 (pre-1970 offsets)', () => {
    expect(SAJU_ENGINE_VERSION).toBeGreaterThanOrEqual(7)
  })

  // 상담 daily 블록 끝에 '계산이 고른 때'가 붙는다. 옛 행(v30)에는 없어 상담사가 때를 스스로 고르므로 v31 이상. 느린 구간의 접촉마다 제 기간을 적은 것은 v32 부터다.
  it("COUNSELOR_CTX_FORMAT_VERSION >= 'v32' (picked times, a span per contact)", () => {
    expect(COUNSELOR_CTX_FORMAT_VERSION).toMatch(/^v\d+$/)
    expect(Number(COUNSELOR_CTX_FORMAT_VERSION.slice(1))).toBeGreaterThanOrEqual(32)
  })

  // 궁합의 커플 해마다 블록 끝에도 '계산이 고른 때'가 붙는다. 지금 이름표는 v7 부터다.
  it("COMPAT_YEARS_FORMAT_VERSION >= 'v7' (picked times for two)", () => {
    expect(COMPAT_YEARS_FORMAT_VERSION).toMatch(/^v\d+$/)
    expect(Number(COMPAT_YEARS_FORMAT_VERSION.slice(1))).toBeGreaterThanOrEqual(7)
  })

  it('the other engine caches keep at least the values this release ships', () => {
    expect(NATAL_CHART_CACHE_VERSION).toBeGreaterThanOrEqual(4)
    expect(TRANSIT_CHART_CACHE_VERSION).toBeGreaterThanOrEqual(3)
    expect(HELLENISTIC_CACHE_VERSION).toBeGreaterThanOrEqual(3)
  })

  it('ENGINE_VERSION_TAG folds every engine version', () => {
    expect(ENGINE_VERSION_TAG).toBe(
      `s${SAJU_ENGINE_VERSION}.c${CALENDAR_ENGINE_VERSION}.n${NATAL_CHART_CACHE_VERSION}` +
        `.t${TRANSIT_CHART_CACHE_VERSION}.h${HELLENISTIC_CACHE_VERSION}`
    )
  })

  it('CacheKeys.saju and CacheKeys.natalChart carry the version constants', () => {
    expect(CacheKeys.saju('1990-01-01', '12:00', 'M')).toMatch(
      new RegExp(`^saju:v${SAJU_ENGINE_VERSION}:`)
    )
    expect(CacheKeys.natalChart('1990-01-01', '12:00', 37.57, 126.98, 'Asia/Seoul')).toMatch(
      new RegExp(`^natal:v${NATAL_CHART_CACHE_VERSION}:`)
    )
  })
})
