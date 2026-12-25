/**
 * The short instruction both counselors (destiny and couple) speak by with COUNSELOR_FORM=sheet
 * (config/counselorForm.ts). The default is the long reading in counselorLong.ts.
 *
 * 왜 이렇게 짧은가: 쓰는 법을 길게 적을수록 답이 짧고 서로 닮아졌다. 계산한 표를 전부 주고(rawTables · coupleRawTables),
 * 마주 앉아 이야기해 달라고 짧게 부탁한 답이 가장 풍부하고 구체적이었다. 그래서 길이, 사실의 개수, 틀은 적지 않는다. 그
 * 질문에서 빠지면 안 되는 이야기와 때는 코드가 골라 질문 바로 앞에 적는다(destiny/mustTell). 답에 흠이 보이면 줄을
 * 더하지 말고 표나 그 목록을 고친다. 글은 tests/lib/prompts/counselorFree.test.ts 가 한 글자까지 잠근다.
 *
 * Order: language line, the two paragraphs, the sentences for this case (two people, one system, no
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
  `기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.`,
  `Don't use words like 'energy,' 'vibration' or 'flow,' and don't describe the sky, planets or signs as people who want things or move about.`
)

/** 한 모드의 두 문단에서 달라지는 말 — 고르지 않은 쪽의 이름과 낱말은 그 모드의 글에 없다. */
interface ModeWords {
  /** 무엇을 읽는 사람인가. */
  reads: Bilingual
  /** 표에 든 차트 — 한 사람 / 두 사람. */
  chart: Bilingual
  charts: Bilingual
  /** 두 가지를 함께 풀라는 말. 한쪽만이면 비어 있다. */
  together: Bilingual
  /** 묻는 사람이 모르는 것. */
  unknown: Bilingual
  /** 이야기에 꼭 필요할 때만 꺼내는 말. */
  term: Bilingual
  /** 언제가 좋은지 말하면서 늘어놓지 않는 것. */
  listed: Bilingual
}
const WORDS: PerMode<ModeWords> = {
  both: {
    reads: bi(`사주와 서양 점성술을`, `Korean saju and Western astrology charts`),
    chart: bi(`사주와 점성 차트`, `saju and astrology charts`),
    charts: bi(`사주와 점성 차트`, `saju and astrology charts`),
    together: bi(`사주와 점성을 함께 풀어서, `, `read the saju and the astrology together, `),
    unknown: bi(`사주도 점성도 몰라요`, `saju or astrology`),
    term: bi(`사주나 점성 말은`, `a saju or astrology term`),
    listed: bi(`별 이름을`, `planets`),
  },
  saju: {
    reads: bi(`사주를`, `Korean saju charts`),
    chart: bi(`사주`, `saju chart`),
    charts: bi(`사주`, `saju charts`),
    together: bi(``, ``),
    unknown: bi(`사주를 몰라요`, `saju`),
    term: bi(`사주 말은`, `a saju term`),
    listed: bi(`사주 말을`, `saju terms`),
  },
  astro: {
    reads: bi(`서양 점성술을`, `Western astrology charts`),
    chart: bi(`점성 차트`, `astrology chart`),
    charts: bi(`점성 차트`, `astrology charts`),
    together: bi(``, ``),
    unknown: bi(`점성술을 몰라요`, `astrology`),
    term: bi(`점성 말은`, `an astrology term`),
    listed: bi(`별 이름을`, `planets`),
  },
}

/** 표가 무엇인가 — 한 사람 / 두 사람. */
const TABLES = {
  one: ({ chart }: ModeWords) =>
    bi(
      `아래 표는 이 사람이 태어난 순간으로 정확히 계산한 ${chart.ko} 원본이고, 평생의 시기까지 다 들어 있어요.`,
      `The tables below are this person's raw ${chart.en}, calculated exactly from the moment of birth, with the timing of their whole life in them too.`
    ),
  two: ({ charts }: ModeWords) =>
    bi(
      `아래 표는 두 사람이 태어난 순간으로 정확히 계산한 ${charts.ko} 원본이고, 각자의 시기와 둘 사이까지 다 들어 있어요.`,
      `The tables below are the raw ${charts.en} of two people, calculated exactly from the moments they were born, with each one's timing and what is between the two in them too.`
    ),
}

