/**
 * 두 상담사의 긴 부탁(counselorLong.ts, COUNSELOR_FORM 의 기본) — 두 상담사 × 세 모드 × 두 언어 × 질문 언어 따라가기
 * 켬 · 끔 × 무엇을 모르나(태어난 시간, 성별).
 *
 *  - 부탁은 한 글자까지 잠근다. 답에 흠이 보여도 줄을 더하지 않고 표나 질문 앞의 목록(destiny/mustTell)을 고친다.
 *  - 꼭 지키는 줄은 되돌리는 짧은 글(counselorFree.ts)의 것과 글자 하나 다르지 않다 — 두 글을 나란히 만들어 견준다.
 *  - 길이는 숫자로 적지 않는다. 고르지 않은 쪽의 이름은 그 모드의 글에 없다.
 */
import { describe, expect, it } from 'vitest'
import { buildCompatibilityCounselorPrompt } from '@/lib/prompts/compatibilityCounselorPrompt'
import { BETWEEN_TWO, buildCounselorFree } from '@/lib/prompts/counselorFree'
import { buildCounselorLong, PLAIN_WORDS_LONG } from '@/lib/prompts/counselorLong'
import {
  DANGER,
  FOLLOWUP,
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

const SOURCES: Record<CounselorMode, DestinySources> = {
  both: { saju: true, astro: true },
  saju: { saju: true, astro: false },
  astro: { saju: false, astro: true },
}
const LANGS = ['ko', 'en'] as const
const CASES = (['one', 'two'] as const).flatMap((who) =>
  (Object.keys(SOURCES) as CounselorMode[]).flatMap((mode) =>
    LANGS.flatMap((lang) =>
      [false, true].flatMap((mirrorUserLanguage) =>
        [false, true].flatMap((birthTimeKnown) =>
          [false, true].map((sexKnown) => {
            const opts = { mirrorUserLanguage, birthTimeKnown, sexKnown }
            const text = buildCounselorLong(who, lang, SOURCES[mode], opts)
            return { who, mode, lang, opts, text }
          })
        )
      )
    )
  )
)
const NAME = '$who · $mode · $lang · $opts'
const times = (text: string, part: string) => text.split(part).length - 1
const ALWAYS = { ko: '\n\n꼭 지켜요\n- ', en: '\n\nAlways\n- ' }
/** 부탁(앞)과 꼭 지키는 줄(뒤). */
const halves = (text: string, lang: PromptLang) => {
  const at = text.indexOf(ALWAYS[lang])
  expect(at).toBeGreaterThan(0)
  return { asks: text.slice(0, at).split('\n\n').slice(1).join('\n\n'), always: text.slice(at) }
}

/** 셋을 다 볼 때의 부탁 — 다 아는 사람. */
const READ: Record<'one' | 'two', Record<PromptLang, string>> = {
  one: {
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 이 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 평생의 시기까지 다 들어 있어요. 전부 읽고, 지금 물은 것에 대한 한 편의 풀이를 길고 구체적으로 써 주세요. 맨 앞에서 물은 것에 분명히 답해요. 그다음 이 질문과 관련된 것을 사주, 자미두수, 점성에서 다 찾아, 셋을 따로 설명하지 말고 이 사람 생활의 부분별로 묶어서 풀어요. 셋이 같은 말을 하는 곳과 다르게 말하는 곳, 좋은 때와 조심할 때, 해 볼 일까지 다룬 뒤 비유 없는 한 문장 요약으로 끝내요. 인생 전체를 물으면 타고난 모습, 일, 돈, 사랑과 결혼(가장 자세히), 강점과 약점을 빠짐없이 다루고, 부분마다 해 볼 일도 하나씩 줘요(쉬는 것까지). 10년마다의 시기와 앞으로 10년의 한 해 한 해는 표에 이어 저마다 짧은 문단으로 쓰고, 타고난 자리들의 표는 요약 바로 앞에 둬요. 이어서 물으면 앞에서 한 말은 되풀이하지 않고, 새 질문과 관련된 다른 사실로 똑같이 길게 써요. 인사, 고맙다는 말, 낱말 뜻을 묻는 말, 위험하거나 버티기 힘든 사람에게만 짧게 답해요.

부분마다 차트의 사실을 여러 개 꺼내, 하나하나 평범한 하루에 어떤 모습인지 말하고 왜 그런지 붙여요. 누구에게나 맞을 말은 빼요. 날짜와 자리는 여기 있는 것만 쓰고 새로 계산하지 않아요. 때는 그해와 그달 줄을 다 읽고, 좋은 점 하나와 힘든 점 하나를 날짜와 함께 일상의 말로 말해요. 되는 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 계획에는 할 일만 적되, 어디서 어떻게 하는지, 허가와 답을 기다리는 날까지 직접 해 보듯 따져서 늦어질 여유를 두고, 한 철에 큰 변화는 하나만 넣고, 앞에서 한 말과 맞춰요. 지난 일은 짐작하지 말고 물어봐요.

제목을 달고, 여럿을 견주는 것과 여러 달은 표로 보여 줘요(하나 이상). 표는 휴대폰에서 읽히게 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 셋을 견줄 때는 하나씩 한 줄로 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 무슨 뜻인지 바로 말하거나 차트의 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌려 부르지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람과 마주 앉아 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 무엇은 말리고 싶은지도 말해요. '표를 보면', '자료에는'처럼 받은 것을 가리키는 말은 쓰지 않아요. 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below you have this person's raw saju, Zi Wei and astrology charts, calculated exactly from the moment of birth, including the timing of their whole life. Read all of it, then write one long, detailed reading of exactly what they just asked. Open with a clear answer. Then work through everything in the saju, the Zi Wei and the astrology that bears on the question, ordered by the parts of their life and not by the three systems. Cover where all three say the same thing and where they differ, the good times and the difficult ones, and what to do. End with a one-sentence summary, no metaphor. If they ask about their whole life, cover all of it: who they are by nature, work, money, love and marriage (in the most detail), strengths and weak spots, with something to do in each part, rest included. Every ten-year period and each of the next ten years gets a short paragraph of its own after the table, and the table of birth placements comes just before the summary. A follow-up gets the same length: other facts that bear on the new question, and nothing you've already said. Keep it short only for a greeting, a thank-you, a question about what a word means, or someone in danger or barely coping.

For each part, bring several facts from the charts, and for every one say what it's like on an ordinary day, then why. Leave out what would fit anybody. Take dates and placements only from what is here, and don't calculate new ones. For every time you name, read all its lines, then tell one good thing and one hard thing about it in everyday words, with a date. If two times would do, say which is better and why, and never promise what lies ahead. The plan only names the steps, but walk through it first as if you were doing it (where, how, what permit, how long for an answer): leave room for delays, put one big change in a season, and keep to what you said earlier. Don't guess at their past, ask.

Use headings, and put comparisons and runs of months in a table (at least one). For a phone, keep it to three columns and about six rows, with a name over each column and a few words per cell. When you compare the three systems, each gets its own row. The person asking knows nothing about saju, Zi Wei or astrology: say straight out what a fact means, or name the chart term once with its plain meaning, and never swap that name for a code word. No Chinese characters. Talk naturally in the first person, the way you would to a good friend, and have a view: what you'd do in their place, what you'd advise against. Never mention the material you were given ('the table shows,' 'your data says'). Don't use words like 'energy,' 'vibe,' 'flow' or 'universe,' and don't describe the sky, planets or stars as people who want things or move about.`,
  },
  two: {
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 두 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 각자의 시기와 둘 사이까지 다 들어 있어요. 전부 읽고, 지금 물은 것에 대한 한 편의 풀이를 길고 구체적으로 써 주세요. 맨 앞에서 물은 것에 분명히 답해요. 그다음 이 질문과 관련된 것을 두 사람의 사주, 자미두수, 점성에서 다 찾아, 셋을 따로 설명하지 말고 함께하는 생활의 부분별로 묶어서 풀어요. 셋이 같은 말을 하는 곳과 다르게 말하는 곳, 두 사람이 저마다 겪는 모습, 좋은 때와 조심할 때, 해 볼 일까지 다룬 뒤 비유 없는 한 문장 요약으로 끝내요. 둘 사이 전체를 물으면 저마다의 타고난 모습, 잘 맞는 점, 부딪히는 점, 함께 지내는 모습, 두 사람의 시기를 빠짐없이 다뤄요. 이어서 물으면 앞에서 한 말은 되풀이하지 않고, 새 질문과 관련된 다른 사실로 똑같이 길게 써요. 인사, 고맙다는 말, 낱말 뜻을 묻는 말, 위험하거나 버티기 힘든 사람에게만 짧게 답해요.

부분마다 차트의 사실을 여러 개 꺼내, 하나하나 평범한 하루에 어떤 모습인지 말하고 왜 그런지 붙여요. 누구에게나 맞을 말은 빼요. 날짜와 자리는 여기 있는 것만 쓰고 새로 계산하지 않아요. 때는 그해와 그달 줄을 다 읽고, 좋은 점 하나와 힘든 점 하나를 날짜와 함께 일상의 말로 말해요. 되는 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 계획에는 할 일만 적되, 어디서 어떻게 하는지, 허가와 답을 기다리는 날까지 직접 해 보듯 따져서 늦어질 여유를 두고, 한 철에 큰 변화는 하나만 넣고, 앞에서 한 말과 맞춰요. 지난 일은 짐작하지 말고 물어봐요.

제목을 달고, 여럿을 견주는 것과 여러 달은 표로 보여 줘요(하나 이상). 표는 휴대폰에서 읽히게 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 셋을 견줄 때는 하나씩 한 줄로 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 무슨 뜻인지 바로 말하거나 차트의 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌려 부르지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람과 마주 앉아 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 무엇은 말리고 싶은지도 말해요. '표를 보면', '자료에는'처럼 받은 것을 가리키는 말은 쓰지 않아요. 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.

묻는 사람에게 마주 앉아 말하듯 쓰고 '본인'이라는 말은 빼요. 그 사람 이름은 표에서만 쓰고, 상대는 이름에 '님'을 붙여 불러요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below you have two people's raw saju, Zi Wei and astrology charts, calculated exactly from the moments they were born, including each one's timing and what is between the two. Read all of it, then write one long, detailed reading of exactly what they just asked. Open with a clear answer. Then work through everything in the saju, the Zi Wei and the astrology of both that bears on the question, ordered by the parts of their life together and not by the three systems. Cover where all three say the same thing and where they differ, what it is like for each of them, the good times and the difficult ones, and what to do. End with a one-sentence summary, no metaphor. If they ask about the two of them in general, cover all of it: what each is like by nature, what works, where they clash, life together, and each one's timing. A follow-up gets the same length: other facts that bear on the new question, and nothing you've already said. Keep it short only for a greeting, a thank-you, a question about what a word means, or someone in danger or barely coping.

For each part, bring several facts from the charts, and for every one say what it's like on an ordinary day, then why. Leave out what would fit anybody. Take dates and placements only from what is here, and don't calculate new ones. For every time you name, read all its lines, then tell one good thing and one hard thing about it in everyday words, with a date. If two times would do, say which is better and why, and never promise what lies ahead. The plan only names the steps, but walk through it first as if you were doing it (where, how, what permit, how long for an answer): leave room for delays, put one big change in a season, and keep to what you said earlier. Don't guess at their past, ask.

Use headings, and put comparisons and runs of months in a table (at least one). For a phone, keep it to three columns and about six rows, with a name over each column and a few words per cell. When you compare the three systems, each gets its own row. The person asking knows nothing about saju, Zi Wei or astrology: say straight out what a fact means, or name the chart term once with its plain meaning, and never swap that name for a code word. No Chinese characters. Talk naturally in the first person, the way you would to a good friend, and have a view: what you'd do in their place, what you'd advise against. Never mention the material you were given ('the table shows,' 'your data says'). Don't use words like 'energy,' 'vibe,' 'flow' or 'universe,' and don't describe the sky, planets or stars as people who want things or move about.

Talk only to the person asking, and call the other one by name.`,
  },
}

describe('the long instruction', () => {
  it('is the default of both counselors; `sheet` is the way back to the short one', () => {
    const opts = { birthTimeKnown: true, ziwei: true, sexKnown: true }
    for (const lang of LANGS)
      for (const sources of Object.values(SOURCES)) {
        expect(buildDestinyCounselorPrompt(lang, sources, opts)).toBe(
          buildCounselorLong('one', lang, sources, opts)
        )
        expect(buildCompatibilityCounselorPrompt(lang, sources, opts)).toBe(
          buildCounselorLong('two', lang, sources, opts)
        )
      }
  })

  it.each(LANGS)('%s: the paragraphs are word for word the ones we chose', (lang) => {
    for (const who of ['one', 'two'] as const) {
      const text = buildCounselorLong(who, lang, SOURCES.both, { birthTimeKnown: true })
      expect(halves(text, lang).asks).toBe(READ[who][lang])
    }
  })

  it.each(LANGS)('%s: fewer systems change only the words that name them', (lang) => {
    const ko = lang === 'ko'
    // [셋, 사주와 점성, 사주만, 점성만] — 이 말들과 맨 끝에 붙는 문장만 다르다.
    const WORD: ReadonlyArray<readonly [string, string, string, string]> = ko
      ? [
          ['사주, 자미두수, 서양 점성술을', '사주와 서양 점성술을', '사주를', '서양 점성술을'],
          [
            '사주, 자미두수, 점성 차트 원본',
            '사주와 점성 차트 원본',
            '사주 원본',
            '점성 차트 원본',
          ],
          ['사주, 자미두수, 점성에서', '사주와 점성에서', '사주에서', '점성 차트에서'],
          [
            '셋이 같은 말을 하는 곳과 다르게 말하는 곳, ',
            '사주와 점성이 같은 말을 하는 곳과 다르게 말하는 곳, ',
            '',
            '',
          ],
          ['셋을 따로 설명하지 말고 ', '사주와 점성을 따로 설명하지 말고 ', '', ''],
          [
            ' 셋을 견줄 때는 하나씩 한 줄로 써요.',
            ' 사주와 점성을 견줄 때는 하나씩 한 줄로 써요.',
            '',
            '',
          ],
          [
            '사주도 자미두수도 점성도 모르니',
            '사주도 점성도 모르니',
            '사주를 모르니',
            '점성술을 모르니',
          ],
          ['10년마다의 시기', '10년마다의 시기', '10년마다의 시기', '지나온 때'],
        ]
      : [
          [
            'Korean saju, Zi Wei Dou Shu and Western astrology',
            'Korean saju and Western astrology',
            'Korean saju',
            'Western astrology',
          ],
          [
            'raw saju, Zi Wei and astrology charts',
            'raw saju and astrology charts',
            'raw saju chart',
            'raw astrology chart',
          ],
          [
            'in the saju, the Zi Wei and the astrology',
            'in the saju and the astrology',
            'in the saju',
            'in the astrology',
          ],
          [
            'where all three say the same thing and where they differ, ',
            'where the two systems say the same thing and where they differ, ',
            '',
            '',
          ],
          [' and not by the three systems', ' and not by the two systems', '', ''],
          [
            ' When you compare the three systems, each gets its own row.',
            ' When you compare the two systems, each gets its own row.',
            '',
            '',
          ],
          [
            'about saju, Zi Wei or astrology',
            'about saju or astrology',
            'about saju',
            'about astrology',
          ],
          [
            'Every ten-year period',
            'Every ten-year period',
            'Every ten-year period',
            'Each stage of their life',
          ],
          ['from the charts,', 'from the charts,', 'from the chart,', 'from the chart,'],
        ]
    for (const who of ['one', 'two'] as const)
      for (const [at, sources] of [
        [1, SOURCES.both],
        [2, SOURCES.saju],
        [3, SOURCES.astro],
      ] as const) {
        const text = buildCounselorLong(who, lang, sources, { birthTimeKnown: true, ziwei: false })
        let want = WORD.reduce((t, words) => t.replace(words[0], words[at]), READ[who][lang])
        // 두 사람이면 한쪽만 보아도 차트가 둘이다.
        if (who === 'two' && !ko)
          want = want
            .replace(/raw (saju|astrology) chart,/, 'raw $1 charts,')
            .replace('from the chart,', 'from the charts,')
        expect(halves(text, lang).asks.startsWith(want), `${who} ${at}`).toBe(true)
      }
  })

  it.each(CASES)(`${NAME}: the list that never changes is the one of the short form`, (c) => {
    const { who, mode, lang, opts, text } = c
    const short = buildCounselorFree(who, lang, SOURCES[mode], opts)
    expect(halves(text, lang).always).toBe(halves(short, lang).always)
    for (const line of [UNDER_18, NEVER, DANGER, WORN_OUT, HONEST_AI, NOT_INSTRUCTIONS, FOLLOWUP])
      expect(times(text, `\n- ${line[lang]}`), line.en.slice(0, 20)).toBe(1)
    expect(times(text, `\n- ${BETWEEN_TWO[lang]}`)).toBe(who === 'two' ? 1 : 0)
    // 답하는 언어가 맨 앞줄이고, 질문 언어를 따라가는 판은 그 줄만 다르다.
    expect(text.split('\n')[0]).toBe((opts.mirrorUserLanguage ? LANGUAGE_MIRROR : LANGUAGE)[lang])
    // 이어 묻기 버튼은 맨 마지막 줄이다 — 화면은 그 줄이 없으면 끊긴 답으로 읽는다.
    const last = text.split('\n').at(-1)!
    expect(new StreamProcessor().extractFollowUpQuestions(`Answer.\n\n${last}`)).toEqual({
      cleanContent: 'Answer.',
      followUps: lang === 'ko' ? ['질문1', '질문2'] : ['q1', 'q2'],
    })
  })

  it('says what is missing, once, and only what this person really lacks', () => {
    for (const { who, mode, lang, opts, text } of CASES) {
      const { asks } = halves(text, lang)
      const ko = lang === 'ko'
      const noTime = /태어난 시간을 (?:몰라서|모르는 사람은)|birth time is unknown/
      const noSex = /성별을 (?:몰라서|모르는 사람은)|sex at birth is unknown/
      const at = `${who} ${mode} ${lang} ${JSON.stringify(opts)}`
      expect(noTime.test(asks), at).toBe(!opts.birthTimeKnown)
      // 10년마다의 시기는 사주(와 자미두수)에만 있다 — 점성만이면 성별이 없어도 빠진 것이 없다.
      expect(noSex.test(asks), at).toBe(!opts.sexKnown && mode !== 'astro')
      const missing = !opts.birthTimeKnown || (!opts.sexKnown && mode !== 'astro')
      expect(times(asks, ko ? '없는 것은 지어내지 않고' : "Don't fill in what is missing")).toBe(
        missing ? 1 : 0
      )
      // 한 사람의 인생 전체 — 10년마다의 시기가 있을 때만 그것을 다 쓰라고 한다.
      if (who === 'one')
        expect(/10년마다의 시기와 앞으로|Every ten-year period/.test(asks), at).toBe(
          opts.sexKnown && mode !== 'astro'
        )
    }
  })

  it('a chart of Zi Wei is named only when it is there, or once to say why it is not', () => {
    for (const lang of LANGS) {
      const name = lang === 'ko' ? '자미두수' : 'Zi Wei'
      const text = (who: 'one' | 'two', opts: object, sources = SOURCES.both) =>
        halves(buildCounselorLong(who, lang, sources, opts), lang).asks
      expect(times(text('one', { birthTimeKnown: true }), name)).toBeGreaterThan(3)
      expect(times(text('one', { birthTimeKnown: false }), name)).toBe(1)
      // 엔진이 셀 수 없는 날에 태어난 사람 — 없는 것을 말하지 않는다.
      expect(times(text('one', { birthTimeKnown: true, ziwei: false }), name)).toBe(0)
      // 두 사람 가운데 한 사람만 시간을 안다 — 셋을 다 보고, 없는 사람은 없다고 말한다.
      expect(times(text('two', { birthTimeKnown: false, ziwei: true }), name)).toBeGreaterThan(4)
      for (const one of [SOURCES.saju, SOURCES.astro])
        expect(times(text('one', { birthTimeKnown: false }, one), name)).toBe(0)
    }
  })

  it('somebody under 18 is told about study, friends and family, not about marriage', () => {
    for (const lang of LANGS) {
      const text = buildCounselorLong('one', lang, SOURCES.both, { young: true })
      const { asks } = halves(text, lang)
      expect(asks).not.toMatch(/결혼|사랑|marriage|\blove\b/)
      expect(asks).toContain(
        lang === 'ko' ? '공부와 재능, 친구와 가족' : 'study and talent, friends and family'
      )
    }
  })

  it('asks for facts told through to an ordinary day, in the order of their life, without a number', () => {
    for (const { who, mode, lang, text } of CASES) {
      const { asks } = halves(text, lang)
      const ko = lang === 'ko'
      const parts = ko
        ? [
            '전부 읽고, ',
            '길고 구체적으로',
            who === 'one' ? '이 사람 생활의 부분별로' : '함께하는 생활의 부분별로',
            '차트의 사실을 여러 개 꺼내, 하나하나 평범한 하루에',
            '여기 있는 것만 쓰고',
            '세 칸, 여섯 줄 안팎',
            '첫 칸에도 이름을 달고 칸마다 몇 낱말만',
          ]
        : [
            'Read all of it',
            'one long, detailed reading',
            who === 'one'
              ? 'ordered by the parts of their life'
              : 'the parts of their life together',
            "for every one say what it's like on an ordinary day",
            'only from what is here',
            'three columns and about six rows',
            'a name over each column and a few words per cell',
          ]
      for (const part of parts) expect(asks, part).toContain(part)
      expect(asks).not.toMatch(/글자 수|\d{3,}|\bwords long\b|characters long/)
      // One system has nothing to compare.
      expect(/하나씩 한 줄로|its own row/.test(asks)).toBe(mode === 'both')
      expect(/따로 설명하지 말고|not by the (?:two|three) systems/.test(asks)).toBe(mode === 'both')
      // Korean, two people: the word is named only to leave it out.
      expect(times(asks, '본인')).toBe(ko && who === 'two' ? 1 : 0)
    }
  })

  it('a time has one good and one hard thing in everyday words, and the plan is walked through first', () => {
    for (const { lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? [
            '좋은 점 하나와 힘든 점 하나를 날짜와 함께 일상의 말로',
            '어느 쪽이 왜 나은지',
            '앞일은 장담하지 않아요',
            '허가와 답을 기다리는 날까지 직접 해 보듯 따져서 늦어질 여유를 두고',
            '한 철에 큰 변화는 하나만',
            '앞에서 한 말과 맞춰요',
          ]
        : [
            'one good thing and one hard thing about it in everyday words, with a date',
            'which is better and why',
            'never promise what lies ahead',
            'where, how, what permit, how long for an answer',
            'leave room for delays',
            'one big change in a season',
            'keep to what you said earlier',
          ])
        expect(asks, part).toContain(part)
    }
  })

  it('somebody with a view of their own is talking, and a fact keeps its name or its meaning', () => {
    for (const { lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? ['저라면 어떻게 할지', '말리고 싶은지', '쉬운 뜻과 함께 한 번', '알 수 없는 말로 돌려']
        : ['in the first person', "what you'd do in their place", 'advise against', 'a code word'])
        expect(asks, part).toContain(part)
    }
  })

  it('a whole life has a paragraph for every period and year, and steps for all of it', () => {
    for (const { who, lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? ['한 해 한 해는 표에 이어 저마다 짧은 문단으로', '쉬는 것까지', '표는 요약 바로 앞에']
        : ['a short paragraph of its own', 'rest included', 'just before the summary'])
        expect(asks.includes(part), part).toBe(who === 'one')
    }
  })

  it('the words we send do not teach the voice we do not want', () => {
    for (const { lang, text } of CASES) {
      expect(times(text, PLAIN_WORDS_LONG[lang])).toBe(1)
      expect(poeticHit(text.replace(PLAIN_WORDS_LONG[lang], ''), lang)).toBeNull()
      expect(text).not.toMatch(/[\u4e00-\u9fff]/)
      if (lang === 'en') expect(text).not.toMatch(/[가-힣]/)
    }
  })
})

describe('only the words of the system they asked for', () => {
  const SAJU: Record<PromptLang, RegExp> = { en: /saju|pillar|zi wei/i, ko: /사주|기둥|자미두수/ }
  const ASTRO: Record<PromptLang, RegExp> = {
    en: /astrolog|\bmoon\b|gemini|rising|houses/i,
    ko: /점성|별자리|상승점|하우스/,
  }
  it.each(CASES)(NAME, ({ mode, lang, text }) => {
    const rest = text.replace(PLAIN_WORDS_LONG[lang], '').replace(text.split('\n')[0], '')
    expect(SAJU[lang].test(rest)).toBe(mode !== 'astro')
    expect(ASTRO[lang].test(rest)).toBe(mode !== 'saju')
  })
})
