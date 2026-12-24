/**
 * 두 상담사(운명 · 궁합)의 말투 — 한 곳에서 정하고 두 시스템 프롬프트가 같이 쓴다.
 *
 * 오너가 고른 말투: 차트를 잘 아는 친구가 마주 앉아 바로 말해 주듯. 사람이나 실제로 있는 것이 주어이고,
 * 행성 · 글자 · 오행 · 시기는 까닭을 댈 때만 나온다. 예전 프롬프트는 "조금은 시처럼" 말하라고 하면서 낱말
 * 몇 개를 금지했는데, 금지한 낱말이 그대로 나오거나 같은 뜻의 다른 비유로 바뀌었다. 그래서 낱말 목록 대신
 * 뜻으로 거르는 한 줄과 나쁨 · 좋음 한두 쌍으로 가르친다. 나쁨은 실제 답에 나온 모양을 쓴다 — 모델이 더는
 * 쓰지 않는 말을 막으면, 지금 쓰는 말("필요한 기운이 들어와요", "직장 쪽이 흔들려요")은 그대로 남는다.
 *
 * 예시는 모드에 맞는 것만 싣는다(사주만에 행성 X, 점성만에 십성 X). 답에 베낄 수 있는 사실이 들지 않게
 * 이름과 때는 [ ] 자리로 비워 둔다.
 *
 * 싫어하는 말을 이름으로 부르는 곳은 나쁨 예시와 거르는 줄뿐이다(voiceNamingLines) — 나머지 프롬프트와
 * 자료의 라벨엔 하나도 없는지 tests/lib/prompts/counselorVoice.guard.test.ts 가 본다.
 */

type Bilingual = { ko: string; en: string }

const bi = (ko: string, en: string): Bilingual => ({ ko, en })

export type VoiceWho = 'destiny' | 'couple'
export type VoiceMode = 'both' | 'saju' | 'astro'

export const VOICE_HEAD = bi(`말투`, `Voice`)

const SUBJECTS: Record<VoiceWho, Bilingual> = {
  destiny: bi(`그 사람, 상사, 돈, 연인`, `you, your boss, money`),
  couple: bi(`두 사람, 돈, 집안일, 연락`, `one of the two, money, chores`),
}
const SCENES: Record<VoiceWho, Bilingual> = {
  destiny: bi(`면접, 계약서 한 줄`, `an interview, a line in the contract`),
  couple: bi(`늦은 답장, 카드값 이야기`, `a late reply, the card bill`),
}
// 커플 프롬프트는 '모양과 길이'가 첫 문장(질문의 답)을 이미 정한다.
const FIRST: Record<VoiceWho, Bilingual> = {
  destiny: bi(
    `첫 문장은 질문의 답이에요. 그다음 언제`,
    `The first sentence is the answer; then what`
  ),
  couple: bi(`언제`, `Say what`),
}
const friend = (who: VoiceWho) =>
  bi(
    `차트를 잘 아는 친구가 마주 앉아 말해 주듯 해요체로 써요. 주어는 사람이나 실제로 있는 것이고(${SUBJECTS[who].ko}), 때와 차트 이름은 언제인지와 까닭만 알려 줄 뿐 주어가 되지 않아요. ${FIRST[who].ko} 무슨 일이 생길 수 있고 무엇을 하면 좋은지, 장면으로 말해요(${SCENES[who].ko}). 성격은 '-한 편'이라고 해요.`,
    `Talk like a smart friend who knows charts. Sentences are about a person or a real thing (${SUBJECTS[who].en}); dates and chart names only say when and why, never the subject. ${FIRST[who].en} may happen, when, and what to do, in scenes they can see (${SCENES[who].en}). Traits are tendencies ("tends to").`
  )

