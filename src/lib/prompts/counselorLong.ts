/**
 * The instruction both counselors (destiny and couple) speak by — the default form
 * (COUNSELOR_FORM, config/counselorForm.ts). `sheet` goes back to the short one in counselorFree.ts.
 *
 * 모든 답이 긴 풀이다(주인 결정, 2026-12-25): 물은 것 하나를 길게 풀고, 이어서 물으면 새 사실로 다시 길게 푼다. 길이는
 * 글자 수로 적지 않는다 — 무엇을 다뤄야 하는지와, 차트의 사실을 더 꺼내라는 말이 길이를 만든다. 말투 규칙은 늘리지
 * 않는다: 규칙이 많을수록 답이 짧고 서로 닮아졌다. 그 질문에서 빠지면 안 되는 이야기, 때, 그때의 날과 달은 코드가
 * 골라 질문 바로 앞에 적는다(destiny/mustTell). 답에 흠이 보이면 줄을 더하지 말고 표나 그 목록을 고친다. 글은
 * tests/lib/prompts/counselorLong.test.ts 가 한 글자까지 잠근다.
 *
 * Order: language line, the three paragraphs, the sentences for this case (two people, one system,
 * what is missing), the safety list. The first and the last part are the same lines as in the short
 * instruction. KO and EN sit side by side: change one, change the other in the same place.
 */
import { BETWEEN_TWO } from './counselorFree'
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
  type PromptLang,
} from './counselorRules'

/** 답에 싫어하는 말이 나오지 않게 그 말을 부르는 단 한 줄 — 말투 테스트는 이 줄만 빼고 본다. */
export const PLAIN_WORDS_LONG = bi(
  `기운·흐름·결·에너지 같은 말, 하늘이나 별이 사람처럼 움직이는 말도 쓰지 않아요.`,
  `Don't use words like 'energy,' 'vibe,' 'flow' or 'universe,' and don't describe the sky, planets or stars as people who want things or move about.`
)

/** 무엇을 보고 푸나 — 셋 다 · 사주와 점성(자미두수 명반이 없을 때) · 사주만 · 점성만. */
type Systems = 'three' | 'two' | 'saju' | 'astro'
/** 보는 것에 따라 달라지는 말 — 고르지 않은 쪽의 이름은 그 글에 없다. */
interface SystemWords {
  /** 무엇을 오래 본 사람인가. */
  reads: Bilingual
  charts: Bilingual
  /** 이 질문에 닿는 것을 어디에서 찾나. */
  from: Bilingual
  /** 같은 말을 하는 곳과 다르게 말하는 곳 — 하나만 보면 비어 있다. */
  compare: Bilingual
  /** 묻는 사람이 모르는 것. */
  unknown: Bilingual
}
const NOTHING = bi(``, ``)
const WORDS: Readonly<Record<Systems, SystemWords>> = {
  three: {
    reads: bi(`사주, 자미두수, 서양 점성술을`, `Korean saju, Zi Wei Dou Shu and Western astrology`),
    charts: bi(`사주, 자미두수, 점성 차트`, `saju, Zi Wei and astrology chart`),
    from: bi(`사주, 자미두수, 점성에서`, `the saju, the Zi Wei and the astrology`),
    compare: bi(
      `셋이 같은 말을 하는 곳과 다르게 말하는 곳, `,
      `where all three say the same thing and where they differ, `
    ),
    unknown: bi(`사주도 자미두수도 점성도 몰라요`, `saju, Zi Wei or astrology`),
  },
  two: {
    reads: bi(`사주와 서양 점성술을`, `Korean saju and Western astrology`),
    charts: bi(`사주와 점성 차트`, `saju and astrology chart`),
    from: bi(`사주와 점성에서`, `the saju and the astrology`),
    compare: bi(
      `사주와 점성이 같은 말을 하는 곳과 다르게 말하는 곳, `,
      `where the two systems say the same thing and where they differ, `
    ),
    unknown: bi(`사주도 점성도 몰라요`, `saju or astrology`),
  },
  saju: {
    reads: bi(`사주를`, `Korean saju`),
    charts: bi(`사주`, `saju chart`),
    from: bi(`사주에서`, `the saju`),
    compare: NOTHING,
    unknown: bi(`사주를 몰라요`, `saju`),
  },
  astro: {
    reads: bi(`서양 점성술을`, `Western astrology`),
    charts: bi(`점성 차트`, `astrology chart`),
    from: bi(`점성 차트에서`, `the astrology`),
    compare: NOTHING,
    unknown: bi(`점성술을 몰라요`, `astrology`),
  },
}

