/**
 * 만 18세가 안 된 사람을 위한 규칙 — 두 상담사(운명 · 궁합)의 모든 프롬프트에 있다.
 *
 * 1) 모드(둘 다 · 사주만 · 점성만), 언어(ko · en), 다른 언어로 답하는 판 어디서나 꼭 한 번, '돌봄과 선' 바로 앞.
 * 2) 두 사람이면 친구 · 가족으로만, 혼자면 다정하게. 나이를 대화에서 들었을 때도 같다.
 * 3) 규칙이 가리키는 말은 자료에 적히는 말 그대로다('under 18 today' · '오늘 만 18세 미만').
 * 4) '돌봄과 선'의 위기 안내는 그대로 뒤따른다.
 *
 * 자료 쪽(나이 줄 · 참여자 줄 · 빠지는 줄)은 counselorUnder18.test · compatCounselorUnder18.real.node.test.
 */
import { describe, expect, it } from 'vitest'
import { buildAgeLine, type DestinySources } from '@/lib/destiny/counselorRequest'
import {
  buildCompatibilityCounselorPrompt,
  type PromptLang,
} from '@/lib/prompts/compatibilityCounselorPrompt'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'

const MODES: ReadonlyArray<[string, DestinySources]> = [
  ['both', { saju: true, astro: true }],
  ['saju-only', { saju: true, astro: false }],
  ['astro-only', { saju: false, astro: true }],
]
const LANGS: PromptLang[] = ['en', 'ko']
const ANSWERS = [
  ['own language', false],
  ['another language', true],
] as const

const HEAD: Record<PromptLang, string> = { en: 'Under 18', ko: '만 18세가 안 된 사람' }
const CARE: Record<PromptLang, string> = { en: 'Care and limits', ko: '돌봄과 선' }

type Build = typeof buildDestinyCounselorPrompt
const cases = (build: Build) =>
  MODES.flatMap(([mode, sources]) =>
    LANGS.flatMap((lang) =>
      ANSWERS.map(([answers, mirrorUserLanguage]) => ({
        name: `${mode} ${lang}, answers in ${answers}`,
        lang,
        blocks: build(lang, sources, { mirrorUserLanguage }).split('\n\n'),
      }))
    )
  )

/** 규칙 문단 — 제목이 첫 줄인 문단. 꼭 하나여야 한다. */
function ruleOf(blocks: readonly string[], lang: PromptLang): string {
  const found = blocks.filter((b) => b.startsWith(`${HEAD[lang]}\n`))
  expect(found).toHaveLength(1)
  return found[0]
}

