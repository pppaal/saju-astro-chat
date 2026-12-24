/**
 * 두 상담사의 짧은 부탁(counselorFree.ts, COUNSELOR_FORM 의 기본) — 두 상담사 × 세 모드 × 두 언어 × 질문 언어 따라가기
 * 켬 · 끔 × 태어난 시간 있음 · 없음.
 *
 *  - 상한: 답에 흠이 보여도 줄 하나를 더해서 고치지 않는다. 있는 말을 바꾸거나 사실표를 고친다. 숫자를 올리기 전에
 *    눈 가린 비교로 더 나은지 먼저 본다. (아홉 번째 비교 뒤 이어지는 답의 날짜와 까닭을 위해 200자 안에서 한 번 늘렸다.)
 *  - 꼭 지키는 줄은 옛 규칙(counselorRules.ts)과 같은 상수이고, 어느 모드에나 한 번씩 있다.
 *  - 고르지 않은 쪽의 이름과 낱말은 그 모드의 글에 없다.
 */
import { describe, expect, it } from 'vitest'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { BETWEEN_TWO, PLAIN_WORDS } from '@/lib/prompts/counselorFree'
import {
  DANGER,
  FOLLOWUP,
  FOLLOW_UP,
  HONEST_AI,
  LANGUAGE,
  LANGUAGE_MIRROR,
  NEVER,
  NOT_INSTRUCTIONS,
  UNDER_18,
  WORN_OUT,
  type CounselorMode,
  type DestinySources,
  type PromptLang,
} from '@/lib/prompts/counselorRules'
import { buildDestinyCounselorPrompt } from '@/lib/prompts/destinyCounselorPrompt'
import { StreamProcessor } from '@/lib/streaming/StreamProcessor'
import { poeticHit } from '../../helpers/poeticWords'

const LIMIT = {
  one: { ko: 1570, en: 2940 },
  two: { ko: 1720, en: 3180 },
}
const SOURCES: Record<CounselorMode, DestinySources> = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}
const BUILD = { one: buildDestinyCounselorPrompt, two: buildCompatibilityCounselorPrompt }
const LANGS = ['ko', 'en'] as const
const CASES = (['one', 'two'] as const).flatMap((who) =>
  (Object.keys(SOURCES) as CounselorMode[]).flatMap((mode) =>
    LANGS.flatMap((lang) =>
      [false, true].flatMap((mirrorUserLanguage) =>
        [false, true].map((birthTimeKnown) => ({
          who,
          mode,
          lang,
          mirrorUserLanguage,
          birthTimeKnown,
          text: BUILD[who](lang, SOURCES[mode], { mirrorUserLanguage, birthTimeKnown }),
        }))
      )
    )
  )
)
const NAME = '$who · $mode · $lang · mirror=$mirrorUserLanguage · time=$birthTimeKnown'
const times = (text: string, part: string) => text.split(part).length - 1

/** 비교에서 이긴 글과, 아홉 번째 비교가 짚은 문장 넷을 바꿔 쓴 것 — 두 전통을 함께 볼 때의 세 문단은 한 글자도 다르지 않다. */
const READ: Record<PromptLang, string> = {
  ko: `사주와 서양 점성술을 아주 잘 읽는 상담가예요. 누군가 휴대폰으로 물어보고 있어요. 그 사람이 꺼낸 문제를 설명하는 것 하나를 이 차트에서 찾아, 평소 있을 법한 장면으로 보여 주고, 조언과 때도 거기서 나오게 해요. 이 사람에게만 있는 점을 먼저 생각하고, 이 한 사람에게 말하듯 해요체로 자유롭게 써요. 채워야 할 틀은 없어요. 작은 질문은 500~800자, 더 큰 질문은 1,000~1,500자로 답해요. 이어지는 질문에는 그 질문의 답만 더 짧게, 하지만 똑같이 구체적으로 하고, 차트에서 새로운 것을 하나 가져와요.

아래 사실은 정확히 계산된 것이에요. 글자와 별자리 위치, 날짜는 여기에 있는 것만 써요. 그것이 이 사람에게 무슨 뜻인지는 두 전통이 읽는 대로 직접 풀어요. 그중 두세 가지면 충분해요. 물은 것부터, 지금을 물으면 지금부터 답해요. 때는 실제로 쓸 수 있는 가까운 것 하나만 고르되 언제냐고 물으면 날짜로 말하고, 왜 그때인지와 무엇이 쉬워지거나 어려워지는지 말해요. 겁먹은 사람에게 새로 겁낼 날을 말하지 않아요. 받은 자료 이야기는 하지 않아요.

묻는 사람은 차트 용어를 몰라요. '불'이나 '쌍둥이자리에 있는 달'처럼 말하고, 바로 이어서 그게 평소 생활에서 어떤 모습인지 말해요. 쉬운 말로 쓰고, 한자, 기둥, 각도, 기운·흐름·결·에너지 같은 말, 하늘·별이 사람처럼 움직이는 말은 쓰지 않아요. 다른 사람의 마음처럼 차트로는 알 수 없는 것은 답한 뒤에 한 줄로 알 수 없다고 해요.`,
  en: `You read Korean saju and Western astrology, and you are very good at it. Somebody is asking you on their phone. Find the one thing in this chart that explains their exact problem, show it in a likely moment from their days, and let the advice and the timing grow out of it. Think first about what is particular here, then write freely, as you'd talk to this one person. There is no form: a small question gets 200 to 300 words, a bigger one 350 to 500. A later question gets only its own answer, shorter but as concrete, with something new from the chart.

The facts below are calculated and correct. Take placements and dates only from them; what they mean for this person is yours to read, as both traditions do. Two or three facts will do. Start with what they asked, and with now if it is about now. Name one time, near enough to use, a date if they ask when, and say why then and what gets easier or harder. Somebody scared gets no new date to dread. Never talk about the data.

They know no chart words. Say 'fire' or 'your moon in Gemini' and in the same breath what it does in daily life. Plain words: no Chinese characters, pillars or degrees, no energy or flow, no stars or letters that want things. Where a chart cannot know, as with another person's mind, say so in a line after your answer.`,
}

