/**
 * 무료 궁합 리포트 — ko/en 해석 사전 (런타임 LLM 없음, 결정적).
 *
 * 키 집합은 buildNarrative.ts(엔진) 및 엔진이 읽는 facts(CompatReport)와 1:1.
 * 카피 톤: 통합 무료 리포트와 같은 "초보자 눈높이 이야기체" — 전문용어는
 * 쓰되 *바로 뒤에 뜻을 한 호흡에* 붙인다. 처방/조언/시기 카피는 금지(유료
 * 상담사 몫) — 여기는 "차트가 무엇을 보여주는지"의 서술만.
 */

import type { Bi, BandCopy, SectionMeta, SignalCopy } from './types'
import { GENERATED } from './generated'

// 생성 카피(GENERATED)를 베이스라인 위에 덮어쓰는 얕은 병합 — 키 단위로 교체.
const mergeRec = <T>(base: Record<string, T>, gen?: Record<string, T>): Record<string, T> =>
  gen ? { ...base, ...gen } : base

// ── 리포트 도입 + 맺음말 ────────────────────────────────────────────

const INTRO_BASE: Bi = {
  ko: '두 사람의 사주(동양)와 별자리(서양)를 같은 자리에 놓고, 어디서 자연스럽게 통하고 어디서 결이 달라 조율이 필요한지 읽은 리포트예요. 동·서 두 시선이 같은 말을 하는 지점일수록 그만큼 또렷한 특징이라고 보면 돼요. 용어가 나와도 괜찮아요 — 바로 옆에 쉬운 뜻을 붙여 두었고, 맨 아래 "용어 풀이"에서 한 번에 정리해 드려요.',
  en: 'This report places your Saju (Eastern four-pillars) and your birth charts (Western astrology) side by side, then reads where you two naturally flow and where the grain differs and asks for tuning. The more both lenses say the same thing, the more clearly that trait shows. Terms are fine — each comes with its plain meaning right beside it, and the "Glossary" at the bottom gathers them in one place.',
}

const CLOSING_BASE: Bi = {
  ko: '여기까지가 두 사람 케미의 큰 그림이에요. 어디서 통하고 어디를 조율하면 좋을지, 그리고 "언제"가 좋은 시기인지 — 구체적으로 풀어가는 길과 타이밍은 상담사가 두 분 이야기를 들으며 더 깊이 짚어드려요.',
  en: 'That is the big picture of your chemistry. Where you click, what to tune, and *when* the timing is right — the concrete path and timing are something the counselor goes into more deeply while listening to your story.',
}

export const INTRO: Bi = GENERATED.META?.intro ?? INTRO_BASE

// 별자리(점성) 계산이 빠진 리포트 — 별자리를 나란히 놓았다고 말하지 않는다(FX-04: 점성 API 가
// 실패했는데 도입부가 '별자리를 나란히'라고 약속하고 그 내용은 끝내 나오지 않았다).
export const INTRO_SAJU_ONLY: Bi = {
  ko: '이번 리포트는 두 사람의 사주(태어난 날에 담긴 네 기둥)만 나란히 놓고 읽었어요. 별자리 쪽은 이번에 계산하지 못해 빠졌어요 — 잠시 뒤 다시 보면 함께 나와요. 낯선 단어엔 옆에 쉬운 뜻을 붙여 뒀고, 맨 아래 용어 풀이에서도 다시 볼 수 있어요.',
  en: 'This time the report reads only your two Saju (the four pillars held in each birthday) side by side. The star-chart half couldn’t be calculated this time, so it’s left out. Check again in a bit and it will be included. Unfamiliar words come with a plain meaning right beside them, and the glossary at the bottom gathers them.',
}

// 밴드 섹션 제목·도입 — 시너스트리 막대가 없을 때(사주 세 갈래만).
export const BANDS_SAJU_ONLY: { title: Bi; lead: Bi } = {
  title: { ko: '끌림과 마찰, 세 갈래로', en: 'Pull and friction, in three strands' },
  lead: {
    ko: '사주로 본 궁합을 세 갈래 막대로 보여줘요(끌림·부딪힘·기운 보완). 점수가 아니라 어느 자리가 더 센지를 보는 거예요.',
    en: "We split your Saju match into three strands and show them as bars (pull, clash, element complement). It's not a grade. It's a read on which one runs stronger between you.",
  },
}
export const CLOSING: Bi = GENERATED.META?.closing ?? CLOSING_BASE

// ── 섹션 메타 (제목·아이콘·도입) ────────────────────────────────────

export const SECTION_META: Record<string, SectionMeta> = {
  glance: {
    icon: '✨',
    title: { ko: '한눈에 보는 두 사람', en: 'Your match at a glance' },
    lead: {
      ko: '사주랑 별자리가 같은 곳을 가리키는지, 큰 흐름을 한 줄로 먼저 짚어요.',
      en: 'First, the big picture in one line. Whether Saju and the stars point the same way.',
    },
  },
  bands: {
    icon: '📊',
    title: { ko: '끌림과 마찰, 다섯 갈래로', en: 'Pull and friction, in five strands' },
    lead: {
      ko: '궁합을 다섯 갈래로 나눠 막대로 보여줘요(사주의 끌림·부딪힘·기운 보완, 별자리의 조화·긴장). 점수가 아니라 어느 자리가 더 센지를 보는 거예요.',
      en: "We split your compatibility into five strands and show them as bars (Saju pull, Saju clash, element complement, astro harmony, astro tension). It's not a grade. It's a read on which one runs stronger between you.",
    },
  },
  grain: {
    icon: '🌗',
    title: { ko: '두 사람의 타고난 결', en: 'What each of you is made of' },
    lead: {
      ko: "둘의 '나 자신'을 뜻하는 글자(일간)가 어떻게 만나는지 봐요. 그리고 두 사람의 기운(오행)이 서로를 채워주는지도 같이 살펴요.",
      en: 'We look at how each of your "day master" symbols (the one that means *you* in Saju) meet. And whether your elemental energies complete each other.',
    },
  },
  hearts: {
    icon: '💞',
    title: { ko: '마음이 닿는 자리, 부딪히는 자리', en: 'Where hearts meet, where they rub' },
    lead: {
      ko: "태어난 순간 두 사람의 행성이 서로 어떤 각도로 놓였는지 봐요(점성에선 '어스펙트'). 어디서 자연스럽게 흐르고, 어디서 서로 맞춰가야 하는지 드러나요.",
      en: 'This looks at the angles your planets make to each other (in astrology, aspects). It shows where you flow easily, and where you two have to meet each other halfway.',
    },
  },
  stage: {
    icon: '🎭',
    title: { ko: '서로의 삶에서 켜지는 무대', en: 'The stage you light up in each other' },
    lead: {
      ko: '한 사람의 행성이 상대의 어느 삶의 영역(하우스)으로 들어오는지 봐요. 둘이 만나면 특히 어떤 무대가 환해지는지 알 수 있죠.',
      en: "Here you see which area of life (house) one person's planet lands in for the other. It tells you which stage lights up brightest when you two meet.",
    },
  },
  partner: {
    icon: '💍',
    title: { ko: '짝으로서의 끌림', en: 'Drawn to each other as partners' },
    lead: {
      ko: '사주에서 "배우자 자리"에 상대가 어떤 모습으로 들어오는지 봐요. 정통 명리 궁합의 핵심이죠.',
      en: 'This is how the other person lands in your Saju "spouse seat." It\'s the heart of classical four-pillars matchmaking.',
    },
  },
  knots: {
    icon: '🪢',
    title: { ko: '사주가 본 인연의 매듭', en: 'The knots Saju sees in your bond' },
    lead: {
      ko: "두 사람의 사주 글자끼리 서로 끌어당기거나(사주에선 '합') 부딪히는(사주에선 '충·형') 자리예요. 어디서 묶이고 어디서 흔들리는지 둘은 여기서 만나요.",
      en: "This is where your Saju characters pull together (in Saju, 'union') or collide (in Saju, 'clash' and 'punishment'). Some spots bond you, some shake you.",
    },
  },
}

// ── 한눈에 — 교차 verdict 풀이 (tone 별) ────────────────────────────

const VERDICT_EXPANSION_BASE: Record<'aligned' | 'mixed' | 'tension' | 'neutral', Bi> = {
  aligned: {
    ko: '동양 사주와 서양 별자리가 둘 다 "끌린다"고 말할 때예요. 서로 다른 두 방식이 같은 결론에 닿았다는 건, 그만큼 자연스럽게 통하는 사이라는 뜻이에요.',
    en: 'Both Eastern Saju and Western astrology say "drawn." When two different methods land on the same conclusion, it means the connection flows that naturally.',
  },
  tension: {
    ko: '둘 다 "부딪힘"을 짚을 때예요. 안 맞아서가 아니라, 마찰을 거치며 서로를 단련시키는 결이라고 봐요 — 무던한 사이보다 오히려 깊어질 수 있는 관계예요.',
    en: 'Both flag "friction." Not a mismatch — a grain that forges you through the rub. It can run deeper than an easy, frictionless pairing.',
  },
  mixed: {
    ko: '한 시선은 끌린다 하고 다른 시선은 부딪힌다고 할 때예요. 겉과 속이 다른 입체적인 관계라, 어디서 통하고 어디서 조율할지를 아는 게 핵심이에요.',
    en: 'One lens says drawn, the other says friction — a layered pairing where surface and depth differ. The work is knowing where you click and where to tune.',
  },
  neutral: {
    ko: '끌림과 마찰이 고르게 섞인 균형형이에요. 극적이진 않아도 결이 오래 가는, 잔잔히 단단한 사이예요.',
    en: 'Pull and friction evenly mixed — a balanced type. Not dramatic, but a bond that lasts, quietly solid.',
  },
}

export const VERDICT_EXPANSION = mergeRec(
  VERDICT_EXPANSION_BASE as Record<string, Bi>,
  GENERATED.VERDICT_EXPANSION
) as Record<'aligned' | 'mixed' | 'tension' | 'neutral', Bi>

// ── 두 사람의 결 — 일간 오행 관계 (relation 별) ─────────────────────
// 빌더가 {A}{B}{aEl}{bEl} 자리표시자를 실제 이름·오행으로 채운다.

