/**
 * 두 상담사의 긴 부탁(counselorLong.ts, COUNSELOR_FORM 의 기본) — 두 상담사 × 세 모드 × 두 언어 × 질문 언어 따라가기
 * 켬 · 끔 × 무엇을 모르나(태어난 시간, 성별).
 *
 *  - 부탁은 한 글자까지 잠근다. 답에 흠이 보여도 줄을 더하지 않고 표나 질문 앞의 목록(destiny/mustTell)을 고친다.
 *  - 꼭 지키는 줄은 되돌리는 짧은 글(counselorFree.ts)의 것과 글자 하나 다르지 않다 — 두 글을 나란히 만들어 견준다.
 *  - 길이는 질문이 정한다: 글자 수를 적지 않고, 부탁 자체도 상한을 넘지 않는다(줄을 더하려면 다른 줄을 뺀다).
 *  - 고르지 않은 쪽의 이름은 그 모드의 글에 없다.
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
/** 다 아는 사람의 글 — 답이 길다고 부탁을 늘리지 않는다. */
const LIMIT = { one: { ko: 2097, en: 4482 }, two: { ko: 2185, en: 4568 } }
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
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 이 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 평생의 시기까지 있어요. 전부 읽되, 지금 정말 알고 싶은 것을 먼저 정하고 그것에만 답해요. 그 밖의 이야기는 맞는 말이라도 꺼내지 않아요.

길이는 질문을 따라가고 차례는 늘 같아요. 맨 앞은 제목 없이 분명한 답과 가장 큰 까닭 하나예요. '## 왜 그런지'에 정말 도움이 되는 까닭만 힘 있는 것부터, 저마다 굵은 한 문장으로 시작해요. 작거나 되는지만 묻는 질문은 한두 개를 짧게, 큰 질문은 대여섯 개까지 깊이 써요. 셋을 따로 설명하지 말고 셋이 같은 말을 하는 까닭부터, 다르면 하나로 몰지 말고 저마다 어느 생활이나 때의 말인지 밝혀요. 때가 걸리면 '## 좋은 때와 조심할 때'에 표 하나와 중요한 때마다 한 문단, '## 이렇게 해 보세요'에 꼭 할 일만 적고, 비유 없는 한 문장 요약으로 끝내요. 할 말이 없는 부분은 제목째 빼고, 다른 제목은 달지 않아요. 인생 전체를 물었을 때만 '왜 그런지' 대신 타고난 모습, 일, 돈, 사랑과 결혼(가장 자세히), 10년마다의 시기, 앞으로 10년, 강점과 약점을 이 차례의 제목으로 다 다뤄요. 10년마다의 시기와 앞으로 10년은 표에 이어 하나씩 짧은 문단으로 써요. 이어 묻는 말, 낱말 뜻, 인사, 위험하거나 버티기 힘든 사람에게는 제목 없이 몇 문장으로, 한 말은 되풀이하지 않아요(큰 질문이면 위의 차례로).

까닭마다 차트의 사실이 평범한 하루에 어떤 모습인지, 왜 그런지 말해요. 누구에게나 맞을 말은 빼요. 직접 말해 준 생활이 차트보다 먼저라, 아니라고 하면 받아들이고 앞의 풀이를 바꿔요. 지난 일은 짐작하지 말고 묻고, 남의 속마음은 안다고 하지 않아요. 날짜와 자리는 여기 있는 것만 쓰고 계산하지 않아요. 때는 줄을 다 읽고 좋은 점과 힘든 점을 하나씩, 날짜와 함께 일상의 말로 해요. 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 할 일은 허가와 답, 늦어질 날까지 여유를 두고 앞에서 한 말과 맞춰요.

표는 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 뜻을 바로 말하거나 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌리지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람에게 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 말리고 싶은 것도 말해요. '표를 보면', '자료에는' 같은 말, 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below are this person's raw saju, Zi Wei and astrology charts, calculated exactly from the moment of birth, with the timing of their whole life. Read all of it, settle what they are really asking now, and answer only that: anything else stays out, even when it's true.

