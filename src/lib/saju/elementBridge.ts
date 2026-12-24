// Bridge between Saju 오행 and Astrology 4-element vocabularies.
// Pure data, no logic. Logic lives in normalizer/rule predicates.

import { ELEMENT_KO_TO_KEY } from './constants'

export type SajuElement = 'wood' | 'fire' | 'earth' | 'metal' | 'water'
export type AstroElement = 'fire' | 'earth' | 'air' | 'water'

// 오행(한글) ↔ saju element key — 정본 파생 표(saju/constants ELEMENT_KO_TO_KEY, D8).
// constants 는 이 파일에서 타입만 가져오므로 런타임 순환이 없다.
export const KO_TO_SAJU_ELEMENT: Record<string, SajuElement> = ELEMENT_KO_TO_KEY

// 오행 상생: A → B (A가 B를 생함)
export const GENERATES: Record<SajuElement, SajuElement> = {
  wood: 'fire',
  fire: 'earth',
  earth: 'metal',
  metal: 'water',
  water: 'wood',
}

// 오행 상극: A → B (A가 B를 극함)
export const CONTROLS: Record<SajuElement, SajuElement> = {
  wood: 'earth',
  earth: 'water',
  water: 'fire',
  fire: 'metal',
  metal: 'wood',
}

// 점성 사인 → 4원소
export const SIGN_TO_ASTRO_ELEMENT: Record<string, AstroElement> = {
  Aries: 'fire',
  Leo: 'fire',
  Sagittarius: 'fire',
  Taurus: 'earth',
  Virgo: 'earth',
  Capricorn: 'earth',
  Gemini: 'air',
  Libra: 'air',
  Aquarius: 'air',
  Cancer: 'water',
  Scorpio: 'water',
  Pisces: 'water',
  // Korean variants used in the codebase
  양자리: 'fire',
  사자자리: 'fire',
  사수자리: 'fire',
  황소자리: 'earth',
  처녀자리: 'earth',
  염소자리: 'earth',
  쌍둥이자리: 'air',
  천칭자리: 'air',
  물병자리: 'air',
  게자리: 'water',
  전갈자리: 'water',
  물고기자리: 'water',
}