const DAY_MASTER_REL_BASE: Record<'same' | 'aControlsB' | 'bControlsA' | 'generate', Bi> = {
  same: {
    ko: '두 사람 모두 {aEl} 기운을 "나 자신"으로 타고났어요. 같은 결이라 말하지 않아도 통하는 편안함이 있지만, 닮은 만큼 같은 약점도 공유해서 한쪽이 부족할 때 다른 쪽도 비슷하게 비어 있을 수 있어요.',
    en: 'You both carry {aEl} as your core self. Same grain means an easy, unspoken understanding — but you also share the same blind spots, so when one runs short the other may be running low in the same way.',
  },
  aControlsB: {
    ko: '{A}의 {aEl} 기운이 {B}의 {bEl} 기운을 정리하고 다듬어주는 흐름이에요. {A}는 {B}를 단단하게 잡아주고, {B}는 그게 든든하게 느껴질 때도 때론 따끔한 제약처럼 느껴질 때도 있어요.',
    en: "{A}'s {aEl} energy files down and shapes {B}'s {bEl}. {A} steadies {B}, and {B} can feel that as reassuring support — or, at times, as a bit of a sting or constraint.",
  },
  bControlsA: {
    ko: '{B}의 {bEl} 기운이 {A}의 {aEl} 기운을 정리하고 다듬어주는 흐름이에요. {B}는 {A}를 단단하게 잡아주고, {A}는 그게 든든하게 느껴질 때도 때론 따끔한 제약처럼 느껴질 때도 있어요.',
    en: "{B}'s {bEl} energy files down and shapes {A}'s {aEl}. {B} steadies {A}, and {A} can feel that as reassuring support — or, at times, as a bit of a sting or constraint.",
  },
  generate: {
    ko: '{aEl}과 {bEl}이 서로를 살려주는 상생의 결이에요. 한쪽 기운이 다른 쪽을 북돋아 흐르게 해서, 같이 있으면 서로를 자라게 하는 보완형 만남이에요.',
    en: '{aEl} and {bEl} feed each other in a generating cycle. One energy nourishes the other into motion, so together you tend to grow each other — a complementary meeting.',
  },
}

export const DAY_MASTER_REL = mergeRec(
  DAY_MASTER_REL_BASE as Record<string, Bi>,
  GENERATED.DAY_MASTER_REL
) as Record<'same' | 'aControlsB' | 'bControlsA' | 'generate', Bi>

// ── 십성 cross — 상대가 나에게 어떤 역할로 다가오나 (10) ─────────────

const TEN_GODS_BASE: Record<string, SignalCopy> = {
  비견: {
    feel: { ko: '동료 같은 끌림', en: 'a peer-like draw' },
    blurb: {
      ko: '상대가 나와 같은 편, 어깨를 나란히 하는 동료처럼 다가와요. 경쟁보다는 함께 가는 든든함이 있는 결이에요.',
      en: 'The other comes across as an ally on your side, shoulder to shoulder — more a sense of going together than competing.',
    },
  },
  겁재: {
    feel: { ko: '승부욕을 자극하는 결', en: 'a spark of rivalry' },
    blurb: {
      ko: '상대가 묘하게 승부욕과 경쟁심을 건드리는 결로 와요. 같이 있으면 자극이 되지만, 때론 내 몫을 두고 겨루는 듯한 긴장도 있어요.',
      en: 'The other quietly stirs your competitive streak. Stimulating to be around, but with an edge of vying over the same turf.',
    },
  },
  식신: {
    feel: { ko: '편안한 표현이 열리는 결', en: 'easy self-expression' },
    blurb: {
      ko: '상대 앞에서 내 표현과 솜씨가 편하게 풀려나오는 결이에요. 꾸미지 않아도 자연스럽게 나를 내보이게 되는 사이예요.',
      en: 'Around the other, your expression and craft flow out with ease. You end up showing yourself naturally, without having to perform.',
    },
  },
  상관: {
    feel: { ko: '톡톡 튀는 재기', en: 'sharp, witty spark' },
    blurb: {
      ko: '상대가 내 재치와 말솜씨를 톡톡 끌어내는 결이에요. 반짝이는 매력이 오가지만, 자유로운 만큼 틀에 매이는 걸 답답해할 수도 있어요.',
      en: 'The other draws out your wit and way with words. A glittering charm passes between you — though, being free-spirited, you may chafe at being boxed in.',
    },
  },
  편재: {
    feel: { ko: '활달하게 굴러가는 끌림', en: 'a lively, expansive pull' },
    blurb: {
      ko: '상대가 크게 굴러가는 기회와 활달함으로 다가와요. 함께 벌이고 넓혀가는 재미가 있는 결이에요.',
      en: 'The other arrives as big-swing opportunity and liveliness — a grain with the fun of starting things and widening the field together.',
    },
  },
  정재: {
    feel: { ko: '안정·성실의 끌림', en: 'a steady, earnest draw' },
    blurb: {
      ko: '상대가 차곡차곡 쌓아가는 안정과 성실함으로 다가와요. 화려하진 않아도 믿고 기댈 수 있는 단단함이 있는 결이에요.',
      en: 'The other comes across as steady, earnest, building things up bit by bit. Not flashy, but with a solid, lean-on-able reliability.',
    },
  },
  편관: {
    feel: { ko: '긴장과 격정의 끌림', en: 'a charged, intense pull' },
    blurb: {
      ko: '상대가 나를 밀어붙이는 압박과 격정으로 다가와요. 강하게 끌리되 긴장도 함께 와서, 짜릿함과 부담이 한데 섞인 결이에요.',
      en: 'The other arrives as pressure and intensity that pushes you. A strong pull laced with tension — thrill and weight mixed into one grain.',
    },
  },
  정관: {
    feel: { ko: '듬직한 책임감의 끌림', en: 'a dependable, steadying draw' },
    blurb: {
      ko: '상대가 기대고 싶은 듬직함과 책임감으로 다가와요. 안정적이고 믿음직하지만, 시간이 지나면 간섭이나 틀처럼 느껴질 때도 있어요.',
      en: 'The other comes across as someone dependable to lean on — steady and trustworthy, though over time it can start to feel like being reined in.',
    },
  },
  편인: {
    feel: { ko: '독특한 직관의 끌림', en: 'an unusual, intuitive draw' },
    blurb: {
      ko: '상대가 남다른 시선과 직관으로 다가와요. 깊이 보살펴주되 살짝 거리를 두는, 독특하고 신비로운 결이에요.',
      en: 'The other arrives with an offbeat lens and intuition — caring deeply yet keeping a slight distance, an unusual, mysterious grain.',
    },
  },
  정인: {
    feel: { ko: '품어주는 보살핌', en: 'a nurturing warmth' },
    blurb: {
      ko: '상대가 나를 꾸준히 보살피고 받쳐주는 결로 와요. 배우고 기댈 수 있는, 안기듯 편안한 따뜻함이 있는 사이예요.',
      en: 'The other steadily nurtures and supports you — a warm, sheltering ease you can learn from and lean into.',
    },
  },
}

export const TEN_GODS = mergeRec(TEN_GODS_BASE, GENERATED.TEN_GODS)

// ── 오행 균형 — 합산 강약 ───────────────────────────────────────────

const ELEMENT_BALANCE_BASE = {
  balanced: {
    ko: '두 사람의 기운(오행)을 합쳐 보면 어느 한쪽으로 치우치지 않고 고루 퍼져 있어요. 함께 있을 때 한 사람이 너무 넘치거나 모자라지 않게 서로를 받쳐주는 균형형이에요.',
    en: 'Combine your elemental energies and they spread fairly evenly — no single one runs away with it. Together you tend to keep each other from overflowing or running dry.',
  } as Bi,
  complement: {
    ko: '한 사람에게 옅은 기운을 다른 사람이 진하게 가지고 있어요. 서로의 빈자리를 채워주는 보완형이라, 같이 있으면 부족했던 결이 메워지는 느낌이 드는 사이예요.',
    en: 'What runs thin in one of you runs strong in the other. A complementary fit — together, the gaps tend to fill in.',
  } as Bi,
  /** 빌더가 {strongEl}/{weakEl} 를 채움. */
  skewed: {
    ko: '둘을 합치면 {strongEl} 기운이 도드라지고 {weakEl} 기운은 옅은 편이에요. 같은 색이 짙어지는 만큼 둘 다 {weakEl}의 결은 함께 보완하면 좋은 자리예요.',
    en: 'Combined, {strongEl} stands out while {weakEl} runs thin. The shared color deepens — and {weakEl} is the grain you both have room to round out.',
  } as Bi,
}

export const ELEMENT_BALANCE = {
  ...ELEMENT_BALANCE_BASE,
  ...((GENERATED.ELEMENT_BALANCE ?? {}) as Partial<typeof ELEMENT_BALANCE_BASE>),
}

// ── 시너스트리 어스펙트 — 행성쌍별 풍부 풀이 ────────────────────────
// 키: 영문 행성명 정렬 'A|B'. 없으면 ASPECT_TONE 폴백.
// 빌더가 톤(조화/긴장/엇박)에 맞는 마무리를 덧붙인다.