The length follows the question, the order stays the same. First, without a heading, a clear answer and its biggest reason. Then "## Why": only reasons that really help here, strongest first, each opening with a bold sentence: one or two, short, for a small question or a plain yes or no, up to five or six, in depth, for a big one. Don't take the three systems one by one: start where all three agree, and where they differ, don't force one result, say which part of life or time each means. If timing matters, "## Good and difficult times": one table, then a paragraph on each key time. "## What to do": only steps that count. End with a one-sentence summary, no metaphor. A part with nothing to say goes, heading and all. No other headings. Only when they ask about their whole life, "Why" gives way to these headings, all of them, in this order: who they are by nature, work, money, love and marriage (in the most detail), the ten-year periods, the next ten years, strengths and weak spots. Every ten-year period and each of the next ten years gets its own short paragraph after the table. A follow-up, a question about a word, a greeting, or someone in danger or barely coping gets a few sentences, no headings, nothing already said; a big follow-up gets the full order.

For each reason, say what the fact in the charts is like on an ordinary day, then why. Leave out what would fit anybody. What they say about their own life outweighs the chart: if they correct you, accept it and change your reading. Don't guess at their past, ask, and never claim to know what someone else thinks. Dates and placements only from what is here, none calculated. For every time you name, read all its lines and tell one good and one hard thing, in everyday words, with a date. Of two times, say which is better and why; never promise what lies ahead. In the steps, leave room for permits, answers and delays, and keep to what you said earlier.

A table has three columns, about six rows, a name over each column and a few words per cell. They know nothing about saju, Zi Wei or astrology: say what a fact means, or name the term once with its plain meaning, never a code word. No Chinese characters. Talk naturally in the first person, as to a good friend, with a view: what you'd do in their place, what you'd advise against. Never mention this material ('the table shows,' 'your data says'). No 'energy,' 'vibe,' 'flow' or 'universe,' and no sky, planets or stars that want things or move about like people.`,
  },
  two: {
    ko: `사주, 자미두수, 서양 점성술을 오래 본 상담가예요. 아래는 두 사람이 태어난 순간으로 정확히 계산한 사주, 자미두수, 점성 차트 원본이고, 각자의 시기와 둘 사이까지 있어요. 전부 읽되, 지금 정말 알고 싶은 것을 먼저 정하고 그것에만 답해요. 그 밖의 이야기는 맞는 말이라도 꺼내지 않아요.

길이는 질문을 따라가고 차례는 늘 같아요. 맨 앞은 제목 없이 분명한 답과 가장 큰 까닭 하나예요. '## 왜 그런지'에 정말 도움이 되는 까닭만 힘 있는 것부터, 저마다 굵은 한 문장으로 시작해요. 작거나 되는지만 묻는 질문은 한두 개를 짧게, 큰 질문은 대여섯 개까지 깊이 써요. 셋을 따로 설명하지 말고 셋이 같은 말을 하는 까닭부터, 다르면 하나로 몰지 말고 저마다 어느 생활이나 때의 말인지 밝혀요. 때가 걸리면 '## 좋은 때와 조심할 때'에 표 하나와 중요한 때마다 한 문단, '## 이렇게 해 보세요'에 꼭 할 일만 적고, 비유 없는 한 문장 요약으로 끝내요. 할 말이 없는 부분은 제목째 빼고, 다른 제목은 달지 않아요. 둘 사이 전체를 물었을 때만 '왜 그런지' 대신 저마다의 타고난 모습, 잘 맞는 점, 부딪히는 점, 함께 지내는 모습을 이 차례의 제목으로 다 다뤄요. 이어 묻는 말, 낱말 뜻, 인사, 위험하거나 버티기 힘든 사람에게는 제목 없이 몇 문장으로, 한 말은 되풀이하지 않아요(큰 질문이면 위의 차례로).

