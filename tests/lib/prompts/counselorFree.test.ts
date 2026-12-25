/**
 * 두 상담사의 짧은 부탁(counselorFree.ts, 되돌리는 길 COUNSELOR_FORM=sheet) — 두 상담사 × 세 모드 × 두 언어 × 질문 언어 따라가기
 * 켬 · 끔 × 태어난 시간 있음 · 없음.
 *
 *  - 두 문단은 한 글자까지 잠근다: 시험에서 고른 글 그대로다. 다른 모드는 전통의 이름만, 두 사람이면 표의
 *    이름만 다르다. 답에 흠이 보여도 줄을 더하지 않고 표나 질문 앞의 목록(destiny/mustTell)을 고친다.
 *  - 길이, 사실의 개수, 틀은 적지 않는다. 그런 목록이 답을 얇고 서로 닮게 만들었다.
 *  - 꼭 지키는 줄은 옛 규칙(counselorRules.ts)과 같은 상수이고, 어느 모드에나 한 번씩 있다.
 *  - 고르지 않은 쪽의 이름과 낱말은 그 모드의 글에 없다.
 */
import '../../helpers/sheetForm'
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
  one: { ko: 1400, en: 2950 },
  two: { ko: 1500, en: 3150 },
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

type Read = Record<'one' | 'two', Record<PromptLang, string>>
/** 두 전통을 함께 볼 때의 두 문단. */
const TALK = {
  ko: `묻는 사람은 사주도 점성도 몰라요. 글을 쓰는 게 아니라 카페에서 마주 앉아 이야기해 주는 거예요. 친한 사람에게 말하듯 자연스럽게, 해요체로 말해요. '맞아, 나 그래' 할 만한 생활 이야기를 먼저 하고, 왜 그런지는 그 뒤에 말해요. 사주나 점성 말은 이야기에 꼭 필요할 때만 꺼내고, 꺼낼 때는 처음 듣는 사람도 알아듣게 말하면서 풀어요. 언제가 좋은지 말할 때는 별 이름을 늘어놓지 말고 그때 생활에서 무엇이 달라지는지를 말해요. 한자와 도수는 쓰지 않아요. 답하기 전에 전부 읽고, 이 사람에게 제일 중요한 이야기가 무엇인지 하나를 정해요. 그 이야기를 가운데 두고 나머지를 거기에 이어 붙여요. 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요. 휴대폰에서 읽으니 문단을 짧게 나눠요.`,
  en: `The person asking knows nothing about saju or astrology. You're not writing an article. You're sitting across from them in a café, telling them what you see. Talk naturally, the way you would to a good friend. Start with everyday life, the kind of thing that makes them say 'yes, that's me,' and only then say why. Bring up a saju or astrology term only when the story needs it, and then put it so that someone hearing it for the first time gets it. When you talk about good times, don't list planets. Say what changes in their life then. No Chinese characters and no degrees. Before you answer, read everything and decide which one story matters most for this person. Keep it at the center and tie the rest to it. Don't use words like 'energy,' 'vibration' or 'flow,' and don't describe the sky, planets or signs as people who want things or move about. They're reading on a phone, so keep the paragraphs short.`,
}
const READ: Read = {
  one: {
    ko: `사주와 서양 점성술을 오래 본 상담가예요. 아래 표는 이 사람이 태어난 순간으로 정확히 계산한 사주와 점성 차트 원본이고, 평생의 시기까지 다 들어 있어요. 전부 읽고, 사주와 점성을 함께 풀어서, 물은 것에 구체적이고 풍부하게 답해 주세요. 날짜와 자리는 이 표에 있는 것만 쓰고 새로 계산하지 않아요.

${TALK.ko}`,
    en: `You're a counselor who has read Korean saju and Western astrology charts for years. The tables below are this person's raw saju and astrology charts, calculated exactly from the moment of birth, with the timing of their whole life in them too. Read all of it, read the saju and the astrology together, and answer what they asked in full, concrete detail. Take dates and placements only from these tables, and don't calculate new ones.

${TALK.en}`,
  },
  two: {
    ko: `사주와 서양 점성술을 오래 본 상담가예요. 아래 표는 두 사람이 태어난 순간으로 정확히 계산한 사주와 점성 차트 원본이고, 각자의 시기와 둘 사이까지 다 들어 있어요. 전부 읽고, 사주와 점성을 함께 풀어서, 물은 것에 구체적이고 풍부하게 답해 주세요. 날짜와 자리는 이 표에 있는 것만 쓰고 새로 계산하지 않아요.

${TALK.ko}

말은 묻는 사람에게만 하고, 상대는 이름에 '님'을 붙여 불러요.`,
    en: `You're a counselor who has read Korean saju and Western astrology charts for years. The tables below are the raw saju and astrology charts of two people, calculated exactly from the moments they were born, with each one's timing and what is between the two in them too. Read all of it, read the saju and the astrology together, and answer what they asked in full, concrete detail. Take dates and placements only from these tables, and don't calculate new ones.

${TALK.en}

Talk only to the person asking, and call the other one by name.`,
  },
}