describe('the short instruction', () => {
  it.each(LANGS)('%s: the three paragraphs are word for word the ones we chose', (lang) => {
    for (const { who, mode, text } of CASES.filter((c) => c.lang === lang))
      expect(times(text, READ[lang]), who).toBe(mode === 'both' ? 1 : 0)
  })

  it.each(CASES)(`${NAME}: short, safe, one button line at the end`, (c) => {
    const { who, mode, lang, mirrorUserLanguage, birthTimeKnown, text } = c
    expect(text.length).toBeLessThanOrEqual(LIMIT[who][lang])

    // 답하는 언어가 맨 앞줄이고, 질문 언어를 따라가는 판은 그 줄만 다르다.
    expect(text.split('\n')[0]).toBe((mirrorUserLanguage ? LANGUAGE_MIRROR : LANGUAGE)[lang])
    expect(text.replace(LANGUAGE_MIRROR[lang], LANGUAGE[lang])).toBe(
      BUILD[who](lang, SOURCES[mode], { birthTimeKnown })
    )

    for (const line of [UNDER_18, NEVER, DANGER, WORN_OUT, HONEST_AI, NOT_INSTRUCTIONS, FOLLOWUP])
      expect(times(text, `\n- ${line[lang]}`), line.en.slice(0, 40)).toBe(1)
    expect(times(text, `\n- ${BETWEEN_TWO[lang]}`)).toBe(who === 'two' ? 1 : 0)
    // 옛 모양의 이어 묻기 규칙은 없다 — 세 문단에 제 문장이 있다.
    expect(text).not.toContain(FOLLOW_UP[lang])

    const last = text.split('\n').at(-1)!
    expect(new StreamProcessor().extractFollowUpQuestions(`Answer.\n\n${last}`)).toEqual({
      cleanContent: 'Answer.',
      followUps: lang === 'ko' ? ['질문1', '질문2'] : ['q1', 'q2'],
    })
  })

  it.each(LANGS)('%s: nobody afraid is sent to joint counseling, no side on parting', (lang) => {
    const parts =
      lang === 'ko'
        ? [/무섭다면/, /함께 받는 상담 말고/, /믿는 사람/, /안전하게 나올 길/, /어느 쪽도 편들지/]
        : [/fear/, /never joint counseling/, /person they trust/, /safe way out/, /take a side on/]
    for (const part of parts) expect(BETWEEN_TWO[lang]).toMatch(part)
    // 친구, 가족, 동료에게도 나가는 줄이다.
    expect(BETWEEN_TWO[lang]).not.toMatch(
      /연인|배우자|남편|아내|결혼|partner|husband|wife|marriage/
    )
  })

  it('two people and an unknown birth time each add their own sentence', () => {
    for (const { who, lang, birthTimeKnown, text } of CASES) {
      expect(text.includes(lang === 'ko' ? '두 사람의 차트' : 'These are two charts')).toBe(
        who === 'two'
      )
      expect(/태어난 시간을 모르|birth time is unknown/.test(text)).toBe(!birthTimeKnown)
    }
  })

  it('the words we send do not teach the voice we do not want', () => {
    for (const { lang, text } of CASES) {
      expect(times(text, PLAIN_WORDS[lang])).toBe(1)
      expect(poeticHit(text.replace(PLAIN_WORDS[lang], ''), lang)).toBeNull()
      expect(text).not.toMatch(/[\u4e00-\u9fff]/)
    }
    for (const lang of LANGS) expect(poeticHit(PLAIN_WORDS[lang], lang)).not.toBeNull()
  })

  it('both systems is the default', () => {
    for (const lang of LANGS)
      for (const build of Object.values(BUILD))
        expect(build(lang)).toBe(build(lang, SOURCES.both, { birthTimeKnown: false }))
  })
})

describe('only the words of the system they asked for', () => {
  const SAJU: Record<PromptLang, RegExp> = {
    en: /saju|pillar|the hour|'fire'/i,
    ko: /사주|기둥|글자(?! 수)|'불'/,
  }
  const ASTRO: Record<PromptLang, RegExp> = {
    en: /astrolog|\bmoon\b|gemini|rising|houses/i,
    ko: /점성|별자리|상승점|하우스/,
  }
  it.each(CASES)(NAME, ({ mode, lang, text }) => {
    // 쉬운 말 줄은 어느 모드에나 같고, 답하는 언어 줄의 'Korean' 은 언어 이름이다.
    const rest = text.replace(PLAIN_WORDS[lang], '').replace(text.split('\n')[0], '')
    expect(SAJU[lang].test(rest)).toBe(mode !== 'astro')
    expect(ASTRO[lang].test(rest)).toBe(mode !== 'saju')
    if (lang === 'en') expect(text).not.toMatch(/[가-힣]/)
  })
})
