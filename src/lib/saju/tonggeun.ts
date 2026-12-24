// src/lib/Saju/tonggeun.ts
// 통근(通根)·득령(得令) 계산 모듈
// 일간 및 오행의 실제 힘을 정밀하게 계산

import { FiveElement, SajuPillarsInput, MaybeTimeless } from './types'
import { JIJANGGAN, BRANCH_ELEMENT_KO } from './constants' // 월지 → 오행: 정본 파생 표(D8)
import { getStemElement } from './stemBranchUtils'
import { JIJANGGAN_WEIGHTS } from './strengthScore'

// Re-export for backward compatibility
export type { SajuPillarsInput }

/**
 * 통근 결과
 */
export interface TonggeunResult {
  stem: string
  roots: Array<{
    branch: string
    pillar: 'year' | 'month' | 'day' | 'time'
    hiddenStem: string
    type: '정기' | '중기' | '여기'
    strength: number // 0-100
  }>
  totalStrength: number // 통근력 총합
  hasRoot: boolean // 통근 여부
}

/**
 * 득령 결과
 */
export interface DeukryeongResult {
  daymaster: string
  monthBranch: string
  status: '득령' | '실령' | '평령'
  strength: number // 득령 강도 (-100 ~ 100)
  description: string
}

// ============ 통근 계산 ============

/**
 * 지장간 강도 — 정기 > 중기 > 여기.
 * CONVENTIONS §6 의 통근 행(strengthScore.JIJANGGAN_WEIGHTS 0.60/0.25/0.15)을
 * 정기 = 100 으로 정규화해 쓴다(정기 100 · 중기 42 · 여기 25) — 통근력 0~200 스케일과
 * 그 임계(100 단단 / 50 뚜렷)는 그대로. 예전 100/60/30 은 §6 이 금지한 *제3의
 * 가중치*였다(엔진 감사 F8).
 */
const JIJANGGAN_STRENGTH: Record<string, number> = Object.fromEntries(
  Object.entries(JIJANGGAN_WEIGHTS).map(([k, w]) => [
    k,
    Math.round((100 * w) / JIJANGGAN_WEIGHTS.정기),
  ])
)

/**
 * 기둥별 통근 강도 가중치
 * 일지 > 월지 > 시지 > 년지
 */
const PILLAR_WEIGHT: Record<string, number> = {
  day: 1.0, // 일지: 100%
  month: 0.8, // 월지: 80%
  time: 0.6, // 시지: 60%
  year: 0.4, // 년지: 40%
}

/**
 * 천간의 통근 여부 및 강도 계산. 시주가 null/생략이면(출생시각 미상) 년·월·일 지지만 본다 —
 * 통근력은 뿌리의 *존재* 합이라 모르는 시지 몫을 다른 기둥에 재분배하지 않는다.
 */
export function calculateTonggeun(
  stem: string,
  pillars: MaybeTimeless<SajuPillarsInput>
): TonggeunResult {
  const roots: TonggeunResult['roots'] = []
  let totalStrength = 0

  const pillarEntries: Array<{ key: 'year' | 'month' | 'day' | 'time'; branch: string }> = [
    { key: 'year', branch: pillars.year.branch },
    { key: 'month', branch: pillars.month.branch },
    { key: 'day', branch: pillars.day.branch },
  ]
  if (pillars.time) pillarEntries.push({ key: 'time', branch: pillars.time.branch })

  for (const { key, branch } of pillarEntries) {
    const jijanggan = JIJANGGAN[branch]
    if (!jijanggan) {
      continue
    }

    for (const [type, hiddenStem] of Object.entries(jijanggan)) {
      if (hiddenStem === stem) {
        // 같은 천간이 지장간에 있으면 통근
        const baseStrength = JIJANGGAN_STRENGTH[type] || 0
        const weight = PILLAR_WEIGHT[key] || 0.5
        const strength = Math.round(baseStrength * weight)

        roots.push({
          branch,
          pillar: key,
          hiddenStem,
          type: type as '정기' | '중기' | '여기',
          strength,
        })
        totalStrength += strength
      } else {
        // 같은 오행이면 부분 통근 (동기통근)
        const stemElement = getStemElement(stem)
        const hiddenElement = getStemElement(hiddenStem)
        if (stemElement === hiddenElement) {
          const baseStrength = (JIJANGGAN_STRENGTH[type] || 0) * 0.5 // 50% 감소
          const weight = PILLAR_WEIGHT[key] || 0.5
          const strength = Math.round(baseStrength * weight)

          roots.push({
            branch,
            pillar: key,
            hiddenStem,
            type: type as '정기' | '중기' | '여기',
            strength,
          })
          totalStrength += strength
        }
      }
    }
  }

  return {
    stem,
    roots,
    totalStrength: Math.min(totalStrength, 200), // 최대 200
    hasRoot: roots.length > 0,
  }
}

