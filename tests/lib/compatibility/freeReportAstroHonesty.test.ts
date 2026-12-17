/**
 * 무료 궁합 — 별자리(점성) 계산이 빠졌을 때 별자리를 약속하지 않는다(FX-04).
 *  - 도입부: 점성 있으면 기존 '사주와 별자리를 나란히' 문구, 없으면 사주만 읽었다고 솔직하게.
 *  - 밴드 섹션: 시너스트리 막대가 없으면 '다섯 갈래 · 별자리' 대신 '세 갈래'(사주).
 */
import { describe, it, expect } from 'vitest'
import { buildFreeCompatNarrative } from '@/lib/compatibility/freeReport/buildNarrative'
import { INTRO_SAJU_ONLY, BANDS_SAJU_ONLY } from '@/lib/compatibility/freeReport/content'
import type { CompatReport } from '@/lib/compatibility/compatReport'

function report(withAstro: boolean): CompatReport {
  return {
    crossVerdict: null,
    band: withAstro
      ? {
          eastern_hap: 40,
          eastern_chung: 40,
          elements_match: 40,
          synastry_harmonic: 60,
          synastry_tension: 0,
        }
      : { eastern_hap: 40, eastern_chung: 40, elements_match: 40 },
    dayMaster: null,
    spouseStars: [],
    pillarRelations: [],
    branchCombos: [],
    elementBalance: null,
    synView: withAstro
      ? ({
          aspects: [],
          overlaysAtoB: [],
          overlaysBtoA: [],
        } as unknown as CompatReport['synView'])
      : null,
  } as unknown as CompatReport
}

const opts = (lang: 'ko' | 'en') => ({ labelA: 'Alex', labelB: 'Sam', lang })

describe('free compat — no star-sign promise without astrology', () => {
  it.each(['en', 'ko'] as const)('%s: Saju-only intro when astrology is missing', (lang) => {
    const v = buildFreeCompatNarrative(report(false), opts(lang))
    expect(v.intro).toBe(INTRO_SAJU_ONLY[lang])
  })

  it('keeps the side-by-side intro when astrology is there', () => {
    const v = buildFreeCompatNarrative(report(true), opts('en'))
    expect(v.intro).not.toBe(INTRO_SAJU_ONLY.en)
    expect(v.intro.toLowerCase()).toMatch(/star|chart|astrolog/)
  })

  it('bands section says three Saju strands when there are no synastry bars', () => {
    const v = buildFreeCompatNarrative(report(false), opts('en'))
    const bands = v.sections.find((s) => s.id === 'bands')
    expect(bands?.title).toBe(BANDS_SAJU_ONLY.title.en)
    expect(bands?.lead).toBe(BANDS_SAJU_ONLY.lead.en)
    expect(bands?.lead).not.toMatch(/astro/i)
    expect(bands?.paragraphs).toHaveLength(3)
  })

  it('bands section keeps the five-strand copy with synastry bars', () => {
    const v = buildFreeCompatNarrative(report(true), opts('en'))
    const bands = v.sections.find((s) => s.id === 'bands')
    expect(bands?.title).toBe('Pull and friction, in five strands')
    expect(bands?.paragraphs).toHaveLength(5)
  })
})
