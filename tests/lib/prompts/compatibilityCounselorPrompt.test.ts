/**
 * 궁합 상담 시스템 프롬프트 — 시기 규칙은 컨텍스트가 실제로 싣는 == Timing == 블록을 설명한다.
 *
 * B7(이전): 궁합 컨텍스트에 트랜짓이 없던 시절엔 "트랜짓 데이터는 제공되지 않음"을 밝혀 없는
 * 데이터를 지어내지 않게 했다. LEAN+(C1~C7): 이제 cachedUserContext 맨 끝에 한 시계 기준
 * == Timing == 블록(각자 대운·세운·월운·향후 월운·일월식·느린 트랜짓)이 실린다 — 그러니 프롬프트도
 * "제공되지 않음" 대신 그 블록을 설명해야 하고, 보내지 않는 데이터(일진·리턴·세운 cross 의
 * '(this year: …)' 풀이)를 가리키면 안 된다. ko/en 은 같은 블록의 쌍이라 함께 바뀐다(모듈의
 * dev guard 가 빈 쪽을 막고, 여기서는 내용 쌍을 확인한다). 컨텍스트와의 라벨 대응은
 * tests/lib/compatibility/compatCounselorContext.real.node.test.ts 가 실제 P1 컨텍스트로 잠근다.
 */
import { describe, it, expect } from 'vitest'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'

const SOURCES = [
  { saju: true, astro: true },
  { saju: true, astro: false },
  { saju: false, astro: true },
] as const

describe('compatibility counselor prompt — timing rule describes == Timing == (LEAN+)', () => {
  it.each(SOURCES)('saju=$saju astro=$astro: EN no longer says transits are absent', (sources) => {
    const en = buildCompatibilityCounselorPrompt('en', sources)
    expect(en).not.toMatch(/No transit data is provided/)
    expect(en).not.toMatch(/astro transits first/)
    expect(en).not.toMatch(/current daeun \/ annual cross/)
    expect(en).not.toMatch(/\(this year:/)
    expect(en).toContain('use == Timing ==')
  })

  it.each(SOURCES)('saju=$saju astro=$astro: KO is the same pair', (sources) => {
    const ko = buildCompatibilityCounselorPrompt('ko', sources)
    expect(ko).not.toMatch(/트랜짓 데이터는 제공되지 않음/)
    expect(ko).not.toMatch(/점성 트랜짓을/)
    expect(ko).not.toMatch(/\(올해:/)
    expect(ko).toContain('== 시기 == 블록으로 답한다')
  })

  it('timing rule names every Timing row family in both languages', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    const ko = buildCompatibilityCounselorPrompt('ko')
    for (const s of [
      'daeun with start dates and the next daeun',
      'months ahead',
      'slow transits',
      'station dates',
      'eclipses',
      'eclipse@H',
      'one clock',
    ]) {
      expect(en, s).toContain(s)
    }
    for (const s of [
      '대운(시작일·다음 대운)',
      '향후 월운',
      '느린 트랜짓',
      '정지 날짜',
      '일·월식',
      '식점 H',
      '시계 하나',
    ]) {
      expect(ko, s).toContain(s)
    }
    // 의도 (b) 시기 frame 도 같은 행을 가리킨다.
    expect(en).toContain('timing (daeun / annual / month rows, transits, eclipses)')
    expect(ko).toContain('시기(대운·세운·월운 줄, 트랜짓, 일·월식)')
  })

  it('[Meta] rule: ~ ranges and the day-pillar alternative, no daily-pillar (iljin) instruction', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(en).toContain('values marked ~ vary over the birth day')
    expect(en).toContain("'day pillar X (Y if born HH:MM or later)'")
    expect(ko).toContain('~ 표시 값은 출생일 하루 동안 변하는 값')
    expect(ko).toContain("'일주 X (HH:MM 이후 출생이면 Y)'")
    expect(en).not.toMatch(/\biljin\b/i)
    expect(ko).not.toMatch(/일진/)
  })
  it('timing rule + intent frame (b) name only the rows the selected sources send', () => {
    const timingLine = (t: string, head: string) =>
      t.split('\n').find((l) => l.startsWith(head)) ?? ''
    const enSaju = buildCompatibilityCounselorPrompt('en', { saju: true, astro: false })
    const enAstro = buildCompatibilityCounselorPrompt('en', { saju: false, astro: true })
    const koSaju = buildCompatibilityCounselorPrompt('ko', { saju: true, astro: false })
    const koAstro = buildCompatibilityCounselorPrompt('ko', { saju: false, astro: true })
    const ruleEnSaju = timingLine(enSaju, '- For *timing* questions')
    const ruleEnAstro = timingLine(enAstro, '- For *timing* questions')
    const ruleKoSaju = timingLine(koSaju, '- *시기/타이밍* 질문')
    const ruleKoAstro = timingLine(koAstro, '- *시기/타이밍* 질문')
    for (const r of [ruleEnSaju, ruleEnAstro, ruleKoSaju, ruleKoAstro]) expect(r).not.toBe('')
    // saju-only: no transits / stations / eclipses (not sent).
    expect(ruleEnSaju).toContain('daeun')
    expect(ruleEnSaju).not.toMatch(/transit|station|eclipse/)
    expect(ruleKoSaju).not.toMatch(/트랜짓|정지|일·월식/)
    expect(enSaju).toContain('timing (daeun / annual / month / months-ahead rows)')
    expect(koSaju).toContain('시기(대운·세운·월운·향후 월운 줄)')
    // astro-only: no daeun / annual / monthly rows (not sent).
    expect(ruleEnAstro).toContain('slow transits')
    expect(ruleEnAstro).not.toMatch(/daeun|annual|monthly|months ahead/)
    expect(ruleKoAstro).not.toMatch(/대운|세운|월운/)
    expect(enAstro).toContain('timing (transit / station / eclipse rows)')
    expect(koAstro).toContain('시기(트랜짓·정지·일·월식 줄)')
  })
})
