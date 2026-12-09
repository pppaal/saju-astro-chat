/**
 * 궁합 상담 시스템 프롬프트 — 컨텍스트에 없는 트랜짓을 가리키지 않는다 (B7).
 *
 * 궁합 컨텍스트는 사주 synastry(대운/세운 cross) · 점성 synastry · Composite 만
 * 싣는다 — 1인 개별 타이밍(트랜짓·일진·리턴)은 보내지 않는다(route.ts 주석).
 * 예전 프롬프트는 시기 질문에 "점성 트랜짓을 우선 근거로" 와 "timing(대운/세운/
 * 트랜짓)" 을 지시해, 없는 데이터를 근거로 대거나 지어내게 했다. ko/en 은 같은
 * 블록의 쌍이라 양쪽이 같이 바뀌어야 한다(모듈의 dev guard 가 빈 쪽을 막고,
 * 여기서는 내용 쌍을 확인한다).
 */
import { describe, it, expect } from 'vitest'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'

const SOURCES = [
  { saju: true, astro: true },
  { saju: true, astro: false },
  { saju: false, astro: true },
] as const

describe('compatibility counselor prompt — no transit instruction (B7)', () => {
  it.each(SOURCES)('saju=$saju astro=$astro: EN 은 트랜짓을 근거로 지시하지 않는다', (sources) => {
    const en = buildCompatibilityCounselorPrompt('en', sources)
    expect(en).not.toMatch(/astro transits first/)
    expect(en).not.toMatch(/daeun\/sewoon\/transits/)
    expect(en).not.toMatch(/composite, transits\)/)
    // 남는 transit 언급은 "제공되지 않음" 사실뿐이다.
    const transitLines = en.split('\n').filter((l) => /transit/i.test(l))
    for (const l of transitLines) expect(l).toMatch(/No transit data is provided|NOT provided/)
  })

  it.each(SOURCES)('saju=$saju astro=$astro: KO 도 같은 쌍으로 바뀌었다', (sources) => {
    const ko = buildCompatibilityCounselorPrompt('ko', sources)
    expect(ko).not.toMatch(/점성 트랜짓을/)
    expect(ko).not.toMatch(/대운\/세운\/트랜짓/)
    expect(ko).not.toMatch(/Composite·트랜짓\)/)
    const transitLines = ko.split('\n').filter((l) => l.includes('트랜짓'))
    for (const l of transitLines) expect(l).toMatch(/트랜짓 데이터는 제공되지 않음|제공되지 않았다/)
  })

  it('시기 규칙은 ko/en 양쪽에서 대운/세운 cross 를 근거로 삼고 트랜짓 부재를 밝힌다', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    const ko = buildCompatibilityCounselorPrompt('ko')
    expect(en).toContain(
      'lean on saju synastry [current daeun / annual cross] first. No transit data is provided;'
    )
    expect(en).toContain('timing (daeun/sewoon) + what kind of grain')
    expect(ko).toContain('트랜짓 데이터는 제공되지 않음;')
    expect(ko).toMatch(/timing\(대운\/세운\) 위주/)
  })
})
