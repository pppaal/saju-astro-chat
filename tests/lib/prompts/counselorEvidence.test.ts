/**
 * 판단을 맡기는 지시문(counselorEvidence.ts, COUNSELOR_VARIANT=a-plus · e0 · e1 · e2) — 두 상담사 × 세 모드 × 두 언어.
 *
 *  - 꼭 지키는 줄은 지금의 상담사와 글자 하나 다르지 않다.
 *  - 답의 차례, 까닭 · 문단 · 할 일의 수, 정해 둔 제목이 없다.
 *  - 고르지 않은 쪽의 이름은 그 모드의 글에 없고, 네 구성의 글은 한 글자까지 같다.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { buildCounselorEvidence } from '@/lib/prompts/counselorEvidence'
import { buildCounselorLong, PLAIN_WORDS_LONG } from '@/lib/prompts/counselorLong'
import type { CounselorMode, DestinySources } from '@/lib/prompts/counselorRules'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { poeticHit } from '../../helpers/poeticWords'

const SOURCES: Record<CounselorMode, DestinySources> = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}
const CASES = (['one', 'two'] as const).flatMap((who) =>
  (Object.keys(SOURCES) as CounselorMode[]).flatMap((mode) =>
    (['ko', 'en'] as const).flatMap((lang) =>
      [false, true].flatMap((birthTimeKnown) =>
        [false, true].map((sexKnown) => {
          const opts = { birthTimeKnown, sexKnown }
          return {
            who,
            mode,
            lang,
            opts,
            text: buildCounselorEvidence(who, lang, SOURCES[mode], opts),
          }
        })
      )
    )
  )
)
const NAME = '$who · $mode · $lang · $opts'
const ALWAYS = { ko: '\n\n꼭 지켜요\n- ', en: '\n\nAlways\n- ' }
/** 언어 줄과, 두 사람 · 모르는 것에 관한 줄(지금과 같은 글)을 뺀 본문 여섯 문단. */
const body = (text: string) => text.split('\n\n').slice(1, 7).join('\n')
const always = (text: string, lang: 'ko' | 'en') => {
  const at = text.indexOf(ALWAYS[lang])
  expect(at).toBeGreaterThan(0)
  return text.slice(at)
}

describe('the instruction that leaves the judgment to the counselor', () => {
  it.each(CASES)(`keeps every line of safety and form as it is: ${NAME}`, (c) => {
    const now = buildCounselorLong(c.who, c.lang, SOURCES[c.mode], c.opts)
    expect(always(c.text, c.lang)).toBe(always(now, c.lang))
    expect(c.text.split('\n\n')[0]).toBe(now.split('\n\n')[0])
  })

  it.each(CASES)(`asks for no fixed order, count or heading: ${NAME}`, (c) => {
    const asks = body(c.text)
    expect(asks).not.toContain('##')
    expect(asks).not.toMatch(/여섯|두세 문단|네 가지|같은 차례|\b(six|two or three|four things)\b/i)
    expect(asks).not.toMatch(/\d/)
    // 쓰지 말라고 이르는 문장(PLAIN_WORDS_LONG)은 빼고 본다.
    expect(poeticHit(asks.replace(PLAIN_WORDS_LONG[c.lang], ''), c.lang)).toBeNull()
  })

  it.each(CASES)(`names only what is read: ${NAME}`, (c) => {
    const asks = body(c.text)
    if (c.mode === 'saju') expect(asks).not.toMatch(/점성|자미두수|astrolog|Zi Wei|aspect/i)
    if (c.mode === 'astro')
      expect(asks).not.toMatch(/사주|자미두수|saju|Zi Wei|월령|신강|격국|용신|structure type/i)
    if (c.mode === 'both') expect(/자미두수|Zi Wei/.test(asks)).toBe(c.opts.birthTimeKnown)
  })

  // 지금은 코드가 고른 때를 건강 질문에 싣지 않는다(mustTell/notOurs). 고른 때가 없는 구성에는 날의 표만 남는다.
  it.each(CASES)(`picks no time for surgery or treatment: ${NAME}`, (c) => {
    expect(body(c.text)).toMatch(
      c.lang === 'ko'
        ? /수술이나 치료는 물어도 좋은 때나 피할 때를 고르지 않아요/
        : /Never choose or rule out a time for surgery or treatment, even if asked\./
    )
  })

  it.each(CASES)(
    `says once, and only for those who don't, that terms are explained: ${NAME}`,
    (c) => {
      expect(body(c.text).match(/용어로 묻|in chart terms|chart terms/g)).toHaveLength(1)
    }
  )

  it.each(CASES.filter((c) => c.lang === 'en'))(`reads as whole sentences: ${NAME}`, (c) => {
    expect(body(c.text)).toMatch(/\nRead (saju|astrology) through /)
    expect(body(c.text)).not.toMatch(/chart, calculated/) // 'They are' 앞은 여럿이다
  })
})

describe('the switch', () => {
  const before = process.env.COUNSELOR_VARIANT
  afterEach(() => {
    if (before === undefined) delete process.env.COUNSELOR_VARIANT
    else process.env.COUNSELOR_VARIANT = before
  })
  const both = () => [
    buildDestinyCounselorPrompt('en', SOURCES.both, { birthTimeKnown: true }),
    buildCompatibilityCounselorPrompt('ko', SOURCES.both, { birthTimeKnown: true }),
  ]

  it('gives the four versions the same words and leaves today alone', () => {
    delete process.env.COUNSELOR_VARIANT
    const today = both()
    expect(today[0]).toBe(buildCounselorLong('one', 'en', SOURCES.both, { birthTimeKnown: true }))
    const texts = ['a-plus', 'e0', 'e1', 'e2'].map((v) => {
      process.env.COUNSELOR_VARIANT = v
      return both()
    })
    for (const t of texts) expect(t).toEqual(texts[0])
    expect(texts[0]).not.toEqual(today)
  })
})