const ASPECT_PAIR_BASE: Record<string, Bi> = {
  // ── 북교점(北交點) 조합 — 28쌍 실측에서 폴백 100%가 전부 이 6개였다.
  //    교점은 "이 관계가 나를 어디로 데려가는가"(과제·방향)를 뜻해, 일반 폴백
  //    문구로 뭉개면 궁합에서 가장 서사적인 신호가 통째로 밋밋해진다. ──
  'Sun|True Node': {
    ko: '한 사람의 "나 자신"이 상대의 인생 방향(북교점)과 맞물리는 자리예요. 만나면서 가고 싶은 길이 또렷해지는, 서로를 성장 쪽으로 미는 결이에요.',
    en: "One person's core self locks onto the other's life direction (North Node). Paths clarify through knowing each other — a bond that pushes both toward growth.",
  },
  'Moon|True Node': {
    ko: '감정(달)이 상대의 인생 과제(북교점)와 닿는 자리예요. 편안해서 끌리는 게 아니라, 이 사람 곁에서 마음이 자라야 할 방향으로 움직이는 결이에요.',
    en: "Feeling (Moon) meets the other's life task (North Node). The draw isn't comfort — it's that your heart moves toward where it needs to grow.",
  },
  'True Node|Venus': {
    ko: '애정(금성)이 상대의 인생 방향(북교점)과 겹치는 자리예요. 좋아하는 마음이 곧 "이 길로 가야 한다"는 감각과 붙어, 인연처럼 느껴지는 결이에요.',
    en: "Affection (Venus) overlaps the other's North Node. Liking them fuses with a sense of *this is the way* — which is why it reads as fated.",
  },
  'Mars|True Node': {
    ko: '추진력(화성)이 상대의 인생 방향(북교점)을 밀어주는 자리예요. 함께하면 미루던 일이 실제로 움직이는, 등을 떠미는 결이에요.',
    en: "Drive (Mars) pushes the other's North Node along. Together, things that were being put off actually start moving.",
  },
  'Mercury|True Node': {
    ko: '대화(수성)가 상대의 인생 방향(북교점)을 건드리는 자리예요. 나눈 말이 상대의 생각을 돌려놓고, 대화가 곧 이정표가 되는 결이에요.',
    en: "Talk (Mercury) touches the other's North Node. Words exchanged turn their thinking — conversation itself becomes the signpost.",
  },
  'Ascendant|True Node': {
    ko: '첫인상·태도(상승점)가 상대의 인생 방향(북교점)과 맞물리는 자리예요. 처음 마주친 순간부터 "이 사람은 그냥 지나칠 사람이 아니"라는 감각이 드는 결이에요.',
    en: "Persona (Ascendant) meshes with the other's North Node. From the first meeting there's a sense that this one isn't someone you simply pass by.",
  },
  'Moon|Sun': {
    ko: '한 사람의 "나 자신"과 다른 사람의 "감정"이 맞물리는, 궁합에서 가장 핵심인 자리예요. 해와 달이 만나듯 서로의 중심과 마음이 닿는 결이에요.',
    en: "One person's core self meets the other's feelings — the single most important spot in synastry. Like Sun and Moon meeting, your center and your heart touch here.",
  },
  'Mars|Venus': {
    ko: '애정(금성)과 욕망(화성)이 만나는, 끌림과 케미의 심장 같은 자리예요. 서로에게 느끼는 설렘과 불꽃이 가장 또렷하게 드러나는 결이에요.',
    en: 'Affection (Venus) meets desire (Mars) — the very heart of attraction and chemistry. This is where the flutter and the spark between you show most clearly.',
  },
  'Moon|Venus': {
    ko: '정서(달)와 애정(금성)이 맞닿는 다정한 자리예요. 마음이 포근하게 통하고, 함께 있으면 편안하게 사랑받는 느낌이 드는 결이에요.',
    en: 'Feelings (Moon) meet affection (Venus) — a tender spot. Hearts connect softly, and being together carries an easy, well-loved warmth.',
  },
  'Mars|Moon': {
    ko: '감정(달)과 욕망(화성)이 곧장 이어지는 자리예요. 마음이 동하면 바로 끌림으로 번지는, 즉각적이고 뜨거운 결이에요.',
    en: 'Feeling (Moon) wires straight to desire (Mars) — when the heart stirs it spills right into attraction. An immediate, heated grain.',
  },
  'Mercury|Mercury': {
    ko: '두 사람의 대화와 생각의 결이 얼마나 맞는지 보는 자리예요. 말이 잘 통하면 사소한 잡담도 즐겁고, 어긋나면 같은 말을 다르게 알아듣곤 해요.',
    en: "Whether your wavelengths of talk and thought line up. When they do, even small talk is fun; when they don't, you hear the same words differently.",
  },
  'Moon|Moon': {
    ko: '두 사람의 정서 리듬이 닮았는지 보는 자리예요. 비슷하면 굳이 설명 안 해도 기분이 통하고, 다르면 위로하는 방식이 서로 어긋날 수 있어요.',
    en: 'Whether your emotional rhythms resemble each other. Alike, your moods sync without explaining; different, the way you comfort can miss.',
  },
  'Venus|Venus': {
    ko: '취향과 사랑하는 방식이 닮았는지 보는 자리예요. 좋아하는 결이 비슷하면 데이트도 선물도 손쉽게 통하는 사이예요.',
    en: 'Whether your tastes and ways of loving resemble each other. When they match, dates and gifts land easily.',
  },
  'Sun|Sun': {
    ko: '두 사람 자아의 기본 결을 나란히 보는 자리예요. 인생을 대하는 큰 방향이 비슷한지, 다른지를 비춰줘요.',
    en: 'Two selves placed side by side — whether your broad approach to life runs similar or different.',
  },
  'Mars|Mars': {
    ko: '추진력과 욕망의 호흡을 보는 자리예요. 속도가 맞으면 함께 밀어붙이는 팀이 되고, 어긋나면 한쪽이 급할 때 한쪽은 느긋해요.',
    en: 'The rhythm of drive and desire. In step, you push forward as a team; out of step, one races while the other ambles.',
  },
  'Moon|Saturn': {
    ko: '감정(달)과 책임·거리감(토성)이 만나는 자리예요. 든든하게 받쳐주는 무게가 되기도, 정서적으로 답답한 벽이 되기도 하는 결이에요.',
    en: 'Feeling (Moon) meets duty and distance (Saturn). It can be a steadying weight that holds you — or an emotionally stifling wall.',
  },
  'Saturn|Venus': {
    ko: '애정(금성)과 헌신·약속(토성)이 만나는 자리예요. 사랑에 진지함과 오래가는 무게를 더해주는, 책임으로 묶이는 결이에요.',
    en: 'Affection (Venus) meets commitment (Saturn) — adding seriousness and lasting weight to love, a bond tied by responsibility.',
  },
  'Mars|Saturn': {
    ko: '추진(화성)과 통제(토성)가 맞부딪는 자리예요. 한쪽이 밀고 한쪽이 제동을 걸어서, 속도 차이로 답답함이 생기기 쉬운 결이에요.',
    en: 'Drive (Mars) meets restraint (Saturn). One pushes, one brakes — friction over pace comes easily here.',
  },
  'Moon|Pluto': {
    ko: '감정의 가장 깊은 곳(명왕성)을 건드리는 자리예요. 강렬하게 빠져들되, 집착이나 휘둘림으로 번질 수도 있는 깊은 결이에요.',
    en: 'Pluto touches the deepest layer of feeling. An intense plunge — capable of spilling into obsession or being swept up.',
  },
  'Pluto|Venus': {
    ko: '사랑(금성)이 집착·변환(명왕성)과 닿는 자리예요. 운명처럼 강하게 끌리지만, 그만큼 관계가 둘을 바꿔놓는 깊은 결이에요.',
    en: 'Love (Venus) meets obsession and transformation (Pluto). A fated, powerful draw — and a bond that reshapes you both.',
  },
  'Mars|Pluto': {
    ko: '욕망(화성)과 힘(명왕성)이 증폭되는 자리예요. 강렬한 에너지가 오가지만, 주도권을 두고 팽팽해지기도 하는 결이에요.',
    en: 'Desire (Mars) and power (Pluto) amplify. Intense energy passes between you — and it can tauten into a tug over control.',
  },
  'Uranus|Venus': {
    ko: '설렘과 자유로운 끌림(천왕성×금성)의 자리예요. 처음의 짜릿함이 강한 대신, 예측 못 할 변덕도 함께 오는 결이에요.',
    en: 'The spot of an exciting, free-spirited draw (Uranus × Venus). Strong early thrill — paired with unpredictable changes of weather.',
  },
  'Moon|Uranus': {
    ko: '정서적 자극(천왕성×달)의 자리예요. 새롭고 신선한 떨림을 주지만, 감정이 들쭉날쭉 흔들리기도 하는 결이에요.',
    en: 'The spot of an emotional jolt (Uranus × Moon). Fresh, novel flutter — and feelings that can swing.',
  },
  'Neptune|Venus': {
    ko: '이상과 낭만(해왕성×금성)이 어리는 사랑의 자리예요. 꿈결 같은 끌림이 아름답지만, 상대를 실제보다 이상화하기 쉬운 결이에요.',
    en: 'Where love meets dream and idealization (Neptune × Venus). A beautiful, dreamlike draw — easy to paint the other rosier than reality.',
  },
  'Jupiter|Sun': {
    ko: '서로를 넓혀주는 자리(목성×해)예요. 함께 있으면 시야가 트이고 운이 풀리는 듯한, 너그럽고 키워주는 결이에요.',
    en: 'Where you expand each other (Jupiter × Sun). Together your horizons open — a generous, growth-giving grain.',
  },
  'Jupiter|Moon': {
    ko: '정서적으로 품어주는 자리(목성×달)예요. 마음을 넉넉하게 받아주고 북돋아주는, 곁에 있으면 편안해지는 결이에요.',
    en: 'Where one buoys the other emotionally (Jupiter × Moon) — generously holding and lifting the heart, an easeful grain.',
  },
  'Ascendant|Venus': {
    ko: '첫인상(상승점)과 매력(금성)이 만나는 자리예요. 처음 본 순간부터 호감이 도는, 끌림이 빠르게 켜지는 결이에요.',
    en: 'First impression (Ascendant) meets charm (Venus) — liking that warms from the first glance, attraction that lights up fast.',
  },
  'Ascendant|Sun': {
    ko: '첫인상(상승점)과 자아(해)가 만나는 자리예요. 상대의 본모습이 곧 내가 끌린 첫인상과 통하는, 또렷한 존재감의 결이에요.',
    en: "First impression (Ascendant) meets the self (Sun) — the other's true nature lines up with the impression that drew you, a vivid presence.",
  },
  'Ascendant|Ascendant': {
    ko: '두 사람의 첫인상과 분위기(상승점)가 서로 얼마나 닮았는지 보는 자리예요. 풍기는 결이 비슷하면 처음부터 편하게 스며들기도, 너무 닮아 같은 약점에 함께 걸리기도 하는 결이에요.',
    en: 'This is where you see how alike your first impressions and outward vibe (Ascendant) really are. When the feel is similar you can click easily from the start — or be so alike that you both stumble on the very same blind spot.',
  },
  'Ascendant|Jupiter': {
    ko: '두 사람의 첫인상·태도(상승점)와 너그러움·확장(목성)이 만나는 자리예요. 서로를 더 크고 편하게 펼쳐주는 기운이 되기도, 들뜬 기대만 부풀려 헐거워지기도 하는 결이에요.',
    en: 'This is where first impressions and presence (Ascendant) meet generosity and expansion (Jupiter). It can open each other up to feel bigger and more at ease — or just inflate easy expectations until things turn loose and unanchored.',
  },
  'Ascendant|Mars': {
    ko: '첫인상·태도(상승점)와 욕망·추진력(화성)이 맞부딪치는 자리예요. 서로를 강하게 끌어당기고 일을 밀고 나가는 힘이 되기도, 기싸움처럼 부딪치는 결이 되기도 해요.',
    en: 'First impression and demeanor (Ascendant) meet desire and drive (Mars). It can spark a strong pull that pushes you both forward — or turn into a clash of wills.',
  },
  'Ascendant|MC': {
    ko: '두 사람의 첫인상·태도(상승점)와 사회적 모습·지향(중천점)이 어떻게 어울리는지 보는 자리예요. 겉으로 풍기는 분위기와 세상에서 가고 싶은 방향이 잘 맞으면 함께 그림이 그려지고, 어긋나면 서로 보여주고 싶은 모습이 따로 노는 결이에요.',
    en: "This is where one person's first impression and manner (Ascendant) meets the other's public role and ambition (MC). When the vibe you give off and the direction you want to head line up, you picture a future together — when they don't, the selves you each want to show can pull in different directions.",
  },
  'Ascendant|Mercury': {
    ko: '서로의 첫인상·태도(상승점)와 대화·생각(수성)이 어떻게 맞물리는지 보는 자리예요. 보이는 분위기와 주고받는 말이 자연스럽게 이어지기도, 인상과 실제 대화 결이 어긋나 갸웃하게 되기도 하는 결이에요.',
    en: "This is where each other's first impression and manner (Ascendant) meets talk and thinking (Mercury). The vibe you give off and the words you trade can flow together naturally — or leave you puzzled when the impression and the actual conversation don't quite match.",
  },
  'Ascendant|Moon': {
    ko: '첫인상·태도(상승점)와 속마음·감정(달)이 만나는 자리예요. 겉으로 보이는 결과 마음속 정서가 맞아 편안해지기도, 어딘가 어긋나 묘하게 거리감이 생기기도 하는 결이에요.',
    en: 'First impression and manner (Ascendant) meet inner feelings and emotion (Moon). The way one comes across can sit easily with how the other feels inside — or quietly miss, leaving a subtle sense of distance.',
  },
  'Ascendant|Neptune': {
    ko: '첫인상·태도(상승점)와 환상·이상(해왕성)이 만나는 자리예요. 상대를 꿈처럼 아름답게 비춰주기도, 실제보다 더 크게 그려서 흐릿하게 보기도 하는 결이에요.',
    en: "First impression (Ascendant) meets dream and idealization (Neptune). It can make you see each other in a beautiful, dreamlike light — or blur the real person behind an image that's bigger than life.",
  },
  'Ascendant|Pluto': {
    ko: '첫인상·태도(상승점)와 깊이·강렬함(명왕성)이 만나는 자리예요. 서로를 단숨에 끌어당기는 묵직한 인력이 되기도, 처음부터 속까지 파고드는 부담이 되기도 하는 결이에요.',
    en: "First impression and bearing (Ascendant) meets depth and intensity (Pluto). It can be a heavy pull that draws you in at first sight — or a pressure that digs into you before you're ready.",
  },
  'Ascendant|Saturn': {
    ko: '서로의 첫인상·태도(상승점)와 책임·시험(토성)이 맞물리는 자리예요. 곁에서 듬직하게 자리를 잡아주기도, 은근히 평가받는 듯 긴장하게도 하는 결이에요.',
    en: "This is where each other's first impression and manner (Ascendant) meets responsibility and testing (Saturn). It can be a steadying presence that grounds you — or a subtle pressure that leaves you feeling quietly judged.",
  },
  'Ascendant|Uranus': {
    ko: '첫인상·태도(상승점)와 자극·변화(천왕성)가 만나는 자리예요. 서로의 분위기를 단숨에 흔들어 신선하게 끌리기도, 종잡을 수 없이 들썩이기도 하는 결이에요.',
    en: 'First impression and manner (Ascendant) meets spark and change (Uranus). It can pull you in with a fresh, electric jolt — or keep things restless and hard to pin down.',
  },
  'Jupiter|Mars': {
    ko: '크게 키우려는 마음(목성)과 밀어붙이는 욕망·추진력(화성)이 만나는 자리예요. 서로의 의욕에 불을 붙여 더 크게 나아가게 되기도, 욕심과 속도가 과해져 무리하게 되기도 하는 결이에요.',
    en: "This is where the urge to grow and be generous (Jupiter) meets desire and drive (Mars). It can fire up each other's ambition and push you further together — or tip into overreach when wanting and speed run too hot.",
  },
  'Jupiter|Mercury': {
    ko: '두 사람의 생각과 대화(수성)에 얼마나 너그러움과 여유(목성)가 흐르는지 보는 자리예요. 서로의 말을 크게 품어주고 시야를 넓혀주기도, 좋게 부풀려 말이 커지거나 가벼워지기도 하는 결이에요.',
    en: "This is where talk and thinking (Mercury) meet generosity and breadth (Jupiter) between you two. It can open each other's minds and widen the view — or let words get inflated and breezy as things get talked up.",
  },
  'Jupiter|Venus': {
    ko: '애정·매력(금성)과 너그럽게 키워주는 마음(목성)이 만나는 자리예요. 서로를 넉넉하게 품고 기분 좋게 부풀려 주기도, 좋은 게 좋은 거라며 적당히 흘려보내기도 하는 결이에요.',
    en: 'This is where affection and charm (Venus) meet a generous, expansive heart (Jupiter). It can wrap you both in warmth and lift the mood, or let things drift along on an easy "it\'s all good" glow.',
  },
  'Mars|Mercury': {
    ko: '욕망·추진(화성)과 대화·생각(수성)이 만나는 자리예요. 서로의 말에 불이 붙어 아이디어가 시원하게 굴러가기도, 사소한 말 한마디에 발끈해 토론이 신경전이 되기도 하는 결이에요.',
    en: "Desire and drive (Mars) meet talk and thinking (Mercury). It can spark each other's words into ideas that roll forward fast — or turn a small remark into a heated, prickly debate.",
  },
  'Mars|Neptune': {
    ko: '욕망과 추진력(화성)이 환상과 이상(해왕성)을 만나는 자리예요. 서로를 더 멋지게 꿈꾸게 하는 설렘이 되기도, 실제보다 부풀려 보다가 헷갈리는 안갯속이 되기도 하는 결이에요.',
    en: "Desire and drive (Mars) meet dream and idealization (Neptune). It can be a spark that lets you dream each other up beautifully — or a fog where you see more than what's really there and lose your footing.",
  },
  'Mars|Sun': {
    ko: '서로의 추진력(화성)이 상대의 자아·정체성(태양)을 어떻게 건드리는지 보는 자리예요. 함께 불이 붙어 같은 곳으로 밀고 나가기도, 자존심과 기싸움으로 부딪히기도 하는 결이에요.',
    en: "This is where each person's drive (Mars) meets the other's core self (Sun). It can light a fire that pushes you toward the same goal — or spark clashes of pride and willpower.",
  },
  'Mars|Uranus': {
    ko: '욕망·추진(화성)과 자극·변화(천왕성)가 만나는 자리예요. 둘 사이에 짜릿한 불꽃이 튀기도, 예측 못 할 충동으로 들썩이기도 하는 결이에요.',
    en: 'Desire and drive (Mars) meet spark and change (Uranus). It can throw off exciting sparks between you — or stir up sudden, unpredictable impulses.',
  },
  'MC|Mars': {
    ko: '사회적 모습·지향(중천점)과 욕망·추진(화성)이 만나는 자리예요. 서로의 야망에 불을 붙여 같이 밀고 나가게 되기도, 누가 주도권을 쥐느냐로 부딪히기도 하는 결이에요.',
    en: "Public role and ambition (MC) meets desire and drive (Mars). It can light a fire under each other's goals and push you forward together — or turn into a clash over who takes the lead.",
  },
  'MC|Mercury': {
    ko: '두 사람이 바깥 세상에서 보여주고 싶은 모습(중천점)과 평소 말과 생각의 결(수성)이 만나는 자리예요. 서로의 방향에 말이 잘 보태지기도, 같은 목표를 두고도 이야기가 자꾸 엇갈리기도 하는 결이에요.',
    en: "This is where how each person wants to show up in the world (MC) meets the way you talk and think (Mercury). Your words can give real momentum to each other's direction — or you can keep talking past one another about the same goal.",
  },
  'MC|Moon': {
    ko: '사회적으로 보여지는 모습·지향(중천점)과 마음속 감정(달)이 만나는 자리예요. 서로의 꿈과 정서가 같은 방향으로 흐르기도, 보여주고 싶은 모습과 진짜 기분이 어긋나기도 하는 결이에요.',
    en: 'This is where public role and ambition (MC) meet inner feelings (Moon). Your dreams and emotions can flow the same way — or the face you want to show can pull against how you truly feel.',
  },
  'MC|Sun': {
    ko: '세상에 비치는 모습·지향(중천점)과 본래의 나 자신(해)이 만나는 자리예요. 서로의 길을 같은 방향으로 밀어주기도, 되고 싶은 모습과 원래의 나 사이에서 어긋나기도 하는 결이에요.',
    en: 'Where your public image and ambition (Midheaven) meet your core self (Sun). It can push you both toward the same direction — or pull between who you want to be seen as and who you really are.',
  },
  'MC|Venus': {
    ko: '사회적 모습·지향(중천점)과 애정·매력(금성)이 만나는 자리예요. 함께 그리는 미래나 서로의 겉모습이 마음에 쏙 들기도, 보여지는 모습에서 결이 어긋나기도 하는 결이에요.',
    en: 'Public role and ambition (MC) meets affection and charm (Venus). The future you picture together and how you see each other can click beautifully — or quietly pull in different directions.',
  },
  'Mercury|Moon': {
    ko: '대화·생각(수성)과 감정·정서(달)가 만나는 자리예요. 마음을 말로 잘 풀어내 통하기도, 머리와 마음이 따로 놀아 엇갈리기도 하는 결이에요.',
    en: 'Talk and thinking (Mercury) meets feelings (Moon). It can put the heart into words that land — or leave head and heart pulling in different directions.',
  },
  'Mercury|Neptune': {
    ko: '대화·생각(수성)과 환상·이상(해왕성)이 만나는 자리예요. 말로 다 못 할 마음까지 알아차리는 깊은 교감이 되기도, 듣고 싶은 대로 듣고 오해가 안개처럼 쌓이기도 하는 결이에요.',
    en: 'Talk and thinking (Mercury) meet dream and idealization (Neptune). It can be a deep, unspoken understanding that reads between the lines — or a fog where you each hear what you wish, and misreadings quietly pile up.',
  },
  'Mercury|Pluto': {
    ko: '대화·생각(수성)이 깊이·강렬함(명왕성)과 만나는 자리예요. 표면적인 말 너머의 진심까지 파고들게 되기도, 캐묻고 통제하려는 무게로 서로를 누르게 되기도 하는 결이에요.',
    en: "Talk and thinking (Mercury) meet depth and intensity (Pluto). It can pull you past surface words into each other's real truths — or turn into probing and control that weighs you both down.",
  },
  'Mercury|Saturn': {
    ko: '두 사람의 대화·생각(수성)이 책임·시험(토성)과 마주치는 자리예요. 말에 무게와 신뢰가 쌓이기도, 입을 떼기 전에 검열당하듯 조심스러워지기도 하는 결이에요.',
    en: 'This is where talk and thinking (Mercury) meet responsibility and testing (Saturn). Words can gain weight and trust here — or turn cautious, as if every thought has to pass inspection first.',
  },
  'Mercury|Sun': {
    ko: '대화·생각(수성)과 자아·정체성(해)이 만나는 자리예요. 내 말이 상대의 본모습에 가닿기도, 같은 이야기인데 자존심이 부딪히기도 하는 결이에요.',
    en: 'Talk and thinking (Mercury) meets the core self (Sun). Your words can reach who the other person really is — or the same conversation can bump up against their pride.',
  },
  'Mercury|Uranus': {
    ko: '대화·생각(수성)과 자극·변화(천왕성)가 만나는 자리예요. 서로의 생각에 신선한 불꽃이 튀기도, 종잡을 수 없이 산만해지기도 하는 결이에요.',
    en: 'Talk and thinking (Mercury) meets spark and change (Uranus). It can throw fresh sparks into how you think together — or scatter into something restless and hard to pin down.',
  },
  'Mercury|Venus': {
    ko: '대화·생각(수성)과 애정·매력(금성)이 만나는 자리예요. 말 한마디에 호감이 더 깊어지기도, 표현 방식이 어긋나 마음이 헛도는 결이 되기도 해요.',
    en: 'This is where talk and thinking (Mercury) meet affection and charm (Venus). A single word can deepen the fondness, or a mismatch in how you express things can leave the feeling running in circles.',
  },
  'Moon|Neptune': {
    ko: '감정(달)과 환상·이상(해왕성)이 만나는 자리예요. 서로를 곱게 물들이며 꿈처럼 통하기도, 보고 싶은 모습만 보다 길을 잃기도 하는 결이에요.',
    en: 'Feeling (Moon) meets dream and idealization (Neptune). It can blend you into a tender, dreamlike understanding — or blur things until you only see what you wish were there.',
  },
  'Neptune|Sun': {
    ko: '환상·이상(해왕성)과 자아·정체성(태양)이 만나는 자리예요. 상대를 빛나게 꿈처럼 비춰주기도, 실제 모습이 흐려져 서로를 헛보기도 하는 결이에요.',
    en: 'Dream and idealization (Neptune) meets the core self (Sun). It can light someone up like a dream — or blur who they really are so you both end up seeing a mirage.',
  },
  'Pluto|Sun': {
    ko: '깊이·강렬함(명왕성)이 상대의 자아·정체성(해)을 정면으로 건드리는 자리예요. 서로를 완전히 바꿔놓을 만큼 강하게 끌어당기기도, 너무 깊이 파고들어 부담스러운 무게가 되기도 하는 결이에요.',
    en: "Depth and intensity (Pluto) press right up against the other's core self (Sun). It can pull you together with a force strong enough to remake each other, or dig so deep that it becomes a heavy, overwhelming weight.",
  },
  'Saturn|Sun': {
    ko: '자아·정체성(해)이 책임과 시험(토성)과 마주치는 자리예요. 곁에서 단단하게 다듬어주는 어른의 무게가 되기도, 자꾸 검열당하는 듯 위축되게 만드는 결이 되기도 해요.',
    en: 'This is where your core self (Sun) comes up against responsibility and testing (Saturn). It can be a grounding, grown-up weight that shapes you — or a pressure that leaves you feeling judged and held back.',
  },
  'Sun|Uranus': {
    ko: '서로의 자아·정체성(해)을 자극과 변화(천왕성)가 흔드는 자리예요. 익숙한 나를 깨우고 새로운 모습을 끌어내기도, 평온하던 자리를 갑자기 흔들어 어수선하게 만들기도 하는 결이에요.',
    en: "This is where one person's spark and change (Uranus) stirs the other's core self (Sun). It can wake you up and draw out a fresh side of you — or suddenly shake a settled place and leave it unsettled.",
  },
  'Sun|Venus': {
    ko: "두 사람의 '나다움'(해)과 애정·끌림(금성)이 만나는 자리예요. 있는 그대로의 모습에 마음이 끌리기도, 서로의 자존심이 애정과 부딪치기도 하는 결이에요.",
    en: "This is where one person's sense of self (Sun) meets the other's affection and charm (Venus). It can be a pull toward each other just as you are — or a place where pride and fondness rub against each other.",
  },
}