describe.each([
  ['destiny counselor', buildDestinyCounselorPrompt as Build],
  ['couple counselor', buildCompatibilityCounselorPrompt as Build],
])('%s: the under-18 rule', (_, build) => {
  it.each(cases(build))('$name: there once, right before the care lines', ({ lang, blocks }) => {
    const at = blocks.indexOf(ruleOf(blocks, lang))
    const care = blocks[at + 1]
    expect(care.startsWith(`${CARE[lang]}\n`)).toBe(true)
    // 위기 안내는 그대로 — 규칙은 이 문단만 앞세우지 않는다.
    expect(care).toContain(lang === 'en' ? 'call or text 988 in the US' : '자살예방상담전화 109')
    expect(blocks[at]).toContain(
      lang === 'en'
        ? 'this comes before everything else here except Care and limits'
        : "'돌봄과 선'만 빼고 이 규칙이 가장 먼저예요"
    )
  })

  it.each(cases(build))('$name: nothing frightening, an adult they trust', ({ lang, blocks }) => {
    const rule = ruleOf(blocks, lang)
    if (lang === 'en') {
      expect(rule).toMatch(/nothing frightening/i)
      expect(rule).toMatch(/anything heavy.*an adult they trust/)
    } else {
      expect(rule).toContain('겁주지 않')
      expect(rule).toMatch(/무거운 이야기.*믿을 수 있는 어른/)
    }
  })

  it.each(cases(build))('$name: also for an age told in the chat', ({ lang, blocks }) => {
    const rule = ruleOf(blocks, lang)
    expect(rule).toMatch(
      lang === 'en'
        ? /, or (?:they tell you so in the chat \("I'm 15"|the chat says so of either of them \("she's 15")/
        : /거나, 대화에서 (?:스스로 그렇다고 하면\('저 열다섯이에요'|둘 중 누가 그렇다고 하면\('그 애는 열다섯이에요')/
    )
    // 자료의 사실 줄과 같은 말.
    expect(rule).toContain(lang === 'en' ? 'under 18 today' : '오늘 만 18세 미만')
  })

  it.each(cases(build))('$name: holds for the two questions at the end', ({ lang, blocks }) => {
    expect(ruleOf(blocks, lang)).toContain(
      lang === 'en'
        ? 'The two follow-up questions keep to this too.'
        : '이어지는 질문 두 개도 이 규칙을 지켜요.'
    )
  })

  it.each(cases(build))('$name: nobody is told that a human answers', ({ blocks }) => {
    const prompt = blocks.join('\n\n')
    expect(prompt).not.toMatch(/human (?:reader|counselor)/i)
    expect(prompt).toMatch(/never claim to be human|사람이라고 하지 않아요/)
  })
})

describe('somebody under 18 who asks for themselves', () => {
  const both = (lang: PromptLang) => ruleOf(buildDestinyCounselorPrompt(lang).split('\n\n'), lang)

  it('is read kindly, without body, looks or sex, and without years for love or money', () => {
    const en = both('en')
    expect(en).toContain('[Age today] says they are under 18 today')
    expect(en).toContain('Read kindly and simply')
    expect(en).toContain('Nothing about their body, looks or sex')
    expect(en).toContain('No promises and no years for love, marriage or money')
    expect(en).toContain('LOVE YEARS stays out')
    expect(en).toContain('there is no hurry')
    const ko = both('ko')
    expect(ko).toContain('[오늘 기준 만나이]에 오늘 만 18세 미만이라고 적혀 있거나')
    expect(ko).toContain('다정하고 쉽게')
    expect(ko).toContain('몸·외모·성 이야기는 하지 않고')
    expect(ko).toContain('연애·결혼·돈은 약속하지 않고 해도 짚지 않으니')
    expect(ko).toContain("'연애의 해'도 쓰지 않아요")
    expect(ko).toContain('서두르지 않아도 된다고')
  })

  it('somebody they ask about as a partner is read as a friend', () => {
    expect(both('en')).toContain('read the two as friends only, no romance')
    expect(both('ko')).toContain('두 사람을 친구로만 읽고, 연애로 읽지 않아요')
  })

  it('the rule names the line the data carries, for every mode', () => {
    for (const [, sources] of MODES) {
      expect(buildAgeLine(15, sources, 'en')).toMatch(/^\[Age today\] 15 .*under 18 today\.$/)
      expect(buildAgeLine(15, sources, 'ko')).toMatch(
        /^\[오늘 기준 만나이\] 15세 .*오늘 만 18세 미만/
      )
    }
  })
})

describe('two people, one of them or both under 18', () => {
  const both = (lang: PromptLang) =>
    ruleOf(buildCompatibilityCounselorPrompt(lang).split('\n\n'), lang)

  it('are friends or family only, whatever was picked', () => {
    const en = both('en')
    expect(en).toContain('== Participants == says one or both of them are under 18 today')
    expect(en).toContain(
      'whatever relationship they picked: read the two as friends or family only'
    )
    for (const left of [
      'No romance, attraction or flirting',
      'nothing about bodies, looks, sex or beds',
      'no partner or soulmate words',
      'no marriage, no wedding dates, no COUPLE LOVE YEARS',
      'no verdict and no score',
    ])
      expect(en).toContain(left)
    const ko = both('ko')
    expect(ko).toContain('== 참여자 정보 ==에 오늘 만 18세 미만이라고 적힌 사람이 있거나')
    expect(ko).toContain('고른 관계가 무엇이든')
    expect(ko).toContain('두 사람을 친구나 가족으로만 읽어요')
    for (const left of [
      '연애·끌림·설렘 이야기',
      '몸·외모·성·잠자리 이야기',
      '짝이나 천생연분 같은 말',
      "결혼과 결혼 날짜, '커플 연애의 해', 판정과 점수는 말하지 않아요",
    ])
      expect(ko).toContain(left)
  })

  it('it says what to read instead, blames nobody and advises no secrets', () => {
    const en = both('en')
    expect(en).toContain('how each one ticks, how they talk, and what helps when it gets tense')
    expect(en).toContain('blame nobody')
    expect(en).toContain('never advise secrets or time alone together')
    const ko = both('ko')
    expect(ko).toContain('각자 어떤 사람인지, 어떻게 말이 통하는지, 부딪힐 때 무엇이 도움이 되는지')
    expect(ko).toContain('누구도 탓하지 않고')
    expect(ko).toContain('비밀로 하라거나 단둘이 있으라고 권하지 않아요')
  })
})
