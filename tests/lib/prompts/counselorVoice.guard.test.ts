/**
 * 두 상담사의 말투 — 우리가 모델에 보내는 글이 싫어하는 말투를 가르치지 않는다.
 *
 *  - 시스템 프롬프트 전체(두 상담사 × 세 모드 × 두 언어 × 질문 언어 따라가기 켬 · 끔). 첫 턴과 뒤따르는 턴은 같은
 *    시스템 프롬프트를 쓰고, 턴마다 붙는 줄(범위 · 나이 · 자료 안내 · 가린 답)은 따로 본다.
 *  - 규칙이 스스로 그 말을 부르는 두 줄(나쁨 · 좋음 예시, 뜻으로 거르는 줄)만 뺀다.
 *  - 좋음 예시엔 싫어하는 말도, 베낄 수 있는 사실도, 다른 모드의 이름도 없다.
 *  - 코드가 정한 라벨과 문장(표의 읽는 법 · 총평 말 · 행성 뜻 · 관계 톤).
 *
 * 실제로 계산된 자료 블록은 같은 목록으로 tests/lib/destiny/counselorNoLabels.test.ts 와
 * tests/app/api/compatibility/counselor/route.noLabels.real.node.test.ts 가 본다.
 */
import { describe, expect, it } from 'vitest'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import {
  voiceExampleSentences,
  voiceNamingLines,
  type VoiceMode,
  type VoiceWho,
} from '@/lib/prompts/counselorVoice'
import {
  buildAgeLine,
  buildDataNote,
  buildScopeLine,
  offScopeReplyStub,
} from '@/lib/destiny/counselorRequest'
import { periodLegendLines } from '@/lib/destiny/periodFacts'
import { PLANET_WORDS, TONE_WORDS, VERDICT_WORDS } from '@/lib/compatibility/compatCodeVerdict'
import { buildRelationToneBlock } from '@/lib/compatibility/counselor/relationConfig'
import { poeticHit } from '../../helpers/poeticWords'

const SOURCES: Record<VoiceMode, { saju: boolean; astro: boolean }> = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}
const MODES = Object.keys(SOURCES) as VoiceMode[]
const LANGS = ['ko', 'en'] as const
const PROMPT = {
  destiny: buildDestinyCounselorPrompt,
  couple: buildCompatibilityCounselorPrompt,
} satisfies Record<VoiceWho, unknown>
const CASES = (['destiny', 'couple'] as const).flatMap((who) =>
  MODES.flatMap((mode) => LANGS.map((lang) => ({ who, mode, lang })))
)