export const ASPECT_PAIR = mergeRec(ASPECT_PAIR_BASE, GENERATED.ASPECT_PAIR)

/** 행성쌍 사전에 없을 때 톤만으로 채우는 폴백. 빌더가 행성 역할명을 합성해 앞에 붙임. */
export const ASPECT_TONE: Record<'harmony' | 'tension' | 'neutral', Bi> = {
  harmony: {
    ko: '여기선 둘의 기운이 자연스럽게 맞물려 흘러요. 애써 맞추지 않아도 척척 통하는 편안한 사이죠.',
    en: 'This is where your energies mesh and flow on their own. You click without forcing it, the easy kind of connection.',
  },
  tension: {
    ko: '여기서 두 기운이 살짝 부딪혀요. 안 맞아서가 아니라, 서로 박자를 맞춰가는 사이라 그래요.',
    en: "Here the two energies rub a little. Not a mismatch. This is where you two tune in and find each other's rhythm.",
  },
  neutral: {
    ko: '여기서 둘은 은근하게 서로 얽혀요. 크게 티 나진 않아도 자꾸 서로를 의식하게 되는 사이예요.',
    en: "Here you two weave into each other quietly. It's not loud, but you keep noticing each other anyway.",
  },
}

// ── 하우스 오버레이 — 상대 행성이 내 어느 삶의 무대에 들어오나 (1-12) ─

