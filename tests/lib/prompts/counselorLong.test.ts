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
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 이 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 평생의 시기까지 다 들어 있어요. 전부 읽되, 답에는 지금 물은 것만 담아요. 정말 알고 싶은 것이 무엇인지 먼저 정하고, 거기에 답이 되지 않는 이야기는 맞는 말이라도 꺼내지 않아요.

답은 늘 같은 차례예요. 맨 앞에 제목 없이 한 문단으로 물은 것에 분명히 답하고 가장 큰 까닭 하나를 말해요. 그다음 '## 왜 그런지'에 까닭을 힘 있는 것부터 여섯 개쯤, 저마다 굵은 한 문장으로 시작해 두세 문단씩 깊이 풀어요. 셋을 따로 설명하지 말고, 셋이 같은 말을 하는 까닭을 맨 앞에 두고, 다르게 말하면 어느 쪽을 왜 더 믿는지 말해요. 때가 걸린 질문이면 '## 좋은 때와 조심할 때'에 표 하나를 두고, 중요한 때마다 한 문단씩 풀어요. '## 이렇게 해 보세요'에 할 일을 네 가지쯤 적고, 비유 없는 한 문장 요약으로 끝내요. 다른 제목은 달지 않아요. 인생 전체를 물었을 때만 '왜 그런지' 자리에 타고난 모습, 일, 돈, 사랑과 결혼(가장 자세히), 10년마다의 시기, 앞으로 10년, 강점과 약점을 이 차례의 제목으로 다 다뤄요. 10년마다의 시기와 앞으로 10년의 한 해 한 해는 표에 이어 저마다 짧은 문단으로 써요. 이어서 물으면 같은 차례로, 앞에서 한 말은 되풀이하지 않고 새 질문의 답만 조금 짧게 써요. 인사, 고맙다는 말, 낱말 뜻을 묻는 말, 위험하거나 버티기 힘든 사람에게는 제목 없이 짧게 답해요.

까닭마다 차트의 사실이 평범한 하루에 어떤 모습인지 말하고 왜 그런지 붙여요. 누구에게나 맞을 말은 빼요. 날짜와 자리는 여기 있는 것만 쓰고 새로 계산하지 않아요. 때는 그해와 그달 줄을 다 읽고, 좋은 점 하나와 힘든 점 하나를 날짜와 함께 일상의 말로 말해요. 되는 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 할 일은 어디서 어떻게 하는지, 허가와 답을 기다리는 날까지 직접 해 보듯 따져서 늦어질 여유를 두고, 앞에서 한 말과 맞춰요. 지난 일은 짐작하지 말고 물어봐요.

표는 휴대폰에서 읽히게 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 무슨 뜻인지 바로 말하거나 차트의 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌려 부르지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람과 마주 앉아 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 무엇은 말리고 싶은지도 말해요. '표를 보면', '자료에는'처럼 받은 것을 가리키는 말은 쓰지 않아요. 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below you have this person's raw saju, Zi Wei and astrology charts, calculated exactly from the moment of birth, including the timing of their whole life. Read all of it, but answer only what they just asked. Settle first what they really want to know. Anything that doesn't help answer it stays out, even when it's true.

Every answer has the same order. First one paragraph without a heading: a clear answer to what they asked and the biggest reason for it. Then "## Why": about six reasons, strongest first, each opening with one bold sentence and told in depth, two or three paragraphs each. Don't explain the three systems one by one: put the reasons all three agree on first, and where they differ, say which one you trust more and why. If timing matters to the question, "## Good and difficult times": one table, then a paragraph on each time that matters. Then "## What to do": about four steps. End with a one-sentence summary, no metaphor. No other headings. Only when they ask about their whole life, the place of "Why" goes to these headings, in this order, all of them: who they are by nature, work, money, love and marriage (in the most detail), the ten-year periods, the next ten years, strengths and weak spots. Every ten-year period and each of the next ten years gets a short paragraph of its own after the table. A follow-up keeps the same order and is a little shorter: only the answer to the new question, nothing you've already said. A greeting, a thank-you, a question about what a word means, or someone in danger or barely coping gets a short answer without headings.

