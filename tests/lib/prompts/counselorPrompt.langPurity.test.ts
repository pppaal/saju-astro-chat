/**
 * Language-purity guard for the counselor SYSTEM prompts. The EN prompt's
 * instructions must not contain Hangul, and must reference the same English
 * data labels the EN context emits (e.g. == Participants ==, [conjunction],
 * daeun) — otherwise the model is told to look for Korean section names that
 * the English data no longer uses. Hanja (甲乙, 辛) is universal saju notation.
 */
import { describe, it, expect } from 'vitest'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'

const HANGUL = /[가-힣]/
const hangulLines = (s: string) =>
  s
    .split('\n')
    .filter((l) => HANGUL.test(l))
    .map((l) => l.trim())

describe('counselor system prompt language purity', () => {
  it('EN destiny prompt has no Hangul; KO does', () => {
    const en = buildDestinyCounselorPrompt('en')
    expect(hangulLines(en), `Hangul in EN destiny prompt:\n${hangulLines(en).join('\n')}`).toEqual(
      []
    )
    expect(HANGUL.test(buildDestinyCounselorPrompt('ko'))).toBe(true)
  })
  it('EN compatibility prompt has no Hangul; KO does', () => {
    const en = buildCompatibilityCounselorPrompt('en')
    expect(hangulLines(en), `Hangul in EN compat prompt:\n${hangulLines(en).join('\n')}`).toEqual(
      []
    )
    expect(HANGUL.test(buildCompatibilityCounselorPrompt('ko'))).toBe(true)
  })
  // Single-source compat prompts add SAJU_ONLY/ASTRO_ONLY scope + focus blocks;
  // their EN sides must stay Hangul-free too (the scope blocks were a new place
  // for Korean to leak into the English prompt).
  it.each([
    { saju: true, astro: false },
    { saju: false, astro: true },
  ])(
    'EN single-source compat prompt (saju=$saju astro=$astro) has no Hangul; KO does',
    (sources) => {
      const en = buildCompatibilityCounselorPrompt('en', sources)
      expect(
        hangulLines(en),
        `Hangul in EN compat prompt (${JSON.stringify(sources)}):\n${hangulLines(en).join('\n')}`
      ).toEqual([])
      expect(HANGUL.test(buildCompatibilityCounselorPrompt('ko', sources))).toBe(true)
    }
  )

  // 둘 다(both) 모드는 한쪽 시스템으로 쏠리지 않게 두 시스템을 함께 쓰라는 지시를 가져야 한다.
  // 예전엔 EN both 만 이 지시가 비어(balanceEn='') 있어 EN 에서 "둘 다 선택 → 점성만 나옴" 이 났다.
  // 지금(풍부한 풀이판)은 할당("각 시스템 최소 하나씩") 대신 "두 체계, 한 이야기"로 모든 부분에서 엮는다 —
  // ko/en 둘 다 보장.
  it.each(['ko', 'en'] as const)(
    '%s destiny prompt (both sources) carries a both-systems, one-story instruction',
    (lang) => {
      const both = buildDestinyCounselorPrompt(lang, { saju: true, astro: true })
      const oneStoryRe =
        lang === 'ko'
          ? /사주 반, 점성 반으로 나누지 말고 모든 부분에서 엮어요.*둘이 같은 쪽을 가리키면 한 번, 분명히 말해요/
          : /Weave both through every section, never a saju half and an astrology half.*When both point the same way on one part of life, say so once, plainly/
      expect(oneStoryRe.test(both), `missing both-systems one-story rule in ${lang} prompt`).toBe(
        true
      )
    }
  )
})