// 빌더가 "{A}의 {행성}이 {B}의 N번째 무대로 들어와요 — " 뒤에 이 서술을 붙인다.
// 그래서 각 항목은 *무대(하우스) 자체가 어떤 자리인지*만 행위자 없이 설명한다.
const OVERLAY_HOUSE_BASE: Record<number, Bi> = {
  1: {
    ko: '"자아·첫인상"의 무대예요. 그 앞에서 내가 또렷하게 드러나고, 서로의 존재가 즉각 눈에 띄는 자리예요.',
    en: 'the stage of self and first impression — where one comes into sharp focus and you notice each other right away.',
  },
  2: {
    ko: '"재물·가치"의 무대예요. 무엇을 소중히 여기고 어떻게 안정을 쌓을지, 현실적인 결에서 서로를 건드리는 자리예요.',
    en: 'the stage of money and values — touching what you treasure and how you build security, a down-to-earth spot.',
  },
  3: {
    ko: '"소통·일상"의 무대예요. 매일의 대화와 사소한 주고받음이 활발해지는, 말이 잘 오가는 자리예요.',
    en: 'the stage of talk and daily life — everyday conversation and small exchanges liven up, words flow.',
  },
  4: {
    ko: '"가정·뿌리"의 무대예요. 마음 깊은 안식처와 가족 같은 편안함을 건드리는, 포근하고 깊은 자리예요.',
    en: 'the stage of home and roots — touching your deep refuge and a family-like ease, a warm, deep spot.',
  },
  5: {
    ko: '"연애·즐거움"의 무대예요. 설렘과 놀이, 표현하는 사랑이 켜지는 가장 로맨틱한 자리 중 하나예요.',
    en: 'the stage of romance and play — flutter, fun, and expressed love switch on. One of the most romantic spots.',
  },
  6: {
    ko: '"일·습관"의 무대예요. 함께 무언가를 돌보고 챙기는, 일상을 같이 굴려가는 실용적인 자리예요.',
    en: 'the stage of work and habits — tending and looking after things together, a practical, shared-routine spot.',
  },
  7: {
    ko: '"동반자·결혼"의 무대예요. 정통 점성에서 짝·결혼을 보는 바로 그 자리라, 동반자로서 강하게 끌리는 신호예요.',
    en: 'the stage of partnership and marriage — the very seat astrology reads for a life partner, a strong pull toward pairing.',
  },
  8: {
    ko: '"깊은 결합·변환"의 무대예요. 마음 가장 깊은 곳에서 섞이는, 강렬하고 진한 끌림의 자리예요.',
    en: 'the stage of deep merging and transformation — mixing at the deepest level, an intense, charged draw.',
  },
  9: {
    ko: '"신념·확장"의 무대예요. 함께 시야를 넓히고 새로운 세계를 향하는, 같이 자라는 자리예요.',
    en: 'the stage of belief and expansion — broadening your view together and reaching for new worlds, a growing spot.',
  },
  10: {
    ko: '"커리어·사회적 위치"의 무대예요. 서로의 자리와 목표를 끌어올려주는, 든든하게 받쳐주는 자리예요.',
    en: "the stage of career and standing — lifting each other's position and goals, a supportive spot.",
  },
  11: {
    ko: '"친구·미래"의 무대예요. 같은 곳을 바라보는 동지처럼, 편안하고 길게 가는 우정의 자리예요.',
    en: 'the stage of friends and future — like comrades facing the same direction, an easy, long-lasting friendship spot.',
  },
  12: {
    ko: '"내면·비밀"의 무대예요. 남에게 안 보이는 깊은 마음을 건드리는, 신비롭고 은밀한 자리예요.',
    en: "the stage of the inner world and secrets — touching the hidden heart others don't see, a mysterious, private spot.",
  },
}

// 생성 OVERLAY_HOUSE 는 "1".."12" 문자열 키 → number 키로 변환해 병합.
/** 하우스 짧은 이름 — 이미 설명한 자리를 다시 가리킬 때(반복 설명 금지). */
export const HOUSE_SHORT: Record<number, Bi> = {
  1: { ko: '자아·인상', en: 'self and image' },
  2: { ko: '재물·가치', en: 'money and values' },
  3: { ko: '소통·일상', en: 'talk and daily life' },
  4: { ko: '가정·뿌리', en: 'home and roots' },
  5: { ko: '연애·즐거움', en: 'romance and play' },
  6: { ko: '일·습관', en: 'work and habits' },
  7: { ko: '동반자·결혼', en: 'partnership and marriage' },
  8: { ko: '깊은 결합·변환', en: 'depth and transformation' },
  9: { ko: '신념·확장', en: 'belief and expansion' },
  10: { ko: '커리어·지위', en: 'career and standing' },
  11: { ko: '친구·미래', en: 'friends and the future' },
  12: { ko: '내면·비밀', en: 'the inner and hidden' },
}

/**
 * 행성 × 하우스 — 오버레이의 *고유* 의미. SSOT.
 *
 * OVERLAY_HOUSE 는 하우스 12개만 키로 가져서, 금성이 오든 토성이 오든 같은 문장이
 * 나왔다("행성 이름만 불리고 의미엔 안 들어간다"). 고전 점성에서 조합 자체로 뚜렷한
 * 읽기가 있는 것만 골라 넣는다 — 없으면 기존 하우스 설명으로 폴백하므로 전량(11×12)
 * 을 채울 필요가 없다.
 *
 * 키: `${planetKey}|${house}` (planetKey 는 영문 — Venus, Mars …).
 */