/** 한 사람과 두 사람에서 달라지는 말. */
interface PeopleWords {
  born: Bilingual
  moment: Bilingual
  timing: Bilingual
  /** '두 사람의 사주에서' / 'the saju of both'. */
  whose: Bilingual
  life: Bilingual
  chart: Bilingual
}
const PEOPLE: Readonly<Record<'one' | 'two', PeopleWords>> = {
  one: {
    born: bi(`이 사람이 태어난 순간으로`, `this person's`),
    moment: bi(``, `the moment of birth`),
    timing: bi(`평생의 시기까지`, `the timing of their whole life`),
    whose: NOTHING,
    life: bi(`실제 생활 모습`, `what it looks like in daily life`),
    chart: bi(`이 사람 차트`, `this person's chart`),
  },
  two: {
    born: bi(`두 사람이 태어난 순간으로`, `two people's`),
    moment: bi(``, `the moments they were born`),
    timing: bi(`각자의 시기와 둘 사이까지`, `each one's timing and what is between the two`),
    whose: bi(`두 사람의 `, ` of both`),
    life: bi(`두 사람이 저마다 겪는 생활 모습`, `what daily life is like for each of them`),
    chart: bi(`두 사람 차트`, `these two charts`),
  },
}

/** 인생 전체(두 사람이면 둘 사이 전체)를 물었을 때 다룰 것. 만 18세 미만이면 사랑과 결혼 대신 공부와 친구, 가족. */
const wholeLife = (young: boolean, tenYears: boolean): Bilingual => {
  const parts = young
    ? bi(`공부와 재능, 친구와 가족`, `study and talent, friends and family`)
    : bi(`일, 돈, 사랑과 결혼(가장 자세히)`, `work, money, love and marriage (in the most detail)`)
  const periods = tenYears
    ? bi(`10년마다의 시기`, `every ten-year period`)
    : bi(`지나온 때와 앞으로의 때`, `the stages of their life`)
  return bi(
    `인생 전체를 물으면 타고난 모습, ${parts.ko}, ${periods.ko}, 앞으로 10년, 강점과 약점을 빠짐없이 다루고, 타고난 자리들과 시기는 표로 보여 줘요.`,
    `If they ask about their whole life, cover all of it: who they are by nature, ${parts.en}, ${periods.en}, the next ten years, strengths and weak spots, with the birth placements and the periods in tables.`
  )
}
const WHOLE_PAIR = bi(
  `둘 사이 전체를 물으면 저마다의 타고난 모습, 잘 맞는 점, 부딪히는 점, 함께 지내는 모습, 두 사람의 시기를 빠짐없이 다뤄요.`,
  `If they ask about the two of them in general, cover all of it: what each is like by nature, what works, where they clash, life together, and each one's timing.`
)

