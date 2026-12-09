/**
 * 상담사 시스템 프롬프트 — 한 타임라인 지시와 시간 미상(B4) 규칙 (ko/en 짝).
 *
 * 엔진은 사주·점성 날짜 줄을 출생 시간대 날짜('# 오늘' 줄이 밝힌다) 한 축에 싣기만 한다(H4 — 예전
 * 문구는 '사용자 현지 날짜'라 틀렸다). 교차('언제')는 모델이 날짜로
 * 직접 맞춘다 — 그 지시는 두 소스를 다 볼 때만 실린다. 시간 미상이면 시주·시주 관계·앵글·하우스만
 * 금지이고 일진 행은 유효하다(예전 규칙은 일진까지 막았다).
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'

const TIMELINE_EN =
  "- Saju and astrology dated lines share one timeline (dates in the birth timezone named on # Today). For 'when' questions, line them up by date yourself."
const TIMELINE_KO =
  "- 사주와 점성의 날짜 줄은 같은 타임라인('# 오늘' 줄이 밝힌 출생 시간대의 날짜)이다. '언제' 질문엔 날짜로 직접 맞춰 보라."
const B4_EN =
  '- If [Meta] birthTimeUnknown=true: do not cite hour pillar / hour-based relations / ASC / MC / houses; iljin rows are valid. Offer once to add the hour pillar/ASC if they share a birth time. If birthCityUnknown=true: skip place-dependent claims.'
// KO 프롬프트는 koStructuralLabels 를 거친다([Meta]→[메타], birthTimeUnknown=true→출생시간미상=참).
const B4_KO = '이면 시주·시주 관계·ASC·MC·하우스 인용 금지; 일진 행은 유효.'

describe('destiny counselor prompt — one shared timeline (ko/en)', () => {
  it('both sources: the timeline instruction is present in each language', () => {
    expect(buildDestinyCounselorPrompt('en')).toContain(TIMELINE_EN)
    expect(buildDestinyCounselorPrompt('ko')).toContain(TIMELINE_KO)
  })

  it('single source: no crossing instruction', () => {
    for (const sources of [
      { saju: true, astro: false },
      { saju: false, astro: true },
    ]) {
      expect(buildDestinyCounselorPrompt('en', sources)).not.toContain(TIMELINE_EN)
      expect(buildDestinyCounselorPrompt('ko', sources)).not.toContain(TIMELINE_KO)
    }
  })
})

describe('destiny counselor prompt — birth time unknown masks only hour-dependent facts (B4)', () => {
  it('ko/en pair: iljin rows stay valid', () => {
    const en = buildDestinyCounselorPrompt('en')
    const ko = buildDestinyCounselorPrompt('ko')
    expect(en).toContain(B4_EN)
    expect(ko).toContain(B4_KO)
    expect(en).not.toContain('time pillar / iljin / ASC')
    expect(ko).not.toContain('시주/일진/ASC')
  })

  it('dignity markers are named as essential-dignity terms, not strong/weak', () => {
    const en = buildDestinyCounselorPrompt('en')
    const ko = buildDestinyCounselorPrompt('ko')
    expect(en).toContain('[domicile]/[exaltation]/[detriment]/[fall] = essential dignity terms')
    expect(en).not.toContain('[domicile]=strong')
    // KO 프롬프트는 KO 컨텍스트가 실제로 쓰는 토큰([본궁]/[고양]/[손상]/[추락], (현재))을 가리킨다.
    expect(ko).toContain('[본궁]/[고양]/[손상]/[추락]=본질적 위계 용어')
    expect(ko).toContain('(현재)=지금 흐르는')
    expect(ko).not.toMatch(/\[(domicile|detriment)\]/)
    expect(ko).not.toMatch(/\[(domicile|본궁)\]=강함/)
  })
})