export const PLANET_HOUSE: Record<string, Bi> = {
  // ── 금성: 애정이 어느 무대에서 켜지는가 ──
  'Venus|1': {
    ko: '상대의 눈에 “예쁘게” 박히는 자리예요. 뭘 하지 않아도 호감부터 얹혀서, 첫인상이 실제보다 후하게 읽혀요.',
    en: 'You land in their eye as *pleasing*. Goodwill attaches before you do anything, so first impressions read warmer than reality.',
  },
  'Venus|5': {
    ko: '연애 감정이 가장 곧게 켜지는 배치예요. 설렘·데이트·장난기가 자연스럽게 살아나서, 관계가 “재미있는” 쪽으로 굴러가요.',
    en: 'The most direct romance switch. Flirtation, dates, playfulness come easily — the bond rolls toward *fun*.',
  },
  'Venus|7': {
    ko: '연애를 넘어 “짝”으로 보이게 만드는 자리예요. 곁에 두고 싶다는 마음이 구체적인 그림(약속·동거·결혼)으로 옮겨가요.',
    en: 'This is what turns romance into *partner*. The wish to keep them near takes concrete shape — commitment, living together, marriage.',
  },
  'Venus|8': {
    ko: '애정이 깊고 은밀해지는 자리예요. 가볍게 좋아하기가 어렵고, 좋아하면 소유·헌신·질투까지 한 묶음으로 따라와요.',
    en: 'Affection turns deep and private. Liking lightly is hard here — fondness arrives bundled with possession, devotion, jealousy.',
  },
  'Venus|12': {
    ko: '드러내지 못하는 애정의 자리예요. 마음은 분명한데 표현이 늦거나 숨겨지고, 그래서 더 아련하게 남아요.',
    en: 'Love that stays unspoken. The feeling is clear but the expression lags or hides — which is exactly why it lingers.',
  },
  // ── 화성: 욕망·추진이 어디로 향하는가 ──
  'Mars|1': {
    ko: '상대를 자극해 움직이게 만드는 자리예요. 활력을 주기도, 성급하게 밀어붙인다는 인상을 주기도 해요.',
    en: 'You prod them into motion — energizing at best, pushy at worst.',
  },
  'Mars|5': {
    ko: '육체적 끌림과 연애 추진력이 붙는 배치예요. 밀당보다 직진에 가깝고, 관계 초반 속도가 빨라져요.',
    en: 'Physical pull plus romantic drive. Less push-pull, more straight ahead — the early pace runs fast.',
  },
  'Mars|7': {
    ko: '짝 자리를 직접 두드리는 배치예요. 끌림이 강한 만큼 부딪힘도 그 자리에서 나요 — 관계가 뜨겁거나 시끄럽거나 둘 다예요.',
    en: 'It knocks straight on the partnership door. The pull is strong and so is the friction — hot, loud, or both.',
  },
  'Mars|8': {
    ko: '욕망이 가장 깊은 곳을 건드려요. 육체적·정서적 밀착이 강하지만, 통제와 힘겨루기로 번지기도 쉬워요.',
    en: 'Desire reaches the deepest layer. Intense closeness, but it slides easily into control and power struggle.',
  },
  // ── 달: 정서가 어디에 놓이는가 ──
  'Moon|4': {
    ko: '“집 같다”는 감각이 생기는 자리예요. 함께 있으면 긴장이 풀리고, 오래 머물고 싶어져요.',
    en: 'The one that feels like *home*. Tension drops in their presence and you want to stay.',
  },
  'Moon|7': {
    ko: '정서적으로 짝이라고 느끼는 배치예요. 감정이 편안해서, 연애보다 “같이 살 사람” 쪽으로 마음이 기울어요.',
    en: 'Emotionally reads as *my person*. Feelings settle, and the mind drifts toward living alongside them.',
  },
  'Moon|8': {
    ko: '감정이 가장 밑바닥까지 닿는 자리예요. 위로도 깊지만 상처도 깊게 남고, 서로의 취약함을 보게 돼요.',
    en: 'Feeling reaches bedrock. Comfort runs deep and so do wounds — you end up seeing each other bare.',
  },
  'Moon|12': {
    ko: '설명하기 힘든 정서적 끌림이에요. 가까운데 잡히지 않고, 상대의 기분이 이유 없이 옮아와요.',
    en: "An emotional pull you can't articulate. Close yet ungraspable — their mood transfers without cause.",
  },
  // ── 태양: 정체성이 어디에서 빛나는가 ──
  'Sun|1': {
    ko: '상대의 자아 자체에 겹쳐지는 자리예요. 존재감이 크게 각인돼서, 상대가 자기를 보는 방식까지 흔들어요.',
    en: 'You overlay their very sense of self. The imprint is large enough to shift how they see themselves.',
  },
  'Sun|7': {
    ko: '“이 사람이 내 짝”이라는 그림이 또렷해지는 자리예요. 관계가 사회적으로도 성립하는 쪽으로 움직여요.',
    en: 'The picture of *this is my partner* sharpens — and the bond moves toward something socially real.',
  },
  'Sun|10': {
    ko: '상대의 커리어·평판에 영향을 주는 자리예요. 존경이 섞이고, 상대의 사회적 방향까지 바꿔놓기도 해요.',
    en: 'You touch their career and public standing. Respect enters the mix — sometimes you redirect their path.',
  },
  // ── 토성: 무게·지속이 어디에 걸리는가 ──
  'Saturn|7': {
    ko: '관계에 무게와 책임이 실리는 배치예요. 설렘은 덜해도 오래 가는 구조라, 장기 관계의 뼈대가 돼요.',
    en: 'Weight and duty settle onto the bond. Less flutter, more durability — this is what long relationships are built on.',
  },
  'Saturn|8': {
    ko: '깊은 결합에 브레이크가 걸리는 자리예요. 신뢰가 쌓이기까지 오래 걸리고, 돈·소유 문제가 시험대가 돼요.',
    en: 'A brake on deep merging. Trust takes long to build, and money or ownership becomes the test.',
  },
  'Saturn|10': {
    ko: '상대의 사회적 자리에 무게를 더해요. 조언자·시험관 같은 역할이 되고, 때로 부담으로 느껴져요.',
    en: 'You add gravity to their public role — mentor or examiner, and sometimes a weight they feel.',
  },
  // ── 명왕성: 변형이 어디에서 일어나는가 ──
  'Pluto|5': {
    ko: '연애가 강박적으로 짙어지는 자리예요. 가벼운 만남으로 시작해도 금세 전부를 걸게 돼요.',
    en: 'Romance thickens into obsession. It may start light, but soon everything is on the table.',
  },
  'Pluto|7': {
    ko: '관계 자체를 뒤바꾸는 배치예요. 만나기 전과 후의 “파트너십 기준”이 달라져요.',
    en: 'It rewrites the partnership itself — your standard for what a partner is differs before and after.',
  },
  'Pluto|8': {
    ko: '서로를 근본부터 바꾸는 자리예요. 끌림이 강렬한 만큼 통제·집착의 위험도 같이 커져요.',
    en: 'You remake each other at the root. The pull is intense, and so is the risk of control and fixation.',
  },
  // ── 목성: 넓혀주는 자리 ──
  'Jupiter|7': {
    ko: '짝 자리를 넉넉하게 넓혀주는 배치예요. 관대함이 흘러서, 상대가 이 관계에서 숨통이 트인다고 느껴요.',
    en: 'It widens the partnership space. Generosity flows, and they feel room to breathe in this bond.',
  },
  'Jupiter|9': {
    ko: '세계관을 넓혀주는 자리예요. 같이 배우고 멀리 가는 그림이 잘 그려져요.',
    en: 'You expand their worldview — learning together and going far comes naturally.',
  },
  // ── 실제 리포트에서 폴백 빈도가 높던 조합 보강 ──
  'Mars|10': {
    ko: '상대의 커리어에 불을 붙이는 자리예요. 야망을 자극하지만, 방향이 어긋나면 “왜 자꾸 밀어붙이냐”는 마찰이 돼요.',
    en: 'You light a fire under their career. It fuels ambition — and when aims diverge, it reads as pushing.',
  },
  'Mars|12': {
    ko: '욕망이 겉으로 안 드러나는 자리예요. 은근한 자극이 오가는데, 정작 무엇 때문에 불편한지 서로 말로 못 짚어요.',
    en: 'Desire that stays under the surface. The charge is real, but neither of you can name what unsettles you.',
  },
  'Mars|4': {
    ko: '집·가족 영역을 흔드는 자리예요. 생활 공간의 주도권이나 가족 문제에서 부딪히기 쉬워요.',
    en: 'It stirs the home ground — friction shows up over living space or family matters.',
  },
  'Mars|6': {
    ko: '일상의 리듬을 재촉하는 자리예요. 같이 움직이면 효율이 붙지만, 잔소리처럼 느껴질 수도 있어요.',
    en: 'It quickens the daily rhythm — efficient together, but it can land as nagging.',
  },
  'Pluto|1': {
    ko: '상대의 자아 자체를 압도하는 자리예요. 강한 인상을 남기고, 상대가 스스로를 다시 정의하게 만들기도 해요.',
    en: 'You overwhelm their sense of self — a heavy imprint that can make them redefine who they are.',
  },
  'Pluto|2': {
    ko: '가치관과 소유에 개입하는 자리예요. 돈·자원 문제가 관계의 힘겨루기로 번지기 쉬워요.',
    en: 'You reach into their values and holdings — money and resources easily turn into a power contest.',
  },
  'Pluto|4': {
    ko: '뿌리와 가족 기반을 흔드는 자리예요. 안정의 근원을 건드려서, 깊이 파고들되 불안도 함께 와요.',
    en: 'You shake their roots — touching the source of safety brings depth and unease together.',
  },
  'Pluto|9': {
    ko: '믿음과 세계관을 뒤집는 자리예요. 상대가 무엇을 옳다고 여기는지까지 바꿔놓아요.',
    en: 'You overturn their beliefs — even what they hold as true starts to shift.',
  },
  'Moon|2': {
    ko: '정서와 소유가 붙는 자리예요. 안정감을 물질로 확인하려는 마음이 생겨요.',
    en: 'Feeling ties to having — comfort starts wanting material proof.',
  },
  'Moon|3': {
    ko: '감정이 대화로 흐르는 자리예요. 사소한 말과 연락이 곧 애정 표현이 돼요.',
    en: 'Emotion runs through talk — small messages become the love language.',
  },
  'Moon|10': {
    ko: '사적인 감정이 공적인 자리에 얹히는 배치예요. 상대의 평판·커리어에 정서적으로 관여하게 돼요.',
    en: 'Private feeling lands on public ground — you get emotionally invested in their standing.',
  },
  'Moon|11': {
    ko: '친구처럼 편안한 정서예요. 연인보다 “내 사람들” 안에 두고 싶은 감각이 커요.',
    en: 'Feelings settle into friendship — the pull is to keep them among *my people*.',
  },
  'Venus|3': {
    ko: '말이 곧 애정이 되는 자리예요. 대화가 즐겁고, 연락이 끊기면 마음도 식기 쉬워요.',
    en: 'Talk becomes affection — delightful conversation, and feelings cool when messages stop.',
  },
  'Venus|10': {
    ko: '상대의 사회적 자리에 호감이 얹히는 배치예요. 존경 섞인 끌림이지만, 공적 이미지가 관계를 좌우하기도 해요.',
    en: 'Charm attaches to their public role — admiration mixes in, and image can steer the bond.',
  },
  'Saturn|1': {
    ko: '상대의 존재 방식에 제동을 거는 자리예요. 어른스럽게 잡아주기도, 위축시키기도 해요.',
    en: 'You put a brake on how they show up — steadying at best, shrinking at worst.',
  },
  'Saturn|4': {
    ko: '가정의 기반에 무게를 얹는 자리예요. 함께 살면 현실 문제가 먼저 오지만, 오래 버티는 토대도 돼요.',
    en: 'Weight settles on the home base — practical burdens come first, but so does staying power.',
  },
  'Saturn|5': {
    ko: '연애에 브레이크가 걸리는 자리예요. 설렘이 조심스러워지고, 즐거움 앞에서 자꾸 계산하게 돼요.',
    en: 'A brake on romance — delight turns cautious and joy gets second-guessed.',
  },
  'Saturn|9': {
    ko: '신념을 시험하는 자리예요. 세계관이 부딪히지만, 검증을 거친 생각은 훨씬 단단해져요.',
    en: 'Beliefs get tested — worldviews clash, and what survives comes out sturdier.',
  },
  'Saturn|12': {
    ko: '말 못 할 부담이 쌓이는 자리예요. 이유를 못 짚는 무거움이 관계 밑에 깔려요.',
    en: 'Unspoken weight accumulates — a heaviness under the bond that neither can name.',
  },
  'Jupiter|1': {
    ko: '상대를 크게 만들어주는 자리예요. 곁에 있으면 자신감이 붙고 시야가 넓어져요.',
    en: 'You make them larger — confidence rises and horizons widen in your presence.',
  },
  'Jupiter|2': {
    ko: '풍요를 더해주는 자리예요. 금전·자원 면에서 서로에게 여유를 만들어줘요.',
    en: 'You add abundance — each of you loosens the other financially and materially.',
  },
  'Jupiter|4': {
    ko: '가정에 온기를 더하는 자리예요. 함께 있는 공간이 넉넉하고 편안해져요.',
    en: 'Warmth flows into the home — shared space feels generous and easy.',
  },
  'Jupiter|5': {
    ko: '연애를 즐겁게 부풀리는 자리예요. 웃음이 많고, 함께하는 일이 놀이처럼 굴러가요.',
    en: 'Romance inflates into fun — lots of laughter, and everything plays like a game.',
  },
  'Jupiter|10': {
    ko: '상대의 사회적 성장을 밀어주는 자리예요. 기회를 물어다 주는 관계가 돼요.',
    en: 'You push their public growth — this becomes a bond that brings opportunity.',
  },
  'Jupiter|12': {
    ko: '보이지 않는 곳에서 지켜주는 자리예요. 티 안 나게 상대의 불안을 덜어줘요.',
    en: 'Protection from behind the curtain — you ease their anxiety without it showing.',
  },
  'Sun|4': {
    ko: '상대의 뿌리에 자리 잡는 배치예요. 가족처럼 익숙해지고, 함께 사는 그림이 자연스러워요.',
    en: 'You settle into their roots — familiar as family, and living together comes easily.',
  },
  'Sun|5': {
    ko: '연애 감정을 정면으로 켜는 자리예요. 상대가 당신을 “설레는 사람”으로 인식해요.',
    en: 'It switches romance on directly — they register you as the one who makes their pulse jump.',
  },
  'Sun|8': {
    ko: '정체성이 상대의 가장 깊은 곳에 닿는 자리예요. 가볍게 지나갈 수 없는 관계가 돼요.',
    en: 'Your identity reaches their deepest layer — this cannot stay a passing thing.',
  },
  'Sun|12': {
    ko: '드러나지 않는 곳에서 존재감이 큰 자리예요. 관계가 조용하거나 숨겨지기 쉬워요.',
    en: 'Large presence in an unlit room — the bond tends to stay quiet or hidden.',
  },
  'True Node|1': {
    ko: '만나야 할 사람처럼 느껴지는 자리예요. 상대의 자아 방향에 당신이 겹쳐 보여요.',
    en: 'They read as someone you were meant to meet — you overlay the direction of their self.',
  },
  'True Node|5': {
    ko: '연애가 곧 과제인 자리예요. 이 사람과의 설렘이 성장의 통로가 돼요.',
    en: 'Romance doubles as the assignment — the flutter here becomes a route to growth.',
  },
  'True Node|9': {
    ko: '함께 넓어지는 게 숙제인 자리예요. 같이 배우고 멀리 갈 때 관계가 제 역할을 해요.',
    en: 'Expanding together is the task — the bond works best when you learn and travel far.',
  },
  'True Node|12': {
    ko: '무의식에서 이어진 듯한 자리예요. 설명하기 힘든 기시감이 관계를 따라다녀요.',
    en: 'A tie that feels made below awareness — an inexplicable familiarity trails the bond.',
  },
  // ── themes(실렌더) 경로 폴백 꼬리 보강 ──
  'Moon|9': {
    ko: '감정이 넓은 세계로 향하는 자리예요. 함께 배우거나 멀리 떠날 때 마음이 제일 편해져요.',
    en: 'Feeling reaches for wider horizons — hearts settle most when you learn or travel together.',
  },
  'Mars|9': {
    ko: '신념을 밀어붙이는 자리예요. 가치관 얘기에서 불이 붙기 쉬운데, 그만큼 함께 멀리 가기도 해요.',
    en: 'Drive pushes on beliefs — value talk sparks easily, and that same fire takes you far together.',
  },
  'Mars|11': {
    ko: '같은 미래를 향해 함께 움직이는 자리예요. 동지처럼 일을 벌이는 데 강해요.',
    en: 'You move toward a shared future — strong as comrades who start things together.',
  },
  'Venus|11': {
    ko: '친구에서 시작하는 애정이에요. 연인이 되기 전에 먼저 편한 사이가 돼요.',
    en: 'Affection that begins as friendship — you become easy company before anything else.',
  },
  'Sun|6': {
    ko: '일상과 건강에 존재감이 얹히는 자리예요. 함께 있으면 상대의 생활 리듬이 바뀌어요.',
    en: 'Presence settles into daily life and health — their routine shifts around you.',
  },
  'Jupiter|3': {
    ko: '대화를 넓혀주는 자리예요. 말이 통할 뿐 아니라 생각의 폭까지 커져요.',
    en: 'Talk widens here — not just easy conversation, but thinking that grows in scope.',
  },
  'Jupiter|6': {
    ko: '일상을 넉넉하게 만드는 자리예요. 매일의 루틴에 여유가 생겨요.',
    en: 'Daily life loosens up — the routine gains breathing room.',
  },
  'Pluto|3': {
    ko: '대화가 깊이 파고드는 자리예요. 가벼운 잡담이 어느새 속 얘기가 돼요.',
    en: 'Conversation digs deep — small talk turns confessional before you notice.',
  },
  'Pluto|10': {
    ko: '사회적 자리를 뒤바꾸는 자리예요. 상대의 커리어 방향이 이 관계로 달라져요.',
    en: 'Public standing gets rewritten — their career direction shifts through this bond.',
  },
  'Uranus|1': {
    ko: '상대의 자아를 흔들어 깨우는 자리예요. 익숙하던 자기 모습이 낯설어져요.',
    en: 'You jolt their sense of self awake — the familiar version of them starts to feel strange.',
  },
  'Neptune|10': {
    ko: '사회적 모습에 안개가 끼는 자리예요. 서로의 커리어를 이상화하거나 흐리게 봐요.',
    en: "A haze settles over public image — you idealize or blur each other's career.",
  },
  'Neptune|12': {
    ko: '가장 깊은 곳에서 녹아드는 자리예요. 경계가 흐려져 어디까지가 나인지 모호해져요.',
    en: 'You dissolve into their deepest layer — boundaries blur until *mine* and *yours* lose their edge.',
  },
}