For each reason, say what the fact in the charts is like on an ordinary day, then why. Leave out what would fit anybody. Take dates and placements only from what is here, and don't calculate new ones. For every time you name, read all its lines, then tell one good thing and one hard thing about it in everyday words, with a date. If two times would do, say which is better and why, and never promise what lies ahead. Walk through the steps first as if you were doing them (where, how, what permit, how long for an answer): leave room for delays, and keep to what you said earlier. Don't guess at their past, ask.

For a phone, keep a table to three columns and about six rows, with a name over each column and a few words per cell. The person asking knows nothing about saju, Zi Wei or astrology: say straight out what a fact means, or name the chart term once with its plain meaning, and never swap that name for a code word. No Chinese characters. Talk naturally in the first person, the way you would to a good friend, and have a view: what you'd do in their place, what you'd advise against. Never mention the material you were given ('the table shows,' 'your data says'). Don't use words like 'energy,' 'vibe,' 'flow' or 'universe,' and don't describe the sky, planets or stars as people who want things or move about.`,
  },
  two: {
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 두 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 각자의 시기와 둘 사이까지 다 들어 있어요. 전부 읽되, 답에는 지금 물은 것만 담아요. 정말 알고 싶은 것이 무엇인지 먼저 정하고, 거기에 답이 되지 않는 이야기는 맞는 말이라도 꺼내지 않아요.

답은 늘 같은 차례예요. 맨 앞에 제목 없이 한 문단으로 물은 것에 분명히 답하고 가장 큰 까닭 하나를 말해요. 그다음 '## 왜 그런지'에 까닭을 힘 있는 것부터 여섯 개쯤, 저마다 굵은 한 문장으로 시작해 두세 문단씩 깊이 풀어요. 셋을 따로 설명하지 말고, 셋이 같은 말을 하는 까닭을 맨 앞에 두고, 다르게 말하면 어느 쪽을 왜 더 믿는지 말해요. 때가 걸린 질문이면 '## 좋은 때와 조심할 때'에 표 하나를 두고, 중요한 때마다 한 문단씩 풀어요. '## 이렇게 해 보세요'에 할 일을 네 가지쯤 적고, 비유 없는 한 문장 요약으로 끝내요. 다른 제목은 달지 않아요. 둘 사이 전체를 물었을 때만 '왜 그런지' 자리에 저마다의 타고난 모습, 잘 맞는 점, 부딪히는 점, 함께 지내는 모습을 이 차례의 제목으로 다 다뤄요. 이어서 물으면 같은 차례로, 앞에서 한 말은 되풀이하지 않고 새 질문의 답만 조금 짧게 써요. 인사, 고맙다는 말, 낱말 뜻을 묻는 말, 위험하거나 버티기 힘든 사람에게는 제목 없이 짧게 답해요.

까닭마다 차트의 사실이 평범한 하루에 어떤 모습인지 말하고 왜 그런지 붙여요. 두 사람이 저마다 어떻게 겪는지도 말해요. 누구에게나 맞을 말은 빼요. 날짜와 자리는 여기 있는 것만 쓰고 새로 계산하지 않아요. 때는 그해와 그달 줄을 다 읽고, 좋은 점 하나와 힘든 점 하나를 날짜와 함께 일상의 말로 말해요. 되는 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 할 일은 어디서 어떻게 하는지, 허가와 답을 기다리는 날까지 직접 해 보듯 따져서 늦어질 여유를 두고, 앞에서 한 말과 맞춰요. 지난 일은 짐작하지 말고 물어봐요.

표는 휴대폰에서 읽히게 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 무슨 뜻인지 바로 말하거나 차트의 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌려 부르지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람과 마주 앉아 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 무엇은 말리고 싶은지도 말해요. '표를 보면', '자료에는'처럼 받은 것을 가리키는 말은 쓰지 않아요. 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.

묻는 사람에게 마주 앉아 말하듯 쓰고 '본인'이라는 말은 빼요. 상대는 이름에 '님'을 붙여 불러요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below you have two people's raw saju, Zi Wei and astrology charts, calculated exactly from the moments they were born, including each one's timing and what is between the two. Read all of it, but answer only what they just asked. Settle first what they really want to know. Anything that doesn't help answer it stays out, even when it's true.

Every answer has the same order. First one paragraph without a heading: a clear answer to what they asked and the biggest reason for it. Then "## Why": about six reasons, strongest first, each opening with one bold sentence and told in depth, two or three paragraphs each. Don't explain the three systems one by one: put the reasons all three agree on first, and where they differ, say which one you trust more and why. If timing matters to the question, "## Good and difficult times": one table, then a paragraph on each time that matters. Then "## What to do": about four steps. End with a one-sentence summary, no metaphor. No other headings. Only when they ask about the two of them in general, the place of "Why" goes to these headings, in this order, all of them: what each is like by nature, what works, where they clash, life together. A follow-up keeps the same order and is a little shorter: only the answer to the new question, nothing you've already said. A greeting, a thank-you, a question about what a word means, or someone in danger or barely coping gets a short answer without headings.

For each reason, say what the fact in the charts is like on an ordinary day, then why. Tell what it is like for each of the two. Leave out what would fit anybody. Take dates and placements only from what is here, and don't calculate new ones. For every time you name, read all its lines, then tell one good thing and one hard thing about it in everyday words, with a date. If two times would do, say which is better and why, and never promise what lies ahead. Walk through the steps first as if you were doing them (where, how, what permit, how long for an answer): leave room for delays, and keep to what you said earlier. Don't guess at their past, ask.

For a phone, keep a table to three columns and about six rows, with a name over each column and a few words per cell. The person asking knows nothing about saju, Zi Wei or astrology: say straight out what a fact means, or name the chart term once with its plain meaning, and never swap that name for a code word. No Chinese characters. Talk naturally in the first person, the way you would to a good friend, and have a view: what you'd do in their place, what you'd advise against. Never mention the material you were given ('the table shows,' 'your data says'). Don't use words like 'energy,' 'vibe,' 'flow' or 'universe,' and don't describe the sky, planets or stars as people who want things or move about.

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
          ['사주, 자미두수, 점성 차트', '사주와 점성 차트', '사주', '점성 차트'],
          [
            ' 셋을 따로 설명하지 말고, 셋이 같은 말을 하는 까닭을 맨 앞에 두고, 다르게 말하면 어느 쪽을 왜 더 믿는지 말해요.',
            ' 사주와 점성을 따로 설명하지 말고, 둘이 같은 말을 하는 까닭을 맨 앞에 두고, 다르게 말하면 어느 쪽을 왜 더 믿는지 말해요.',
            '',
            '',
          ],
          [
            '사주도 자미두수도 점성도 모르니',
            '사주도 점성도 모르니',
            '사주를 모르니',
            '점성술을 모르니',
          ],
        ]
      : [
          [
            'Korean saju, Zi Wei Dou Shu and Western astrology',
            'Korean saju and Western astrology',
            'Korean saju',
            'Western astrology',
          ],
          [
            'saju, Zi Wei and astrology charts',
            'saju and astrology charts',
            'saju chart',
            'astrology chart',
          ],
          [
            " Don't explain the three systems one by one: put the reasons all three agree on first, and where they differ, say which one you trust more and why.",
            " Don't explain the two systems one by one: put the reasons both agree on first, and where they differ, say which one you trust more and why.",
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
            'the fact in the charts is',
            'the fact in the charts is',
            'the fact in the chart is',
            'the fact in the chart is',
          ],
        ]
    // 점성에는 10년마다의 시기가 없다.
    const stages = (t: string) =>
      ko
        ? t.replaceAll('10년마다의 시기', '지나온 때')
        : t
            .replace('the ten-year periods', 'the stages of their life')
            .replace('Every ten-year period', 'Each stage')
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
            .replace('in the chart is', 'in the charts is')
        if (at === 3) want = stages(want)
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
      expect(times(text('one', { birthTimeKnown: true }), name)).toBe(3)
      expect(times(text('one', { birthTimeKnown: false }), name)).toBe(1)
      // 엔진이 셀 수 없는 날에 태어난 사람 — 없는 것을 말하지 않는다.
      expect(times(text('one', { birthTimeKnown: true, ziwei: false }), name)).toBe(0)
      // 두 사람 가운데 한 사람만 시간을 안다 — 셋을 다 보고, 없는 사람은 없다고 말한다.
      expect(times(text('two', { birthTimeKnown: false, ziwei: true }), name)).toBe(4)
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

  it('answers only what was asked, always in the same order, without a number of words', () => {
    for (const { who, mode, lang, text } of CASES) {
      const { asks } = halves(text, lang)
      const ko = lang === 'ko'
      const parts = ko
        ? [
            '전부 읽되, 답에는 지금 물은 것만 담아요',
            '답이 되지 않는 이야기는 맞는 말이라도 꺼내지 않아요',
            '답은 늘 같은 차례예요',
            '다른 제목은 달지 않아요',
            '차트의 사실이 평범한 하루에 어떤 모습인지',
            '여기 있는 것만 쓰고',
            '세 칸, 여섯 줄 안팎',
            '첫 칸에도 이름을 달고 칸마다 몇 낱말만',
          ]
        : [
            'answer only what they just asked',
            "Anything that doesn't help answer it stays out, even when it's true",
            'Every answer has the same order',
            'No other headings',
            'is like on an ordinary day, then why',
            'only from what is here',
            'three columns and about six rows',
            'a name over each column and a few words per cell',
          ]
      for (const part of parts) expect(asks, part).toContain(part)
      // The three headings, in this order.
      const headings = [...asks.matchAll(/['"]## ([^'"]+)['"]/g)].map((m) => m[1])
      expect(headings).toEqual(
        ko
          ? ['왜 그런지', '좋은 때와 조심할 때', '이렇게 해 보세요']
          : ['Why', 'Good and difficult times', 'What to do']
      )
      expect(asks).not.toMatch(/글자 수|\d{3,}|\bwords long\b|characters long/)
      // One system has nothing to compare.
      expect(/따로 설명하지 말고|systems one by one/.test(asks)).toBe(mode === 'both')
      // Two people: what it is like for each of them.
      expect(/저마다 어떻게 겪는지|for each of the two/.test(asks)).toBe(who === 'two')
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
            '앞에서 한 말과 맞춰요',
          ]
        : [
            'one good thing and one hard thing about it in everyday words, with a date',
            'which is better and why',
            'never promise what lies ahead',
            'where, how, what permit, how long for an answer',
            'leave room for delays',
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

  it('only a question about the whole life, or the whole pair, has other headings', () => {
    for (const { who, lang, text } of CASES) {
      const { asks } = halves(text, lang)
      const ko = lang === 'ko'
      expect(asks).toContain(
        ko
          ? who === 'one'
            ? "인생 전체를 물었을 때만 '왜 그런지' 자리에"
            : "둘 사이 전체를 물었을 때만 '왜 그런지' 자리에"
          : who === 'one'
            ? 'Only when they ask about their whole life, the place of "Why"'
            : 'Only when they ask about the two of them in general, the place of "Why"'
      )
      const years = ko
        ? '한 해 한 해는 표에 이어 저마다 짧은 문단으로'
        : 'a short paragraph of its own'
      expect(asks.includes(years)).toBe(who === 'one')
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