describe('the words we send do not teach the voice we do not want', () => {
  it.each(CASES)('$who · $mode · $lang: the whole system prompt', ({ who, mode, lang }) => {
    for (const mirrorUserLanguage of [false, true]) {
      let prompt = PROMPT[who](lang, SOURCES[mode], { mirrorUserLanguage })
      for (const line of voiceNamingLines(who, mode, lang)) {
        // 규칙은 한 번만 실린다 — 두 번 실리면 뺀 뒤에도 남아 아래 줄에서 걸린다.
        expect(prompt.split(line)).toHaveLength(2)
        prompt = prompt.replace(line, '')
      }
      expect(poeticHit(prompt, lang)).toBeNull()
    }
  })

  it.each(CASES)('$who · $mode · $lang: the examples', ({ who, mode, lang }) => {
    const { bad, good } = voiceExampleSentences(who, mode, lang)
    // 말투는 한두 쌍으로 보여 준다 — 긴 금지 목록이 아니다.
    expect(good.length).toBe(bad.length)
    expect(good.length).toBeGreaterThan(0)
    expect(good.length).toBeLessThanOrEqual(2)
    for (const s of good) {
      expect(poeticHit(s, lang)).toBeNull()
      // 자료에서 채우는 자리가 있고, 답에 베낄 이름이나 날짜는 없다.
      expect(s).toMatch(/\[[^\]]+\]/)
      expect(s).not.toMatch(/\d/)
      expect(s).not.toMatch(
        /정관|편관|정재|편재|식신|상관|정인|편인|토성|목성|금성|화성|Officer|Wealth|Saturn|Jupiter|Venus|Mars/
      )
    }
    const lines = [...bad, ...good].join('\n')
    // 사주만에 행성과 하우스가, 점성만에 글자와 기둥이 나오지 않는다.
    if (mode === 'saju')
      expect(lines).not.toMatch(/별|행성|별자리|직업 칸|star|planet|house|sign\b/i)
    if (mode === 'astro') expect(lines).not.toMatch(/글자|사주|기둥|오행|letter|saju|pillar/i)
  })

  it('the bad examples and the old lines are caught', () => {
    // 이 테스트가 헛돌지 않게 — 상담사마다 나쁨 예시와, 예전 프롬프트와 자료의 말이 걸린다.
    for (const { who, mode, lang } of CASES)
      expect(
        voiceExampleSentences(who, mode, lang).bad.some((s) => poeticHit(s, lang) !== null)
      ).toBe(true)
    for (const s of [
      '조금은 시처럼 말해요.',
      '하늘이 도울 때',
      '오는 기운',
      '평생 흐름',
      '사람을 끌어당기는 결이 있어요.',
      '별은 3월에 문을 열어 줘요.',
      '불이 강해서',
      '직장 쪽이 계속 건드려지는',
    ])
      expect(poeticHit(s, 'ko')).not.toBeNull()
    for (const s of [
      'a little poetic',
      'where the sky helps',
      'incoming energy',
      'how two people flow, fuse',
      'slow-simmer friction',
      'the first spark',
      'a new chapter',
      'a year that asks more of them',
    ])
      expect(poeticHit(s, 'en')).not.toBeNull()
    // 사실의 이름과 보통 말은 걸리지 않는다.
    for (const s of [
      '결과',
      '연결',
      '결혼',
      '결합',
      '별자리',
      '성별은',
      '현재 대운',
      '그 시기의 오행',
    ])
      expect(poeticHit(s, 'ko')).toBeNull()
    for (const s of [
      'Blade Edge · Peach Blossom',
      'current 10-year cycle',
      'planets',
      'the year row',
    ])
      expect(poeticHit(s, 'en')).toBeNull()
  })
})

describe('the labels the code writes into the message', () => {
  it.each(LANGS)('%s: the lines added on every turn', (lang) => {
    const lines = MODES.flatMap((mode) => {
      const sources = SOURCES[mode]
      return [
        buildScopeLine(sources, lang),
        buildAgeLine(37, sources, lang),
        buildAgeLine(15, sources, lang),
        buildDataNote(sources, ['saju'], lang),
        buildDataNote(sources, ['astro'], lang),
        buildDataNote(sources, ['saju', 'astro'], lang),
      ]
    })
    expect(poeticHit([...lines, offScopeReplyStub(lang)].join('\n'), lang)).toBeNull()
  })

  it.each(LANGS)(
    '%s: how to read a period, the pair verdict, the planets, the relation',
    (lang) => {
      for (const includeHour of [true, false])
        for (const love of [true, false])
          expect(
            poeticHit(periodLegendLines(lang, { includeHour, love }).join('\n'), lang)
          ).toBeNull()
      const words = [
        ...Object.values(VERDICT_WORDS),
        ...Object.values(TONE_WORDS),
        ...Object.values(PLANET_WORDS).flatMap((w) => (w.plain ? [w, w.plain] : [w])),
      ]
      expect(poeticHit(words.map((w) => w[lang]).join('\n'), lang)).toBeNull()
      for (const relation of [
        'lover',
        'spouse',
        'crush',
        'engaged',
        'ex',
        'friend',
        'family',
        'sibling',
        'colleague',
        'business',
        'other',
      ])
        expect(poeticHit(buildRelationToneBlock(relation, lang), lang)).toBeNull()
    }
  )
})