export const OVERLAY_HOUSE: Record<number, Bi> = (() => {
  const out: Record<number, Bi> = { ...OVERLAY_HOUSE_BASE }
  for (const [k, v] of Object.entries(GENERATED.OVERLAY_HOUSE ?? {})) {
    const n = Number(k)
    if (Number.isInteger(n) && n >= 1 && n <= 12) out[n] = v
  }
  return out
})()

// ── 짝으로서의 끌림 — 배우자성 (4) ──────────────────────────────────

const SPOUSE_STAR_BASE: Record<string, SignalCopy> = {
  정재: {
    feel: { ko: '안정·가정의 짝', en: 'a stable, homemaking partner' },
    blurb: {
      ko: '사주의 배우자 자리에서 상대가 "차곡차곡 안정을 쌓는 짝"으로 떠올라요. 화려함보다 믿음과 성실로 가정을 단단하게 만드는 결의 끌림이에요.',
      en: 'In your Saju spouse seat, the other rises as a partner who builds steady security — a draw grounded in trust and earnest care over flash.',
    },
  },
  편재: {
    feel: { ko: '활달·자유로운 짝', en: 'a lively, free-spirited partner' },
    blurb: {
      ko: '배우자 자리에서 상대가 "활달하고 자유롭게 굴러가는 짝"으로 떠올라요. 함께 벌이고 넓혀가는 재미와 생기가 있는 끌림이에요.',
      en: 'In your spouse seat, the other rises as a lively, free-flowing partner — a draw full of the fun and vitality of doing and widening things together.',
    },
  },
  정관: {
    feel: { ko: '책임·안정의 짝', en: 'a responsible, steady partner' },
    blurb: {
      ko: '배우자 자리에서 상대가 "기대고 싶은 듬직한 짝"으로 떠올라요. 책임감 있고 반듯해서 곁에 있으면 안심이 되는 결의 끌림이에요.',
      en: 'In your spouse seat, the other rises as a dependable partner to lean on — responsible and upright, a draw that brings a sense of safety.',
    },
  },
  편관: {
    feel: { ko: '열정·자극의 짝', en: 'a passionate, electric partner' },
    blurb: {
      ko: '배우자 자리에서 상대가 "열정과 자극을 주는 짝"으로 떠올라요. 강하게 끌리고 긴장도 함께 와서, 짜릿함이 살아있는 결의 끌림이에요.',
      en: 'In your spouse seat, the other rises as a partner who brings passion and charge — a strong pull with tension riding along, a draw that stays electric.',
    },
  },
}