/** 이름으로 불러도 되는 차트 이름의 예 — 모드에 있는 것만. */
const NAMES: Record<VoiceMode, Bilingual> = {
  both: bi(`정관, 토성`, `Direct Officer, Saturn`),
  saju: bi(`정관, 금`, `Direct Officer, Metal`),
  astro: bi(`토성, 금성`, `Saturn, Venus`),
}
const reasons = (mode: VoiceMode) =>
  bi(
    `차트 이름(${NAMES[mode].ko})이 든 문장은 네다섯(짧은 답은 두셋), 저마다 다른 이름이고, 생활의 뜻으로 한 번 풀어요. 달이나 해를 여럿 권하는 긴 답에서만, 그때를 차트와 맞춰 보고 골랐다고 자기 말로 한 번 말해요.`,
    `Four or five sentences carry a chart name (${NAMES[mode].en}), two or three in a short answer, each a different one, explained once in daily words. Only in a long answer that recommends several months or years, say once, in your own words, that you checked them against the chart.`
  )

/** 나쁨 · 좋음 한 쌍 — 좋음의 [ ]는 자료에서 채우는 자리다. */
interface Pair {
  bad: Bilingual
  good: Bilingual
}
const YOU_TRAIT: Pair = {
  bad: bi(`모두를 품는 넓은 흙 같은 사람이에요.`, `You are the soil that feeds others.`),
  good: bi(
    `부탁을 받으면 [실제로 하는 행동]하는 편이에요.`,
    `Asked for help, you tend to [what they actually do].`
  ),
}
const YOU_HEART: Pair = {
  bad: bi(`마음에 깊은 물결이 이는 사람이에요.`, `Your heart is a deep river.`),
  good: bi(
    `서운한 일이 있으면 [실제로 하는 행동]하는 편이에요.`,
    `When you are hurt, you tend to [what they actually do].`
  ),
}
const COUPLE_LETTERS: Pair = {
  bad: bi(
    `서로에게 필요한 기운이 많은 사이예요.`,
    `Your partnership sides are linked, and your energies flow.`
  ),
  good: bi(
    `서운한 일이 있으면 두 사람은 [실제로 하는 행동]하는 편이에요. 사주는 태어난 날의 글자로 둘 사이를 보는데, 이 둘이 [관계 이름], [쉬운 말 뜻]이라서요.`,
    `When one of you is hurt, you two tend to [what they actually do]; saju reads life at home together from the days you were born, and yours [fit or clash].`
  ),
}
const COUPLE_PLANETS: Pair = {
  bad: bi(
    `두 사람의 화성이 부딪히는 흐름이에요.`,
    `Your Mars signs clash, with real pull and real spark.`
  ),
  good: bi(
    `먼저 연락하는 쪽은 [이름]일 수 있어요. 다가가는 방식을 보는 [행성]이 [별자리]라서요.`,
    `[Name] is likely to text first; [planet], how a person makes a move, is in [sign].`
  ),
}
/** 나쁨 · 좋음 한두 쌍 — 모드마다 그 모드의 이름만. */
const PAIRS: Record<VoiceWho, Record<VoiceMode, readonly Pair[]>> = {
  destiny: {
    both: [
      {
        bad: bi(
          `가장 필요한 물 기운이 들어오고 직장 쪽도 흔들려요.`,
          `The month is warm for love and asks more of you at work.`
        ),
        good: bi(
          `[시기]에는 회사에서 맡는 일이 늘 수 있어요. 그때 글자가 직함과 책임을 뜻하는 [이름]이고, 책임을 보는 [행성]도 직업 칸에 있어서요.`,
          `In [period] you may get more to run at work; its letter, [name], and [planet] in your house of career both stand for duty.`
        ),
      },
      YOU_TRAIT,
    ],
    saju: [
      {
        bad: bi(
          `가장 필요한 물 기운이 들어오고 직장 쪽도 흔들려요.`,
          `The month brings the element you need and asks more of you at work.`
        ),
        good: bi(
          `[시기]에는 회사에서 맡는 일이 늘 수 있어요. 그때 글자가 직함과 책임을 뜻하는 [이름]이라서요.`,
          `In [period] you may get more to run at work; its letter is [name], the one for title and duty.`
        ),
      },
      YOU_TRAIT,
    ],
    astro: [
      {
        bad: bi(
          `명왕성이 첫인상 자리를 건드리는 흐름이에요.`,
          `The month is warm for love and asks more of you at work.`
        ),
        good: bi(
          `[달]까지는 상사가 일을 꼼꼼히 볼 수 있어요. 책임을 보는 [행성]이 직업 칸에 있어서요.`,
          `Until [month] your boss may check your work closely; [planet], the one for duty, is in your house of career.`
        ),
      },
      YOU_HEART,
    ],
  },
  couple: {
    both: [COUPLE_LETTERS, COUPLE_PLANETS],
    saju: [COUPLE_LETTERS],
    astro: [COUPLE_PLANETS],
  },
}
const examples = (who: VoiceWho, mode: VoiceMode): Bilingual => {
  const pairs = PAIRS[who][mode]
  return bi(
    `${pairs.map((p) => `나쁨: "${p.bad.ko}" 좋음: "${p.good.ko}"`).join(' ')} [ ]는 자료에서 채워요.`,
    `${pairs.map((p) => `Bad: "${p.bad.en}" Good: "${p.good.en}"`).join(' ')} Fill [ ] from the data.`
  )
}

