// src/app/api/compatibility/report/route.ts
//
// 궁합 차트 리포트 — 시너스트리·사주 cross·점수 계산을 서버에서만 수행하고
// 결과(JSON)만 내려준다. 계산 로직을 클라 번들에서 빼서 엣지(IP)를 보호한다.
// 입력(natal/pillars)은 차트 시각화용으로 클라가 이미 들고 있는 *데이터*다.

import { NextRequest } from 'next/server'
import { enabledLocale } from '@/i18n/localeSwitch'
import { buildCompatReport } from '@/lib/compatibility/compatReport'
import type { SajuPillarInput } from '@/lib/compatibility/sajuSynastryFormatter'
import { normalizeGender } from '@/lib/utils/gender'
import {
  withApiMiddleware,
  createAstrologyGuard,
  apiError,
  apiSuccess,
  ErrorCodes,
  type ApiContext,
} from '@/lib/api/middleware'
import { HTTP_STATUS } from '@/lib/constants/http'

type Body = {
  astroA?: unknown
  astroB?: unknown
  pillarsA?: SajuPillarInput[] | null
  pillarsB?: SajuPillarInput[] | null
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /** 출생 도시 미상(좌표 = 타임존 기준점) — 점성 앵글·하우스만 가린다(재감사 CS-2). */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  /** 배우자성 판정용 성별(남=재성이 처, 여=관성이 부). 없으면 판정 불가로 양쪽 다 올림. */
  genderA?: string
  genderB?: string
  lang?: 'ko' | 'en'
}

// 클라가 보낸 pillars 배열을 신뢰 전 정규화 — 각 칸 {stem,branch} 문자열만 취함.
function sanitizePillars(v: unknown): SajuPillarInput[] | null {
  if (!Array.isArray(v)) return null
  const out = v.slice(0, 4).map((p) => {
    const o = (p ?? {}) as Record<string, unknown>
    return { stem: String(o.stem ?? ''), branch: String(o.branch ?? '') }
  })
  // 일주(index 2)에 간지가 있어야 사주측 계산 의미가 있음
  if (out.length < 3 || !out[2].stem || !out[2].branch) return null
  return out
}

// 시너스트리 엔진은 planetsA×planetsB 를 이중 루프(O(n×m))로 도는데, astro 입력엔
// pillars 의 4칸 캡 같은 상한이 없었다. 공개 토큰(번들 노출)만 있으면 수만 개
// planets 를 실은 본문으로 2차식 CPU 를 유발할 수 있다. 실제 차트는 행성 ~14개·
// 하우스 12개라, 넉넉한 상한(행성 40·하우스 24)은 정상 입력을 절대 자르지 않으면서
// n² 를 확실히 묶는다. 다른 필드(ascendant/mc 등)는 그대로 보존한다.
const MAX_ASTRO_PLANETS = 40
const MAX_ASTRO_HOUSES = 24
export function sanitizeAstro(v: unknown): unknown {
  if (!v || typeof v !== 'object') return v ?? null
  const o = v as Record<string, unknown>
  if (!Array.isArray(o.planets) && !Array.isArray(o.houses)) return v
  return {
    ...o,
    ...(Array.isArray(o.planets) ? { planets: o.planets.slice(0, MAX_ASTRO_PLANETS) } : {}),
    ...(Array.isArray(o.houses) ? { houses: o.houses.slice(0, MAX_ASTRO_HOUSES) } : {}),
  }
}

/**
 * 클라가 보낸 성별 문자열 → 배우자성 판정용 'male'|'female'|undefined.
 * normalizeGender SSOT('M'/'Male'/'female' 등 전부 흡수) 통과 후, 배우자성은
 * 남/여 이분(남=재성이 처, 여=관성이 부)만 판정 가능하므로 other·prefer_not 은
 * undefined 로 떨군다(→ 재성·관성 모두 올려 한쪽으로 단정하지 않음).
 */
function toSpouseGender(v: unknown): 'male' | 'female' | undefined {
  const g = normalizeGender(typeof v === 'string' ? v : undefined)
  return g === 'male' || g === 'female' ? g : undefined
}

export const POST = withApiMiddleware(async (req: NextRequest, _context: ApiContext) => {
  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return apiError(ErrorCodes.VALIDATION_ERROR, 'Invalid JSON body')
  }

  const report = buildCompatReport({
    astroA: sanitizeAstro(body.astroA ?? null),
    astroB: sanitizeAstro(body.astroB ?? null),
    pillarsA: sanitizePillars(body.pillarsA),
    pillarsB: sanitizePillars(body.pillarsB),
    timeUnknownA: body.timeUnknownA === true,
    timeUnknownB: body.timeUnknownB === true,
    cityUnknownA: body.cityUnknownA === true,
    cityUnknownB: body.cityUnknownB === true,
    // 신뢰 경계 — 클라 문자열을 SSOT 정규화기에 통과시켜 male/female 만 취한다
    // (other·prefer_not·미입력은 undefined → 배우자성 판정 불가로 양쪽 다 올림).
    genderA: toSpouseGender(body.genderA),
    genderB: toSpouseGender(body.genderB),
    // 로케일 스위치 — 영어 전용(KO_ENABLED=false) 중엔 'ko' 를 보내도 'en'.
    lang: enabledLocale(body.lang, 'ko'),
  })

  return apiSuccess(report, { status: HTTP_STATUS.OK })
}, createAstrologyGuard())