// ============ 득령 계산 ============

/**
 * 왕상휴수사 계산 — 當令者旺 · 令生者相 · 生令者休 · 剋令者囚 · 令剋者死
 * 旺(100): 월령이 같은 오행
 * 相(80): 월령이 나를 생함
 * 休(0): 내가 월령을 생함
 * 囚(-50): 내가 월령을 극함 (剋令者囚 — 예: 甲 辰월)
 * 死(-80): 월령이 나를 극함 (令剋者死 — 예: 甲 申월)
 * 예전 표는 囚/死 를 다섯 행 모두 뒤바꿔 甲 申월을 '수령'(-50)으로 냈다
 * (엔진 감사 SD-16). strengthScore.deukryeongScore 의 순서(극출 5 > 극입 0)와 같다.
 */
export function calculateDeukryeong(daymaster: string, monthBranch: string): DeukryeongResult {
  const daymasterElement = getStemElement(daymaster)
  const monthElement = BRANCH_ELEMENT_KO[monthBranch] || '토'

  // 오행 관계 매핑
  const relations: Record<
    FiveElement,
    Record<FiveElement, { status: '득령' | '실령' | '평령'; strength: number; desc: string }>
  > = {
    목: {
      목: { status: '득령', strength: 100, desc: '목왕절, 득령' },
      수: { status: '득령', strength: 80, desc: '수생목, 상령' },
      화: { status: '평령', strength: 0, desc: '목생화, 휴령' },
      금: { status: '실령', strength: -80, desc: '금극목, 사령' },
      토: { status: '실령', strength: -50, desc: '목극토, 수령' },
    },
    화: {
      화: { status: '득령', strength: 100, desc: '화왕절, 득령' },
      목: { status: '득령', strength: 80, desc: '목생화, 상령' },
      토: { status: '평령', strength: 0, desc: '화생토, 휴령' },
      수: { status: '실령', strength: -80, desc: '수극화, 사령' },
      금: { status: '실령', strength: -50, desc: '화극금, 수령' },
    },
    토: {
      토: { status: '득령', strength: 100, desc: '토왕절, 득령' },
      화: { status: '득령', strength: 80, desc: '화생토, 상령' },
      금: { status: '평령', strength: 0, desc: '토생금, 휴령' },
      목: { status: '실령', strength: -80, desc: '목극토, 사령' },
      수: { status: '실령', strength: -50, desc: '토극수, 수령' },
    },
    금: {
      금: { status: '득령', strength: 100, desc: '금왕절, 득령' },
      토: { status: '득령', strength: 80, desc: '토생금, 상령' },
      수: { status: '평령', strength: 0, desc: '금생수, 휴령' },
      화: { status: '실령', strength: -80, desc: '화극금, 사령' },
      목: { status: '실령', strength: -50, desc: '금극목, 수령' },
    },
    수: {
      수: { status: '득령', strength: 100, desc: '수왕절, 득령' },
      금: { status: '득령', strength: 80, desc: '금생수, 상령' },
      목: { status: '평령', strength: 0, desc: '수생목, 휴령' },
      토: { status: '실령', strength: -80, desc: '토극수, 사령' },
      화: { status: '실령', strength: -50, desc: '수극화, 수령' },
    },
  }

  const result = relations[daymasterElement]?.[monthElement] || {
    status: '평령' as const,
    strength: 0,
    desc: '판정 불가',
  }

  return {
    daymaster,
    monthBranch,
    status: result.status,
    strength: result.strength,
    description: result.desc,
  }
}

// ============ 종합 세력 분석 — 삭제됨 ============
//
// 옛 analyzeStrength / calculateElementStrengths 는 *두 번째 강약 알고리즘*이었다:
// 통근/5 + 득령×0.3 + 오행 세력비(천간 10·지지 15·지장간 10/5/3 — CONVENTIONS §6 이
// 금지한 제4의 가중치)로 −100..100 점수를 만들고 >50/>20/>−20/>−50 으로 5단계 라벨을
// 붙였다. 강약 SSOT(computeStrengthScore → strengthBandOf, CONVENTIONS §10·§11)와 3분류로
// 약 22% 차트에서 갈렸고, 시주가 없으면 throw 했다. 프로덕션 호출자가 없어 2026-11 에
// 지웠다(재감사 SDR-07). 일간 강약은 strengthScore.ts 하나만 쓴다.
