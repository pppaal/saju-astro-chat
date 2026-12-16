/**
 * 상담사 시스템 프롬프트 — 한 타임라인 지시와 시간 미상(B4) 규칙 (ko/en 짝).
 *
 * 엔진은 사주·점성 날짜 줄을 출생 시간대 날짜('# 오늘' 줄이 밝힌다) 한 축에 싣기만 한다(H4 — 예전
 * 문구는 '사용자 현지 날짜'라 틀렸다). 교차('언제')는 모델이 날짜로 맞춘다 — 사주·점성이 한
 * 타임라인이라는 말은 두 소스를 다 볼 때만 실린다. 시간 미상이면 시주·시주 관계·앵글·하우스만
 * 금지이고 일진 행은 유효하다(예전 규칙은 일진까지 막았다).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'

const TIMELINE_EN =
  'Every dated row, saju and astrology alike, sits on one timeline in the birth time zone named on that line.'
const TIMELINE_KO =
  '날짜 줄은 사주든 점성이든 모두 그 줄에 적힌 출생 시간대 기준의 한 타임라인이에요.'
const B4_EN =
  '- birthTimeUnknown=true: no hour pillar or its relations, rising sign, MC or houses (daily rows still hold); offer once to go deeper with a birth time. birthCityUnknown=true: skip place-dependent claims.'
// KO 프롬프트는 koStructuralLabels 를 거친다(birthTimeUnknown=true → 출생시간미상=참).
const B4_KO = '출생시간미상=참이면 시주와 시주 관계, 상승궁, MC, 하우스는 빼고(일진은 유효)'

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
      // 단일 소스도 날짜 기준(출생 시간대)은 밝힌다.
      expect(buildDestinyCounselorPrompt('en', sources)).toContain(
        'Every dated row uses the birth time zone named on that line.'
      )
      expect(buildDestinyCounselorPrompt('ko', sources)).toContain(
        '날짜 줄은 모두 그 줄에 적힌 출생 시간대 기준이에요.'
      )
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

  it('dignity markers are explained by the data LEGEND, not by the prompt', () => {
    // F+ 프롬프트는 표기 사전을 싣지 않는다 — 위계 표지([domicile] 등)의 뜻은 데이터 LEGEND 가
    // 밝힌다(본질적 위계 = essential dignity, 강/약 아님). 프롬프트가 옛 '강함' 풀이를 되살리지 않는다.
    const en = buildDestinyCounselorPrompt('en')
    const ko = buildDestinyCounselorPrompt('ko')
    expect(en).not.toContain('[domicile]=strong')
    expect(ko).not.toMatch(/\[(domicile|본궁)\]=강함/)
    const legendSrc = readFileSync(
      join(process.cwd(), 'src/lib/destiny/counselorContext.ts'),
      'utf-8'
    )
    expect(legendSrc).toContain('[domicile]/[exaltation]/[detriment]/[fall] = essential dignity')
  })
})
