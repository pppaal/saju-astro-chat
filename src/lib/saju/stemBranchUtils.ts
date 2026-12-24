// src/lib/Saju/stemBranchUtils.ts
// 중복된 천간/지지 헬퍼 함수들을 통합한 유틸리티 모듈

import { STEMS, BRANCHES, CHEONEUL_GWIIN_MAP } from './constants'
import type { FiveElement, YinYang, StemBranchInfo } from './types'
import { STEM_KO_TO_HAN, BRANCH_KO_TO_HAN } from './ganjiKo'

// Map으로 O(1) 조회 - 배열 순회 대신 효율적인 검색
const STEM_MAP = new Map<string, StemBranchInfo>(STEMS.map((s) => [s.name, s]))
const BRANCH_MAP = new Map<string, StemBranchInfo>(BRANCHES.map((b) => [b.name, b]))

// 한글 음 → 한자 (갑 → 甲, 자 → 子) 는 정본 ganjiKo 의 STEM_KO_TO_HAN · BRANCH_KO_TO_HAN.

/**
 * 천간 이름을 표준 한자로 정규화
 * @param stem - 천간 (한자 또는 한글)
 * @returns 정규화된 한자 천간 또는 원본
 */
export function normalizeStem(stem: string): string {
  const s = String(stem ?? '').trim()
  return STEM_KO_TO_HAN[s] ?? s
}

/**
 * 지지 이름을 표준 한자로 정규화
 * @param branch - 지지 (한자 또는 한글)
 * @returns 정규화된 한자 지지 또는 원본
 */
export function normalizeBranch(branch: string): string {
  const b = String(branch ?? '').trim()
  return BRANCH_KO_TO_HAN[b] ?? b
}

/**
 * 천간 정보 조회
 * @param stem - 천간 이름 (한자 또는 한글)
 * @returns StemBranchInfo 또는 undefined
 */
export function getStemInfo(stem: string): StemBranchInfo | undefined {
  return STEM_MAP.get(normalizeStem(stem))
}

/**
 * 지지 정보 조회
 * @param branch - 지지 이름 (한자 또는 한글)
 * @returns StemBranchInfo 또는 undefined
 */
export function getBranchInfo(branch: string): StemBranchInfo | undefined {
  return BRANCH_MAP.get(normalizeBranch(branch))
}

/**
 * 천간의 오행 조회
 * @param stem - 천간 이름
 * @returns 오행 (기본값: '토')
 */
export function getStemElement(stem: string): FiveElement {
  return getStemInfo(stem)?.element ?? '토'
}

/**
 * 지지의 오행 조회
 * @param branch - 지지 이름
 * @returns 오행 (기본값: '토')
 */
export function getBranchElement(branch: string): FiveElement {
  return getBranchInfo(branch)?.element ?? '토'
}

/**
 * 천간의 음양 조회
 * @param stem - 천간 이름
 * @returns 음양 (기본값: '양')
 */
export function getStemYinYang(stem: string): YinYang {
  return getStemInfo(stem)?.yin_yang ?? '양'
}

/**
 * 천을귀인(天乙貴人) 여부 — dayMaster 천간이 target 지지에 대해 천을귀인을
 * 가지는지 판정. saju / unse / destiny-map 의 분석기가 각자 동일한 한 줄
 * 로직을 들고 있던 것을 통합.
 */
export function isCheoneulGwiin(dayMasterStemName: string, targetBranchName: string): boolean {
  return CHEONEUL_GWIIN_MAP[dayMasterStemName]?.includes(targetBranchName) ?? false
}

// ============================================================
// 삼주(三柱) 순회 — 출생시각 미상이면 시주를 건너뛴다
// ============================================================

/**
 * 실제로 있는 기둥만 [위치, 기둥] 쌍으로 (년·월·일[·시] 순).
 * 출생시각 미상이면 time 이 null/생략이라 년·월·일 세 기둥만 돈다 —
 * 정오 앵커 시주를 판정에 섞지 않는 단일 규칙(CONVENTIONS §5, OD-5).
 * 강약·용신·격국·관계·신살 엔진이 같은 헬퍼로 기둥을 순회한다.
 */
export function presentPillars<P>(p: {
  year: P
  month: P
  day: P
  time?: P | null
}): Array<['year' | 'month' | 'day' | 'time', P]> {
  const out: Array<['year' | 'month' | 'day' | 'time', P]> = [
    ['year', p.year],
    ['month', p.month],
    ['day', p.day],
  ]
  if (p.time) out.push(['time', p.time])
  return out
}
