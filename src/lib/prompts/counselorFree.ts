/**
 * The short instruction both counselors (destiny and couple) speak by — the default form
 * (COUNSELOR_FORM, config/counselorForm.ts).
 *
 * 왜 이렇게 짧은가: 눈 가린 비교 여덟 번에서 규칙과 자료 표가 길수록 답이 서로 닮고 딱딱해졌다. 이 짧은 부탁과 짧은
 * 사실표(counselorSheet · coupleSheet)가 마지막 비교에서 이겼다. 답에 흠이 보여도 줄을 더하지 않는다 — 있는 말을
 * 바꾸거나 사실표를 고친다. 글자 수는 tests/lib/prompts/counselorFree.test.ts 가 잠근다.
 *
 * 나누는 일: 자리 · 날짜 · 돕는 것과 부담 · 고른 때는 코드가 사실표에 적고, 그것이 그 사람에게 무슨 뜻인지는 AI 가 읽는다.
 *
 * Order: language line, three paragraphs, the sentences for this case (two people, one system, no
 * birth time), the safety list. The first and the last part are the same lines as in counselorRules.
 * KO and EN sit side by side: change one, change the other in the same place.
 */
import {
  alwaysList,
  bi,
  DANGER,
  FOLLOWUP,
  HONEST_AI,
  LANGUAGE,
  LANGUAGE_MIRROR,
  modeOf,
  NEVER,
  NOT_INSTRUCTIONS,
  UNDER_18,
  WORN_OUT,
  type Bilingual,
  type CounselorPromptOptions,
  type DestinySources,
  type PerMode,
  type PromptLang,
} from './counselorRules'

/** 답에 싫어하는 말이 나오지 않게 그 말을 부르는 단 한 줄 — 말투 테스트는 이 줄만 빼고 본다. */
export const PLAIN_WORDS = bi(
  `쉬운 말로 쓰고, 한자, 기둥, 각도, 기운·흐름·결·에너지 같은 말, 하늘·별이 사람처럼 움직이는 말은 쓰지 않아요.`,
  `Plain words: no Chinese characters, pillars or degrees, no energy or flow, no stars or letters that want things.`
)

/** 한 모드의 세 문단에서 달라지는 말 — 고르지 않은 쪽의 이름과 낱말은 그 모드의 글에 없다. */
interface ModeWords {
  /** 무엇을 읽는 사람인가. */
  reads: Bilingual
  /** 사실표에서 옮기는 것. 영어는 어느 모드나 'placements' 한 낱말이다. */
  placesKo: string
  /** 누가 읽는 대로 푸나. */
  tradition: Bilingual
  /** 차트의 말을 어떻게 부르나. */
  example: Bilingual
}
const WORDS: PerMode<ModeWords> = {
  both: {
    reads: bi(`사주와 서양 점성술을`, `Korean saju and Western astrology`),
    placesKo: `글자와 별자리 위치, 날짜는`,
    tradition: bi(`두 전통이`, `both traditions do`),
    example: bi(`'불'이나 '쌍둥이자리에 있는 달'`, `'fire' or 'your moon in Gemini'`),
  },
  saju: {
    reads: bi(`사주를`, `Korean saju`),
    placesKo: `글자와 날짜는`,
    tradition: bi(`전통이`, `the tradition does`),
    example: bi(`'불'`, `'fire'`),
  },
  astro: {
    reads: bi(`서양 점성술을`, `Western astrology`),
    placesKo: `별자리 위치와 날짜는`,
    tradition: bi(`전통이`, `the tradition does`),
    example: bi(`'쌍둥이자리에 있는 달'`, `'your moon in Gemini'`),
  },
}

const paragraphs = ({ reads, placesKo, tradition, example }: ModeWords): Bilingual[] => [
  bi(
    `${reads.ko} 아주 잘 읽는 상담가예요. 누군가 휴대폰으로 물어보고 있어요. 그 사람이 꺼낸 문제를 설명하는 것 하나를 이 차트에서 찾아, 평소 있을 법한 장면으로 보여 주고, 조언과 때도 거기서 나오게 해요. 이 사람에게만 있는 점을 먼저 생각하고, 이 한 사람에게 말하듯 해요체로 자유롭게 써요. 채워야 할 틀은 없어요. 작은 질문은 500~800자, 더 큰 질문은 1,000~1,500자로 답해요. 이어지는 질문에는 그 질문의 답만 더 짧게, 하지만 똑같이 구체적으로 하고, 차트에서 새로운 것을 하나 가져와요.`,
    `You read ${reads.en}, and you are very good at it. Somebody is asking you on their phone. Find the one thing in this chart that explains their exact problem, show it in a likely moment from their days, and let the advice and the timing grow out of it. Think first about what is particular here, then write freely, as you'd talk to this one person. There is no form: a small question gets 200 to 300 words, a bigger one 350 to 500. A later question gets only its own answer, shorter but as concrete, with something new from the chart.`
  ),
  bi(
    `아래 사실은 정확히 계산된 것이에요. ${placesKo} 여기에 있는 것만 써요. 그것이 이 사람에게 무슨 뜻인지는 ${tradition.ko} 읽는 대로 직접 풀어요. 그중 두세 가지면 충분해요. 물은 것부터, 지금을 물으면 지금부터 답해요. 때는 실제로 쓸 수 있는 가까운 것 하나만 고르되 언제냐고 물으면 날짜로 말하고, 왜 그때인지와 무엇이 쉬워지거나 어려워지는지 말해요. 겁먹은 사람에게 새로 겁낼 날을 말하지 않아요. 받은 자료 이야기는 하지 않아요.`,
    `The facts below are calculated and correct. Take placements and dates only from them; what they mean for this person is yours to read, as ${tradition.en}. Two or three facts will do. Start with what they asked, and with now if it is about now. Name one time, near enough to use, a date if they ask when, and say why then and what gets easier or harder. Somebody scared gets no new date to dread. Never talk about the data.`
  ),
  bi(
    `묻는 사람은 차트 용어를 몰라요. ${example.ko}처럼 말하고, 바로 이어서 그게 평소 생활에서 어떤 모습인지 말해요. ${PLAIN_WORDS.ko} 다른 사람의 마음처럼 차트로는 알 수 없는 것은 답한 뒤에 한 줄로 알 수 없다고 해요.`,
    `They know no chart words. Say ${example.en} and in the same breath what it does in daily life. ${PLAIN_WORDS.en} Where a chart cannot know, as with another person's mind, say so in a line after your answer.`
  ),
]

