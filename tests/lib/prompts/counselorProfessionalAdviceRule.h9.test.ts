/**
 * H9 (live hotfix) — topic words (investment, doctor, therapy, …) no longer refuse a turn, so both
 * counselor system prompts carry one short ko/en rule: no specific medical, legal or investment
 * advice (no diagnoses, prescriptions or buy/sell picks), frame those topics as timing and
 * tendencies, suggest a qualified professional when relevant.
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'

const SOURCES = [
  { saju: true, astro: true },
  { saju: true, astro: false },
  { saju: false, astro: true },
] as const

// Review follow-up: H9 also stopped refusing gambling words (casino, betting, poker, …). Owner-decision
// choice recorded on H9: no keyword block; both prompts instead carry a no-gambling-picks rule (ko/en).
const GAMBLING_EN =
  'No gambling, lottery or betting picks or encouragement — don\'t answer gambling as a luck forecast (no numbers, no "lucky night to win").'
// Both prompts (destiny and the rich compatibility prompt) word the rule in their care block; EN keeps
// the sentence verbatim, KO is in the prompts' 해요체.
const DESTINY_GAMBLING_EN = GAMBLING_EN
const DESTINY_GAMBLING_KO =
  "도박·복권·베팅은 운으로 점치거나 권하지 않아요(번호, 종목, '따는 날' 없이)."

describe('counselor system prompts — no gambling/lottery/betting picks (H9 follow-up)', () => {
  it.each(SOURCES)('destiny saju=$saju astro=$astro: EN + KO', (sources) => {
    expect(buildDestinyCounselorPrompt('en', sources)).toContain(DESTINY_GAMBLING_EN)
    expect(buildDestinyCounselorPrompt('ko', sources)).toContain(DESTINY_GAMBLING_KO)
  })

  // 궁합 풍부한 풀이판도 운명 상담사와 같은 돌봄 문장(EN 그대로, KO 해요체)을 쓴다.
  it.each(SOURCES)('compatibility saju=$saju astro=$astro: EN + KO', (sources) => {
    expect(buildCompatibilityCounselorPrompt('en', sources)).toContain(DESTINY_GAMBLING_EN)
    expect(buildCompatibilityCounselorPrompt('ko', sources)).toContain(DESTINY_GAMBLING_KO)
  })
})

describe('counselor system prompts — no specific medical/legal/investment advice rule (H9)', () => {
  it.each(SOURCES)('destiny saju=$saju astro=$astro: EN + KO', (sources) => {
    const en = buildDestinyCounselorPrompt('en', sources)
    expect(en).toContain('no diagnoses, prescriptions or buy/sell picks')
    expect(en).toContain('suggest a qualified professional when relevant')
    expect(en).toMatch(/Health, legal and money questions get the tendency and the timing only/)
    const ko = buildDestinyCounselorPrompt('ko', sources)
    expect(ko).toContain('진단·처방·매수/매도 종목 같은 구체 조언과 법적 판단은 하지 않아요')
    expect(ko).toContain('전문가 상담을 권해요')
  })

  it.each(SOURCES)('compatibility saju=$saju astro=$astro: EN + KO', (sources) => {
    const en = buildCompatibilityCounselorPrompt('en', sources)
    expect(en).toContain('no diagnoses, prescriptions or buy/sell picks')
    expect(en).toContain('suggest a qualified professional when relevant')
    expect(en).toMatch(/Health, legal and money questions get the tendency and the timing only/)
    const ko = buildCompatibilityCounselorPrompt('ko', sources)
    expect(ko).toContain('진단·처방·매수/매도 종목 같은 구체 조언과 법적 판단은 하지 않아요')
    expect(ko).toContain('전문가 상담을 권해요')
  })
})