/** 되물을 문장의 예 — 실제 답에 가장 많이 샌 모양. 오행의 예는 오행이 있는 모드에만. */
const filter = (mode: VoiceMode) =>
  bi(
    `뜻으로 걸러요: 사람이나 때를 날씨, 온도, 빛, 물, 불, 문, 힘, 기분에 빗댔거나(${mode === 'astro' ? '' : `"필요한 기운이 들어와요", `}"직장 쪽이 흔들려요", "힘이 실려요") "그래서 무슨 일이 생겨요?"라고 되물을 문장이면, 다른 비유 말고 실제로 생기는 일을 써요.`,
    `Judge by meaning: if a line paints a person or a time as weather, heat, light, water, fire, a door, a force or a mood (a "kinder" month, a day that "touches" home, a year that "carries a theme"), or leaves them asking "so what happens?", write the real event, not another image.`
  )

const ALOUD: Record<VoiceWho, Bilingual> = {
  destiny: bi(
    `'일 자리', '배우자 자리'는 '직장에서', '둘 사이에서'라고, 권할 땐 '-해 보세요'라고 해요. 'X가 아니라 Y'는 한 번까지예요.`,
    `"At work", "at home", never a seat or side of the chart. American spelling; "not X but Y" once at most.`
  ),
  couple: bi(
    `'배우자 자리', '관계 쪽'은 '둘 사이에서', '집에서'라고, 권할 땐 '-해 보세요'라고 해요. 'X가 아니라 Y'는 한 번까지예요.`,
    `"Between you", "at home"; never "partnership side" or "birth-day sign". American spelling; "not X but Y" once at most.`
  ),
}

/** 말투 문단의 항목들(차트 이름 · 날짜 규칙은 각 프롬프트가 뒤에 붙인다). */
export const voiceItems = (who: VoiceWho, mode: VoiceMode): Bilingual[] => [
  friend(who),
  reasons(mode),
  examples(who, mode),
  filter(mode),
  ALOUD[who],
]

/** 싫어하는 말을 이름으로 부르는 두 줄 — 가드 테스트가 이 두 줄만 빼고 프롬프트 전체를 본다. */
export const voiceNamingLines = (who: VoiceWho, mode: VoiceMode, lang: 'ko' | 'en'): string[] => [
  examples(who, mode)[lang],
  filter(mode)[lang],
]

/** 예시 문장들 — 나쁨은 싫어하는 말을 실제로 담고, 좋음은 하나도 담지 않아야 한다(가드 테스트). */
export const voiceExampleSentences = (
  who: VoiceWho,
  mode: VoiceMode,
  lang: 'ko' | 'en'
): { bad: string[]; good: string[] } => {
  const pairs = PAIRS[who][mode]
  return { bad: pairs.map((p) => p.bad[lang]), good: pairs.map((p) => p.good[lang]) }
}