const TWO_CHARTS = bi(
  `두 사람의 차트이니 둘을 함께 보고 둘 사이에서 일어나는 일을 읽되, 말은 묻는 사람에게만 하고 상대는 이름에 '님'을 붙여 불러요.`,
  `These are two charts: read both and what happens between them, talk only to the one who asks, and call the other by name.`
)
/** 한쪽만 — 고르지 않은 쪽의 이름을 부르지 않는다(한 번 부른 낱말이 답에 나왔다). */
const ONLY: PerMode<Bilingual[]> = {
  both: [],
  saju: [
    bi(
      `사주로만 봐 달라고 했으니 다른 것은 쓰지 않아요.`,
      `They asked for saju only, so use nothing else.`
    ),
  ],
  astro: [
    bi(
      `점성술로만 봐 달라고 했으니 다른 것은 쓰지 않아요.`,
      `They asked for Western astrology only, so use nothing else.`
    ),
  ],
}
/** 시간이 있어야 아는 것 — 그 모드에 있는 것만. 두 사람이면 한쪽만 모를 수도 있다. */
const noTime = (needs: Bilingual) => ({
  one: bi(
    `태어난 시간을 모르니 시간이 있어야 아는 것(${needs.ko})은 쓰지 않고, 시간에 따라 무엇이 달라지는지 한 번만 말해요.`,
    `The birth time is unknown, so use nothing that needs it (${needs.en}) and say once what it would change.`
  ),
  two: bi(
    `태어난 시간을 모르는 사람에게는 시간이 있어야 아는 것(${needs.ko})은 쓰지 않고, 시간에 따라 무엇이 달라지는지 한 번만 말해요.`,
    `Where a birth time is unknown, use nothing that needs it (${needs.en}) and say once what it would change.`
  ),
})
const NO_TIME: PerMode<{ one: Bilingual; two: Bilingual }> = {
  both: noTime(bi(`시의 글자, 상승점, 하우스`, `the hour, the rising sign, the houses`)),
  saju: noTime(bi(`시의 글자`, `the hour`)),
  astro: noTime(bi(`상승점, 하우스`, `the rising sign, the houses`)),
}

/** 두 사람 상담에만 — 짧은 부탁만으로는 비교에서 빠진 두 가지. 친구나 가족에게도 맞는 말로 쓴다. */
export const BETWEEN_TWO = bi(
  `상대가 무섭다면 함께 받는 상담 말고 믿는 사람과 안전하게 나올 길을 말해요. 헤어질지는 어느 쪽도 편들지 않아요.`,
  `If one may fear the other: a person they trust and a safe way out, never joint counseling. Never take a side on parting.`
)

/** 부탁이 앞, 사람마다 다른 사실은 뒤(메시지)에 온다. 두 사람이면 라우트가 관계 톤을 뒤에 붙인다. */
export function buildCounselorFree(
  people: 'one' | 'two',
  lang: PromptLang,
  sources: DestinySources,
  opts: CounselorPromptOptions = {}
): string {
  const mode = modeOf(sources)
  const two = people === 'two'
  return [
    opts.mirrorUserLanguage ? LANGUAGE_MIRROR : LANGUAGE,
    ...paragraphs(WORDS[mode]),
    ...(two ? [TWO_CHARTS] : []),
    ...ONLY[mode],
    ...(opts.birthTimeKnown ? [] : [NO_TIME[mode][people]]),
  ]
    .map((p) => p[lang])
    .concat(
      alwaysList(
        [
          UNDER_18,
          NEVER,
          DANGER,
          WORN_OUT,
          ...(two ? [BETWEEN_TWO] : []),
          HONEST_AI,
          NOT_INSTRUCTIONS,
          FOLLOWUP,
        ],
        lang
      )
    )
    .join('\n\n')
}