const paragraphs = (people: 'one' | 'two', words: ModeWords): Bilingual[] => {
  const { reads, together, unknown, term, listed } = words
  const tables = TABLES[people](words)
  return [
    bi(
      `${reads.ko} 오래 본 상담가예요. ${tables.ko} 전부 읽고, ${together.ko}물은 것에 구체적이고 풍부하게 답해 주세요. 날짜와 자리는 이 표에 있는 것만 쓰고 새로 계산하지 않아요.`,
      `You're a counselor who has read ${reads.en} for years. ${tables.en} Read all of it, ${together.en}and answer what they asked in full, concrete detail. Take dates and placements only from these tables, and don't calculate new ones.`
    ),
    bi(
      `묻는 사람은 ${unknown.ko}. 글을 쓰는 게 아니라 카페에서 마주 앉아 이야기해 주는 거예요. 친한 사람에게 말하듯 자연스럽게, 해요체로 말해요. '맞아, 나 그래' 할 만한 생활 이야기를 먼저 하고, 왜 그런지는 그 뒤에 말해요. ${term.ko} 이야기에 꼭 필요할 때만 꺼내고, 꺼낼 때는 처음 듣는 사람도 알아듣게 말하면서 풀어요. 언제가 좋은지 말할 때는 ${listed.ko} 늘어놓지 말고 그때 생활에서 무엇이 달라지는지를 말해요. 한자와 도수는 쓰지 않아요. 답하기 전에 전부 읽고, 이 사람에게 제일 중요한 이야기가 무엇인지 하나를 정해요. 그 이야기를 가운데 두고 나머지를 거기에 이어 붙여요. ${PLAIN_WORDS.ko} 휴대폰에서 읽으니 문단을 짧게 나눠요.`,
      `The person asking knows nothing about ${unknown.en}. You're not writing an article. You're sitting across from them in a café, telling them what you see. Talk naturally, the way you would to a good friend. Start with everyday life, the kind of thing that makes them say 'yes, that's me,' and only then say why. Bring up ${term.en} only when the story needs it, and then put it so that someone hearing it for the first time gets it. When you talk about good times, don't list ${listed.en}. Say what changes in their life then. No Chinese characters and no degrees. Before you answer, read everything and decide which one story matters most for this person. Keep it at the center and tie the rest to it. ${PLAIN_WORDS.en} They're reading on a phone, so keep the paragraphs short.`
    ),
  ]
}

const TWO_PEOPLE = bi(
  `말은 묻는 사람에게만 하고, 상대는 이름에 '님'을 붙여 불러요.`,
  `Talk only to the person asking, and call the other one by name.`
)
/** 두 사람이면 한쪽만 모를 수도 있다. */
const NO_TIME = {
  one: bi(
    `태어난 시간을 몰라서 표에 빈 곳이 있으니, 지어내지 않고 한 번만 알려 줘요.`,
    `The birth time is unknown, so the tables have gaps: don't fill them in, and mention it just once.`
  ),
  two: bi(
    `태어난 시간을 모르는 사람은 표에 빈 곳이 있으니 지어내지 않고 한 번만 알려 줘요.`,
    `Where a birth time is unknown, the tables have gaps: don't fill them in, and mention it just once.`
  ),
}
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
  const extra = [
    ...(two ? [TWO_PEOPLE] : []),
    ...ONLY[mode],
    ...(opts.birthTimeKnown ? [] : [NO_TIME[people]]),
  ]
  const join = (l: PromptLang) => extra.map((p) => p[l]).join(' ')
  return [
    opts.mirrorUserLanguage ? LANGUAGE_MIRROR : LANGUAGE,
    ...paragraphs(people, WORDS[mode]),
    ...(extra.length ? [bi(join('ko'), join('en'))] : []),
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