function paragraphs(p: PeopleWords, w: SystemWords, whole: Bilingual): Bilingual[] {
  // 한 사람의 차트 하나면 chart, 아니면 charts.
  const s = p === PEOPLE.one && w.compare === NOTHING ? '' : 's'
  return [
    bi(
      `${w.reads.ko} 오래 본 상담가예요. 아래는 ${p.born.ko} 정확히 계산한 ${w.charts.ko} 원본이고, ${p.timing.ko} 다 들어 있어요. 전부 읽고, 지금 물은 것에 대한 한 편의 풀이를 길고 구체적으로 써 주세요. 맨 앞에서 물은 것에 분명히 답해요. 그다음 이 질문과 관련된 것을 ${p.whose.ko}${w.from.ko} 하나씩 다 풀고, ${w.compare.ko}${p.life.ko}, 좋은 때와 조심할 때, 해 볼 일까지 다룬 뒤 비유 없는 한 문장 요약으로 끝내요. ${whole.ko} 이어서 물으면 앞에서 한 말은 되풀이하지 않고, 새 질문과 관련된 다른 사실로 똑같이 길게 써요. 인사, 고맙다는 말, 낱말 뜻을 묻는 말, 위험하거나 버티기 힘든 사람에게만 짧게 답해요.`,
      `You're a counselor who has read ${w.reads.en} for years. Below you have ${p.born.en} raw ${w.charts.en}${s}, calculated exactly from ${p.moment.en}, including ${p.timing.en}. Read all of it, then write one long, detailed reading of exactly what they just asked. Open with a clear answer. Then go one by one through everything in ${w.from.en}${p.whose.en} that bears on the question, and cover ${w.compare.en}${p.life.en}, the good times and the difficult ones, and what to do. End with a one-sentence summary, no metaphor. ${whole.en} A follow-up gets the same length: other facts that bear on the new question, and nothing you've already said. Keep it short only for a greeting, a thank-you, a question about what a word means, or someone in danger or barely coping.`
    ),
    bi(
      `길이는 말을 늘려서가 아니라 ${p.chart.ko}의 사실을 더 꺼내서 채워요. 누구에게나 맞을 말은 빼고, ${p.chart.ko}라서 하는 말을 실제 생활 모습으로 써요. 자리 하나의 뜻도 조언 하나도 글 전체에서 한 번만 말해요. 날짜와 자리는 여기 있는 것만 쓰고 새로 계산하지 않아요. 때는 그해와 그달 줄에 적힌 것을 다 보고 말하고, 좋은 때라도 그 안의 힘든 날과 힘든 점을 같이 말해요. 같은 시기는 어디에서나 똑같이 말해요. 권하는 일은 그 날짜와 차례대로 실제로 할 수 있어야 하니, 그만두기 전에 필요한 기간이나 상대가 기다려 줄 기간도 따져요. 지난 일을 짐작해서 맞히려 하지 않아요.`,
      `Make it long with more facts from ${p.chart.en}, never with more words. Leave out what would fit anybody, and tell what is true because of ${p.chart.en} in terms of real daily life. Say what a placement means only once in the whole reading, and give each piece of advice once. Take dates and placements only from what is here, and don't calculate new ones. When you name a time, read everything written for that year and that month, and even for a good time say which days in it are hard and why. Describe the same period the same way everywhere. Whatever you suggest has to be doable on those dates and in that order: allow for a notice period and for how long other people will wait. Don't guess at things in their past.`
    ),
    bi(
      `제목을 달고, 여럿을 견주는 것은 표로 보여 줘요(하나 이상). 표는 휴대폰에서 읽히게 세 칸까지만 써요. 묻는 사람은 ${w.unknown.ko}. 친한 사람에게 말하듯 자연스럽게 해요체로, 생활 이야기를 먼저 하고 왜 그런지는 그 뒤에 이름과 뜻을 함께 말해요. 어려운 말은 표 안에서도 처음 나올 때 쉬운 뜻을 붙이고, 한자에는 한글 읽기를 붙여요. '표를 보면', '자료에는'처럼 받은 것을 가리키는 말은 쓰지 않아요. ${PLAIN_WORDS_LONG.ko}`,
      `Use headings, and show things that sit side by side in a table (at least one). Keep tables to three columns so they read well on a phone. The person asking knows nothing about ${w.unknown.en}. Talk naturally, the way you would to a good friend: everyday life first, then why, giving the name and its meaning together. Put a plain meaning next to a term the first time it comes up, in a table too. No Chinese characters. Never mention the material you were given ('the table shows,' 'your data says'). ${PLAIN_WORDS_LONG.en}`
    ),
  ]
}

const TWO_PEOPLE = bi(
  `말은 묻는 사람에게만 하고, 상대는 이름에 '님'을 붙여 불러요. '본인'이라는 말과 이름은 꼭 필요할 때만 써요.`,
  `Talk only to the person asking, and call the other one by name.`
)
/** 한쪽만 — 고르지 않은 쪽의 이름을 부르지 않는다(한 번 부른 낱말이 답에 나왔다). */
const ONLY: Partial<Record<Systems, Bilingual>> = {
  saju: bi(
    `사주로만 봐 달라고 했으니 다른 것은 쓰지 않아요.`,
    `They asked for saju only, so use nothing else.`
  ),
  astro: bi(
    `점성술로만 봐 달라고 했으니 다른 것은 쓰지 않아요.`,
    `They asked for Western astrology only, so use nothing else.`
  ),
}