export const SPOUSE_STAR = mergeRec(SPOUSE_STAR_BASE, GENERATED.SPOUSE_STAR)

// ── 인연의 매듭 — 기둥 관계 태그별 풀이 ─────────────────────────────

const PILLAR_REL_BASE: Record<string, SignalCopy> = {
  천간합: {
    feel: { ko: '화학적 끌림', en: 'a chemical attraction' },
    blurb: {
      ko: '두 사람의 사주 윗글자(천간)가 손잡듯 묶이는 자리예요. 서로 다른 두 기운이 만나 새 기운으로 합쳐지는, 자석 같은 끌림의 신호예요.',
      en: "Your charts' upper characters (heavenly stems) clasp like hands. Two different energies meet and fuse into a new one — a magnetic pull signal.",
    },
  },
  천간충: {
    feel: { ko: '정면으로 부딪는 결', en: 'a head-on clash' },
    blurb: {
      ko: '두 사람의 천간이 정면으로 맞서는 자리예요. 생각이나 태도가 부딪히기 쉽지만, 그만큼 서로를 또렷하게 의식하게 하는 신호이기도 해요.',
      en: 'Your heavenly stems face off head-on. Views or attitudes clash easily here — yet it also makes you keenly aware of each other.',
    },
  },
  육합: {
    feel: { ko: '은근한 결속', en: 'a quiet binding' },
    blurb: {
      ko: '두 사람의 아랫글자(지지)가 다정하게 묶이는 자리예요. 겉으로 요란하지 않아도 속에서 은근하게 가까워지는 결속의 신호예요.',
      en: 'Your lower characters (earthly branches) bind warmly. Not loud on the surface, but a quiet drawing-closer underneath.',
    },
  },
  삼합: {
    feel: { ko: '한 팀으로 뭉침', en: 'merging into one team' },
    blurb: {
      ko: '두 사람의 지지가 모여 하나의 큰 기운(국)을 이루는 자리예요. 서로의 빈 글자를 채워 한 방향으로 뭉치는, 강한 결속의 잠재력이에요.',
      en: 'Your branches gather into one larger frame. You fill each other’s missing piece and pull in one direction — strong bonding potential.',
    },
  },
  방합: {
    feel: { ko: '같은 계절로 모임', en: 'gathering in one season' },
    blurb: {
      ko: '두 사람의 지지가 같은 계절·방향의 기운으로 모이는 자리예요. 비슷한 결끼리 힘을 합쳐 한 색으로 짙어지는 결속의 신호예요.',
      en: 'Your branches gather into one season’s direction — like grains alike joining force, deepening into a single color, a bonding signal.',
    },
  },
  충: {
    feel: { ko: '흔들고 깨우는 충돌', en: 'a shaking, waking clash' },
    blurb: {
      ko: '두 사람의 지지가 정면으로 부딪히는 자리예요. 변동과 자극이 큰 신호라, 끌리면서도 흔들리는 역동적인 결이에요. 특히 일지(배우자 자리)에 걸리면 가장 센 신호예요.',
      en: 'Your branches collide head-on — a signal of big movement and stimulation, a dynamic grain that draws and shakes at once. Strongest when it lands on the day-branch (the spouse seat).',
    },
  },
  형: {
    feel: { ko: '갈고 다듬는 마찰', en: 'a grinding, refining friction' },
    blurb: {
      ko: '두 사람의 지지가 서로를 갈고 누르는 자리예요. 답답한 마찰이 생기기도 하지만, 거치고 나면 서로를 단단하게 다듬어주는 단련의 신호예요.',
      en: 'Your branches grind and press on each other. Friction that can feel stifling — but, passed through, it tempers and hardens you both.',
    },
  },
  자형: {
    feel: { ko: '스스로를 자극하는 결', en: 'a self-prodding grain' },
    blurb: {
      ko: '같은 글자가 겹쳐 스스로를 자극하는 자리예요. 닮은 만큼 서로의 예민한 부분을 똑같이 건드려, 알면서도 반복하게 되는 결이에요.',
      en: 'The same character doubles up and prods itself. Being alike, you press each other’s tender spots the same way — a grain you repeat even knowing it.',
    },
  },
  해: {
    feel: { ko: '미묘한 거리감', en: 'a subtle distance' },
    blurb: {
      ko: '두 사람의 지지 사이에 살짝 어긋나는 결이 끼는 자리예요. 큰 충돌은 아니어도 묘하게 손발이 안 맞는, 은근한 거리감의 신호예요.',
      en: 'A slightly off-key grain slips between your branches. Not a big clash, but a curious not-quite-in-step feeling — a signal of subtle distance.',
    },
  },
  파: {
    feel: { ko: '사소한 균열', en: 'a minor rupture' },
    blurb: {
      ko: '두 사람의 지지가 살짝 어그러지는 자리예요. 크게 깨지진 않아도 작은 금이 가는 듯한, 사소한 파열의 신호예요.',
      en: 'Your branches go slightly out of true. Nothing breaks hard, but a small crack forms — a signal of minor rupture.',
    },
  },
  // 원진 — 상담사 포매터·차트 모달과 같은 facts 태그(재감사 CS-3). 子未·丑午 는 해와 겹친다.
  원진: {
    feel: { ko: '이유 모를 서운함', en: 'a hurt with no clear cause' },
    blurb: {
      ko: "두 사람의 지지가 '원진'으로 엮이는 자리예요. 크게 다툰 일이 없어도 이유 없이 서운함이 쌓이고 마음이 살짝 엇나가기 쉬운, 미묘한 반감의 신호예요. 일지(배우자 자리)에 걸리면 더 또렷하게 느껴져요.",
      en: "Your branches meet in what Saju calls 'wonjin' (resentment). No big fight is needed — small hurts still pile up for no clear reason, and your moods drift slightly out of step. A signal of subtle resentment, felt most clearly when it lands on the day-branch (the spouse seat).",
    },
  },
}

export const PILLAR_REL = mergeRec(PILLAR_REL_BASE, GENERATED.PILLAR_REL)

// ── 끌림/마찰 밴드 — 다섯 갈래 풀이 ─────────────────────────────────

const BAND_BASE: Record<string, BandCopy> = {
  eastern_hap: {
    what: {
      ko: '사주 글자끼리 손잡듯 묶이는 "합"의 정도',
      en: 'how much your Saju characters clasp together in "union"',
    },
    high: {
      ko: '서로를 끌어당기는 합이 여럿 잡혀, 사주끼리 자연스럽게 묶이는 편이에요.',
      en: 'Several unions pull you together — your charts bind naturally.',
    },
    low: {
      ko: '눈에 띄는 합은 적은 편이라, 끌림은 다른 자리(별자리·배우자성)에서 더 찾아봐요.',
      en: 'Few standout unions here — look to other spots (astro, spouse-stars) for the pull.',
    },
  },
  eastern_chung: {
    what: {
      ko: '사주 글자끼리 부딪히는 "충"이 적은 정도 (높을수록 충돌 적음)',
      en: 'how little your Saju characters clash (higher = less clash)',
    },
    high: {
      ko: '부딪히는 충이 거의 없어, 사주 결이 잔잔하게 흐르는 편이에요.',
      en: 'Almost no clashing — your Saju grain runs calm.',
    },
    low: {
      ko: '부딪히는 충이 여럿 잡혀, 변동과 자극이 큰 역동적인 결이에요.',
      en: 'Several clashes — a dynamic grain with movement and stimulation.',
    },
  },
  elements_match: {
    what: {
      ko: '서로의 모자란 기운을 채워주는 "오행 보완"의 정도',
      en: 'how much you fill in each other’s missing elements',
    },
    high: {
      ko: '한쪽에 옅은 기운을 다른 쪽이 진하게 가져, 서로를 잘 채워주는 편이에요.',
      en: 'What runs thin in one runs strong in the other — you fill each other in well.',
    },
    low: {
      ko: '기운 구성이 비슷한 편이라, 보완보다는 닮음으로 통하는 결이에요.',
      en: 'Your elemental makeups are alike — you connect through resemblance more than complement.',
    },
  },
  synastry_harmonic: {
    what: {
      ko: '별자리 행성끼리 부드럽게 흐르는 "조화"의 정도',
      en: 'how much your planets flow in gentle "harmony"',
    },
    high: {
      ko: '조화로운 각이 여럿이라, 별자리끼리 편안하게 통하는 편이에요.',
      en: 'Many harmonious angles — your charts connect with ease.',
    },
    low: {
      ko: '부드러운 각은 적은 편이라, 케미는 다른 결에서 더 도드라져요.',
      en: 'Few soft angles — the chemistry shows more in other strands.',
    },
  },
  synastry_tension: {
    what: {
      ko: '별자리 행성끼리 부딪히는 "긴장"이 적은 정도 (높을수록 긴장 적음)',
      en: 'how little your planets clash in "tension" (higher = less tension)',
    },
    high: {
      ko: '긴장각이 거의 없어, 별자리 결이 매끄럽게 흐르는 편이에요.',
      en: 'Almost no tense angles — your astro grain runs smooth.',
    },
    low: {
      ko: '긴장각이 여럿이라, 끌리면서도 조율이 필요한 자극적인 결이에요.',
      en: 'Several tense angles — a stimulating grain that draws yet asks for tuning.',
    },
  },
}

export const BAND = mergeRec(BAND_BASE, GENERATED.BAND)

// ── 행성 역할명 — 어스펙트 폴백·오버레이 색칠용 ─────────────────────

export const PLANET_FLAVOR: Record<string, Bi> = {
  Sun: { ko: '자아·정체성', en: 'core self' },
  Moon: { ko: '감정·정서', en: 'feelings' },
  Mercury: { ko: '대화·생각', en: 'talk and thinking' },
  Venus: { ko: '애정·매력', en: 'affection and charm' },
  Mars: { ko: '욕망·추진', en: 'desire and drive' },
  Jupiter: { ko: '확장·너그러움', en: 'expansion and generosity' },
  Saturn: { ko: '책임·시험', en: 'responsibility and testing' },
  Uranus: { ko: '자극·변화', en: 'spark and change' },
  Neptune: { ko: '환상·이상', en: 'illusion and idealization' },
  Pluto: { ko: '깊이·강렬함', en: 'depth and intensity' },
  Ascendant: { ko: '첫인상·태도', en: 'first impression and demeanor' },
}