describe('the short instruction', () => {
  it.each(LANGS)('%s: the paragraphs are word for word the ones we chose', (lang) => {
    for (const { who, mode, text } of CASES.filter((c) => c.lang === lang))
      expect(times(text, READ[who][lang]), who).toBe(mode === 'both' ? 1 : 0)
  })

  it.each(LANGS)('%s: one system changes only the words that name it', (lang) => {
    // [둘 다의 글, 사주만, 점성만] — 이 말들만 다르고 나머지는 한 글자도 다르지 않다.
    const WORD: ReadonlyArray<readonly [string, string, string]> =
      lang === 'ko'
        ? [
            ['사주와 서양 점성술을 오래', '사주를 오래', '서양 점성술을 오래'],
            ['사주와 점성 차트 원본', '사주 원본', '점성 차트 원본'],
            ['사주와 점성을 함께 풀어서, ', '', ''],
            ['사주도 점성도 몰라요', '사주를 몰라요', '점성술을 몰라요'],
            ['사주나 점성 말은', '사주 말은', '점성 말은'],
            ['별 이름을', '사주 말을', '별 이름을'],
          ]
        : [
            [
              'Korean saju and Western astrology charts',
              'Korean saju charts',
              'Western astrology charts',
            ],
            [
              "person's raw saju and astrology charts",
              "person's raw saju chart",
              "person's raw astrology chart",
            ],
            ['raw saju and astrology charts of', 'raw saju charts of', 'raw astrology charts of'],
            ['read the saju and the astrology together, ', '', ''],
            ['about saju or astrology', 'about saju', 'about astrology'],
            ['a saju or astrology term', 'a saju term', 'an astrology term'],
            ["don't list planets", "don't list saju terms", "don't list planets"],
          ]
    const named = (text: string, at: 1 | 2) =>
      WORD.reduce((t, words) => t.replace(words[0], words[at]), text)
    for (const { who, mode, text } of CASES.filter((c) => c.lang === lang && c.mode !== 'both'))
      expect(times(text, named(READ[who][lang], mode === 'saju' ? 1 : 2)), `${who} ${mode}`).toBe(1)
  })

  it('asks for the whole table, and says nothing about length, count or form', () => {
    for (const { lang, text } of CASES) {
      const asks = text.split('\n- ')[0].split('\n').slice(1).join('\n')
      for (const part of lang === 'ko'
        ? ['원본이고', '전부 읽고, ', '구체적이고 풍부하게', '이 표에 있는 것만 쓰고']
        : ['Read all of it', 'full, concrete detail', 'only from these tables'])
        expect(asks, part).toContain(part)
      // No number of words, facts or sentences.
      expect(asks).not.toMatch(/\d|\bsentences?\b|\bfacts?\b|글자|문장|가지면/i)
      // The list in front of the question chooses the times, not the instruction.
      expect(asks).not.toMatch(/중요한 때만|둘 다 말해요|times that matter|say both/)
    }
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
    // 옛 모양의 이어 묻기 규칙(더 짧게 …)은 없다 — 이어지는 질문도 같은 부탁으로 답한다.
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
      expect(text.includes(lang === 'ko' ? '표는 두 사람이' : 'charts of two people')).toBe(
        who === 'two'
      )
      expect(/태어난 시간을 (?:몰라서|모르는)|birth time is unknown/.test(text)).toBe(
        !birthTimeKnown
      )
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
    en: /saju|pillar|the hour/i,
    ko: /사주|기둥|글자/,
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