/** 없는 것 — 태어난 시간, 성별. 두 사람이면 한쪽만 모를 수도 있다. 셋을 다 고른 사람에게만 자미두수를 말한다. */
const NO_TIME = {
  one: {
    all: bi(
      `태어난 시간을 몰라서 자미두수는 볼 수 없고 다른 곳에도 빈 곳이 있어요.`,
      `The birth time is unknown, so there is no Zi Wei chart and other parts are missing too.`
    ),
    single: bi(
      `태어난 시간을 몰라서 빈 곳이 있어요.`,
      `The birth time is unknown, so some parts are missing.`
    ),
  },
  two: {
    all: bi(
      `태어난 시간을 모르는 사람은 자미두수를 볼 수 없고 다른 곳에도 빈 곳이 있어요.`,
      `Where a birth time is unknown, that person has no Zi Wei chart and other parts are missing too.`
    ),
    single: bi(
      `태어난 시간을 모르는 사람은 빈 곳이 있어요.`,
      `Where a birth time is unknown, some parts are missing.`
    ),
  },
} as const
const NO_SEX = {
  one: bi(
    `성별을 몰라서 10년마다의 시기는 없어요.`,
    `The sex at birth is unknown, so there are no ten-year periods.`
  ),
  two: bi(
    `성별을 모르는 사람은 10년마다의 시기가 없어요.`,
    `Where the sex at birth is unknown, that person has no ten-year periods.`
  ),
} as const
const DO_NOT_FILL = bi(
  `없는 것은 지어내지 않고 한 번만 알려 줘요.`,
  `Don't fill in what is missing, and mention it just once.`
)

export interface CounselorLongOptions extends CounselorPromptOptions {
  /** 자미두수 표가 실렸나 — 비우면 태어난 시간을 알 때다. 두 사람이면 한 사람이라도 명반이 있을 때 true 로 준다. */
  ziwei?: boolean
  /** 성별을 아나 — 모르면 10년마다의 시기가 없다. 비우면 안다. 두 사람이면 둘 다 알 때만 true 로 준다. */
  sexKnown?: boolean
  /** 묻는 사람이 만 18세 미만인가. */
  young?: boolean
}

/** 부탁이 앞, 사람마다 다른 사실은 뒤(메시지)에 온다. 두 사람이면 라우트가 관계 톤을 뒤에 붙인다. */
export function buildCounselorLong(
  people: 'one' | 'two',
  lang: PromptLang,
  sources: DestinySources,
  opts: CounselorLongOptions = {}
): string {
  const mode = modeOf(sources)
  const { birthTimeKnown = false, sexKnown = true, young = false } = opts
  const systems: Systems = mode !== 'both' ? mode : (opts.ziwei ?? birthTimeKnown) ? 'three' : 'two'
  const two = people === 'two'
  // 10년마다의 시기는 사주와 자미두수에만 있다.
  const tenYears = mode !== 'astro' && sexKnown
  const only = ONLY[systems]
  const missing = [
    ...(birthTimeKnown ? [] : [NO_TIME[people][mode === 'both' ? 'all' : 'single']]),
    ...(mode === 'astro' || sexKnown ? [] : [NO_SEX[people]]),
  ]
  const extra = [
    ...(two ? [TWO_PEOPLE] : []),
    ...(only ? [only] : []),
    ...missing,
    ...(missing.length ? [DO_NOT_FILL] : []),
  ]
  const join = (l: PromptLang) => extra.map((p) => p[l]).join(' ')
  return [
    opts.mirrorUserLanguage ? LANGUAGE_MIRROR : LANGUAGE,
    ...paragraphs(PEOPLE[people], WORDS[systems], two ? WHOLE_PAIR : wholeLife(young, tenYears)),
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