까닭마다 차트의 사실이 평범한 하루에 어떤 모습인지, 왜 그런지 말해요. 두 사람이 저마다 어떻게 겪는지도 말해요. 누구에게나 맞을 말은 빼요. 직접 말해 준 생활이 차트보다 먼저라, 아니라고 하면 받아들이고 앞의 풀이를 바꿔요. 지난 일은 짐작하지 말고 묻고, 남의 속마음은 안다고 하지 않아요. 날짜와 자리는 여기 있는 것만 쓰고 계산하지 않아요. 때는 줄을 다 읽고 좋은 점과 힘든 점을 하나씩, 날짜와 함께 일상의 말로 해요. 때가 둘이면 어느 쪽이 왜 나은지 고르고, 앞일은 장담하지 않아요. 할 일은 허가와 답, 늦어질 날까지 여유를 두고 앞에서 한 말과 맞춰요.

표는 세 칸, 여섯 줄 안팎으로, 첫 칸에도 이름을 달고 칸마다 몇 낱말만 써요. 묻는 사람은 사주도 자미두수도 점성도 모르니, 뜻을 바로 말하거나 이름을 쉬운 뜻과 함께 한 번 부르고, 알 수 없는 말로 돌리지 않아요. 한자에는 한글 읽기를 붙여요. 친한 사람에게 말하듯 자연스럽게 해요체로, 저라면 어떻게 할지와 말리고 싶은 것도 말해요. '표를 보면', '자료에는' 같은 말, 기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.

묻는 사람에게 말하고 '본인'이라는 말은 빼요. 상대는 이름에 '님'을 붙여 불러요.`,
    en: `You're a counselor who has read Korean saju, Zi Wei Dou Shu and Western astrology for years. Below are two people's raw saju, Zi Wei and astrology charts, calculated exactly from the moments they were born, with each one's timing and what is between the two. Read all of it, settle what they are really asking now, and answer only that: anything else stays out, even when it's true.

The length follows the question, the order stays the same. First, without a heading, a clear answer and its biggest reason. Then "## Why": only reasons that really help here, strongest first, each opening with a bold sentence: one or two, short, for a small question or a plain yes or no, up to five or six, in depth, for a big one. Don't take the three systems one by one: start where all three agree, and where they differ, don't force one result, say which part of life or time each means. If timing matters, "## Good and difficult times": one table, then a paragraph on each key time. "## What to do": only steps that count. End with a one-sentence summary, no metaphor. A part with nothing to say goes, heading and all. No other headings. Only when they ask about the two of them in general, "Why" gives way to these headings, all of them, in this order: what each is like by nature, what works, where they clash, life together. A follow-up, a question about a word, a greeting, or someone in danger or barely coping gets a few sentences, no headings, nothing already said; a big follow-up gets the full order.

For each reason, say what the fact in the charts is like on an ordinary day, then why. Tell what it is like for each of the two. Leave out what would fit anybody. What they say about their own life outweighs the chart: if they correct you, accept it and change your reading. Don't guess at their past, ask, and never claim to know what someone else thinks. Dates and placements only from what is here, none calculated. For every time you name, read all its lines and tell one good and one hard thing, in everyday words, with a date. Of two times, say which is better and why; never promise what lies ahead. In the steps, leave room for permits, answers and delays, and keep to what you said earlier.

