/**
 * 오행 이름 정본 — 한글 '목' · 영문 라벨 'Wood' · 소문자 키 'wood' (클라이언트 안전).
 *
 * saju/constants 가 이 표들을 그대로 재export 한다 — 서버 모듈은 지금처럼 constants 에서
 * 가져오면 된다. 클라이언트 번들에 실리는 모듈은 여기서 직접 읽는다: constants 를 import 하면
 * 모듈 최상위 표(지장간 · 합충형해)까지 함께 실려 번들이 커진다(viralArchetype 주석, E17 측정 ≈4KB).
 * 이 파일은 런타임 import 가 없다.
 *
 * 정합 잠금: tests/lib/saju/tableSsot.consistency.test.ts.
 */
import type { FiveElement } from './types'
import type { SajuElement } from './elementBridge'

/** 오행 한글 → 영문 라벨 ('목' → 'Wood'). 오행 영문 표기의 정본. */
export const ELEMENT_KO_TO_EN: Record<string, string> = {
  목: 'Wood',
  화: 'Fire',
  토: 'Earth',
  금: 'Metal',
  수: 'Water',
}

/** 오행 한글 → 소문자 키 ('목' → 'wood'). 정본 ELEMENT_KO_TO_EN 의 소문자 표기. */
export const ELEMENT_KO_TO_KEY = Object.fromEntries(
  Object.entries(ELEMENT_KO_TO_EN).map(([ko, en]) => [ko, en.toLowerCase()])
) as Record<FiveElement, SajuElement>

/** 오행 소문자 키 → 영문 라벨 ('wood' → 'Wood'). */
export const ELEMENT_KEY_TO_EN = Object.fromEntries(
  Object.values(ELEMENT_KO_TO_EN).map((en) => [en.toLowerCase(), en])
) as Record<SajuElement, string>
