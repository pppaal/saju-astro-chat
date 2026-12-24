//src/lib/astrology/index.ts

// 서버 전용 입구. 클라이언트에서 직접 import 금지.

// ======================================================
// 🌞 Natal (기본 차트 / 하위 호환 API)
// ======================================================
export { calculateNatalChart, toChart } from './foundation/astrologyService'

// ======================================================
// 🪐 Transit / Aspects / Houses (기초 확장 API)
// ======================================================
export { calculateTransitChart } from './foundation/transit'

export { findAspects, findNatalAspects } from './foundation/aspects'

// ======================================================
// 📘 공통 타입 (기초 구조)
// ======================================================
export type {
  AspectRules, // 위상 규칙
  ChartMeta, // 메타 정보 구조
} from './foundation/types'

// ======================================================
// 🧠 Advanced (테마 / 옵션 / 강화 위상 / 엔진 메타)
// ======================================================
export { resolveOptions } from './advanced/options'

export { findAspectsPlus, findNatalAspectsPlus } from './advanced/aspectsPlus'

export { buildEngineMeta } from './advanced/meta'

// ======================================================
// 🔄 Progressions (Secondary Progressions, Solar Arc)
// ======================================================
export {
  calculateSecondaryProgressions,
  calculateSolarArcDirections,
  getProgressedMoonPhase,
  getProgressionSummary,
} from './foundation/progressions'

// ======================================================
// 🎂 Returns (Solar Return, Lunar Return)
// ======================================================
export {
  calculateSolarReturn,
  calculateLunarReturn,
  getSolarReturnSummary,
  getLunarReturnSummary,
} from './foundation/returns'

// ======================================================
// ⭐ Fixed Stars (항성)
// ======================================================
export { findFixedStarConjunctions, getAllFixedStars } from './foundation/fixedStars'

// ======================================================
// 🌑 Eclipses (이클립스)
// ======================================================
export {
  findEclipseImpact,
  getUpcomingEclipses,
  checkEclipseSensitivity,
} from './foundation/eclipses'