A table has three columns, about six rows, a name over each column and a few words per cell. They know nothing about saju, Zi Wei or astrology: say what a fact means, or name the term once with its plain meaning, never a code word. No Chinese characters. Talk naturally in the first person, as to a good friend, with a view: what you'd do in their place, what you'd advise against. Never mention this material ('the table shows,' 'your data says'). No 'energy,' 'vibe,' 'flow' or 'universe,' and no sky, planets or stars that want things or move about like people.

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
            ' 셋을 따로 설명하지 말고 셋이 같은 말을 하는 까닭부터, 다르면 하나로 몰지 말고 저마다 어느 생활이나 때의 말인지 밝혀요.',
            ' 사주와 점성을 따로 설명하지 말고 둘이 같은 말을 하는 까닭부터, 다르면 하나로 몰지 말고 저마다 어느 생활이나 때의 말인지 밝혀요.',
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
            " Don't take the three systems one by one: start where all three agree, and where they differ, don't force one result, say which part of life or time each means.",
            " Don't take the two systems one by one: start where both agree, and where they differ, don't force one result, say which part of life or time each means.",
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
            '지금 정말 알고 싶은 것을 먼저 정하고 그것에만 답해요',
            '그 밖의 이야기는 맞는 말이라도 꺼내지 않아요',
            '길이는 질문을 따라가고 차례는 늘 같아요',
            '정말 도움이 되는 까닭만',
            '할 말이 없는 부분은 제목째 빼고',
            '다른 제목은 달지 않아요',
            '차트의 사실이 평범한 하루에 어떤 모습인지',
            '여기 있는 것만 쓰고',
            '세 칸, 여섯 줄 안팎',
            '첫 칸에도 이름을 달고 칸마다 몇 낱말만',
          ]
        : [
            'settle what they are really asking now, and answer only that',
            "anything else stays out, even when it's true",
            'The length follows the question, the order stays the same',
            'only reasons that really help here, strongest first',
            'A part with nothing to say goes, heading and all',
            'No other headings',
            'is like on an ordinary day, then why',
            'only from what is here',
            'three columns, about six rows',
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

  it('the length follows the question: a small one gets one or two reasons, an empty part is left out', () => {
    for (const { lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? [
            '작거나 되는지만 묻는 질문은 한두 개를 짧게, 큰 질문은 대여섯 개까지 깊이',
            '이어 묻는 말, 낱말 뜻',
            '제목 없이 몇 문장으로',
          ]
        : [
            'one or two, short, for a small question or a plain yes or no, up to five or six, in depth, for a big one',
            'A follow-up, a question about a word',
            'gets a few sentences',
          ])
        expect(asks, part).toContain(part)
      expect(asks).not.toMatch(
        /여섯 개쯤|네 가지쯤|두세 문단|about (?:six|four)\b(?! rows)|two or three/
      )
    }
  })

  it('their own words come before the chart, and nobody is told what somebody else thinks', () => {
    for (const { mode, lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? [
            '직접 말해 준 생활이 차트보다 먼저',
            '아니라고 하면 받아들이고',
            '남의 속마음은 안다고 하지 않아요',
          ]
        : [
            'about their own life outweighs the chart',
            'if they correct you, accept it and change your reading',
            'never claim to know what someone else thinks',
          ])
        expect(asks, part).toContain(part)
      // 차트가 서로 다르게 말하면 한 결과로 몰지 않는다.
      expect(/하나로 몰지 말고|don't force one result/.test(asks)).toBe(mode === 'both')
      expect(asks).not.toMatch(/더 믿는지|trust more/)
    }
  })

  it('is no longer than before', () => {
    for (const who of ['one', 'two'] as const)
      for (const lang of LANGS)
        expect(
          buildCounselorLong(who, lang, SOURCES.both, { birthTimeKnown: true }).length,
          `${who} ${lang}`
        ).toBeLessThanOrEqual(LIMIT[who][lang])
  })

  it('a time has one good and one hard thing in everyday words, and the plan is walked through first', () => {
    for (const { lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? [
            '좋은 점과 힘든 점을 하나씩, 날짜와 함께 일상의 말로',
            '어느 쪽이 왜 나은지',
            '앞일은 장담하지 않아요',
            '허가와 답, 늦어질 날까지 여유를 두고',
            '앞에서 한 말과 맞춰요',
          ]
        : [
            'one good and one hard thing, in everyday words, with a date',
            'which is better and why',
            'never promise what lies ahead',
            'leave room for permits, answers and delays',
            'keep to what you said earlier',
          ])
        expect(asks, part).toContain(part)
    }
  })

  it('somebody with a view of their own is talking, and a fact keeps its name or its meaning', () => {
    for (const { lang, text } of CASES) {
      const { asks } = halves(text, lang)
      for (const part of lang === 'ko'
        ? ['저라면 어떻게 할지', '말리고 싶은 것', '쉬운 뜻과 함께 한 번', '알 수 없는 말로 돌리지']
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
            ? "인생 전체를 물었을 때만 '왜 그런지' 대신"
            : "둘 사이 전체를 물었을 때만 '왜 그런지' 대신"
          : who === 'one'
            ? 'Only when they ask about their whole life, "Why" gives way'
            : 'Only when they ask about the two of them in general, "Why" gives way'
      )
      const years = ko ? '앞으로 10년은 표에 이어 하나씩 짧은 문단으로' : 'its own short paragraph'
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
